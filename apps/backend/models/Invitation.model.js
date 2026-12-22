import mongoose from "mongoose";

const invitationSchema = new mongoose.Schema(
  {
    fromUser: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    toEmail: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
    },
    // Set for in-app invites (user exists in Velocity). Required for accept/decline flow.
    toUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    studioId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Studio",
      required: true,
    },
    role: {
      type: String,
      enum: ["admin", "designer", "viewer"],
      default: "designer",
    },
    status: {
      type: String,
      enum: ["pending", "accepted", "declined"],
      default: "pending",
    },
    // Legacy token field — used by old email-link flow. Sparse so new in-app invites can omit it.
    token: {
      type: String,
    },
    expiresAt: {
      type: Date,
      required: true,
    },
  },
  { timestamps: true }
);

// Legacy: one pending email invite per email per studio
invitationSchema.index(
  { toEmail: 1, studioId: 1 },
  { unique: true, partialFilterExpression: { status: "pending" } }
);

// In-app: one pending invite per user per studio
invitationSchema.index(
  { toUserId: 1, studioId: 1 },
  { unique: true, partialFilterExpression: { status: "pending", toUserId: { $type: "objectId" } } }
);

// Legacy token uniqueness — sparse so null/undefined tokens don't conflict
invitationSchema.index({ token: 1 }, { unique: true, sparse: true });

export default mongoose.model("Invitation", invitationSchema);
