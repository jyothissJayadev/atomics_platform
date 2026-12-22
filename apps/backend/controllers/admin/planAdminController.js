import Plan from "../../models/Plan.js";
import Studio from "../../models/Studio.js";
import StudioMember from "../../models/StudioMember.js";
import User from "../../models/User.js";
import { PLAN_LIMITS } from "../../config/planLimits.js";

function makeSlug(name) {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .substring(0, 60);
}

// ─── LIST ALL PLANS ───────────────────────────────────────────────────────────

export async function listPlans(req, res, next) {
  try {
    const plans = await Plan.find()
      .populate("userId", "name email avatar phone createdAt")
      .populate("studioId", "name slug")
      .sort({ createdAt: -1 })
      .lean();

    // Attach expiry status
    const enriched = plans.map((p) => {
      const expired =
        p.tier !== "free" &&
        p.currentPeriodEnd &&
        new Date(p.currentPeriodEnd) < new Date();
      return { ...p, isExpired: expired, effectiveTier: expired ? "free" : p.tier };
    });

    res.json({ success: true, plans: enriched });
  } catch (err) {
    next(err);
  }
}

// ─── OVERRIDE PLAN FOR A USER ─────────────────────────────────────────────────

export async function overridePlan(req, res, next) {
  try {
    const { userId } = req.params;
    const { tier, extendDays = 30, adminNotes, studioName } = req.body;

    if (!["free", "studio", "agency"].includes(tier)) {
      return res.status(400).json({ error: "Invalid tier" });
    }

    const user = await User.findById(userId).select("name email");
    if (!user) return res.status(404).json({ error: "User not found" });

    // If upgrading to paid, ensure a Studio exists
    let studioId = null;
    if (tier !== "free") {
      const membership = await StudioMember.findOne({ userId });
      if (!membership) {
        const name = studioName?.trim() || `${user.name}'s Studio`;
        let slug = makeSlug(name);
        if (await Studio.findOne({ slug })) slug = `${slug}-${Math.random().toString(36).substring(2, 6)}`;

        const studio = await Studio.create({ name, slug, ownerId: userId });
        await StudioMember.create({ studioId: studio._id, userId, role: "admin", status: "active" });
        studioId = studio._id;
      } else {
        studioId = membership.studioId;
      }
    }

    const periodEnd = new Date();
    periodEnd.setDate(periodEnd.getDate() + extendDays);

    const plan = await Plan.findOneAndUpdate(
      { userId },
      {
        $set: {
          studioId,
          tier,
          status: "active",
          currentPeriodStart: new Date(),
          currentPeriodEnd: tier === "free" ? null : periodEnd,
          limits: PLAN_LIMITS[tier],
          adminOverride: true,
          adminNotes: adminNotes || null,
        },
      },
      { upsert: true, new: true }
    );

    res.json({ success: true, plan });
  } catch (err) {
    next(err);
  }
}

// ─── GET PLAN DETAIL FOR A USER ───────────────────────────────────────────────

export async function getPlanDetail(req, res, next) {
  try {
    const { userId } = req.params;

    const [plan, user] = await Promise.all([
      Plan.findOne({ userId }).populate("studioId", "name slug").lean(),
      User.findById(userId).select("name email avatar").lean(),
    ]);

    if (!user) return res.status(404).json({ error: "User not found" });

    res.json({
      success: true,
      user,
      plan: plan || { tier: "free", status: "active" },
    });
  } catch (err) {
    next(err);
  }
}
