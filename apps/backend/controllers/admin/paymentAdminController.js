import Payment from "../../models/Payment.js";
import User from "../../models/User.js";
import Studio from "../../models/Studio.js";

// ─── LIST PAYMENTS (paginated, filterable) ────────────────────────────────────

export async function listPayments(req, res, next) {
  try {
    const {
      page = 1,
      limit = 20,
      search = "",
      status,
      tier,
      dateFrom,
      dateTo,
    } = req.query;

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 20));

    const match = {};
    if (status) match.status = status;
    if (tier) match.tier = tier;
    if (dateFrom || dateTo) {
      match.createdAt = {};
      if (dateFrom) match.createdAt.$gte = new Date(dateFrom);
      if (dateTo) {
        const end = new Date(dateTo);
        end.setHours(23, 59, 59, 999);
        match.createdAt.$lte = end;
      }
    }

    const q = search.trim();
    if (q) {
      const [users, studios] = await Promise.all([
        User.find({
          $or: [{ name: { $regex: q, $options: "i" } }, { email: { $regex: q, $options: "i" } }],
        }).select("_id"),
        Studio.find({ name: { $regex: q, $options: "i" } }).select("_id"),
      ]);
      const userIds = users.map((u) => u._id);
      const studioIds = studios.map((s) => s._id);

      const or = [];
      if (userIds.length) or.push({ userId: { $in: userIds } });
      if (studioIds.length) or.push({ studioId: { $in: studioIds } });
      match.$or = or.length ? or : [{ _id: null }]; // no matches -> force empty result
    }

    const [payments, total] = await Promise.all([
      Payment.find(match)
        .populate("userId", "name email avatar")
        .populate("studioId", "name")
        .sort({ createdAt: -1 })
        .skip((pageNum - 1) * limitNum)
        .limit(limitNum)
        .lean(),
      Payment.countDocuments(match),
    ]);

    res.json({
      success: true,
      payments,
      pagination: {
        page: pageNum,
        limit: limitNum,
        total,
        pages: Math.max(1, Math.ceil(total / limitNum)),
      },
    });
  } catch (err) {
    next(err);
  }
}
