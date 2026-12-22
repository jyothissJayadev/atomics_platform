import crypto from "node:crypto";

/**
 * Assigns a stable id to every request (`req.id`) and echoes it back as the
 * `X-Request-Id` response header. Honours an inbound `X-Request-Id` so a
 * caller (or an upstream proxy) can propagate its own.
 *
 * Used by errorService samples so an admin looking at a logged error can
 * grep the pm2 logs for the exact request.
 */
export default function requestId(req, res, next) {
  const inbound = req.headers["x-request-id"];
  req.id =
    typeof inbound === "string" && inbound.length > 0 && inbound.length <= 100
      ? inbound
      : crypto.randomUUID();
  res.setHeader("X-Request-Id", req.id);
  next();
}
