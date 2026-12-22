import mongoose from "mongoose";

// A pending designer registration, gated by a WhatsApp OTP (otp_verification
// template) that the user types back into the app. tempUser mirrors the shape
// returned by googleLogin's NEW_USER response — the account itself isn't
// created until this request is confirmed (see verifyPhoneOtp in
// auth.controller.js), so it has to be carried here in the meantime.
const designerPhoneVerificationSchema = new mongoose.Schema(
  {
    phone: { type: String, required: true },
    googleIdentityVerified: { type: Boolean, default: false },
    tempUser: {
      sub: String,
      email: String,
      name: String,
      picture: String,
    },
    status: { type: String, enum: ["pending", "confirmed", "denied"], default: "pending" },
    confirmedAt: { type: Date, default: null },
    otp: { type: String, required: true },
    otpExpiresAt: { type: Date, required: true },
    attempts: { type: Number, default: 0 },
  },
  { timestamps: true },
);

designerPhoneVerificationSchema.index({ phone: 1, createdAt: -1 });
// Housekeeping only — "expired" for polling purposes is computed from
// createdAt age in the controller, not this deletion.
designerPhoneVerificationSchema.index({ createdAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 });

export default mongoose.model("DesignerPhoneVerification", designerPhoneVerificationSchema);
