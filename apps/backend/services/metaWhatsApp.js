import { createCipheriv, createDecipheriv, randomBytes, randomUUID } from "node:crypto";
import { Lock } from "../models/WhatsApp.js";

export function problem(statusCode, message) {
  return Object.assign(new Error(message), { statusCode });
}

export async function withStudioLock(studioId, work) {
  const holder = randomUUID();
  try {
    await Lock.findOneAndUpdate(
      { _id: studioId, expiresAt: { $lte: new Date() } },
      { holder, expiresAt: new Date(Date.now() + 120_000) },
      { upsert: true },
    );
  } catch (error) {
    if (error.code === 11000) throw problem(409, "Workspace is busy. Try again shortly.");
    throw error;
  }
  const timer = setInterval(() => {
    Lock.updateOne({ _id: studioId, holder }, { expiresAt: new Date(Date.now() + 120_000) })
      .catch(() => console.error("WhatsApp workspace lease renewal failed"));
  }, 30_000);
  timer.unref();
  try {
    return await work();
  } finally {
    clearInterval(timer);
    await Lock.deleteOne({ _id: studioId, holder });
  }
}

function key() {
  const value = process.env.META_WHATSAPP_TOKEN_KEY || "";
  if (!/^[0-9a-f]{64}$/i.test(value)) throw problem(503, "WhatsApp token encryption is not configured");
  return Buffer.from(value, "hex");
}

export function encryptToken(token) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const ciphertext = Buffer.concat([cipher.update(token, "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), ciphertext].map((part) => part.toString("base64url")).join(".");
}

export function decryptToken(value) {
  const [iv, tag, data] = value.split(".").map((part) => Buffer.from(part, "base64url"));
  const decipher = createDecipheriv("aes-256-gcm", key(), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
}

export function signupConfig() {
  const appId = process.env.META_WHATSAPP_APP_ID;
  const configId = process.env.META_WHATSAPP_CONFIG_ID;
  const version = process.env.META_WHATSAPP_GRAPH_VERSION || "v27.0";
  return { appId, configId, version };
}

export async function graph(path, { token, body, method = body ? "POST" : "GET", query } = {}) {
  const { version } = signupConfig();
  const url = new URL(`https://graph.facebook.com/${version}/${path}`);
  if (query) url.search = new URLSearchParams(query);
  let response;
  try {
    response = await fetch(url, {
      method,
      headers: { ...(token && { Authorization: `Bearer ${token}` }), "Content-Type": "application/json" },
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    throw problem(502, "Could not reach Meta");
  }
  const result = await response.json().catch(() => ({}));
  if (!response.ok || result.error) {
    const code = result.error?.code;
    throw Object.assign(problem(response.status >= 500 ? 502 : 422,
      `Meta rejected the request${code ? ` (code ${code})` : ""}. Check your app permissions and configuration.`),
    { metaCode: code, transient: response.status >= 500 || response.status === 429 || result.error?.is_transient });
  }
  return result;
}

export const validId = (id) => typeof id === "string" && /^\d{1,30}$/.test(id);

export async function finishSignup(connection) {
  if (!["pending", "connected"].includes(connection.status) || (connection.contactsRequest && connection.historyRequest)) return;
  connection.syncRetryAt = undefined;
  if (Date.now() - connection.onboardedAt.getTime() >= 86_400_000) {
    connection.syncError = "Sync window expired. Disconnect in WhatsApp Business and reconnect to import data.";
    await connection.save();
    return;
  }
  try {
    if (connection.status === "pending") {
      await graph(`${connection.wabaId}/subscribed_apps`, {
        token: decryptToken(connection.token), body: {},
      });
      connection.status = "connected";
      await connection.save();
    }
    for (const [field, type] of [["contactsRequest", "smb_app_state_sync"], ["historyRequest", "history"]]) {
      if (connection[field]) continue;
      const result = await graph(`${connection.phoneNumberId}/smb_app_data`, {
        token: decryptToken(connection.token),
        body: { messaging_product: "whatsapp", sync_type: type },
      });
      connection[field] = result.request_id || "accepted";
      await connection.save();
    }
    connection.syncError = undefined;
  } catch (error) {
    connection.syncError = error.message;
    if (error.transient && Date.now() + 120_000 < connection.onboardedAt.getTime() + 86_400_000) {
      connection.syncRetryAt = new Date(Date.now() + 120_000);
    }
  }
  await connection.save();
}
