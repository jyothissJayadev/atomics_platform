import { useState, useEffect, useRef, useCallback } from "react";
import { getAdminSocket } from "../socket";

function Countdown({ expiresAt }) {
  const [secs, setSecs] = useState(Math.max(0, Math.floor((expiresAt - Date.now()) / 1000)));

  useEffect(() => {
    const id = setInterval(() => {
      const remaining = Math.max(0, Math.floor((expiresAt - Date.now()) / 1000));
      setSecs(remaining);
      if (remaining === 0) clearInterval(id);
    }, 1000);
    return () => clearInterval(id);
  }, [expiresAt]);

  const m = Math.floor(secs / 60);
  const s = secs % 60;
  const urgent = secs <= 60;
  return (
    <span className={`text-[10px] font-mono font-bold ${urgent ? "text-red-400" : "text-gray-500"}`}>
      {m}:{String(s).padStart(2, "0")}
    </span>
  );
}

export default function OtpMonitor() {
  const [otps, setOtps] = useState([]);
  const socketRef = useRef(null);

  const dismiss = useCallback((requestedAt) => {
    setOtps((prev) => prev.filter((o) => o.requestedAt !== requestedAt));
  }, []);

  const addOtp = useCallback((data) => {
    setOtps((prev) => {
      const filtered = prev.filter((o) => o.email !== data.email);
      return [...filtered, data];
    });
    // Auto-remove when expired
    const ttl = data.expiresAt - Date.now();
    if (ttl > 0) {
      setTimeout(() => {
        setOtps((prev) => prev.filter((o) => o.requestedAt !== data.requestedAt));
      }, ttl);
    }
  }, []);

  useEffect(() => {
    const socket = getAdminSocket();
    if (!socket) return;
    socketRef.current = socket;

    // New OTP pushed in real-time
    socket.on("otp:new", addOtp);

    // Replay all pending OTPs on connect / reconnect (survives refresh)
    socket.on("otp:pending", (list) => {
      const now = Date.now();
      list.filter((o) => o.expiresAt > now).forEach(addOtp);
    });

    return () => {
      socket.off("otp:new", addOtp);
      socket.off("otp:pending");
    };
  }, [addOtp]);

  if (otps.length === 0) return null;

  return (
    <div className="fixed bottom-6 right-6 z-50 flex flex-col gap-3 max-w-sm w-full">
      {otps.map((otp) => (
        <div
          key={otp.requestedAt}
          className="bg-[#0e0e0e] border border-white/10 shadow-2xl p-5 relative animate-in slide-in-from-right-4 duration-300"
        >
          {/* Dismiss */}
          <button
            onClick={() => dismiss(otp.requestedAt)}
            className="absolute top-3 right-3 text-gray-600 hover:text-white text-xs transition-colors"
          >
            ✕
          </button>

          {/* Header */}
          <div className="flex items-center gap-2 mb-4">
            <div className="w-1.5 h-1.5 rounded-full bg-green-400 animate-pulse" />
            <span className="text-[9px] font-bold tracking-[0.3em] uppercase text-gray-500">
              Login OTP Request
            </span>
          </div>

          {/* User info */}
          <p className="text-white text-sm font-semibold truncate mb-0.5">{otp.name}</p>
          <p className="text-gray-500 text-[11px] truncate">{otp.email}</p>
          {otp.phone && <p className="text-gray-600 text-[11px] truncate mb-4">+{otp.phone}</p>}
          {!otp.phone && <div className="mb-4" />}

          {/* OTP Code — large, easy to read */}
          <div className="bg-white/5 border border-white/10 py-3 px-4 mb-4 flex items-center justify-between">
            <span className="font-mono text-3xl font-black tracking-[0.4em] text-white select-all">
              {otp.code}
            </span>
            <button
              onClick={() => navigator.clipboard?.writeText(otp.code)}
              className="text-[9px] text-gray-600 hover:text-white uppercase tracking-widest transition-colors ml-2"
              title="Copy code"
            >
              Copy
            </button>
          </div>

          {/* Footer */}
          <div className="flex items-center justify-between">
            <span className="text-[10px] text-gray-600 uppercase tracking-widest">Expires in</span>
            <Countdown expiresAt={otp.expiresAt} />
          </div>
        </div>
      ))}
    </div>
  );
}
