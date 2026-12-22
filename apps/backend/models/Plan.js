import mongoose from "mongoose";

const planSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
    },
    studioId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Studio",
      default: null,
    },
    tier: {
      type: String,
      enum: ["free", "studio", "agency", "starter", "pro"],
      default: "free",
    },
    status: {
      type: String,
      enum: ["active", "expired", "cancelled"],
      default: "active",
    },

    // Billing window
    currentPeriodStart: { type: Date, default: null },
    currentPeriodEnd: { type: Date, default: null },

    // Razorpay refs
    razorpayOrderId: { type: String, default: null },
    razorpayPaymentId: { type: String, default: null },

    // Snapshot of limits at activation — allows future limit changes without breaking existing plans
    limits: {
      teamMembers: { type: Number, default: 0 },
    },

    // Admin override flag — admin can set any tier without payment
    adminOverride: { type: Boolean, default: false },
    adminNotes: { type: String, default: null },

    // Set by expiry cron to avoid duplicate reminder emails
    lastReminderAt: { type: Date, default: null },
  },
  { timestamps: true }
);

planSchema.index({ studioId: 1 });

export default mongoose.model("Plan", planSchema);
