import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Users as UsersIcon, Wifi } from "lucide-react";
import toast from "react-hot-toast";
import { getAdminUsersApi, impersonateUserApi } from "../../api/admin.api";

const CLIENT_URL = import.meta.env.VITE_CLIENT_URL || "http://localhost:3000";

// Mints a short-lived USER token for this account and hands it to the user app
// on its own origin (token travels in the URL hash). The user app consumes it
// and logs the admin in as that user. `from` lets the user app's Exit button
// bring the admin back here.
async function enterAsUser(user) {
  try {
    const data = await impersonateUserApi(user._id);
    const params = new URLSearchParams({
      token: data.accessToken,
      name: data.user?.name || "",
      email: data.user?.email || "",
      from: window.location.origin,
    });
    window.location.href = `${CLIENT_URL}/impersonate#${params.toString()}`;
  } catch {
    toast.error("Failed to enter user account");
  }
}

function formatDate(dateStr) {
  if (!dateStr) return "—";
  const d = new Date(dateStr);
  return d.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

function StatCard({ icon: Icon, label, value, accent }) {
  return (
    <div className="relative overflow-hidden rounded-2xl border border-white/[0.16] bg-white/[0.20] px-6 py-5">
      <div
        className="absolute -top-6 -right-6 w-24 h-24 rounded-full blur-2xl opacity-20"
        style={{ background: accent }}
      />
      <div className="flex items-center gap-3 mb-3">
        <div
          className="w-8 h-8 rounded-xl flex items-center justify-center"
          style={{ background: `${accent}18` }}
        >
          <Icon size={15} style={{ color: accent }} strokeWidth={1.5} />
        </div>
        <span className="text-[10px] tracking-[0.2em] uppercase text-white/95 font-medium">
          {label}
        </span>
      </div>
      <div className="text-3xl font-light text-white tracking-tight">{value}</div>
    </div>
  );
}

const ROW_VARIANTS = {
  hidden: { opacity: 0, y: 6 },
  visible: (i) => ({
    opacity: 1,
    y: 0,
    transition: { delay: i * 0.04, duration: 0.3, ease: "easeOut" },
  }),
};

export default function Users() {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    getAdminUsersApi()
      .then((data) => setUsers(data.users))
      .catch(() => setError("Failed to load users"))
      .finally(() => setLoading(false));
  }, []);

  const activeSessions = users.filter((u) => u.hasToken).length;

  return (
    <div className="space-y-8 w-full">

      {/* Header */}
      <div>
        <h1 className="text-2xl font-light tracking-[0.05em] text-white">Users</h1>
        <p className="text-[11px] tracking-[0.15em] uppercase text-white/95 mt-1">
          Registered accounts &amp; activity
        </p>
      </div>

      {/* Stat Cards */}
      {!loading && !error && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
          className="grid grid-cols-2 gap-4"
        >
          <StatCard icon={UsersIcon} label="Total Users" value={users.length} accent="#6366f1" />
          <StatCard icon={Wifi} label="Active Sessions" value={activeSessions} accent="#22c55e" />
        </motion.div>
      )}

      {/* Loading */}
      {loading && (
        <div className="flex items-center justify-center py-32">
          <div className="flex flex-col items-center gap-4">
            <div className="w-8 h-8 rounded-full border border-white/10 border-t-white/60 animate-spin" />
            <span className="text-[10px] tracking-[0.3em] uppercase text-white/95">Loading</span>
          </div>
        </div>
      )}

      {/* Error */}
      {error && (
        <div className="rounded-xl border border-red-500/20 bg-red-500/5 px-5 py-4 text-sm text-red-400">
          {error}
        </div>
      )}

      {/* Table */}
      {!loading && !error && (
        <div className="rounded-2xl border border-white/[0.16] bg-white/[0.16] overflow-hidden">

          {/* Table Header */}
          <div className="grid grid-cols-[2fr_1.2fr_1.6fr_110px_210px] px-6 py-3 border-b border-white/[0.14]">
            {["User", "Phone", "Last Active", "Session", "Action"].map((col) => (
              <span key={col} className="text-[10px] tracking-[0.18em] uppercase text-white/65 font-medium">
                {col}
              </span>
            ))}
          </div>

          {/* Rows */}
          <div className="divide-y divide-white/[0.04]">
            {users.length === 0 && (
              <div className="py-16 text-center text-white/65 text-sm tracking-wide">
                No users found.
              </div>
            )}

            <AnimatePresence>
              {users.map((user, i) => (
                <motion.div
                  key={user._id}
                  custom={i}
                  variants={ROW_VARIANTS}
                  initial="hidden"
                  animate="visible"
                  className="group grid grid-cols-[2fr_1.2fr_1.6fr_110px_210px] px-6 py-4 transition-colors duration-200 hover:bg-white/[0.24] items-center"
                >
                  {/* User */}
                  <div className="flex items-center gap-3 min-w-0">
                    {user.avatar ? (
                      <img
                        src={user.avatar}
                        alt={user.name}
                        className="w-8 h-8 rounded-full object-cover ring-1 ring-white/10 flex-shrink-0"
                      />
                    ) : (
                      <div className="w-8 h-8 rounded-full bg-white/[0.16] flex-shrink-0 flex items-center justify-center text-white/85 text-xs font-semibold ring-1 ring-white/[0.08]">
                        {user.name?.[0]?.toUpperCase() ?? "?"}
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-white/90 truncate group-hover:text-white transition-colors">
                        {user.name || "—"}
                      </div>
                      <div className="text-[11px] text-white/35 truncate">{user.email}</div>
                    </div>
                  </div>

                  {/* Phone */}
                  <div className="text-sm text-white/85">
                    {user.phone ? (
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-xs text-white/90">{user.phone}</span>
                        {user.phoneVerified && (
                          <span className="w-3.5 h-3.5 rounded-full bg-green-500/15 flex items-center justify-center">
                            <span className="text-green-400 text-[9px]">✓</span>
                          </span>
                        )}
                      </div>
                    ) : (
                      <span className="text-white/90">—</span>
                    )}
                  </div>

                  {/* Last Active */}
                  <div className="text-[11px] text-white/35 font-mono whitespace-nowrap">
                    {formatDate(user.updatedAt)}
                  </div>

                  {/* Session */}
                  <div>
                    {user.hasToken ? (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-green-500/10 border border-green-500/20 text-green-400 text-[10px] tracking-[0.1em] uppercase font-medium">
                        <span className="w-1.5 h-1.5 rounded-full bg-green-400 animate-pulse" />
                        Active
                      </span>
                    ) : (
                      <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-white/[0.12] border border-white/[0.16] text-white/95 text-[10px] tracking-[0.1em] uppercase font-medium">
                        Offline
                      </span>
                    )}
                  </div>

                  {/* Action */}
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => enterAsUser(user)}
                      className="px-3 py-1.5 rounded-lg bg-indigo-500/10 border border-indigo-500/25 text-indigo-300 text-[11px] font-medium tracking-wide hover:bg-indigo-500/20 hover:text-indigo-200 transition-colors"
                    >
                      Enter as
                    </button>
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>
          </div>

          {/* Footer */}
          {users.length > 0 && (
            <div className="px-6 py-3 border-t border-white/[0.26] flex items-center justify-between">
              <span className="text-[10px] text-white/90 tracking-[0.15em] uppercase">
                {users.length} total
              </span>
              <span className="text-[10px] text-white/90 tracking-[0.15em] uppercase">
                {activeSessions} active
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
