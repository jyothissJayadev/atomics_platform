import { io } from "socket.io-client";

let socket = null;

function socketUrl() {
  const base = import.meta.env.VITE_API_BASE_URL || "http://localhost:5000/api";
  return base.replace(/\/api\/?$/, "");
}

export function getAdminSocket() {
  if (socket) return socket;

  const token = localStorage.getItem("adminAccessToken");
  if (!token) return null;

  socket = io(socketUrl(), {
    auth: { token, isAdmin: true },
    transports: ["websocket"],
    reconnectionAttempts: 5,
  });

  return socket;
}

export function disconnectAdminSocket() {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
}
