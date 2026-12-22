import User from "../../models/User.js";

async function getAdminUsers(req, res, next) {
  try {
    const users = await User.aggregate([
      {
        $project: {
          name: 1,
          email: 1,
          avatar: 1,
          phone: 1,
          phoneVerified: 1,
          createdAt: 1,
          updatedAt: 1,
          hasToken: { $gt: [{ $size: { $ifNull: ["$refreshTokens", []] } }, 0] },
        },
      },
      { $sort: { createdAt: -1 } },
    ]);

    res.json({ users });
  } catch (err) {
    next(err);
  }
}

export { getAdminUsers };
