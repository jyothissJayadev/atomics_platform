import express from "express";
import {
  adminLogin,
  refreshAdminToken,
} from "../controllers/auth/adminAuth.controller.js";
import { verifyAdmin } from "../middleware/adminAuth.middleware.js";
import { rateLimit } from "../middleware/rateLimit.js";
import { otpStore } from "../store/otpStore.js";

// Admin credential endpoints. Login is strict (brute-force target); refresh
// is looser since a multi-tab admin session refreshes legitimately.
const adminLoginLimit = rateLimit({ windowMs: 10 * 60_000, max: 12 });
const adminRefreshLimit = rateLimit({ windowMs: 10 * 60_000, max: 40 });

import { getAdminUsers } from "../controllers/admin/usersController.js";
import { impersonateUser } from "../controllers/admin/impersonateController.js";
import { listPlans, overridePlan, getPlanDetail } from "../controllers/admin/planAdminController.js";
import { listPayments } from "../controllers/admin/paymentAdminController.js";
import {
  listErrors,
  getErrorDetail,
  updateError,
  updateErrorsBatch,
  getErrorStats,
} from "../controllers/admin/errorAdminController.js";
const router = express.Router();

// ─────────────────────────────────────────────────────────
// Auth
// ─────────────────────────────────────────────────────────
router.post("/login", adminLoginLimit, adminLogin);
router.post("/refresh", adminRefreshLimit, refreshAdminToken);

router.get("/me", verifyAdmin, (req, res) => res.json(req.admin));


// ─────────────────────────────────────────────────────────
// OTP Monitor
// ─────────────────────────────────────────────────────────
router.get("/pending-otps", verifyAdmin, (req, res) => {
  const now = Date.now();
  const pending = [];
  for (const [key, entry] of otpStore) {
    if (entry.expiresAt > now) {
      pending.push({ email: key.slice("login:".length), ...entry, code: entry.otp });
    }
  }
  res.json(pending.sort((a, b) => b.requestedAt - a.requestedAt));
});

// ─────────────────────────────────────────────────────────
// Users
// ─────────────────────────────────────────────────────────
router.get("/users", verifyAdmin, getAdminUsers);
router.post("/impersonate/:userId", verifyAdmin, impersonateUser);

// ─────────────────────────────────────────────────────────
// Plans
// ─────────────────────────────────────────────────────────
router.get("/plans", verifyAdmin, listPlans);
router.get("/plans/:userId", verifyAdmin, getPlanDetail);
router.patch("/plans/:userId", verifyAdmin, overridePlan);

// ─────────────────────────────────────────────────────────
// Payments
// ─────────────────────────────────────────────────────────
router.get("/payments", verifyAdmin, listPayments);

// ─────────────────────────────────────────────────────────
// ─────────────────────────────────────────────────────────


// ─────────────────────────────────────────────────────────
// Failure Center — backend/frontend error log
// ─────────────────────────────────────────────────────────
router.get("/errors/stats", verifyAdmin, getErrorStats);
router.get("/errors", verifyAdmin, listErrors);
router.patch("/errors/batch", verifyAdmin, updateErrorsBatch);
router.get("/errors/:id", verifyAdmin, getErrorDetail);
router.patch("/errors/:id", verifyAdmin, updateError);

export default router;
