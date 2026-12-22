import mongoose from "mongoose";

/**
 * ErrorLog — one document per UNIQUE error (Sentry-style "issue"), not one
 * per occurrence. `fingerprint` collapses repeats: the same bug hitting 400
 * times is a single row with occurrences=400 and the last ~10 request
 * samples kept for debugging.
 *
 * Written only through services/errorService.js::recordError (fire-and-forget,
 * never throws). Read by the admin "Failure Center" page (/app/failure).
 *
 * A TTL index on `lastSeen` purges anything not seen for RETENTION_DAYS so
 * the collection can't grow unbounded.
 */

const RETENTION_DAYS = 30;

const sampleSchema = new mongoose.Schema(
  {
    at:         { type: Date, default: Date.now },
    method:     { type: String },
    path:       { type: String },
    route:      { type: String },       // express route pattern, e.g. /api/projects/:id
    statusCode: { type: Number },
    userId:     { type: String },       // stringified — may be a user OR an admin id
    userType:   { type: String },       // "user" | "admin" | "vendor" | null
    requestId:  { type: String },
    query:      { type: mongoose.Schema.Types.Mixed },
    body:       { type: mongoose.Schema.Types.Mixed }, // scrubbed + size-capped
    userAgent:  { type: String },
    ip:         { type: String },
    extra:      { type: mongoose.Schema.Types.Mixed }, // service-specific (brain operation tag, client route, etc.)
  },
  { _id: false }
);

const errorLogSchema = new mongoose.Schema(
  {
    fingerprint: { type: String, required: true, unique: true },

    service: {
      type: String,
      enum: ["backend", "brain", "frontend", "admin"],
      required: true,
      index: true,
    },

    errorName: { type: String, default: "Error" },
    message:   { type: String, default: "" },
    stack:     { type: String, default: "" }, // truncated by recordError

    severity: {
      type: String,
      enum: ["critical", "error", "warning"],
      default: "error",
      index: true,
    },

    status: {
      type: String,
      enum: ["unresolved", "investigating", "resolved", "ignored"],
      default: "unresolved",
      index: true,
    },

    occurrences: { type: Number, default: 0 },
    firstSeen:   { type: Date, default: Date.now },
    lastSeen:    { type: Date, default: Date.now },

    samples: { type: [sampleSchema], default: [] },

    // triage
    note:       { type: String, default: "" },
    resolvedBy: { type: String, default: "" }, // admin name/email
    resolvedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

errorLogSchema.index({ lastSeen: 1 }, { expireAfterSeconds: RETENTION_DAYS * 24 * 60 * 60 });
errorLogSchema.index({ service: 1, status: 1, severity: 1, lastSeen: -1 });
errorLogSchema.index({ status: 1, lastSeen: -1 });

errorLogSchema.statics.RETENTION_DAYS = RETENTION_DAYS;

export default mongoose.model("ErrorLog", errorLogSchema);
