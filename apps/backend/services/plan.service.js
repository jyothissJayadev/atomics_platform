import Plan from "../models/Plan.js";
import StudioMember from "../models/StudioMember.js";
import Studio from "../models/Studio.js";
import Invitation from "../models/Invitation.model.js";
import { PLAN_LIMITS } from "../config/planLimits.js";

// ─── Plan resolution ──────────────────────────────────────────────────────────

// Returns the plan that governs this user's limits.
// If user is in a studio → use the studio owner's plan.
export async function getGoverningPlan(userId) {
  const membership = await StudioMember.findOne({ userId, status: "active" }).lean();
  if (membership) {
    const studio = await Studio.findById(membership.studioId).select("ownerId").lean();
    if (studio?.ownerId) {
      const ownerPlan = await Plan.findOne({ userId: studio.ownerId });
      if (ownerPlan) return ownerPlan;
    }
  }
  return ensureFreePlan(userId);
}

// Auto-creates the free plan if missing (e.g. pre-plan users).
export async function ensureFreePlan(userId) {
  return Plan.findOneAndUpdate(
    { userId },
    { $setOnInsert: { userId, tier: "free", status: "active", limits: PLAN_LIMITS.free } },
    { upsert: true, new: true }
  );
}

export function getEffectiveTier(plan) {
  if (!plan || plan.tier === "free") return "free";
  if (!plan.currentPeriodEnd) return "free";
  if (new Date(plan.currentPeriodEnd) < new Date()) return "free"; // expired
  return plan.tier;
}

// ─── Team member limit ────────────────────────────────────────────────────────

// Counts active members + pending invites against the studio owner's plan limit.
export async function checkTeamMemberLimit(studioId, ownerId) {
  const plan = await getGoverningPlan(ownerId);
  const tier = getEffectiveTier(plan);
  const limits = PLAN_LIMITS[tier];
  const maxMembers = limits.teamMembers;

  if (maxMembers === 0) {
    return {
      allowed: false,
      reason: "Your free plan does not support team members. Upgrade to add collaborators.",
      limit: 0,
      used: 0,
      tier,
      upgradeRequired: true,
    };
  }

  const [activeCount, pendingCount] = await Promise.all([
    StudioMember.countDocuments({ studioId, status: "active" }),
    Invitation.countDocuments({ studioId, status: "pending", expiresAt: { $gt: new Date() } }),
  ]);

  const total = activeCount + pendingCount;

  if (total >= maxMembers) {
    return {
      allowed: false,
      reason: `Team member limit reached (${total}/${maxMembers}). Upgrade to add more collaborators.`,
      used: total,
      limit: maxMembers,
      tier,
      upgradeRequired: true,
    };
  }

  return { allowed: true, used: total, limit: maxMembers, tier };
}

// ─── Usage summary (for /api/auth/me and /api/plan) ──────────────────────────

export async function getUsageSummary(userId) {
  const plan = await getGoverningPlan(userId);
  const tier = getEffectiveTier(plan);
  const limits = PLAN_LIMITS[tier];

  const isExpired = plan.tier !== "free" && plan.currentPeriodEnd && new Date(plan.currentPeriodEnd) < new Date();

  return {
    plan: {
      _id: plan._id,
      tier: plan.tier,
      effectiveTier: tier,
      status: isExpired ? "expired" : plan.status,
      currentPeriodEnd: plan.currentPeriodEnd,
      adminOverride: plan.adminOverride,
    },
    limits,
    usage: {},
  };
}
