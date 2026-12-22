/**
 * Client-side error reporter — ships uncaught errors to the Node backend
 * (POST /api/client-errors, public + rate-limited) so they surface in the
 * admin Failure Center alongside backend errors.
 *
 * Safe by design:
 *   - never throws out of a handler (a broken reporter must not break the app)
 *   - dedupes identical errors within a short window
 *   - caps how many reports one page load can send
 *   - a failed report is dropped silently, never retried (no feedback loop)
 */

const ENDPOINT = `${import.meta.env.VITE_API_URL || "http://localhost:5000/api"}/client-errors`;
const RELEASE = import.meta.env.VITE_RELEASE || "dev";
const APP = "frontend";

const MAX_REPORTS_PER_SESSION = 15;
const DEDUPE_WINDOW_MS = 30_000;

let sent = 0;
const recent = new Map(); // signature -> timestamp
let installed = false;

function currentUserId() {
  try {
    // authSlice mirrors the logged-in user object into localStorage("user")
    const u = JSON.parse(localStorage.getItem("user") || "null");
    return u?._id || u?.id || undefined;
  } catch {
    return undefined;
  }
}

export function reportClientError(payload = {}) {
  try {
    if (sent >= MAX_REPORTS_PER_SESSION) return;

    const message = String(payload.message || "Unknown error").slice(0, 1000);
    const signature = `${payload.errorName || ""}|${message}|${payload.source || ""}`;
    const now = Date.now();
    const last = recent.get(signature);
    if (last && now - last < DEDUPE_WINDOW_MS) return;
    recent.set(signature, now);
    sent += 1;

    const body = {
      app: APP,
      release: RELEASE,
      errorName: payload.errorName || "ClientError",
      message,
      stack: payload.stack ? String(payload.stack).slice(0, 8000) : undefined,
      componentStack: payload.componentStack ? String(payload.componentStack).slice(0, 3000) : undefined,
      source: payload.source,
      url: window.location.href,
      route: window.location.pathname,
      userId: currentUserId(),
      severity: payload.severity,
    };

    // keepalive so a report still flushes if the error is mid-navigation
    fetch(ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      keepalive: true,
      credentials: "omit",
    }).catch(() => {});
  } catch {
    // never let the reporter itself throw
  }
}

export function installGlobalErrorReporter() {
  if (installed) return;
  installed = true;

  window.addEventListener("error", (e) => {
    // ignore resource-load errors (img/script 404) — e.message is empty for those
    if (!e.message) return;
    reportClientError({
      errorName: e.error?.name || "Error",
      message: e.message,
      stack: e.error?.stack,
      source: e.filename ? `${e.filename}:${e.lineno}:${e.colno}` : undefined,
    });
  });

  window.addEventListener("unhandledrejection", (e) => {
    const reason = e.reason;
    reportClientError({
      errorName: reason?.name || "UnhandledRejection",
      message: reason?.message || String(reason),
      stack: reason?.stack,
    });
  });
}
