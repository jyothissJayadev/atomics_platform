import { useState, useEffect, useCallback } from "react";
import { Copy, Check, RefreshCw } from "lucide-react";
import { getPendingOtpsApi } from "../../api/admin.api";
import { getAdminSocket } from "../../socket";

// ── Countdown timer ──────────────────────────────────────────────────────────
function Countdown({ expiresAt }) {
  const [secs, setSecs] = useState(Math.max(0, Math.floor((expiresAt - Date.now()) / 1000)));

  useEffect(() => {
    const id = setInterval(() => {
      const r = Math.max(0, Math.floor((expiresAt - Date.now()) / 1000));
      setSecs(r);
      if (r === 0) clearInterval(id);
    }, 1000);
    return () => clearInterval(id);
  }, [expiresAt]);

  const m = Math.floor(secs / 60);
  const s = secs % 60;
  const pct = Math.min(100, (secs / 600) * 100);
  const urgent = secs <= 60;

  return (
    <div className="flex items-center gap-3">
      <div className="flex-1 h-0.5 bg-white/5 relative overflow-hidden">
        <div
          className={`absolute left-0 top-0 h-full transition-all duration-1000 ${urgent ? "bg-red-500" : "bg-white/30"}`}
          style={{ width: `${pct}%` }}
        />
      </div>
      <span className={`font-mono text-xs font-bold tabular-nums ${urgent ? "text-red-400" : "text-white/80"}`}>
        {m}:{String(s).padStart(2, "0")}
      </span>
    </div>
  );
}

// ── Copy button ───────────────────────────────────────────────────────────────
function CopyBtn({ text }) {
  const [copied, setCopied] = useState(false);
  const handle = () => {
    navigator.clipboard?.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };
  return (
    <button
      onClick={handle}
      className="flex items-center gap-1.5 px-3 py-1.5 border border-white/10 hover:border-white/45 text-white/80 hover:text-white transition-all text-[10px] tracking-widest uppercase"
    >
      {copied ? <Check size={11} className="text-green-400" /> : <Copy size={11} />}
      {copied ? "Copied" : "Copy"}
    </button>
  );
}

// ── OTP Card ─────────────────────────────────────────────────────────────────
function OtpCard({ otp, isNew }) {
  const expired = Date.now() > otp.expiresAt;

  return (
    <div className={`border p-6 relative transition-all ${
      expired
        ? "border-white/5 opacity-40"
        : isNew
          ? "border-white/20 shadow-[0_0_30px_rgba(255,255,255,0.04)]"
          : "border-white/10"
    }`}>
      {isNew && !expired && (
        <span className="absolute top-4 right-4 text-[9px] font-bold tracking-[0.3em] uppercase text-green-400 flex items-center gap-1.5">
          <span className="w-1.5 h-1.5 rounded-full bg-green-400 animate-pulse inline-block" />
          New
        </span>
      )}

      {/* User info */}
      <div className="mb-5">
        <p className="text-white font-semibold text-sm">{otp.name || "New User"}</p>
        {otp.email && <p className="text-white/80 text-[11px] mt-0.5">{otp.email}</p>}
        {otp.phone && <p className="text-white/95 text-[11px]">+{otp.phone}</p>}
        <p className="text-white/90 text-[10px] mt-1 uppercase tracking-widest">
          {new Date(otp.requestedAt).toLocaleTimeString()}
        </p>
      </div>

      {/* Code */}
      <div className="flex items-center justify-between bg-white/[0.10] border border-white/5 px-5 py-4 mb-5">
        <span className={`font-mono text-4xl font-black tracking-[0.5em] select-all ${expired ? "text-white/90" : "text-white"}`}>
          {otp.code}
        </span>
        {!expired && <CopyBtn text={otp.code} />}
      </div>

      {/* Timer */}
      {!expired ? (
        <Countdown expiresAt={otp.expiresAt} />
      ) : (
        <p className="text-[10px] text-white/90 uppercase tracking-widest">Expired</p>
      )}
    </div>
  );
}

// ── Main Page ─────────────────────────────────────────────────────────────────
export default function OtpPage() {
  const [otps, setOtps]       = useState([]);
  const [newIds, setNewIds]   = useState(new Set());
  const [loading, setLoading] = useState(true);
  const [lastRefresh, setLastRefresh] = useState(Date.now());

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await getPendingOtpsApi();
      setOtps(data);
    } catch {}
    finally { setLoading(false); }
  }, []);

  // Fetch on mount
  useEffect(() => { load(); }, [load]);

  // Real-time socket updates
  useEffect(() => {
    const socket = getAdminSocket();
    if (!socket) return;

    const onNew = (data) => {
      setOtps((prev) => {
        const filtered = prev.filter((o) => o.email !== data.email);
        return [data, ...filtered];
      });
      setNewIds((prev) => new Set([...prev, data.requestedAt]));
      // Remove "new" badge after 10s
      setTimeout(() => {
        setNewIds((prev) => { const n = new Set(prev); n.delete(data.requestedAt); return n; });
      }, 10_000);
    };

    const onPending = (list) => {
      const now = Date.now();
      setOtps(list.filter((o) => o.expiresAt > now));
    };

    socket.on("otp:new", onNew);
    socket.on("otp:pending", onPending);
    return () => {
      socket.off("otp:new", onNew);
      socket.off("otp:pending", onPending);
    };
  }, []);

  // Auto-remove expired entries every 30s
  useEffect(() => {
    const id = setInterval(() => {
      const now = Date.now();
      setOtps((prev) => prev.filter((o) => o.expiresAt > now));
      setLastRefresh(Date.now());
    }, 30_000);
    return () => clearInterval(id);
  }, []);

  const active  = otps.filter((o) => Date.now() <= o.expiresAt);
  const expired = otps.filter((o) => Date.now() > o.expiresAt);

  return (
    <div className="min-h-full">

      {/* Header */}
      <div className="flex items-center justify-between mb-10">
        <div>
          <h1 className="text-2xl font-light tracking-[0.3em] uppercase text-white">OTP Monitor</h1>
          <p className="text-white/95 text-[10px] tracking-[0.2em] uppercase mt-1">
            Live login verification codes
          </p>
        </div>
        <button
          onClick={load}
          disabled={loading}
          className="flex items-center gap-2 px-4 py-2 border border-white/10 text-white/80 hover:text-white hover:border-white/45 transition-all text-[10px] tracking-widest uppercase"
        >
          <RefreshCw size={11} className={loading ? "animate-spin" : ""} />
          Refresh
        </button>
      </div>

      {/* Stats bar */}
      <div className="grid grid-cols-2 gap-4 mb-10">
        <div className="border border-white/10 p-5">
          <p className="text-[10px] text-white/95 uppercase tracking-[0.3em] mb-1">Active Codes</p>
          <p className="text-4xl font-light text-white">{active.length}</p>
        </div>
        <div className="border border-white/5 p-5">
          <p className="text-[10px] text-white/90 uppercase tracking-[0.3em] mb-1">Last Updated</p>
          <p className="text-sm font-mono text-white/95">{new Date(lastRefresh).toLocaleTimeString()}</p>
        </div>
      </div>

      {/* Active OTPs */}
      {loading ? (
        <div className="flex items-center justify-center py-24 text-white/90 text-[11px] tracking-widest uppercase">
          Loading...
        </div>
      ) : active.length === 0 ? (
        <div className="border border-white/5 p-16 text-center">
          <p className="text-white/90 text-[11px] tracking-[0.3em] uppercase">No active codes</p>
          <p className="text-white/85 text-[10px] mt-2">Codes appear here when users sign in with Google</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 mb-10">
          {active.map((otp) => (
            <OtpCard
              key={otp.requestedAt}
              otp={otp}
              isNew={newIds.has(otp.requestedAt)}
            />
          ))}
        </div>
      )}

      {/* Recently expired */}
      {expired.length > 0 && (
        <div>
          <p className="text-[10px] text-white/90 uppercase tracking-[0.3em] mb-4">Expired</p>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {expired.map((otp) => (
              <OtpCard key={otp.requestedAt} otp={otp} isNew={false} />
            ))}
          </div>
        </div>
      )}

    </div>
  );
}
