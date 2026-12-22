import crypto from "crypto";
import Razorpay from "razorpay";
import Plan from "../models/Plan.js";
import Payment from "../models/Payment.js";
import Studio from "../models/Studio.js";
import StudioMember from "../models/StudioMember.js";
import User from "../models/User.js";
import { PLAN_LIMITS, PLAN_PRICING } from "../config/planLimits.js";
import { ensureFreePlan, getUsageSummary } from "../services/plan.service.js";
import { sendPaymentConfirmation } from "../services/email.service.js";

function getRazorpay() {
  return new Razorpay({
    key_id: process.env.RAZORPAY_KEY_ID,
    key_secret: process.env.RAZORPAY_KEY_SECRET,
  });
}

function makeSlug(name) {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .substring(0, 60);
}

// ─── GET MY PLAN + USAGE ──────────────────────────────────────────────────────

export async function getMyPlan(req, res, next) {
  try {
    const summary = await getUsageSummary(req.user.id);
    res.json({ success: true, ...summary });
  } catch (err) {
    next(err);
  }
}

// ─── CREATE RAZORPAY CHECKOUT ORDER ───────────────────────────────────────────

// Map legacy tier names so old cached frontends still work
const TIER_ALIASES = { starter: "studio", pro: "agency" };

export async function createCheckout(req, res, next) {
  try {
    const rawTier = req.body?.tier;
    const tier = TIER_ALIASES[rawTier] ?? rawTier;

    if (!["studio", "agency"].includes(tier)) {
      return res.status(400).json({
        error: `Invalid plan. Expected studio or agency, received: ${rawTier ?? "nothing"}`,
      });
    }

    if (!process.env.RAZORPAY_KEY_ID || !process.env.RAZORPAY_KEY_SECRET) {
      return res.status(503).json({
        error:
          "Payment gateway not configured. Set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in .env and restart the server.",
      });
    }

    const membership = await StudioMember.findOne({ userId: req.user.id, status: "active" }).lean();
    if (membership) {
      const studio = await Studio.findById(membership.studioId).select("ownerId").lean();
      if (String(studio?.ownerId) !== req.user.id) {
        return res.status(403).json({ error: "Only the Studio owner can purchase its plan" });
      }
    }

    const pricing = PLAN_PRICING[tier];
    const razorpay = getRazorpay();

    const order = await razorpay.orders.create({
      amount: pricing.amount,
      currency: pricing.currency,
      receipt: `pl_${String(req.user.id).slice(-8)}_${tier}_${Date.now().toString().slice(-8)}`,
      notes: { userId: String(req.user.id), tier },
    });

    await Payment.create({
      userId: req.user.id,
      tier,
      razorpayOrderId: order.id,
      amount: order.amount,
      currency: order.currency,
      status: "created",
    });

    res.json({
      success: true,
      orderId: order.id,
      amount: order.amount,
      currency: order.currency,
      keyId: process.env.RAZORPAY_KEY_ID,
      tier,
      label: pricing.label,
    });
  } catch (err) {
    console.error("Error creating Razorpay order:", err);
    next(err);
  }
}

// ─── SHARED: CREATE STUDIO + ACTIVATE PLAN ───────────────────────────────────

async function activatePlanForUser({
  userId,
  tier,
  orderId,
  paymentId,
  studioName,
}) {
  // Create Studio if the user doesn't have one yet
  let studio;
  const existingMembership = await StudioMember.findOne({
    userId,
    status: "active",
  });

  if (!existingMembership) {
    const name = studioName?.trim() || "My Studio";
    let slug = makeSlug(name);
    if (await Studio.findOne({ slug }))
      slug = `${slug}-${Math.random().toString(36).substring(2, 6)}`;

    studio = await Studio.create({ name, slug, ownerId: userId });
    await StudioMember.create({
      studioId: studio._id,
      userId,
      role: "admin",
      status: "active",
    });

  } else {
    studio = await Studio.findById(existingMembership.studioId);
  }

  const periodStart = new Date();
  const periodEnd = new Date();
  periodEnd.setDate(periodEnd.getDate() + 30);

  const plan = await Plan.findOneAndUpdate(
    { userId },
    {
      $set: {
        studioId: studio._id,
        tier,
        status: "active",
        currentPeriodStart: periodStart,
        currentPeriodEnd: periodEnd,
        razorpayOrderId: orderId,
        razorpayPaymentId: paymentId,
        limits: PLAN_LIMITS[tier],
        adminOverride: false,
      },
    },
    { upsert: true, new: true },
  );

  try {
    const user = await User.findById(userId).select("email name");
    if (user?.email) {
      await sendPaymentConfirmation({
        toEmail: user.email,
        name: user.name,
        tier,
        amount: PLAN_PRICING[tier]?.amount,
        periodEnd,
      });
    }
  } catch (emailErr) {
    console.error(
      "[plan] Payment confirmation email failed (non-fatal):",
      emailErr.message,
    );
  }

  return { studio, plan };
}

// ─── VERIFY PAYMENT + ACTIVATE PLAN + CREATE STUDIO ──────────────────────────

export async function verifyPayment(req, res, next) {
  try {
    const {
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature,
      studioName,
    } = req.body;

    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      return res.status(400).json({ error: "Missing payment details" });
    }
    const order = await Payment.findOne({ razorpayOrderId: razorpay_order_id, userId: req.user.id });
    if (!order) return res.status(404).json({ error: "Payment order not found" });
    const { tier } = order;
    if (!["studio", "agency"].includes(tier)) {
      return res.status(400).json({ error: "Invalid order plan" });
    }

    const expected = crypto
      .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
      .update(`${razorpay_order_id}|${razorpay_payment_id}`)
      .digest("hex");

    if (expected !== razorpay_signature) {
      return res
        .status(400)
        .json({ error: "Payment verification failed — invalid signature" });
    }

    if (order.status === "captured") {
      if (order.razorpayPaymentId !== razorpay_payment_id) {
        return res.status(409).json({ error: "Order is already paid" });
      }
      const [studio, plan] = await Promise.all([Studio.findById(order.studioId), Plan.findOne({ userId: order.userId })]);
      return res.json({ success: true, studio, plan });
    }

    const { studio, plan } = await activatePlanForUser({
      userId: order.userId,
      tier,
      orderId: razorpay_order_id,
      paymentId: razorpay_payment_id,
      studioName,
    });

    await Payment.updateOne({ _id: order._id }, {
      $set: { studioId: studio._id, razorpayPaymentId: razorpay_payment_id, status: "captured" },
    });

    res.json({ success: true, studio, plan });
  } catch (err) {
    next(err);
  }
}

// ─── CANCEL PLAN ─────────────────────────────────────────────────────────────

export async function cancelPlan(req, res, next) {
  try {
    const plan = await Plan.findOne({ userId: req.user.id });

    if (!plan || plan.tier === "free" || plan.status === "cancelled") {
      return res.status(400).json({ error: "No active paid plan to cancel." });
    }

    await Plan.findOneAndUpdate(
      { userId: req.user.id },
      {
        $set: {
          status: "cancelled",
          tier: "free",
          limits: PLAN_LIMITS.free,
          currentPeriodEnd: new Date(),
          adminOverride: false,
        },
      },
    );

    res.json({ success: true });
  } catch (err) {
    next(err);
  }
}

// ─── RAZORPAY WEBHOOK ─────────────────────────────────────────────────────────

export async function handleWebhook(req, res, next) {
  try {
    const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;
    if (!webhookSecret) {
      console.warn("[webhook] RAZORPAY_WEBHOOK_SECRET not set — skipping");
      return res.json({ success: true, skipped: true });
    }

    const signature = req.headers["x-razorpay-signature"];
    if (!signature) {
      return res
        .status(400)
        .json({ error: "Missing X-Razorpay-Signature header" });
    }

    // req.rawBody is captured by the verify callback in server.js
    const rawBody = req.rawBody;
    if (!rawBody) {
      return res
        .status(400)
        .json({ error: "Raw body unavailable — webhook misconfigured" });
    }

    const expected = crypto
      .createHmac("sha256", webhookSecret)
      .update(rawBody)
      .digest("hex");

    if (expected !== signature) {
      return res.status(400).json({ error: "Invalid webhook signature" });
    }

    const event = JSON.parse(rawBody.toString());

    if (event.event === "payment.captured") {
      const payment = event.payload?.payment?.entity;
      if (!payment) return res.json({ success: true });

      const orderId = payment.order_id;
      const paymentId = payment.id;
      const order = await Payment.findOne({ razorpayOrderId: orderId });
      if (!order || order.amount !== payment.amount || order.currency !== payment.currency) {
        return res.json({ success: true, skipped: true });
      }
      if (order.status === "captured") return res.json({ success: true, idempotent: true });

      const { userId, tier } = order;
      if (!userId || !["studio", "agency"].includes(tier)) {
        return res.json({ success: true, skipped: true });
      }
      const { studio } = await activatePlanForUser({ userId, tier, orderId, paymentId });
      await Payment.updateOne({ _id: order._id }, {
        $set: { studioId: studio._id, razorpayPaymentId: paymentId, status: "captured", method: payment.method },
      });

      console.log(`[webhook] Plan activated for user ${userId} → ${tier}`);
    } else if (event.event === "payment.failed") {
      const payment = event.payload?.payment?.entity;
      const userId = payment?.notes?.userId;
      const rawTier = payment?.notes?.tier;
      const tier = TIER_ALIASES[rawTier] ?? rawTier;
      const reason = payment?.error_description || "unknown";

      if (payment?.order_id) {
        await Payment.findOneAndUpdate(
          { razorpayOrderId: payment.order_id },
          {
            $set: {
              status: "failed",
              errorReason: reason,
              razorpayPaymentId: payment.id,
              method: payment.method,
            },
            $setOnInsert: {
              userId: userId || null,
              tier: ["studio", "agency"].includes(tier) ? tier : null,
              amount: payment.amount,
              currency: payment.currency,
            },
          },
          { upsert: true },
        ).catch((e) => console.error("[webhook] Payment log failed:", e.message));
      }

      console.warn(
        `[webhook] payment.failed for user ${userId || "unknown"}: ${reason}`,
      );
    }

    res.json({ success: true });
  } catch (err) {
    console.error("[webhook] Error:", err);
    // Always return 200 to Razorpay so it doesn't retry on our bug
    res.json({ success: false, error: err.message });
  }
}
