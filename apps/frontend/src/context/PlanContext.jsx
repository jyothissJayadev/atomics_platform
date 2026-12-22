import { createContext, useContext, useState, useEffect, useCallback } from "react";
import { useDispatch, useSelector } from "react-redux";
import { setPlanData } from "../store/authSlice";
import { X, Zap, Crown, CheckCircle, AlertCircle, Sparkles, Check, Users, Shield, ArrowRight } from "lucide-react";
import api from "../Api/api";

const PlanContext = createContext();

export function usePlanModal() {
  return useContext(PlanContext);
}

// ─── Razorpay loader ──────────────────────────────────────────────────────────

function loadRazorpay() {
  return new Promise((resolve) => {
    if (window.Razorpay) { resolve(true); return; }
    const s = document.createElement("script");
    s.src = "https://checkout.razorpay.com/v1/checkout.js";
    s.onload  = () => resolve(true);
    s.onerror = () => resolve(false);
    document.body.appendChild(s);
  });
}

// ─── Plan definitions (mirrors backend planLimits.js) ────────────────────────

const PLANS = {
  free: {
    label: "Free Plan",
    price: "₹0",
    period: "forever",
    color: "#94a3b8", // Slate
    gradient: "from-zinc-500/10 to-transparent",
    features: [
      { text: "Individual workspace", type: "team" },
      { text: "Standard community support", type: "support" }
    ]
  },
  studio: {
    label: "Studio Professional",
    price: "₹2,999",
    period: "month",
    color: "#3b82f6", // Blue
    gradient: "from-blue-500/15 via-blue-500/5 to-transparent",
    features: [
      { text: "Up to 5 team members", type: "team" },
      { text: "Standard active support", type: "support" }
    ]
  },
  agency: {
    label: "Agency Enterprise",
    price: "₹4,999",
    period: "month",
    color: "#a855f7", // Violet
    gradient: "from-purple-500/25 via-purple-500/5 to-transparent",
    badge: "POPULAR & BEST VALUE",
    features: [
      { text: "Up to 15 team members", type: "team" },
      { text: "24/7 Priority support channel", type: "support" },
      { text: "Custom PDF Branding & styling", type: "extra" }
    ]
  }
};

// ─── Upgrade Modal ────────────────────────────────────────────────────────────

function UpgradeModal({ onClose, reason }) {
  const dispatch = useDispatch();
  const user     = useSelector((s) => s.auth.user);
  const studio   = useSelector((s) => s.auth.studio);
  const plan     = useSelector((s) => s.auth.plan);

  const currentTier = plan?.effectiveTier || plan?.tier || "free";
  
  const [studioName, setStudioName] = useState(studio?.name || "");
  const [loadingTier, setLoadingTier] = useState(null);
  const [successTier, setSuccessTier] = useState(null);
  const [success, setSuccess]       = useState(false);
  const [error, setError]           = useState(null);

  const needsStudioName = !studio;

  // Custom ordering: Free (left), Agency (center - highlighted), Studio (right)
  const planOrder = ["free", "agency", "studio"];

  async function handleUpgrade(tier) {
    if (needsStudioName && tier !== "free" && !studioName.trim()) {
      setError("Please enter a studio name to continue.");
      return;
    }
    setError(null);
    setLoadingTier(tier);

    try {
      const ok = await loadRazorpay();
      if (!ok) { setError("Could not load payment gateway. Please check your connection."); setLoadingTier(null); return; }

      const { data } = await api.post("/plan/checkout", { tier });

      const rzp = new window.Razorpay({
        key:         data.keyId,
        amount:      data.amount,
        currency:    data.currency,
        order_id:    data.orderId,
        name:        "Agentic Bot Studio",
        description: `${PLANS[tier].label} Plan`,
        prefill: {
          name:  user?.name  || "",
          email: user?.email || "",
        },
        theme: { color: PLANS[tier].color },
        handler: async (response) => {
          try {
            const verify = await api.post("/plan/verify", {
              razorpay_order_id:   response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature:  response.razorpay_signature,
              tier,
              studioName: studioName.trim() || "My Studio",
            });

            if (verify.data.success) {
              // Refresh full plan state from /auth/me
              const me = await api.get("/auth/me");
              dispatch(setPlanData({
                plan:   me.data.plan,
                studio: me.data.studio,
                usage:  me.data.usage,
                limits: me.data.limits,
              }));
              setSuccessTier(tier);
              setSuccess(true);
            }
          } catch (e) {
            setError(e?.response?.data?.error || "Payment verification failed. Contact support.");
          }
          setLoadingTier(null);
        },
        modal: {
          ondismiss: () => { setLoadingTier(null); },
        },
      });

      rzp.open();
    } catch (e) {
      setError(e?.response?.data?.error || "Something went wrong. Please try again.");
      setLoadingTier(null);
    }
  }

  if (success) {
    return (
      <Overlay onClose={onClose}>
        <div className="text-center py-6 text-zinc-800 max-w-md mx-auto">
          <div className="w-14 h-14 bg-emerald-50 border border-emerald-250 rounded-none flex items-center justify-center mx-auto mb-4 shadow-sm">
            <CheckCircle size={26} className="text-emerald-500 animate-pulse" />
          </div>
          <h3 className="text-xl font-light tracking-tight text-zinc-900 mb-1">You're on <span className="font-semibold text-indigo-600">{PLANS[successTier || "agency"].label}</span>!</h3>
          <p className="text-xs text-zinc-500 mb-6 leading-relaxed font-medium">
            Your Studio plan was updated. You can manage teammates from Team settings.
          </p>
          <button
            onClick={onClose}
            className="w-full py-3 bg-zinc-900 text-white text-[10px] font-bold uppercase tracking-widest hover:bg-indigo-600 transition-all rounded-none cursor-pointer"
          >
            Start using your studio →
          </button>
        </div>
      </Overlay>
    );
  }

  return (
    <Overlay onClose={onClose}>
      <div className="flex items-start justify-between mb-4 pb-3 border-b border-zinc-100">
        <div>
          <h3 className="text-lg font-light tracking-tight text-zinc-900">
            Workspace <span className="font-semibold text-indigo-600">Tiers & Plans</span>
          </h3>
          <p className="text-[9px] text-zinc-400 font-bold uppercase tracking-[0.15em] mt-0.5">
            Choose your estimate engine capacity
          </p>
          {reason && (
            <div className="mt-2 px-3 py-1.5 bg-amber-50 border border-amber-200 rounded-none flex items-center gap-2 text-amber-700 text-xs animate-pulse">
              <AlertCircle size={13} className="flex-shrink-0" />
              <span>{reason}</span>
            </div>
          )}
        </div>
        <button 
          onClick={onClose} 
          className="text-zinc-400 hover:text-zinc-900 p-1 hover:bg-zinc-50 rounded-none transition-colors cursor-pointer"
        >
          <X size={18} />
        </button>
      </div>

      {/* Studio name creation workspace (placed above card grid) */}
      {needsStudioName && (
        <div className="mb-4 border border-zinc-200 p-4 rounded-none max-w-xl bg-zinc-50/50">
          <label className="block text-[9px] font-bold uppercase tracking-[0.15em] text-zinc-400 mb-1">
            Create your Studio Workspace Name
          </label>
          <input
            value={studioName}
            onChange={(e) => setStudioName(e.target.value)}
            placeholder="e.g. Agentic Bot Design Studio"
            className="w-full bg-white border border-zinc-200 rounded-none px-3 py-2 text-xs text-zinc-900 placeholder-zinc-400 focus:outline-none focus:border-indigo-600 transition-all shadow-sm"
          />
          <p className="text-[9px] text-zinc-400 mt-1 leading-relaxed font-medium">
            Your studio name represents your workspace where team collaborators will work.
          </p>
        </div>
      )}

      {error && (
        <div className="mb-4 px-3 py-2 bg-rose-50 border border-rose-100 rounded-none flex items-center gap-2 text-rose-600 text-xs max-w-xl">
          <AlertCircle size={13} className="flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Plan cards - 3 columns on desktop, stacked on mobile */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-stretch mb-2">
        {planOrder.map((key) => {
          const p = PLANS[key];
          const isAgency = key === "agency";
          const isCurrentPlan = key === currentTier;
          const isFreeTier = key === "free";
          const isLoadingThis = loadingTier === key;
          const isAnyLoading = loadingTier !== null;

          // Check if button should be disabled
          const disableButton = isAnyLoading || isCurrentPlan || isFreeTier || (needsStudioName && key !== "free" && !studioName.trim());

          return (
            <div
              key={key}
              className={`relative p-5 md:p-6 border transition-all text-left flex flex-col justify-between group rounded-none ${
                isAgency
                  ? "bg-zinc-900 text-white border-zinc-900 shadow-lg md:scale-[1.01] z-10"
                  : "bg-white text-zinc-900 border-zinc-200"
              }`}
            >
              {/* Premium Badge for Agency */}
              {isAgency && (
                <span className="absolute -top-3 left-1/2 -translate-x-1/2 bg-indigo-600 text-white text-[8px] font-bold uppercase px-3 py-1 tracking-widest whitespace-nowrap rounded-none">
                  POPULAR
                </span>
              )}

              {/* Current Plan Indicator */}
              {isCurrentPlan && (
                <span className={`absolute top-3 right-3 text-[8px] font-bold uppercase px-1.5 py-0.5 rounded-none tracking-wider ${
                  isAgency ? "bg-zinc-800 text-zinc-300 border border-zinc-700" : "bg-zinc-100 text-zinc-500 border border-zinc-200"
                }`}>
                  Current Plan
                </span>
              )}

              {/* Card top */}
              <div>
                <div className="flex items-center gap-1.5 mb-2">
                  {key === "agency" ? (
                    <Crown size={16} className="text-indigo-400" />
                  ) : key === "studio" ? (
                    <Zap size={14} className="text-blue-500" />
                  ) : (
                    <Users size={14} className="text-zinc-500" />
                  )}
                  <span className={`text-[9px] font-bold uppercase tracking-[0.15em] ${isAgency ? "text-indigo-400" : "text-zinc-400"}`}>
                    {p.label}
                  </span>
                </div>

                <div className="mb-4">
                  <span className={`text-3xl font-light tracking-tight ${isAgency ? "text-white" : "text-zinc-900"}`}>{p.price}</span>
                  <span className={`text-[9px] font-bold uppercase tracking-[0.15em] ml-1 ${isAgency ? "text-zinc-400" : "text-zinc-400"}`}>/{p.period}</span>
                </div>

                <ul className={`mb-6 space-y-2 text-xs ${isAgency ? "text-zinc-300" : "text-zinc-600"}`}>
                  {p.features.map(({ text }) => (
                    <li key={text} className="flex items-center gap-2">
                      <Check size={12} /> {text}
                    </li>
                  ))}
                </ul>
              </div>

              {/* Card bottom: Button and optional value multipliers */}
              <div className="mt-auto w-full">
                <button
                  type="button"
                  onClick={() => !disableButton && handleUpgrade(key)}
                  disabled={disableButton}
                  className={`w-full py-3 text-[10px] font-bold uppercase tracking-widest rounded-none transition-all duration-200 flex items-center justify-center gap-2 ${
                    isCurrentPlan
                      ? isAgency
                        ? "bg-zinc-800 text-zinc-500 cursor-not-allowed border border-zinc-700 shadow-none"
                        : "bg-zinc-100 text-zinc-400 cursor-not-allowed border border-zinc-200 shadow-none"
                      : isFreeTier
                        ? "bg-zinc-100 text-zinc-400 cursor-not-allowed border border-zinc-200 shadow-none"
                        : isAgency
                          ? "bg-white text-zinc-900 hover:bg-indigo-600 hover:text-white hover:border-indigo-600 active:scale-[0.98] cursor-pointer"
                          : "border border-zinc-900 bg-transparent text-zinc-900 hover:bg-zinc-900 hover:text-white active:scale-[0.98] cursor-pointer"
                  } disabled:opacity-50`}
                >
                  {isLoadingThis ? (
                    <span className="flex items-center gap-2">
                      <svg className="animate-spin h-3 w-3 text-current" fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                      </svg>
                      Loading…
                    </span>
                  ) : isCurrentPlan ? (
                    "Current Plan"
                  ) : isFreeTier ? (
                    "Free Baseline"
                  ) : (
                    `Upgrade to ${p.label}`
                  )}
                </button>
              </div>

            </div>
          );
        })}
      </div>

      <p className="text-center text-[9px] text-zinc-400 mt-4 font-semibold uppercase tracking-[0.1em]">Powered by Razorpay · Secured payment gateway</p>
    </Overlay>
  );
}

function Overlay({ onClose, children }) {
  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-zinc-900/35 backdrop-blur-[2px] animate-in fade-in duration-200">
      <div className="bg-white border border-zinc-200 rounded-none shadow-[0_25px_60px_rgba(0,0,0,0.15)] w-full max-w-[1100px] p-5 md:p-6 relative max-h-[95vh] overflow-y-auto premium-scrollbar transition-all duration-350 animate-in zoom-in-95">
        {children}
      </div>
    </div>
  );
}

// ─── Provider ─────────────────────────────────────────────────────────────────

export function PlanProvider({ children }) {
  const [open, setOpen]     = useState(false);
  const [reason, setReason] = useState(null);

  const openUpgrade = useCallback((msg = null) => {
    setReason(msg);
    setOpen(true);
  }, []);

  // Listen for global plan:limit-reached events dispatched by the API interceptor
  useEffect(() => {
    function handler(e) { openUpgrade(e.detail?.error || "Limit reached — upgrade to continue."); }
    window.addEventListener("plan:limit-reached", handler);
    return () => window.removeEventListener("plan:limit-reached", handler);
  }, [openUpgrade]);

  return (
    <PlanContext.Provider value={{ openUpgrade }}>
      {children}
      {open && <UpgradeModal onClose={() => setOpen(false)} reason={reason} />}
    </PlanContext.Provider>
  );
}
