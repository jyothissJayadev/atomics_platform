import crypto from "node:crypto";
import ErrorLog from "../models/ops/ErrorLog.model.js";

/**
 * errorService — the single write path into the ErrorLog collection.
 *
 * recordError() is fire-and-forget: it NEVER throws and NEVER rejects in a
 * way the caller has to handle. The request/response lifecycle must not
 * depend on it. Call sites do `recordError(...)` with no await, or
 * `recordError(...).catch(() => {})`.
 */

const MAX_STACK = 8_000;
const MAX_MESSAGE = 2_000;
const MAX_BODY_BYTES = 4_000;
const SAMPLE_CAP = 10;

// Keys whose values are dropped from any captured query/body before storage.
const SENSITIVE_KEYS = new Set(
  [
    "password", "pass", "pwd", "newpassword", "oldpassword", "confirmpassword",
    "token", "accesstoken", "refreshtoken", "idtoken", "authorization",
    "otp", "code", "pin", "secret", "apikey", "api_key", "client_secret",
    "card", "cardnumber", "cvv", "cvc", "expiry",
  ].map((k) => k.toLowerCase())
);

// Per-fingerprint sample throttle: once an error is firing fast, keep
// counting occurrences but stop writing new samples (and skip the DB round
// trip cost of $push). Cleared lazily.
const _sampleGate = new Map(); // fingerprint -> { count, windowStart }
const GATE_WINDOW_MS = 60_000;
const GATE_MAX_SAMPLES_PER_WINDOW = 20;

// A failure *inside* recordError is already swallowed by the try/catch in
// the function body and never re-enters here, so no re-entrancy guard is
// needed. (A process-global boolean was used before — it silently dropped
// every error that arrived while another was mid-write, which under a burst
// is almost all of them.)

function scrubValue(val, depth = 0) {
  if (val == null || depth > 4) return val;
  if (Array.isArray(val)) return val.slice(0, 50).map((v) => scrubValue(v, depth + 1));
  if (typeof val === "object") {
    const out = {};
    for (const [k, v] of Object.entries(val)) {
      if (SENSITIVE_KEYS.has(k.toLowerCase())) {
        out[k] = "[redacted]";
      } else {
        out[k] = scrubValue(v, depth + 1);
      }
    }
    return out;
  }
  if (typeof val === "string" && val.length > 1_000) return val.slice(0, 1_000) + "…";
  return val;
}

function capBytes(obj, maxBytes) {
  if (obj == null) return undefined;
  let json;
  try {
    json = JSON.stringify(obj);
  } catch {
    return "[unserializable]";
  }
  if (json.length <= maxBytes) return obj;
  return { _truncated: true, preview: json.slice(0, maxBytes) };
}

function normalizeMessage(msg = "") {
  return String(msg)
    .replace(/[0-9a-f]{24}\b/gi, "<id>")               // mongo ObjectIds
    .replace(/[0-9a-f]{8}-[0-9a-f-]{27}/gi, "<uuid>")  // uuids
    .replace(/\b\d[\d,._-]*\b/g, "<n>")                // bare numbers
    .replace(/(["'`]).*?\1/g, "<str>")                 // quoted literals
    .trim()
    .slice(0, 300);
}

function topFrame(stack = "") {
  const line = String(stack)
    .split("\n")
    .map((l) => l.trim())
    .find((l) => l.startsWith("at "));
  if (!line) return "";
  // strip absolute paths / line:col so the frame is stable across machines
  return line
    .replace(/\(?([A-Za-z]:)?[/\\].*?([^/\\]+):\d+:\d+\)?/, "$2")
    .replace(/:\d+:\d+/g, "")
    .slice(0, 200);
}

export function fingerprintOf({ service, errorName, message, stack }) {
  const basis = [service, errorName || "Error", normalizeMessage(message), topFrame(stack)].join("|");
  return crypto.createHash("sha1").update(basis).digest("hex");
}

function gateAllowsSample(fingerprint) {
  const now = Date.now();
  const entry = _sampleGate.get(fingerprint);
  if (!entry || now - entry.windowStart > GATE_WINDOW_MS) {
    _sampleGate.set(fingerprint, { count: 1, windowStart: now });
    return true;
  }
  entry.count += 1;
  return entry.count <= GATE_MAX_SAMPLES_PER_WINDOW;
}

/**
 * @param {object}  o
 * @param {"backend"|"brain"|"frontend"|"admin"} o.service
 * @param {Error|object|string} o.error       Error instance, or { name, message, stack }
 * @param {"critical"|"error"|"warning"} [o.severity]
 * @param {object}  [o.context]  request context for the sample
 */
export async function recordError({ service = "backend", error, severity, context = {} } = {}) {
  try {
    const err = error || {};
    const errorName = err.name || context.errorName || "Error";
    const message = String(err.message || err.reason || context.message || err || "Unknown error").slice(0, MAX_MESSAGE);
    const stack = String(err.stack || context.stack || "").slice(0, MAX_STACK);

    const fingerprint = fingerprintOf({ service, errorName, message, stack });

    const resolvedSeverity =
      severity ||
      (context.statusCode >= 500 && /(auth|login|payment|webhook|otp)/i.test(context.path || "")
        ? "critical"
        : "error");

    const now = new Date();
    const setOnInsert = {
      fingerprint,
      service,
      errorName,
      firstSeen: now,
      severity: resolvedSeverity,
      status: "unresolved",
    };
    const set = {
      message,
      stack,
      lastSeen: now,
    };

    const update = {
      $setOnInsert: setOnInsert,
      $set: set,
      $inc: { occurrences: 1 },
    };

    if (gateAllowsSample(fingerprint)) {
      update.$push = {
        samples: {
          $each: [buildSample(context)],
          $slice: -SAMPLE_CAP,
        },
      };
    }

    await ErrorLog.updateOne({ fingerprint }, update, { upsert: true });
  } catch {
    // swallow — recording errors must never surface
  }
}

function buildSample(context = {}) {
  return {
    at: new Date(),
    method: context.method,
    path: context.path,
    route: context.route,
    statusCode: context.statusCode,
    userId: context.userId != null ? String(context.userId) : undefined,
    userType: context.userType,
    requestId: context.requestId,
    query: capBytes(scrubValue(context.query), MAX_BODY_BYTES),
    body: capBytes(scrubValue(context.body), MAX_BODY_BYTES),
    userAgent: context.userAgent ? String(context.userAgent).slice(0, 400) : undefined,
    ip: context.ip,
    extra: capBytes(scrubValue(context.extra), MAX_BODY_BYTES),
  };
}

/** Pull a request-context object out of an Express req for recordError. */
export function contextFromReq(req, extra = {}) {
  const actor = req.user || req.admin || req.vendor || null;
  const userType = req.user ? "user" : req.admin ? "admin" : req.vendor ? "vendor" : null;
  return {
    method: req.method,
    path: req.originalUrl || req.url,
    route: req.route?.path
      ? (req.baseUrl || "") + req.route.path
      : req.baseUrl || undefined,
    userId: actor?._id || actor?.id || null,
    userType,
    requestId: req.id,
    query: req.query,
    body: req.body,
    userAgent: req.headers?.["user-agent"],
    ip: req.ip,
    ...extra,
  };
}
