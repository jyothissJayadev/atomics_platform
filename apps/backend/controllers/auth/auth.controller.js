import jwt from "jsonwebtoken";
import User from "../../models/User.js";
import StudioMember from "../../models/StudioMember.js";
import DesignerPhoneVerification from "../../models/DesignerPhoneVerification.model.js";
import googleClient from "../../config/googleClient.js";
import {
  createAccessToken,
  createRefreshToken,
  addRefreshTokenToUser,
  rotateRefreshTokenAtomic,
  removeRefreshTokenFromUser,
} from "../../utils/token.js";
import { ensureFreePlan, getUsageSummary } from "../../services/plan.service.js";
import { otpStore } from "../../store/otpStore.js";
import { sendOtpVerification } from "../../services/whatsapp.service.js";
import { generateOtp } from "../../utils/otp.js";

// How long a WhatsApp OTP stays valid before the frontend should treat it as
// expired and let the user request a new one. Matches the otp_verification
// template's own code_expiration_minutes (10 min, per its live Graph API
// components — not the 5 min the create script's payload had requested).
const PHONE_VERIFY_OTP_EXPIRY_MS = 10 * 60 * 1000;
// Re-use a just-created pending request (same OTP) instead of re-sending the
// WhatsApp message on every accidental double-submit within this window.
const PHONE_VERIFY_RESEND_COOLDOWN_MS = 60 * 1000;
// Wrong-code attempts allowed before the request is locked and a new code
// must be requested.
const MAX_PHONE_VERIFY_OTP_ATTEMPTS = 5;

// ─── GET CURRENT USER ─────────────────────────────────────────────────────────

async function getMe(req, res, next) {
  try {
    const [user, studioMembership, planSummary] = await Promise.all([
      User.findById(req.user.id).select("-refreshTokens").lean(),
      StudioMember.findOne({ userId: req.user.id, status: "active" })
        .populate("studioId", "name slug logo ownerId")
        .lean(),
      getUsageSummary(req.user.id),
    ]);

    if (!user) return res.status(404).json({ error: "User not found" });

    const studio = studioMembership?.studioId
      ? {
          _id: studioMembership.studioId._id,
          name: studioMembership.studioId.name,
          slug: studioMembership.studioId.slug,
          logo: studioMembership.studioId.logo,
          isOwner: String(studioMembership.studioId.ownerId) === req.user.id,
          role: studioMembership.role,
        }
      : null;

    res.json({ user, studio, ...planSummary });
  } catch (err) {
    next(err);
  }
}

// ─── GOOGLE LOGIN ─────────────────────────────────────────────────────────────
// Flow:
//   New user  → returns NEW_USER + tempUser payload → frontend calls /send-otp
//   Returning → returns LOGIN_SUCCESS + tokens

async function googleLogin(req, res, next) {
  try {
    const { token } = req.body;
    if (!token) return res.status(400).json({ error: "Google token required" });

    const ticket = await googleClient.verifyIdToken({
      idToken: token,
      audience: process.env.GOOGLE_CLIENT_ID,
    });

    const { sub, email, name, picture, email_verified } = ticket.getPayload();
    if (!sub || !email || !email_verified) {
      return res.status(400).json({ error: "A verified Google email is required" });
    }

    let user = await User.findOne({ email });

    if (user) {
      if (user.googleId && user.googleId !== sub) {
        return res.status(403).json({ error: "Google account does not match this user" });
      }
      // Returning user — issue tokens immediately
      const accessToken = createAccessToken({ id: user._id });
      const refreshToken = createRefreshToken({ id: user._id });

      await addRefreshTokenToUser(user._id, refreshToken);

      return res.json({
        status: "LOGIN_SUCCESS",
        accessToken,
        refreshToken,
        user: {
          _id: user._id,
          name: user.name,
          email: user.email,
          avatar: user.avatar,
        },
      });
    }

    // New user — frontend needs to collect phone + verify OTP before creating account
    return res.json({
      status: "NEW_USER",
      tempUser: { sub, email, name, picture },
    });
  } catch (err) {
    next(err);
  }
}

// ─── REQUEST PHONE VERIFICATION (WhatsApp OTP) ────────────────────────────────
// Sends a 4-digit OTP via the otp_verification WhatsApp template; the user
// types it back into the app (see verifyPhoneOtp below) instead of tapping a
// quick-reply button.

async function requestPhoneVerification(req, res, next) {
  try {
    const { phone, googleCredential } = req.body;
    if (!phone) return res.status(400).json({ error: "Phone number required" });
    if (!googleCredential) {
      return res.status(400).json({ error: "Sign in with Google again to continue registration" });
    }

    let tempUser;
    try {
      const ticket = await googleClient.verifyIdToken({
        idToken: googleCredential,
        audience: process.env.GOOGLE_CLIENT_ID,
      });
      tempUser = ticket.getPayload();
    } catch {
      return res.status(400).json({ error: "Google sign-in expired or is invalid. Sign in again." });
    }
    if (!tempUser.sub || !tempUser.email || !tempUser.email_verified) {
      return res.status(400).json({ error: "A verified Google email is required" });
    }
    if (await User.exists({ email: tempUser.email })) {
      return res.status(409).json({ error: "Account already exists. Sign in with Google." });
    }

    const digits = String(phone).replace(/\D/g, "").slice(-10);
    if (digits.length !== 10) return res.status(400).json({ error: "Enter a valid phone number" });

    const recent = await DesignerPhoneVerification.findOne({
      phone: digits,
      "tempUser.sub": tempUser.sub,
      "tempUser.email": tempUser.email,
      googleIdentityVerified: true,
      status: "pending",
    }).sort({ createdAt: -1 });
    if (recent && Date.now() - recent.createdAt.getTime() < PHONE_VERIFY_RESEND_COOLDOWN_MS) {
      return res.json({ requestId: recent._id, expiresAt: recent.otpExpiresAt });
    }

    const otp = generateOtp(4);
    const otpExpiresAt = new Date(Date.now() + PHONE_VERIFY_OTP_EXPIRY_MS);
    const request = await DesignerPhoneVerification.create({
      phone: digits,
      googleIdentityVerified: true,
      tempUser: {
        sub: tempUser.sub,
        email: tempUser.email,
        name: tempUser.name,
        picture: tempUser.picture,
      },
      otp,
      otpExpiresAt,
    });

    sendOtpVerification(digits, { code: otp })
      .catch((err) => console.error("[requestPhoneVerification] sendOtpVerification error:", err.message));

    res.json({ requestId: request._id, expiresAt: otpExpiresAt });
  } catch (err) {
    next(err);
  }
}

// ─── VERIFY PHONE OTP ─────────────────────────────────────────────────────────
// The account is only created once the correct OTP is submitted — checking
// User.findOne first keeps this idempotent if the client retries.

async function verifyPhoneOtp(req, res, next) {
  try {
    const { requestId, code } = req.body;
    if (!requestId || !code) return res.status(400).json({ error: "requestId and code required" });

    const request = await DesignerPhoneVerification.findById(requestId);
    if (!request || !request.googleIdentityVerified || request.status !== "pending") {
      return res.status(400).json({ error: "Request not found or already used. Please request a new code." });
    }

    if (Date.now() > request.otpExpiresAt.getTime()) {
      return res.status(400).json({ error: "Code expired — request a new one" });
    }

    if (request.attempts >= MAX_PHONE_VERIFY_OTP_ATTEMPTS) {
      return res.status(400).json({ error: "Too many incorrect attempts — request a new code" });
    }

    const pendingRequest = {
      _id: request._id,
      status: "pending",
      attempts: { $lt: MAX_PHONE_VERIFY_OTP_ATTEMPTS },
      otpExpiresAt: { $gt: new Date() },
    };
    if (request.otp !== String(code).trim()) {
      const updated = await DesignerPhoneVerification.findOneAndUpdate(
        pendingRequest,
        { $inc: { attempts: 1 } },
        { new: true },
      );
      if (!updated) {
        return res.status(400).json({ error: "Code expired, already used, or out of attempts." });
      }
      const remaining = MAX_PHONE_VERIFY_OTP_ATTEMPTS - updated.attempts;
      return res.status(400).json({
        error: `Incorrect code (${remaining} attempt${remaining === 1 ? "" : "s"} left)`,
      });
    }

    const confirmed = await DesignerPhoneVerification.findOneAndUpdate(
      pendingRequest,
      { $set: { status: "confirmed", confirmedAt: new Date() } },
    );
    if (!confirmed) {
      return res.status(400).json({ error: "Code expired or already used. Request a new code." });
    }

    const { tempUser, phone } = request;
    let user = await User.findOne({ email: tempUser.email });

    if (!user) {
      user = await User.create({
        googleId: tempUser.sub,
        email: tempUser.email,
        name: tempUser.name,
        avatar: tempUser.picture,
        phone,
        phoneVerified: true,
      });

      // Seed free plan (fire-and-forget — don't block registration)
      ensureFreePlan(user._id).catch((err) =>
        console.error("Free plan creation failed for user", user._id, err),
      );
    }

    if (user.googleId !== tempUser.sub) {
      return res.status(409).json({ error: "Account already exists. Sign in with Google." });
    }

    const accessToken = createAccessToken({ id: user._id });
    const refreshToken = createRefreshToken({ id: user._id });
    await addRefreshTokenToUser(user._id, refreshToken);

    res.json({
      status: "confirmed",
      accessToken,
      refreshToken,
      user: {
        _id: user._id,
        name: user.name,
        email: user.email,
        avatar: user.avatar,
      },
    });
  } catch (err) {
    next(err);
  }
}

// ─── REQUEST LOGIN OTP ────────────────────────────────────────────────────────
// Generates a 6-digit OTP for an existing user's email and pushes it to the
// admin socket room so the admin can share it with the user manually.

async function requestLoginOtp(req, res, next) {
  try {
    const email = typeof req.body.email === "string" ? req.body.email.trim().toLowerCase() : "";
    if (!email) return res.status(400).json({ error: "Email is required" });

    const user = await User.findOne({ email: email.toLowerCase().trim() }).select("name email");
    if (!user) return res.status(404).json({ error: "No account found for that email" });

    // Rate limit: one request per 60 seconds
    const existing = otpStore.get(`login:${email}`);
    if (existing && Date.now() - existing.requestedAt < 60_000) {
      const wait = Math.ceil((60_000 - (Date.now() - existing.requestedAt)) / 1000);
      return res.status(429).json({ error: `Please wait ${wait}s before requesting another code` });
    }

    const otp = generateOtp();
    otpStore.set(`login:${email}`, {
      otp,
      expiresAt: Date.now() + 10 * 60 * 1000,
      attempts: 0,
      requestedAt: Date.now(),
    });

    // Push to admin in real-time via Socket.io
    const { getIO } = await import("../../socket.js");
    const io = getIO();
    if (io) {
      io.to("admin").emit("otp:new", {
        email: user.email,
        name: user.name,
        code: otp,
        expiresAt: Date.now() + 10 * 60 * 1000,
        requestedAt: Date.now(),
      });
    }

    res.json({ status: "OTP_SENT" });
  } catch (err) {
    next(err);
  }
}

// ─── VERIFY LOGIN OTP ─────────────────────────────────────────────────────────

async function verifyLoginOtp(req, res, next) {
  try {
    const email = typeof req.body.email === "string" ? req.body.email.trim().toLowerCase() : "";
    const { otp } = req.body;
    if (!email || typeof otp !== "string" || !otp.trim()) return res.status(400).json({ error: "Email and OTP are required" });

    const key = `login:${email}`;
    const stored = otpStore.get(key);

    if (!stored) return res.status(400).json({ error: "No active code — request a new one" });
    if (Date.now() > stored.expiresAt) {
      otpStore.delete(key);
      return res.status(400).json({ error: "Code expired — request a new one" });
    }
    if (stored.attempts >= 3) {
      otpStore.delete(key);
      return res.status(400).json({ error: "Too many attempts — request a new code" });
    }

    stored.attempts++;
    if (stored.otp !== otp.trim()) {
      return res.status(400).json({ error: `Invalid code (${3 - stored.attempts} attempt${3 - stored.attempts === 1 ? "" : "s"} left)` });
    }

    otpStore.delete(key);

    const user = await User.findOne({ email: email.toLowerCase().trim() });
    if (!user) return res.status(404).json({ error: "User not found" });

    const accessToken = createAccessToken({ id: user._id });
    const refreshToken = createRefreshToken({ id: user._id });
    await addRefreshTokenToUser(user._id, refreshToken);

    res.json({
      status: "LOGIN_SUCCESS",
      accessToken,
      refreshToken,
      user: { _id: user._id, name: user.name, email: user.email, avatar: user.avatar },
    });
  } catch (err) {
    next(err);
  }
}

// ─── REFRESH TOKEN ────────────────────────────────────────────────────────────

async function refreshAccessToken(req, res, next) {
  try {
    const { refreshToken } = req.body;
    if (!refreshToken)
      return res.status(400).json({ error: "Refresh token required" });

    let decoded;
    try {
      decoded = jwt.verify(refreshToken, process.env.JWT_REFRESH_SECRET);
    } catch {
      return res
        .status(403)
        .json({ error: "Refresh token expired or invalid" });
    }

    // Atomic check-and-swap on this ONE session's array entry — only that
    // slot is touched, so a refresh from one device/tab never invalidates
    // another device's session. (The frontend additionally serializes
    // same-browser refreshes across tabs so this call only ever runs once
    // per actual token rotation.)
    const newAccessToken = createAccessToken({ id: decoded.id });
    const newRefreshToken = createRefreshToken({ id: decoded.id });

    const user = await rotateRefreshTokenAtomic(decoded.id, refreshToken, newRefreshToken);

    if (!user) {
      return res.status(403).json({ error: "Refresh token revoked or already used" });
    }

    res.json({ accessToken: newAccessToken, refreshToken: newRefreshToken });
  } catch (err) {
    next(err);
  }
}

// ─── LOGOUT ───────────────────────────────────────────────────────────────────
// Revokes just the session tied to this refresh token — other devices stay
// logged in. Always reports success so the client's local logout never gets
// blocked by a server error.

async function logoutUser(req, res) {
  const { refreshToken } = req.body;
  if (refreshToken) {
    try {
      const decoded = jwt.verify(refreshToken, process.env.JWT_REFRESH_SECRET);
      await removeRefreshTokenFromUser(decoded.id, refreshToken);
    } catch {
      // Invalid/expired token — nothing to revoke, still fine.
    }
  }
  res.json({ status: "LOGGED_OUT" });
}

// ─── UPDATE CURRENT USER ──────────────────────────────────────────────────────

async function updateMe(req, res, next) {
  try {
    const allowed = ["name", "phone"];
    const updates = {};
    for (const key of allowed) {
      if (req.body[key] !== undefined) updates[key] = req.body[key];
    }

    if (updates.phone) {
      updates.phone = updates.phone.replace(/\D/g, "");
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ error: "No valid fields to update" });
    }

    const user = await User.findByIdAndUpdate(
      req.user.id,
      { $set: updates },
      { new: true, runValidators: true }
    ).select("-refreshTokens").lean();

    if (!user) return res.status(404).json({ error: "User not found" });

    res.json({ user });
  } catch (err) {
    next(err);
  }
}

export {
  getMe,
  updateMe,
  googleLogin,
  requestPhoneVerification,
  verifyPhoneOtp,
  refreshAccessToken,
  requestLoginOtp,
  verifyLoginOtp,
  logoutUser,
};
