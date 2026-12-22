import { randomUUID } from "node:crypto";
import jwt from "jsonwebtoken";
import Admin from "../../models/Admin.js";

/* ==========================
   TOKEN GENERATOR
========================== */
const generateAccessToken = (admin) => {
  return jwt.sign(
    { id: admin._id, role: admin.role },
    process.env.ADMIN_ACCESS_SECRET,
    { expiresIn: "15m" },
  );
};

const generateRefreshToken = (admin) => {
  return jwt.sign({ id: admin._id }, process.env.ADMIN_REFRESH_SECRET, {
    expiresIn: "7d",
    jwtid: randomUUID(),
  });
};

/* ==========================
   LOGIN
========================== */
export const adminLogin = async (req, res) => {
  try {
    const { email, password } = req.body;
    if (typeof email !== "string" || typeof password !== "string") {
      return res.status(400).json({ message: "Email and password required" });
    }
    const admin = await Admin.findOne({ email: email.trim().toLowerCase() });
    if (!admin) return res.status(401).json({ message: "Invalid credentials" });

    const isMatch = await admin.comparePassword(password);
    if (!isMatch)
      return res.status(401).json({ message: "Invalid credentials" });

    const accessToken = generateAccessToken(admin);
    const refreshToken = generateRefreshToken(admin);

    admin.refreshToken = refreshToken;
    await admin.save();

    res.json({
      accessToken,
      refreshToken,
    });
  } catch (err) {
    console.error("Admin login error:", err);
    res.status(500).json({ error: err.message });
  }
};

/* ==========================
   REFRESH TOKEN
========================== */
export const refreshAdminToken = async (req, res) => {
  const { refreshToken } = req.body;

  if (!refreshToken)
    return res.status(401).json({ message: "Refresh token required" });

  try {
    const decoded = jwt.verify(refreshToken, process.env.ADMIN_REFRESH_SECRET);

    const newRefreshToken = generateRefreshToken({ _id: decoded.id });

    const admin = await Admin.findOneAndUpdate(
      { _id: decoded.id, refreshToken },
      { $set: { refreshToken: newRefreshToken } },
      { new: true },
    );

    if (!admin) {
      return res.status(403).json({ message: "Invalid refresh token" });
    }

    res.json({ accessToken: generateAccessToken(admin), refreshToken: newRefreshToken });
  } catch (err) {
    res.status(403).json({ message: "Invalid or expired refresh token" });
  }
};
