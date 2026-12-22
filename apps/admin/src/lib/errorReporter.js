/**
 * Client-side error reporter for the admin app — ships uncaught errors to
 * POST /api/client-errors (public + rate-limited) so they land in the
 * Failure Center (/app/failure) tagged service="admin".
 *
 * Same safety rules as the frontend copy: never throws, dedupes, caps
 * per-session volume, never retries a failed report.
 */

const BASE = import.meta.env.VITE_API_BASE_URL || "http://localhost:5000";
const ENDPOINT = `${BASE.replace(/\/$/, "")}/api/client-errors`;
const RELEASE = import.meta.env.VITE_RELEASE || "dev";

const MAX_REPORTS_PER_SESSION = 15;
const DEDUPE_WINDOW_MS = 30_000;

let sent = 0;
const recent = new Map();
let installed = false;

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
      app: "admin",
      release: RELEASE,
      errorName: payload.errorName || "ClientError",
      message,
      stack: payload.stack ? String(payload.stack).slice(0, 8000) : undefined,
      componentStack: payload.componentStack ? String(payload.componentStack).slice(0, 3000) : undefined,
      source: payload.source,
      url: window.location.href,
      route: window.location.pathname,
      severity: payload.severity,
    };

    fetch(ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      keepalive: true,
      credentials: "omit",
    }).catch(() => {});
  } catch {
    /* never throw */
  }
}

export function installGlobalErrorReporter() {
  if (installed) return;
  installed = true;

  window.addEventListener("error", (e) => {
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
