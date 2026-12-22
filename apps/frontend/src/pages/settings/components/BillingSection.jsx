import { ArrowUpCircle, Zap, Crown } from "lucide-react";
import { useSelector } from "react-redux";
import { usePlanModal } from "../../../context/PlanContext";
import { usePlan } from "../../../hooks/usePlan";

const TIER_META = {
  free:   { label: "Free",   color: "#6b7280", icon: null,  desc: "Free workspace" },
  studio: { label: "Studio", color: "#3b82f6", icon: Zap,   desc: "₹2,999 / month" },
  agency: { label: "Agency", color: "#8b5cf6", icon: Crown, desc: "₹4,999 / month" },
};

export default function BillingSection() {
  const { openUpgrade } = usePlanModal();
  const { plan, tier, isPaid } = usePlan();
  const studio = useSelector((s) => s.auth.studio);

  const canManagePlan = !studio || studio.isOwner;

  const meta = TIER_META[tier] || TIER_META.free;
  const Icon = meta.icon;

  function formatDate(d) {
    if (!d) return "—";
    return new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" });
  }

  return (
    <div className="max-w-lg animate-in fade-in duration-500">
      <div className="mb-8 pb-6 border-b border-zinc-100 flex items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-light tracking-tight text-zinc-900">
            Billing <span className="font-semibold text-indigo-600">& Plan</span>
          </h2>
          <p className="text-[10px] text-zinc-500 font-bold uppercase tracking-[0.15em] mt-1">
            Your workspace plan
          </p>
        </div>

        {/* Top-aligned CTA Buttons */}
        <div className="flex-shrink-0">
          {canManagePlan && (!isPaid || tier === "studio") && plan?.status !== "expired" && (
            <button
              onClick={() => openUpgrade()}
              className="flex items-center gap-2 bg-zinc-900 text-white px-4 py-2.5 text-[10px] font-bold uppercase tracking-widest hover:bg-indigo-600 transition-all active:scale-95 cursor-pointer rounded-none"
            >
              <ArrowUpCircle size={13} />
              {tier === "studio" ? "Upgrade to Agency" : "Upgrade Plan"}
            </button>
          )}

          {canManagePlan && plan?.status === "expired" && (
            <button
              onClick={() => openUpgrade("Your plan has expired. Renew to continue.")}
              className="flex items-center gap-2 bg-red-600 text-white px-4 py-2.5 text-[10px] font-bold uppercase tracking-widest hover:bg-red-700 transition-all active:scale-95 cursor-pointer rounded-none"
            >
              <ArrowUpCircle size={13} />
              Renew Plan
            </button>
          )}
        </div>
      </div>

      {/* Plan badge */}
      <div className="mb-6 flex items-center gap-3">
        <span
          className="text-[10px] font-bold uppercase tracking-widest px-2.5 py-1 flex items-center gap-1.5"
          style={{ background: `${meta.color}15`, color: meta.color }}
        >
          {Icon && <Icon size={11} />}
          {meta.label}
        </span>
        <span className="text-[12px] text-zinc-500">
          {isPaid ? `Current plan · ${meta.desc}` : "Free workspace"}
        </span>
      </div>

      {/* Studio */}
      {studio && (
        <div className="border border-zinc-100 mb-4">
          <BillingRow
            label="Studio"
            value={<span className="text-[13px] font-semibold text-zinc-900">{studio.name}</span>}
          />
          <BillingRow
            label="Your role"
            value={<span className="text-[13px] text-zinc-900 capitalize">{studio.role}</span>}
          />
        </div>
      )}

      {/* Plan table */}
      <div className="border border-zinc-100 divide-y divide-zinc-50 mb-6">
        <BillingRow
          label="Plan"
          value={<span className="text-[13px] font-semibold text-zinc-900">{meta.label}</span>}
        />
        <BillingRow
          label="Renews"
          value={<span className="text-[13px] text-zinc-900">{isPaid ? formatDate(plan?.currentPeriodEnd) : "—"}</span>}
        />
      </div>

    </div>
  );
}

function BillingRow({ label, value }) {
  return (
    <div className="flex items-center justify-between px-4 py-3.5 bg-white">
      <span className="text-[10px] font-bold uppercase tracking-[0.15em] text-zinc-550">{label}</span>
      {value}
    </div>
  );
}
