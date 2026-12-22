import mongoose from "mongoose";
const userSchema = new mongoose.Schema(
  {
    name: { type: String, trim: true },
    email: { type: String, unique: true, lowercase: true, trim: true },
    googleId: { type: String, default: null },
    phone: {
      type: String,
      default: null,
      validate: {
        validator: (v) => v === null || /^[6-9]\d{9}$/.test(v),
        message: "Enter a valid mobile number starting with 6, 7, 8, or 9.",
      },
    },
    phoneVerified: { type: Boolean, default: false },
    avatar: { type: String, default: null },
    // One entry per active session (device/browser) rather than a single
    // slot — a new login (e.g. on a second device) used to silently
    // invalidate every other session by overwriting one shared token.
    refreshTokens: {
      type: [
        {
          _id: false,
          token: { type: String, required: true },
          createdAt: { type: Date, default: Date.now },
          expiresAt: { type: Date, required: true },
        },
      ],
      default: [],
    },
  },
  { timestamps: true },
);


export default mongoose.model("User", userSchema);
