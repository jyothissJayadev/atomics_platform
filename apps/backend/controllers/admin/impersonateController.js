import jwt from "jsonwebtoken";
import User from "../../models/User.js";
import ImpersonationLog from "../../models/ImpersonationLog.model.js";

/**
 * Admin-only. Mints a short-lived USER access token for the target user so the
 * admin can act inside that user's account during initial business setup.
 *
 * The token is signed with the USER secret (JWT_ACCESS_SECRET) so the normal
 * `protect` middleware accepts it and all existing ownership checks just work.
 * It carries `act` (acting admin id) + `imp` (impersonation flag) for
 * traceability, and NO refresh token is issued — the session simply expires.
 */
export const impersonateUser = async (req, res, next) => {
  try {
    const { userId } = req.params;

    const user = await User.findById(userId).select("name email avatar");
    if (!user) return res.status(404).json({ error: "User not found" });

    const accessToken = jwt.sign(
      { id: user._id, act: req.admin._id, imp: true },
      process.env.JWT_ACCESS_SECRET,
      { expiresIn: "30m" },
    );

    await ImpersonationLog.create({
      adminId: req.admin._id,
      userId: user._id,
      adminEmail: req.admin.email,
      userEmail: user.email,
      startedAt: new Date(),
    });

    res.json({
      accessToken,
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
};
