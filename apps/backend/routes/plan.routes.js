import express from "express";
import protect from "../middleware/auth.middleware.js";
import { getMyPlan, createCheckout, verifyPayment, handleWebhook, cancelPlan } from "../controllers/plan.controller.js";

const router = express.Router();

// Public — called by Razorpay servers, not the user browser
router.post("/webhook", handleWebhook);

router.get("/", protect, getMyPlan);
router.post("/checkout", protect, createCheckout);
router.post("/verify", protect, verifyPayment);
router.post("/cancel", protect, cancelPlan);

export default router;
