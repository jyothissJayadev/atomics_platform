import mongoose from "mongoose";

const paymentSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null, index: true },
    studioId: { type: mongoose.Schema.Types.ObjectId, ref: "Studio", default: null },
    tier: { type: String, enum: ["studio", "agency", null], default: null },

    razorpayOrderId: { type: String, required: true, unique: true, index: true },
    razorpayPaymentId: { type: String, default: null, index: true },

    amount: { type: Number, default: 0 }, // paise
    currency: { type: String, default: "INR" },

    status: {
      type: String,
      enum: ["created", "captured", "failed", "refunded"],
      default: "created",
      index: true,
    },
    method: { type: String, default: null }, // card | upi | netbanking | wallet | ...
    errorReason: { type: String, default: null },
  },
  { timestamps: true },
);

paymentSchema.index({ createdAt: -1 });

export default mongoose.model("Payment", paymentSchema);
