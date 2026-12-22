import { cleanWhatsAppData } from "../cron/whatsappRetention.js";
import assert from "node:assert/strict";
import { createHmac, randomBytes } from "node:crypto";
import test from "node:test";
import express from "express";
import "express-async-errors";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import Studio from "../models/Studio.js";
import StudioMember from "../models/StudioMember.js";
import { Connection, Contact, Event, Lock, Message } from "../models/WhatsApp.js";
import { deleteStudio } from "../controllers/studio.controller.js";
import protect from "../middleware/auth.middleware.js";
import { whatsapp, webhook } from "../routes/whatsapp.routes.js";
import { decryptToken, encryptToken } from "../services/metaWhatsApp.js";
import { startWhatsAppWorker, windowOpen } from "../services/whatsappInbox.js";

test("WhatsApp token encryption authenticates the stored token", () => {
  process.env.META_WHATSAPP_TOKEN_KEY = randomBytes(32).toString("hex");
  const token = "test-business-token";
  const encrypted = encryptToken(token);
  assert.notEqual(encrypted, encryptToken(token));
  assert.equal(decryptToken(encrypted), token);
  const [iv, tag] = encrypted.split(".");
  assert.throws(() => decryptToken(`${iv}.${tag}.YQ`));
});

test("WhatsApp service window expires after 24 hours", () => {
  assert.equal(windowOpen(null), false);
  assert.equal(windowOpen({ lastInboundAt: new Date(Date.now() - 60_000) }), true);
  assert.equal(windowOpen({ lastInboundAt: new Date(Date.now() - 86_400_000) }), false);
});

test("Coexistence workspace flow", { skip: !process.env.WHATSAPP_TEST_MONGO_URI }, async (t) => {
  process.env.META_WHATSAPP_APP_ID = "123";
  process.env.META_WHATSAPP_APP_SECRET = "test-app-secret";
  process.env.META_WHATSAPP_CONFIG_ID = "456";
  process.env.META_WHATSAPP_VERIFY_TOKEN = "test-verification-token";
  process.env.JWT_ACCESS_SECRET = "test-only-jwt-secret";

  const dbName = `whatsapp_test_${randomBytes(8).toString("hex")}`;
  await mongoose.connect(process.env.WHATSAPP_TEST_MONGO_URI, { dbName });
  t.after(async () => { await mongoose.connection.dropDatabase(); await mongoose.disconnect(); });
  await Promise.all([Studio, StudioMember, Connection, Contact, Event, Lock, Message].map((model) => model.init()));
  const owner = new mongoose.Types.ObjectId();
  const viewer = new mongoose.Types.ObjectId();
  const studio = await Studio.create({ name: "Test studio", slug: "test-studio", ownerId: owner });
  await StudioMember.create([
    { studioId: studio.id, userId: owner, role: "admin" },
    { studioId: studio.id, userId: viewer, role: "viewer" },
  ]);

  const app = express();
  app.use(express.json({ verify(req, _res, buf) { req.rawBody = buf; } }));
  app.use("/webhook", webhook);
  app.use("/studio/:studioId/whatsapp", whatsapp);
  app.delete("/studio/:studioId", protect, deleteStudio);
  app.use((error, _req, res, _next) => res.status(error.statusCode || 500).json({ error: error.message }));
  const server = await new Promise((resolve) => {
    const listener = app.listen(0, "127.0.0.1", () => resolve(listener));
  });
  t.after(() => { server.close(); });
  const host = `http://127.0.0.1:${server.address().port}`;
  const nativeFetch = globalThis.fetch;
  const sent = [];
  let failHistory = true;
  globalThis.fetch = async (url, options) => {
    const path = new URL(url).pathname.replace(/^\/v\d+\.\d+/, "");
    const body = options.body && JSON.parse(options.body);
    let result;
    if (path === "/oauth/access_token") result = { access_token: "test-business-token" };
    else if (path === "/111/phone_numbers") result = { data: [{ id: "222", is_on_biz_app: true, platform_type: "CLOUD_API" }] };
    else if (path === "/111/subscribed_apps") result = { success: true };
    else if (path === "/222/smb_app_data") {
      if (body.sync_type === "history" && failHistory) {
        failHistory = false;
        return Response.json({ error: { code: 2 } }, { status: 500 });
      }
      result = { request_id: `request-${body.sync_type}` };
    } else if (path === "/111/message_templates") {
      if (options.method === "POST") result = { id: "333", status: "PENDING" };
      else result = { data: [{ id: "333", name: "order_ready", language: "en_US", status: "APPROVED" }] };
    } else if (path === "/222/messages") {
      sent.push(body);
      result = { messages: [{ id: `sent-${sent.length}` }] };
    } else {
      throw new Error(`Unexpected upstream request: ${path}`);
    }
    return Response.json(result);
  };
  t.after(() => { globalThis.fetch = nativeFetch; });
  const base = `/studio/${studio.id}`;
  const call = (path, method = "GET", data, user = owner) => nativeFetch(host + path, {
    method,
    headers: {
      Authorization: `Bearer ${jwt.sign({ id: String(user) }, process.env.JWT_ACCESS_SECRET)}`,
      "Content-Type": "application/json",
    },
    body: data && JSON.stringify(data),
  });

  const verify = await call("/webhook?hub.mode=subscribe&hub.verify_token=test-verification-token&hub.challenge=1234");
  assert.equal(await verify.text(), "1234");
  const acceptedVersion = "2026-12-20";
  const signup = { authority: true, acceptedVersion, code: "test-code", wabaId: "111", phoneNumberId: "222" };
  assert.equal((await call(`${base}/whatsapp/connect`, "POST", signup, viewer)).status, 403);
  assert.equal((await call(`${base}/whatsapp/connect`, "POST", { ...signup, authority: false })).status, 400);
  assert.equal((await call(`${base}/whatsapp/connect`, "POST", { ...signup, acceptedVersion: "old" })).status, 400);
  const connect = await call(`${base}/whatsapp/connect`, "POST", signup);
  assert.equal(connect.status, 200);
  const connected = await connect.json();
  assert.ok(connected.syncError);
  const agentPath = `${base}/whatsapp/agent`;
  const draft = () => call(`${base}/whatsapp/templates/draft`, "POST", { goal: "Reminder" });
  const settings = { businessInfo: "Open daily", agentEnabled: false, authorizeAI: true, acceptedVersion };
  assert.equal((await draft()).status, 403);
  assert.equal((await call(agentPath, "PATCH", settings, viewer)).status, 403);
  assert.equal((await call(agentPath, "PATCH", { ...settings, acceptedVersion: "old" })).status, 400);
  assert.equal((await call(agentPath, "PATCH", { ...settings, authorizeAI: false, agentEnabled: true })).status, 400);
  assert.equal((await (await call(agentPath, "PATCH", settings)).json()).aiAuthorized, true);
  const saved = await Connection.findOne({ studioId: studio.id });
  assert.equal(String(saved.connectionAuthorization.by), String(owner));
  assert.equal(saved.aiAuthorization.provider, "Anthropic");
  assert.equal((await (await call(agentPath, "PATCH", { ...settings, authorizeAI: false })).json()).aiAuthorized, false);
  assert.equal((await draft()).status, 403);
  assert.equal(connected.token, undefined);
  const sync = await call(`${base}/whatsapp/sync`, "POST");
  assert.equal((await sync.json()).syncError, undefined);

  function incoming(text, id, phone = "222") {
    return JSON.stringify({
      object: "whatsapp_business_account",
      entry: [{ id: "111", changes: [{ field: "messages", value: {
        metadata: { phone_number_id: phone },
        messages: [{ id, from_user_id: "US.12345", timestamp: Math.floor(Date.now() / 1000), type: "text", text: { body: text } }],
      } }] }],
    });
  }
  function deliver(raw, secret = process.env.META_WHATSAPP_APP_SECRET) {
    return nativeFetch(host + "/webhook", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-hub-signature-256": `sha256=${createHmac("sha256", secret).update(raw).digest("hex")}` },
      body: raw,
    });
  }
  const hello = incoming("Hello", "inbound-1");
  assert.equal((await deliver(hello, "invalid")).status, 401);
  assert.equal((await deliver(incoming("Wrong phone", "ignored", "999"))).status, 200);
  assert.equal(await Event.countDocuments({}), 0);
  assert.equal((await deliver(hello)).status, 200);
  assert.equal((await deliver(hello)).status, 200);
  assert.equal(await Event.countDocuments({}), 1);
  t.after(startWhatsAppWorker());

  async function waitFor(check) {
    for (let attempt = 0; attempt < 75; attempt += 1) {
      if (await check()) return;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    assert.fail("WhatsApp worker did not complete");
  }

  await waitFor(() => Event.exists({ finishedAt: { $ne: null } }));
  const replyPath = `${base}/whatsapp/contacts/US.12345/reply`;
  assert.equal((await call(replyPath, "POST", { text: "Team reply" })).status, 200);
  assert.equal(sent[0].recipient, "US.12345");
  assert.equal(sent[0].to, undefined);
  const templatePath = `${base}/whatsapp/contacts/US.12345/template`;
  const template = { name: "order_ready", language: "en_US" };
  const creation = await call(`${base}/whatsapp/templates`, "POST", {
    ...template, category: "UTILITY", body: "Your order is ready",
  });
  assert.equal((await creation.json()).status, "PENDING");
  assert.equal((await call(templatePath, "POST", template)).status, 409);
  assert.equal((await call(`${base}/whatsapp/contacts/US.12345`, "PATCH", {
    consent: "opted-in", evidence: "Customer requested pickup updates",
  })).status, 200);
  assert.equal((await call(templatePath, "POST", template)).status, 200);
  assert.equal(sent[1].type, "template");
  await Contact.updateOne({ studioId: studio.id }, { consentAt: new Date(Date.now() - 2000) });

  assert.equal((await deliver(incoming("STOP", "inbound-stop"))).status, 200);
  await waitFor(async () => await Event.countDocuments({ finishedAt: { $ne: null } }) === 2);
  assert.equal((await Contact.findOne({ studioId: studio.id })).consent, "opted-out");
  assert.equal((await call(replyPath, "POST", { text: "Blocked reply" })).status, 409);
  assert.equal((await call(templatePath, "POST", template)).status, 409);
  const outsider = new mongoose.Types.ObjectId();
  assert.equal((await call(`${base}/whatsapp/contacts`, "GET", undefined, outsider)).status, 403);
  await assert.rejects(cleanWhatsAppData({ WHATSAPP_MESSAGE_RETENTION_DAYS: "-1" }));
  const other = new mongoose.Types.ObjectId();
  await Message.create({ studioId: other, recipient: "12345", waId: "obsolete", createdAt: new Date(0) });
  await Contact.create({ studioId: other, recipient: "12345", createdAt: new Date(0) });
  await Contact.collection.updateOne({ studioId: other }, { $set: { updatedAt: new Date(0) } });
  await cleanWhatsAppData({});
  assert.ok(await Message.exists({ studioId: other }));
  await cleanWhatsAppData({ WHATSAPP_MESSAGE_RETENTION_DAYS: "30", WHATSAPP_CONTACT_RETENTION_DAYS: "30" });
  assert.equal(await Message.exists({ studioId: other }), null);
  assert.equal(await Contact.exists({ studioId: other }), null);
  assert.ok(await Contact.exists({ studioId: studio.id, consent: "opted-out" }));
  const disconnect = `${base}/whatsapp/disconnect`;
  assert.equal((await call(disconnect, "POST", { confirmation: studio.name }, viewer)).status, 403);
  assert.equal((await call(disconnect, "POST", { confirmation: "wrong" })).status, 400);
  assert.equal((await call(disconnect, "POST", { confirmation: studio.name })).status, 200);
  const offline = await Connection.findOne({ studioId: studio.id }).select("+token");
  assert.equal(offline.token, undefined);
  assert.equal(offline.status, "disconnected");
  assert.ok(offline.connectionAuthorization.revokedAt);
  assert.ok(await Message.exists({ studioId: studio.id }));
  assert.equal((await call(base, "DELETE", { confirmation: studio.name }, viewer)).status, 404);
  assert.equal((await call(base, "DELETE", { confirmation: "wrong" })).status, 400);
  assert.equal((await call(base, "DELETE", { confirmation: studio.name })).status, 200);
  for (const Model of [Connection, Contact, Event, Message, StudioMember]) {
    assert.equal(await Model.countDocuments({ studioId: studio.id }), 0);
  }
  assert.equal(await Studio.findById(studio.id), null);
});
