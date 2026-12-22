import { Server } from "socket.io";
import jwt from "jsonwebtoken";
import { otpStore } from "./store/otpStore.js";

let io = null;

export function initSocket(httpServer) {
  const allowedOrigins = [
    ...(process.env.CORS_ORIGIN?.split(",") || []),
    ...(process.env.CORS_ADMIN_ORIGIN?.split(",") || []),
  ].map((o) => o.trim()).filter(Boolean);

  io = new Server(httpServer, {
    cors: {
      origin: allowedOrigins,
      credentials: true,
    },
  });

  // Authenticate every socket connection — supports both user and admin JWTs
  io.use((socket, next) => {
    const token = socket.handshake.auth?.token;
    const isAdmin = socket.handshake.auth?.isAdmin === true;
    if (!token) return next(new Error("No token"));
    try {
      if (isAdmin) {
        jwt.verify(token, process.env.ADMIN_ACCESS_SECRET);
        socket.isAdmin = true;
      } else {
        const decoded = jwt.verify(token, process.env.JWT_ACCESS_SECRET);
        socket.userId = decoded.id;
      }
      next();
    } catch {
      next(new Error("Invalid token"));
    }
  });

  io.on("connection", (socket) => {
    if (socket.isAdmin) {
      socket.join("admin");
      // Replay all unexpired OTPs so a refresh/reconnect restores the panel
      const now = Date.now();
      const pending = [];
      for (const [key, entry] of otpStore) {
        if (entry.expiresAt > now) {
          pending.push({ email: key.slice("login:".length), ...entry, code: entry.otp });
        }
      }
      if (pending.length > 0) {
        socket.emit("otp:pending", pending);
      }
    } else {
      socket.join(`user:${socket.userId}`);
    }
  });

  return io;
}

export function getIO() {
  return io;
}
