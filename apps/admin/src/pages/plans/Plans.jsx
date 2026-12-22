import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  CreditCard, Search, ChevronDown, CheckCircle,
  X, Users, Zap, Crown, AlertTriangle, Receipt,
} from "lucide-react";
import { getAdminPlansApi, overridePlanApi } from "../../api/admin.api";
import PaymentHistory from "./PaymentHistory";

const TIER_META = {
  free:   { label: "Free",   color: "#6b7280", Icon: null },
  studio: { label: "Studio", color: "#3b82f6", Icon: Zap },
  agency: { label: "Agency", color: "#8b5cf6", Icon: Crown },
};

const PLAN_LIMITS = {
  free:   { teamMembers: 0 },
  studio: { teamMembers: 5 },
  agency: { teamMembers: 15 },
};

function TierBadge({ tier, expired }) {
  const { label, color, Icon } = TIER_META[tier] || TIER_META.free;
  const displayColor = expired ? "#ef4444" : color;
  return (
    <span
      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide"
      style={{ background: `${displayColor}18`, color: displayColor, border: `1px solid ${displayColor}30` }}
    >
      {Icon && <Icon size={9} />}
      {expired ? "Expired" : label}
    </span>
  );
}

function StatCard({ icon: Icon, label, value, accent }) {
  return (
    <div className="relative overflow-hidden rounded-2xl border border-white/[0.16] bg-white/[0.20] px-6 py-5">
      <div className="absolute -top-6 -right-6 w-24 h-24 rounded-full blur-2xl opacity-20" style={{ background: accent }} />
      <div className="flex items-center gap-3 mb-3">
        <div className="w-8 h-8 rounded-xl flex items-center justify-center" style={{ background: `${accent}18` }}>
          <Icon size={15} style={{ color: accent }} strokeWidth={1.5} />
        </div>
        <span className="text-[10px] tracking-[0.2em] uppercase text-white/95 font-medium">{label}</span>
      </div>
      <div className="text-3xl font-light text-white tracking-tight">{value}</div>
    </div>
  );
}

function OverrideModal({ plan, onClose, onSaved }) {
  const user = plan.userId || {};
  const [tier, setTier]           = useState(plan.tier || "free");
  const [extendDays, setExtendDays] = useState(30);
  const [studioName, setStudioName] = useState(plan.studioId?.name || "");
  const [adminNotes, setAdminNotes] = useState(plan.adminNotes || "");
  const [saving, setSaving]       = useState(false);
  const [error, setError]         = useState(null);

  async function save() {
    setSaving(true);
    setError(null);
    try {
      await overridePlanApi(user._id, { tier, extendDays: Number(extendDays), studioName, adminNotes });
      onSaved();
      onClose();
    } catch (e) {
      setError(e?.response?.data?.error || "Failed to save plan.");
    } finally {
      setSaving(false);
    }
  }

  const limits = PLAN_LIMITS[tier];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 16 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 8 }}
        className="w-full max-w-md bg-[#0f0f0f] border border-white/10 rounded-2xl p-6 shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between mb-6">
          <div>
            <h3 className="text-sm font-semibold text-white">Override Plan</h3>
            <p className="text-[11px] text-white/80 mt-0.5">{user.email}</p>
          </div>
          <button onClick={onClose} className="text-white/95 hover:text-white/95 transition-colors">
            <X size={16} />
          </button>
        </div>

        {/* Tier selector */}
        <label className="block text-[10px] uppercase tracking-widest text-white/95 mb-2">Plan tier</label>
        <div className="grid grid-cols-3 gap-2 mb-4">
          {["free", "studio", "agency"].map((t) => {
            const { label, color, Icon } = TIER_META[t];
            return (
              <button
                key={t}
                onClick={() => setTier(t)}
                className={`flex flex-col items-center gap-1 py-3 rounded-xl border transition-all ${
                  tier === t
                    ? "border-white/20 bg-white/[0.16]"
                    : "border-white/[0.16] hover:border-white/10"
                }`}
              >
                {Icon && <Icon size={14} style={{ color }} />}
                <span className="text-[10px] font-bold tracking-wide" style={{ color: tier === t ? color : "#6b7280" }}>
                  {label}
                </span>
              </button>
            );
          })}
        </div>

        {/* Limits preview */}
        <div className="bg-white/[0.10] rounded-xl px-4 py-3 mb-4 grid grid-cols-2 gap-2">
          <LimitRow label="Members" value={limits.teamMembers || "—"} />
        </div>

        {/* Studio name */}
        {tier !== "free" && (
          <div className="mb-3">
            <label className="block text-[10px] uppercase tracking-widest text-white/95 mb-1.5">
              Studio name <span className="text-white/90">(if none exists)</span>
            </label>
            <input
              value={studioName}
              onChange={(e) => setStudioName(e.target.value)}
              placeholder="e.g. Example Studio"
              className="w-full bg-white/[0.12] border border-white/10 rounded-lg px-3 py-2 text-sm text-white placeholder-white/20 focus:outline-none focus:border-white/20"
            />
          </div>
        )}

        {/* Extend days */}
        {tier !== "free" && (
          <div className="mb-3">
            <label className="block text-[10px] uppercase tracking-widest text-white/95 mb-1.5">Validity (days)</label>
            <input
              type="number" min={1} max={365}
              value={extendDays}
              onChange={(e) => setExtendDays(e.target.value)}
              className="w-full bg-white/[0.12] border border-white/10 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-white/20"
            />
          </div>
        )}

        {/* Admin notes */}
        <div className="mb-5">
          <label className="block text-[10px] uppercase tracking-widest text-white/95 mb-1.5">Admin notes</label>
          <input
            value={adminNotes}
            onChange={(e) => setAdminNotes(e.target.value)}
            placeholder="Trial, refund, special case…"
            className="w-full bg-white/[0.12] border border-white/10 rounded-lg px-3 py-2 text-sm text-white placeholder-white/20 focus:outline-none focus:border-white/20"
          />
        </div>

        {error && (
          <div className="flex items-center gap-2 text-red-400 text-xs mb-3">
            <AlertTriangle size={13} /> {error}
          </div>
        )}

        <div className="flex gap-3">
          <button onClick={onClose} className="flex-1 py-2.5 rounded-xl border border-white/10 text-white/85 text-xs hover:border-white/35 transition-colors">
            Cancel
          </button>
          <button
            onClick={save}
            disabled={saving}
            className="flex-1 py-2.5 rounded-xl bg-white text-black text-xs font-bold hover:bg-white/90 transition-colors disabled:opacity-40"
          >
            {saving ? "Saving…" : "Apply"}
          </button>
        </div>
      </motion.div>
    </div>
  );
}

const TABS = [
  { key: "plans", label: "Plan Management" },
  { key: "payments", label: "Payment History" },
];

function TabToggle({ active, onChange }) {
  return (
    <div className="relative inline-flex p-1 rounded-full bg-white/[0.12] border border-white/[0.16]">
      {TABS.map((t) => (
        <button
          key={t.key}
          onClick={() => onChange(t.key)}
          className="relative px-5 py-2 text-[11px] font-bold uppercase tracking-wide rounded-full transition-colors"
          style={{ color: active === t.key ? "#000" : "rgba(255,255,255,0.5)" }}
        >
          {active === t.key && (
            <motion.div
              layoutId="planTabPill"
              className="absolute inset-0 bg-white rounded-full"
              transition={{ type: "spring", bounce: 0.2, duration: 0.5 }}
            />
          )}
          <span className="relative">{t.label}</span>
        </button>
      ))}
    </div>
  );
}

function LimitRow({ label, value }) {
  return (
    <div className="flex flex-col">
      <span className="text-[9px] text-white/65 uppercase tracking-widest">{label}</span>
      <span className="text-xs font-semibold text-white/95">{value}</span>
    </div>
  );
}

const ROW_VARIANTS = {
  hidden: { opacity: 0, y: 6 },
  visible: (i) => ({ opacity: 1, y: 0, transition: { delay: i * 0.03, duration: 0.25 } }),
};

export default function Plans() {
  const [plans, setPlans]       = useState([]);
  const [loading, setLoading]   = useState(true);
  const [search, setSearch]     = useState("");
  const [editing, setEditing]   = useState(null);
  const [activeTab, setActiveTab] = useState("plans");
  const [paymentsPrefill, setPaymentsPrefill] = useState("");
  const [paymentsNonce, setPaymentsNonce]     = useState(0);

  function viewPayments(user) {
    setPaymentsPrefill(user.email || user.name || "");
    setPaymentsNonce((n) => n + 1);
    setActiveTab("payments");
  }

  const load = () => {
    setLoading(true);
    getAdminPlansApi()
      .then((d) => setPlans(d.plans || []))
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, []);

  const filtered = plans.filter((p) => {
    const q = search.toLowerCase();
    return (
      p.userId?.email?.toLowerCase().includes(q) ||
      p.userId?.name?.toLowerCase().includes(q) ||
      p.studioId?.name?.toLowerCase().includes(q) ||
      p.tier?.includes(q)
    );
  });

  const stats = {
    total: plans.length,
    studio: plans.filter((p) => p.effectiveTier === "studio").length,
    agency: plans.filter((p) => p.effectiveTier === "agency").length,
    expired: plans.filter((p) => p.isExpired).length,
  };

  return (
    <div className="space-y-8 w-full">
      {/* Page header */}
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-2xl font-light text-white tracking-tight">Plans</h1>
          <p className="text-[11px] tracking-[0.2em] uppercase text-white/65 mt-1">
            Manage subscriptions and plan overrides
          </p>
        </div>
        <TabToggle active={activeTab} onChange={setActiveTab} />
      </div>

      {activeTab === "payments" ? (
        <PaymentHistory prefillSearch={paymentsPrefill} prefillNonce={paymentsNonce} />
      ) : (
      <>
      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard icon={Users}      label="Total"   value={stats.total}   accent="#6b7280" />
        <StatCard icon={Zap}        label="Studio"  value={stats.studio}  accent="#3b82f6" />
        <StatCard icon={Crown}      label="Agency"  value={stats.agency}  accent="#8b5cf6" />
        <StatCard icon={AlertTriangle} label="Expired" value={stats.expired} accent="#ef4444" />
      </div>

      {/* Search + table */}
      <div className="rounded-2xl border border-white/[0.16] bg-white/[0.20] overflow-hidden">
        {/* Toolbar */}
        <div className="flex items-center gap-3 px-5 py-4 border-b border-white/[0.16]">
          <Search size={14} className="text-white/65 flex-shrink-0" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by email, name or studio…"
            className="flex-1 bg-transparent text-sm text-white placeholder-white/25 focus:outline-none"
          />
          <span className="text-[11px] text-white/65">{filtered.length} users</span>
        </div>

        {/* Table header */}
        <div className="grid grid-cols-[1fr_1fr_1fr_1fr_190px] gap-4 px-5 py-2.5 border-b border-white/[0.26]">
          {["User", "Studio", "Plan", "Expires", ""].map((h) => (
            <span key={h} className="text-[9px] uppercase tracking-[0.2em] text-white/65 font-medium">{h}</span>
          ))}
        </div>

        {/* Rows */}
        {loading ? (
          <div className="py-16 text-center text-white/95 text-sm">Loading…</div>
        ) : filtered.length === 0 ? (
          <div className="py-16 text-center">
            <CreditCard size={32} className="text-white/85 mx-auto mb-3" />
            <p className="text-white/95 text-sm">No plans yet</p>
            <p className="text-white/90 text-xs mt-1">Plans are created when users register or upgrade</p>
          </div>
        ) : (
          <div>
            {filtered.map((p, i) => {
              const user = p.userId || {};
              const studio = p.studioId || null;
              return (
                <motion.div
                  key={p._id}
                  custom={i}
                  initial="hidden"
                  animate="visible"
                  variants={ROW_VARIANTS}
                  className="grid grid-cols-[1fr_1fr_1fr_1fr_190px] gap-4 px-5 py-4 border-b border-white/[0.26] hover:bg-white/[0.20] transition-colors items-center"
                >
                  {/* User */}
                  <div className="flex items-center gap-3 min-w-0">
                    {user.avatar ? (
                      <img src={user.avatar} alt="" className="w-7 h-7 rounded-full flex-shrink-0" referrerPolicy="no-referrer" />
                    ) : (
                      <div className="w-7 h-7 rounded-full bg-white/10 flex items-center justify-center text-[10px] font-bold text-white/85 flex-shrink-0">
                        {(user.name || user.email || "?")[0].toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="text-[12px] font-medium text-white truncate">{user.name || "—"}</p>
                      <p className="text-[10px] text-white/35 truncate">{user.email}</p>
                    </div>
                  </div>

                  {/* Studio */}
                  <div className="min-w-0">
                    {studio ? (
                      <p className="text-[11px] text-white/90 truncate">{studio.name}</p>
                    ) : (
                      <span className="text-[10px] text-white/90">No studio</span>
                    )}
                  </div>

                  {/* Plan */}
                  <div className="flex items-center gap-2">
                    <TierBadge tier={p.effectiveTier || p.tier} expired={p.isExpired} />
                    {p.adminOverride && (
                      <span className="text-[9px] text-amber-500/70 font-bold uppercase tracking-wide">Admin</span>
                    )}
                  </div>

                  {/* Expires */}
                  <div>
                    {p.tier !== "free" && p.currentPeriodEnd ? (
                      <p className="text-[11px] text-white/80">
                        {new Date(p.currentPeriodEnd).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}
                      </p>
                    ) : (
                      <span className="text-[10px] text-white/90">—</span>
                    )}
                  </div>

                  {/* Action */}
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setEditing(p)}
                      className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wide text-white/85 border border-white/10 rounded-lg hover:border-white/25 hover:text-white/80 transition-all"
                    >
                      Override
                    </button>
                    <button
                      onClick={() => viewPayments(user)}
                      title="View payment history"
                      className="p-1.5 text-white/80 border border-white/10 rounded-lg hover:border-white/25 hover:text-white/80 transition-all"
                    >
                      <Receipt size={13} />
                    </button>
                  </div>
                </motion.div>
              );
            })}
          </div>
        )}
      </div>

      {/* Override modal */}
      <AnimatePresence>
        {editing && (
          <OverrideModal
            plan={editing}
            onClose={() => setEditing(null)}
            onSaved={load}
          />
        )}
      </AnimatePresence>
      </>
      )}
    </div>
  );
}
