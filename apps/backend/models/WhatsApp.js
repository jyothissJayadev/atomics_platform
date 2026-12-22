import mongoose from "mongoose";

const { Schema } = mongoose;
const studioId = { type: Schema.Types.ObjectId, required: true, index: true };
const options = { timestamps: true };
const authorization = new Schema({
  version: String,
  by: { type: Schema.Types.ObjectId, ref: "User" },
  at: Date,
  provider: String,
  revokedAt: Date,
}, { _id: false });
const connectionSchema = new Schema({
  studioId: { ...studioId, unique: true },
  wabaId: { type: String, unique: true },
  phoneNumberId: { type: String, unique: true },
  displayPhone: String,
  token: { type: String, select: false },
  status: { type: String, default: "pending", index: true },
  onboardedAt: Date,
  contactsRequest: String,
  historyRequest: String,
  historyProgress: Number,
  historyDeclined: Boolean,
  syncError: String,
  syncRetryAt: { type: Date, index: true },
  businessInfo: String,
  connectionAuthorization: authorization,
  aiAuthorization: authorization,
  agentEnabled: { type: Boolean, default: false },
}, options);

const contactSchema = new Schema({
  studioId,
  recipient: String,
  name: String,
  lastInboundAt: Date,
  handoff: { type: Boolean, default: false },
  consent: { type: String, enum: ["unknown", "opted-in", "opted-out"], default: "unknown" },
  consentAt: Date,
  consentEvidence: String,
}, options).index({ studioId: 1, recipient: 1 }, { unique: true });

const messageSchema = new Schema({
  studioId,
  recipient: String,
  waId: String,
  direction: String,
  source: String,
  text: String,
  type: String,
  mediaId: String,
  status: String,
  statusAt: Date,
  at: Date,
  automationStarted: Boolean,
}, options)
  .index({ studioId: 1, waId: 1 }, { unique: true })
  .index({ studioId: 1, recipient: 1, at: -1, _id: -1 });

const eventSchema = new Schema({
  studioId,
  connectionId: Schema.Types.ObjectId,
  digest: { type: String, unique: true },
  field: String,
  value: Schema.Types.Mixed,
  attempts: { type: Number, default: 0 },
  runAt: Date,
  expiresAt: Date,
  finishedAt: Date,
}, options)
  .index({ studioId: 1, finishedAt: 1, runAt: 1 })
  .index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const lockSchema = new Schema({ _id: Schema.Types.ObjectId, holder: String, expiresAt: Date })
  .index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const Connection = mongoose.model("WhatsAppConnection", connectionSchema);
export const Contact = mongoose.model("WhatsAppContact", contactSchema);
export const Message = mongoose.model("WhatsAppMessage", messageSchema);
export const Event = mongoose.model("WhatsAppEvent", eventSchema);
export const Lock = mongoose.model("WhatsAppLock", lockSchema);
