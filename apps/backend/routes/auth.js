import express from "express";
const router = express.Router();

import {
  getMe,
  updateMe,
  googleLogin,
  requestPhoneVerification,
  verifyPhoneOtp,
  refreshAccessToken,
  requestLoginOtp,
  verifyLoginOtp,
  logoutUser,
} from "../controllers/auth/auth.controller.js";

import protect from "../middleware/auth.middleware.js";
import { rateLimit } from "../middleware/rateLimit.js";

// OTP issuance sends a WhatsApp / email message — throttle hard per IP.
const otpRequestLimit = rateLimit({ windowMs: 10 * 60_000, max: 5 });
// Credential/OTP verification + token exchange — throttle to blunt brute force.
const authAttemptLimit = rateLimit({ windowMs: 5 * 60_000, max: 25 });

// Current user (requires valid access token)
router.get("/me", protect, getMe);
router.patch("/me", protect, updateMe);

// Google OAuth flow
router.post("/google-login", authAttemptLimit, googleLogin);

// Phone verification (WhatsApp OTP) for new-user registration
router.post("/request-phone-verification", otpRequestLimit, requestPhoneVerification);
router.post("/verify-phone-otp", authAttemptLimit, verifyPhoneOtp);

// Email OTP login (for existing users — admin shares OTP manually)
router.post("/request-login-otp", otpRequestLimit, requestLoginOtp);
router.post("/verify-login-otp", authAttemptLimit, verifyLoginOtp);

// Token refresh
router.post("/refresh-token", authAttemptLimit, refreshAccessToken);

// Revoke just this session's refresh token
router.post("/logout", logoutUser);

export default router;
