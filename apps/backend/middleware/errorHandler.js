import { recordError, contextFromReq } from "../services/errorService.js";

/**
 * Global error handler middleware.
 * Must be the last app.use() call in server.js.
 */
function errorHandler(err, req, res, next) {
  // Normalize well-known Mongoose errors into proper client errors instead of
  // falling through to a generic 500 (e.g. an unsaved/optimistic client id like
  // "temp_123" being sent as a Mongo _id triggers a CastError).
  if (err.name === "CastError") {
    err = Object.assign(new Error(`Invalid ${err.path}: ${err.value}`), { statusCode: 400 });
  } else if (err.name === "ValidationError" && !err.statusCode) {
    err = Object.assign(new Error(err.message), {
      statusCode: 400,
      validationErrors: Object.fromEntries(
        Object.entries(err.errors || {}).map(([field, e]) => [field, e.message]),
      ),
    });
  } else if (err.code === 11000 && !err.statusCode) {
    err = Object.assign(new Error("Duplicate value"), { statusCode: 409 });
  }

  const privateRequest = /^\/webhook(?:\/|$)/i.test(req.path) || /^\/api\/studio\/[^/]+\/whatsapp(?:\/|$)/i.test(req.path);
  const statusCode = err.statusCode || 500;
  const isDev = process.env.NODE_ENV === "development";

  // Log everything in dev, only 500s in production
  if (isDev || statusCode >= 500) {
    console.error(`[${new Date().toISOString()}] ${req.method} ${privateRequest ? "/whatsapp" : req.path} (req ${req.id || "-"})`);
    console.error(privateRequest ? err.name : err.stack || err.message);
  }

  // Persist server-side failures to the ErrorLog collection for the admin
  // Failure Center. Fire-and-forget — recordError never throws.
  if (statusCode >= 500 && !privateRequest) {
    recordError({
      service: "backend",
      error: err,
      context: contextFromReq(req, { statusCode }),
    });
  }

  const response = {
    success: false,
    error: privateRequest && !err.statusCode ? "WhatsApp request failed" : err.message || "Internal server error",
  };

  // Include field-level validation errors if present
  if (err.validationErrors) {
    response.validationErrors = err.validationErrors;
  }

  // Passthrough for plan/usage limit errors — the frontend's axios interceptor
  // watches for upgradeRequired to trigger the global upgrade modal.
  if (err.upgradeRequired) response.upgradeRequired = err.upgradeRequired;
  if (err.code) response.code = err.code;

  // Include stack trace in development
  if (!privateRequest && isDev && statusCode >= 500) {
    response.stack = err.stack;
  }

  res.status(statusCode).json(response);
}

export default errorHandler;
