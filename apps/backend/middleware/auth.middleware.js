import jwt from "jsonwebtoken";
/**
 * Verifies JWT access token and attaches req.user = { id, _id }
 */
function protect(req, res, next) {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith("Bearer ")) {
    return res.status(401).json({ error: "No token provided" });
  }

  try {
    const token = auth.split(" ")[1];
    const decoded = jwt.verify(token, process.env.JWT_ACCESS_SECRET);
    // Attach both id (string) and _id for compatibility.
    // act / impersonating are set only for admin-minted impersonation tokens.
    req.user = {
      id: decoded.id,
      _id: decoded.id,
      act: decoded.act || null,
      impersonating: !!decoded.imp,
    };
    next();
  } catch {
    res.status(401).json({ error: "Invalid or expired token" });
  }
}

export { protect, protect as verifyToken };
export default protect;
