import { recordError } from "../services/errorService.js";

export async function ingestClientError(req, res) {
  const b = req.body || {};
  const service = b.app === "admin" ? "admin" : "frontend";

  const message = String(b.message || "Unknown client error").slice(0, 1000);
  // Ignore obvious noise / third-party junk that isn't ours to fix.
  if (
    /ResizeObserver loop|Script error\.?$|Non-Error promise rejection/i.test(message) ||
    /extensions?\//i.test(b.source || "")
  ) {
    return res.status(202).json({ ok: true, ignored: true });
  }

  recordError({
    service,
    error: {
      name: b.errorName || "ClientError",
      message,
      stack: String(b.stack || b.componentStack || "").slice(0, 8000),
    },
    severity: b.severity === "critical" ? "critical" : "error",
    context: {
      method: b.method || "CLIENT",
      path: b.route || b.url,
      statusCode: b.statusCode,
      userId: b.userId,
      userType: service === "admin" ? "admin" : "user",
      userAgent: req.headers["user-agent"],
      ip: req.ip,
      extra: {
        url: b.url,
        release: b.release,
        componentStack: b.componentStack ? String(b.componentStack).slice(0, 3000) : undefined,
        breadcrumbs: Array.isArray(b.breadcrumbs) ? b.breadcrumbs.slice(-20) : undefined,
      },
    },
  });

  res.status(202).json({ ok: true });
}
