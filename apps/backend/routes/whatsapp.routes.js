import { aiAuthorized, policyVersion, revokeAI } from "../services/whatsappPrivacy.js";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { Router } from "express";
import mongoose from "mongoose";
import protect from "../middleware/auth.middleware.js";
import Studio from "../models/Studio.js";
import StudioMember from "../models/StudioMember.js";
import { Connection, Contact, Event, Message } from "../models/WhatsApp.js";
import { decryptToken, encryptToken, finishSignup, graph, problem, signupConfig, validId, withStudioLock } from "../services/metaWhatsApp.js";
import { businessAi, notifyInbox, recipientPattern, sendMessage } from "../services/whatsappInbox.js";

export const webhook = Router();
export const whatsapp = Router({ mergeParams: true });
const fields = new Set(["account_update", "messages", "history", "smb_app_state_sync", "smb_message_echoes"]);

webhook.get("/", (req, res) => {
  const secret = process.env.META_WHATSAPP_VERIFY_TOKEN;
  if (!secret || req.query["hub.mode"] !== "subscribe" ||
      req.query["hub.verify_token"] !== secret || typeof req.query["hub.challenge"] !== "string") {
    return res.sendStatus(403);
  }
  res.type("text/plain").send(req.query["hub.challenge"]);
});

webhook.post("/", async (req, res) => {
  const secret = process.env.META_WHATSAPP_APP_SECRET;
  const signature = req.get("x-hub-signature-256") || "";
  if (!secret || !req.rawBody || !/^sha256=[a-f0-9]{64}$/i.test(signature)) return res.sendStatus(401);
  const expected = createHmac("sha256", secret).update(req.rawBody).digest();
  if (!timingSafeEqual(Buffer.from(signature.slice(7), "hex"), expected)) return res.sendStatus(401);
  if (req.body?.object !== "whatsapp_business_account") return res.sendStatus(200);
  for (const entry of req.body.entry || []) {
    const connection = await Connection.findOne({ wabaId: entry.id, status: { $in: ["pending", "connected"] } });
    if (!connection) continue;
    for (const { field, value } of entry.changes || []) {
      if (!fields.has(field) || !value) continue;
      const phone = value.metadata?.phone_number_id;
      if (field !== "account_update" && phone !== connection.phoneNumberId) continue;
      const digest = createHash("sha256").update(JSON.stringify([connection.id, field, value])).digest("hex");
      try {
        await Event.updateOne({ digest }, { $setOnInsert: {
          studioId: connection.studioId, connectionId: connection.id, field, value, runAt: new Date(),
          expiresAt: new Date(Date.now() + 7 * 86_400_000),
        } }, { upsert: true });
      } catch (error) {
        if (error.code !== 11000) throw error;
      }
      // Deletion or disconnection can finish while Meta delivers an in-flight request.
      if (!(await Connection.exists({ _id: connection.id, status: { $in: ["pending", "connected"] } }))) {
        await Event.deleteOne({ digest });
      }
    }
  }
  res.sendStatus(200);
});

whatsapp.use(protect, async (req, _res, next) => {
  if (!mongoose.isObjectIdOrHexString(req.params.studioId) || req.user.impersonating) throw problem(403, "Workspace access denied");
  const studio = await Studio.findById(req.params.studioId).lean();
  const membership = studio && await StudioMember.findOne({ studioId: studio._id, userId: req.user.id, status: "active" }).lean();
  if (!membership || studio.deletionStartedAt) throw problem(403, "Workspace access denied");
  req.studio = studio;
  req.membership = membership;
  next();
});

function write(handler, adminOnly = false) {
  return async (req, res) => {
    const studioId = req.studio._id;
    if (req.membership.role === "viewer" || (adminOnly && req.membership.role !== "admin")) throw problem(403, "Insufficient workspace permissions");
    await withStudioLock(studioId, async () => {
      if (!(await Studio.exists({ _id: studioId, deletionStartedAt: null })) ||
          !(await StudioMember.exists({ _id: req.membership._id, status: "active", role: req.membership.role }))) {
        throw problem(403, "Workspace access denied");
      }
      const connection = await Connection.findOne({ studioId }).select("+token");
      await handler(req, res, connection);
    });
  };
}

const connected = (connection) => {
  if (connection?.status !== "connected" || !connection.token) throw problem(409, "Connect WhatsApp first");
  return decryptToken(connection.token);
};
const summary = (connection) => ({
  status: connection.status, displayPhone: connection.displayPhone, historyProgress: connection.historyProgress,
  historyDeclined: connection.historyDeclined, syncError: connection.syncError,
  businessInfo: connection.businessInfo, agentEnabled: aiAuthorized(connection) && connection.agentEnabled,
  aiAuthorized: aiAuthorized(connection),
});

whatsapp.get("/", async (req, res) => {
  const connection = await Connection.findOne({ studioId: req.studio._id });
  const config = signupConfig();
  res.json({
    connection: connection && summary(connection),
    signup: config.appId && config.configId && process.env.META_WHATSAPP_APP_SECRET ? config : null,
    canManage: req.membership.role === "admin",
    canReply: req.membership.role !== "viewer",
    aiAvailable: Boolean(process.env.WHATSAPP_AI_API_KEY && process.env.WHATSAPP_AI_MODEL),
  });
});

whatsapp.post("/connect", write(async (req, res, existing) => {
  if (req.body.acceptedVersion !== policyVersion || req.body.authority !== true) {
    throw problem(400, "Review the current terms and confirm your authority before connecting");
  }
  const { code, wabaId, phoneNumberId } = req.body;
  if (!validId(wabaId) || !validId(phoneNumberId) || typeof code !== "string" || !code || code.length > 4096) {
    throw problem(400, "Meta did not return a complete Coexistence signup");
  }
  if (existing && existing.status !== "disconnected") throw problem(409, "Disconnect the current number first");
  if (existing && (existing.wabaId !== wabaId || existing.phoneNumberId !== phoneNumberId)) {
    throw problem(409, "This workspace can only reconnect its original WhatsApp number");
  }
  const { appId } = signupConfig();
  const appSecret = process.env.META_WHATSAPP_APP_SECRET;
  if (!appId || !appSecret) throw problem(503, "Meta Embedded Signup is not configured");
  const { access_token: token } = await graph("oauth/access_token", {
    query: { client_id: appId, client_secret: appSecret, code },
  });
  if (!token) throw problem(422, "Meta did not issue a business token");
  const { data } = await graph(`${wabaId}/phone_numbers`, {
    token, query: { fields: "id,is_on_biz_app,platform_type,display_phone_number", limit: 100 },
  });
  const phone = data?.find((item) => item.id === phoneNumberId && item.is_on_biz_app && item.platform_type === "CLOUD_API");
  if (!phone) throw problem(422, "The selected number is not an eligible Coexistence number in this account");
  if (existing) revokeAI(existing);
  const dataToSave = {
    connectionAuthorization: { version: policyVersion, at: new Date(), by: req.user.id },
    studioId: req.studio._id, wabaId, phoneNumberId, displayPhone: phone.display_phone_number,
    token: encryptToken(token), status: "pending", onboardedAt: new Date(),
    contactsRequest: undefined, historyRequest: undefined, historyProgress: 0, historyDeclined: false, syncError: undefined, syncRetryAt: undefined,
  };
  const connection = existing ? existing.set(dataToSave) : new Connection(dataToSave);
  await connection.save();
  await finishSignup(connection);
  res.json(summary(connection));
}, true));

whatsapp.post("/sync", write(async (_req, res, connection) => {
  if (!connection?.token) throw problem(409, "Connect WhatsApp first");
  await finishSignup(connection);
  res.json(summary(connection));
}, true));

whatsapp.post("/disconnect", write(async (req, res, connection) => {
  if (!connection?.token || !["pending", "connected"].includes(connection.status) ||
      req.body.confirmation !== req.studio.name) throw problem(400, "Confirm the connected workspace name");
  // Stop local processing even if Meta is unavailable.
  const encrypted = connection.token;
  connection.status = "disconnected";
  connection.token = undefined;
  connection.syncRetryAt = undefined;
  connection.syncError = undefined;
  if (connection.connectionAuthorization) connection.connectionAuthorization.revokedAt = new Date();
  revokeAI(connection);
  await connection.save();
  let unsubscribed = false;
  try {
    const result = await graph(`${connection.wabaId}/subscribed_apps`, {
      token: decryptToken(encrypted), method: "DELETE",
    });
    unsubscribed = result.success === true;
  } catch {
    // The administrator can still revoke access from WhatsApp Business.
  }
  await Event.deleteMany({ connectionId: connection._id, finishedAt: null });
  res.json({ unsubscribed });
}, true));

whatsapp.patch("/agent", write(async (req, res, connection) => {
  connected(connection);
  const { businessInfo, agentEnabled } = req.body;
  if (typeof businessInfo !== "string" || businessInfo.length > 12_000 || typeof agentEnabled !== "boolean") {
    throw problem(400, "Enter business facts and choose whether to enable the agent");
  }
  if (typeof req.body.authorizeAI !== "boolean") throw problem(400, "Choose your AI processing preference");
  if (req.body.authorizeAI) {
    if (req.body.acceptedVersion !== policyVersion) throw problem(400, "Review the current AI disclosure");
    if (!aiAuthorized(connection)) {
      connection.aiAuthorization = { by: req.user.id, at: new Date(), version: policyVersion, provider: "Anthropic" };
    }
  } else {
    revokeAI(connection);
    if (agentEnabled) throw problem(400, "Authorize AI processing before enabling replies");
  }
  if (agentEnabled && (!businessInfo.trim() || !process.env.WHATSAPP_AI_API_KEY || !process.env.WHATSAPP_AI_MODEL)) {
    throw problem(400, "Configure the AI provider and add business facts before enabling the agent");
  }
  Object.assign(connection, { businessInfo: businessInfo.trim(), agentEnabled });
  await connection.save();
  res.json(summary(connection));
}, true));

const scoped = (req) => ({ studioId: req.studio._id, recipient: req.params.recipient });
whatsapp.param("recipient", (req, _res, next, recipient) => {
  if (!recipientPattern.test(recipient)) return next(problem(400, "Invalid WhatsApp contact identifier"));
  next();
});
function page(req) {
  const { before } = req.query;
  if (before && !mongoose.isObjectIdOrHexString(before)) throw problem(400, "Invalid page cursor");
  return before ? { _id: { $lt: before } } : {};
}
whatsapp.get("/contacts", async (req, res) => {
  const items = await Contact.find({ studioId: req.studio._id, ...page(req) }).sort({ _id: -1 }).limit(50).lean();
  res.json(items);
});
whatsapp.get("/contacts/:recipient/messages", async (req, res) => {
  const items = await Message.find({ ...scoped(req), ...page(req), direction: { $exists: true } }).sort({ _id: -1 }).limit(50).lean();
  res.json(items);
});

whatsapp.patch("/contacts/:recipient", write(async (req, res, connection) => {
  connected(connection);
  const { handoff, consent, evidence } = req.body;
  const changes = {};
  if (typeof handoff === "boolean") changes.handoff = handoff;
  if (["opted-in", "opted-out"].includes(consent)) {
    if (typeof evidence !== "string" || !evidence.trim() || evidence.length > 500) throw problem(400, "Record how and when the customer gave or withdrew consent");
    Object.assign(changes, { consent, consentEvidence: evidence.trim(), consentAt: new Date() });
  }
  if (!Object.keys(changes).length) throw problem(400, "No contact changes provided");
  const contact = await Contact.findOneAndUpdate(scoped(req), changes, { upsert: true, new: true });
  await notifyInbox(req.studio._id);
  res.json(contact);
}));

whatsapp.post("/contacts/:recipient/reply", write(async (req, res, connection) => {
  connected(connection);
  const text = req.body.text?.trim?.();
  if (!text || text.length > 4096) throw problem(400, "Enter a message of 1–4096 characters");
  await sendMessage(connection, req.params.recipient, { type: "text", text: { body: text } }, { text, source: "team" });
  await Contact.updateOne(scoped(req), { handoff: true });
  await notifyInbox(req.studio._id);
  res.json({ ok: true });
}));

const templateFields = "id,name,status,category,language,components";
const templateName = /^[a-z0-9_]{1,512}$/;
const locale = /^[a-z]{2,3}(?:_[A-Z]{2})?$/;
whatsapp.get("/templates", async (req, res) => {
  const connection = await Connection.findOne({ studioId: req.studio._id }).select("+token");
  const token = connected(connection);
  const after = typeof req.query.after === "string" && req.query.after.length < 1024 ? req.query.after : undefined;
  const result = await graph(`${connection.wabaId}/message_templates`, {
    token, query: { fields: templateFields, limit: 50, ...(after && { after }) },
  });
  res.json({ items: result.data || [], next: result.paging?.next ? result.paging.cursors?.after : null });
});

whatsapp.post("/templates/draft", write(async (req, res, connection) => {
  connected(connection);
  if (!aiAuthorized(connection)) throw problem(403, "An administrator must authorize Anthropic processing in Support agent");
  const goal = req.body.goal?.trim?.();
  if (!goal || goal.length > 2000) throw problem(400, "Describe the template in up to 2,000 characters");
  const output = await businessAi(
    'Write one WhatsApp template. Return only JSON with name (lowercase letters, digits, underscores), category (UTILITY or MARKETING), body (max 1024 characters, numbered placeholders), and examples (array of strings). Do not include private customer data.',
    goal,
  );
  try {
    res.json(JSON.parse(output.slice(output.indexOf("{"), output.lastIndexOf("}") + 1)));
  } catch {
    throw problem(422, "The AI did not return a valid template draft");
  }
}, true));

whatsapp.post("/templates", write(async (req, res, connection) => {
  const token = connected(connection);
  const { name, language, body, category, examples = [] } = req.body;
  if (typeof name !== "string" || !templateName.test(name) || typeof language !== "string" || !locale.test(language) ||
      !["UTILITY", "MARKETING"].includes(category) || typeof body !== "string" || !body.trim() || body.length > 1024 ||
      !Array.isArray(examples) || examples.some((part) => typeof part !== "string" || !part.trim() || part.length > 1024)) {
    throw problem(400, "Enter a valid template name, language, category, message body and examples");
  }
  res.json(await graph(`${connection.wabaId}/message_templates`, {
    token, body: { name, language, category, components: [
      { type: "BODY", text: body, ...(examples.length && { example: { body_text: [examples] } }) },
    ] },
  }));
}, true));

whatsapp.post("/contacts/:recipient/template", write(async (req, res, connection) => {
  const token = connected(connection);
  const { name, language, params = [] } = req.body;
  if (typeof name !== "string" || !templateName.test(name) || typeof language !== "string" || !locale.test(language) ||
      !Array.isArray(params) || params.length > 50 || params.some((item) => typeof item !== "string" || !item.trim() || item.length > 1024)) {
    throw problem(400, "Enter an approved template and valid placeholder values");
  }
  const { data } = await graph(`${connection.wabaId}/message_templates`, { token, query: { name, fields: templateFields, limit: 100 } });
  if (!data?.some((item) => item.name === name && item.language === language && item.status === "APPROVED")) {
    throw problem(409, "This template and language are not approved");
  }
  const components = params.length ? [{ type: "body", parameters: params.map((text) => ({ type: "text", text })) }] : [];
  await sendMessage(connection, req.params.recipient, { type: "template", template: { name, language: { code: language }, components } },
    { text: `Template: ${name}`, source: "team" });
  res.json({ ok: true });
}));

whatsapp.get("/messages/:id/media", async (req, res) => {
  if (!mongoose.isObjectIdOrHexString(req.params.id)) throw problem(404, "Attachment not found");
  const studioId = req.studio._id;
  const message = await Message.findOne({ _id: req.params.id, studioId });
  if (!validId(message?.mediaId)) throw problem(404, "Attachment not found");
  const connection = await Connection.findOne({ studioId }).select("+token");
  const token = connected(connection);
  const metadata = await graph(message.mediaId, { token, query: { phone_number_id: connection.phoneNumberId } });
  const url = new URL(metadata.url);
  if (url.protocol !== "https:" || url.hostname !== "lookaside.fbsbx.com") throw problem(502, "Meta returned an unexpected attachment location");
  const limit = 25 * 1024 * 1024;
  if (Number(metadata.file_size) > limit) throw problem(413, "Attachment exceeds the 25 MB download limit");
  const remote = await fetch(url, { headers: { Authorization: `Bearer ${token}` }, redirect: "error", signal: AbortSignal.timeout(20_000) });
  if (!remote.ok || !remote.body) throw problem(404, "Attachment unavailable");
  const chunks = [];
  let size = 0;
  for await (const chunk of remote.body) {
    size += chunk.byteLength;
    if (size > limit) throw problem(413, "Attachment exceeds the 25 MB download limit");
    chunks.push(chunk);
  }
  const mime = remote.headers.get("content-type")?.split(";")[0];
  const playable = /^(image\/(?:png|jpeg|webp)|audio\/(?:mpeg|ogg|mp4|aac|amr)|video\/(?:mp4|3gpp))$/;
  res.set("Cache-Control", "private, no-store");
  res.set("Content-Disposition", "attachment");
  res.type(playable.test(mime || "") ? mime : "application/octet-stream").send(Buffer.concat(chunks));
});
