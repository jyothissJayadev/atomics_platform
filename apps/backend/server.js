import { startWhatsAppRetention } from "./cron/whatsappRetention.js";
import "dotenv/config";
import http from "node:http";
import express from "express";
import "express-async-errors"; // patches Express to forward async/rejected-promise errors to errorHandler instead of crashing the process
import cors from "cors";
import helmet from "helmet";
import compression from "compression";

import connectDB from "./config/db.js";
import validateEnv from "./config/env.js";
import mountRoutes from "./routes/index.js";
import requestId from "./middleware/requestId.js";
import { recordError } from "./services/errorService.js";
import mongoose from "mongoose";
import { initSocket } from "./socket.js";
import { startPlanExpiryCron } from "./cron/planExpiry.cron.js";
import { Connection, Contact, Event, Lock, Message } from "./models/WhatsApp.js";
import { startWhatsAppWorker } from "./services/whatsappInbox.js";
import errorHandler from "./middleware/errorHandler.js";

const app = express();
const httpServer = http.createServer(app);
const PORT = process.env.PORT || 5000;

const BASE_URL = process.env.BASE_URL || `http://localhost:${PORT}`;

// Trust proxy (IMPORTANT for Cloudflare)
app.set("trust proxy", 1);

// 🔥 SECURITY (Google Auth compatible)
app.use(
  helmet({
    crossOriginOpenerPolicy: {
      policy: "same-origin-allow-popups",
    },
  }),
);

app.use(compression());

// CORS (CRITICAL)
const allowedOrigins = [
  ...(process.env.CORS_ORIGIN?.split(",") || []),
  ...(process.env.CORS_ADMIN_ORIGIN?.split(",") || []),
]
  .map((o) => o.trim())
  .filter(Boolean);

app.use(
  cors({
    origin: allowedOrigins,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    credentials: true,
    exposedHeaders: ["X-Total-Count"],
  }),
);

// Body parsing — capture raw bytes for Razorpay webhook HMAC verification
app.use(
  express.json({
    limit: "10mb",
    verify: (req, _res, buf) => {
      if (req.originalUrl.startsWith("/api/plan/webhook") || /^\/webhook\/?(?:\?|$)/i.test(req.originalUrl)) {
        req.rawBody = buf;
      }
    },
  }),
);
app.use(express.urlencoded({ extended: true }));

// Request id — must run before the logger and all routes so req.id is set
app.use(requestId);

// 🔥 Minimal request logging
app.use((req, res, next) => {
  const start = Date.now();

  res.on("finish", () => {
    const time = Date.now() - start;

    const whatsappPath = /^\/webhook\/?$/i.test(req.path) || /\/whatsapp(?:\/|$)/i.test(req.path);
    console.log(` ${whatsappPath ? "/whatsapp" : req.originalUrl} ${res.statusCode} ${time}ms`);
  });

  next();
});

// Health check lives in routes/health.routes.js (mounted at /health by

// Routes
mountRoutes(app);

// Error handler
app.use(errorHandler);

// Start server
async function start() {
  validateEnv();
  await connectDB();
  await Promise.all([Connection, Contact, Event, Lock, Message].map((model) => model.init()));

  startPlanExpiryCron();
  startWhatsAppWorker();
  startWhatsAppRetention();
  initSocket(httpServer);

  httpServer.listen(PORT, "0.0.0.0", () => {
    console.log(`\nAgentic Bot API running`);
    console.log(`Local: http://localhost:${PORT}`);
    console.log(`Public: ${BASE_URL}`);
  });
}

// Graceful shutdown
process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));

let shuttingDown = false;
async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`\n${signal || "shutdown"} received — draining...`);

  // Stop accepting new connections, let in-flight requests finish.
  const forced = setTimeout(() => {
    console.error("Graceful shutdown timed out — forcing exit");
    process.exit(1);
  }, 10_000);

  try {
    await new Promise((resolve) => httpServer.close(resolve));
    await mongoose.connection.close(false);
    clearTimeout(forced);
    console.log("Clean shutdown complete");
    process.exit(0);
  } catch (err) {
    console.error("Error during shutdown:", err);
    process.exit(1);
  }
}

// 🔥 Last-resort safety nets
// express-async-errors handles anything thrown inside a request (route/controller/middleware) —
// those now reach errorHandler and return a proper HTTP response instead of crashing.
// These two only catch what falls OUTSIDE the request lifecycle (cron jobs, socket.io handlers,
// fire-and-forget promises, timers). Without them, Node's default behavior is to crash the
// process, which is exactly what happened with the InspirationBoard CastError.
process.on("unhandledRejection", (reason) => {
  console.error("❌ Unhandled Promise Rejection:", reason?.stack || reason);
  recordError({
    service: "backend",
    error:
      reason instanceof Error
        ? reason
        : { name: "UnhandledRejection", message: String(reason) },
    severity: "critical",
    context: { path: "process/unhandledRejection" },
  });
});

process.on("uncaughtException", (err) => {
  console.error("❌ Uncaught Exception:", err?.stack || err);
  recordError({
    service: "backend",
    error: err,
    severity: "critical",
    context: { path: "process/uncaughtException" },
  });
});

start().catch((err) => {
  console.error("Failed to start:", err);
  process.exit(1);
});

export default app;
