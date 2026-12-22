import { useState, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Search, X, ChevronLeft, ChevronRight, CreditCard,
  CheckCircle2, Clock, XCircle, RotateCcw, Zap, Crown,
} from "lucide-react";
import { getAdminPaymentsApi } from "../../api/admin.api";

const TIER_META = {
  studio: { label: "Studio", color: "#3b82f6", Icon: Zap },
  agency: { label: "Agency", color: "#8b5cf6", Icon: Crown },
};

const STATUS_META = {
  created:  { label: "Pending",  color: "#6b7280", Icon: Clock },
  captured: { label: "Paid",     color: "#22c55e", Icon: CheckCircle2 },
  failed:   { label: "Failed",   color: "#ef4444", Icon: XCircle },
  refunded: { label: "Refunded", color: "#f59e0b", Icon: RotateCcw },
};

function formatAmount(paise, currency = "INR") {
  const value = (paise || 0) / 100;
  if (currency === "INR") return `₹${value.toLocaleString("en-IN")}`;
  return `${value.toLocaleString()} ${currency}`;
}

function formatDate(d, withTime = false) {
  if (!d) return "—";
  return new Date(d).toLocaleString("en-IN", {
    day: "numeric", month: "short", year: "numeric",
    ...(withTime ? { hour: "2-digit", minute: "2-digit" } : {}),
  });
}

function StatusBadge({ status }) {
  const { label, color, Icon } = STATUS_META[status] || STATUS_META.created;
  return (
    <span
      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide w-fit"
      style={{ background: `${color}18`, color, border: `1px solid ${color}30` }}
    >
      <Icon size={9} /> {label}
    </span>
  );
}

function TierTag({ tier }) {
  const meta = TIER_META[tier];
  if (!meta) return <span className="text-[10px] text-white/90">{tier || "—"}</span>;
  const { label, color, Icon } = meta;
  return (
    <span className="inline-flex items-center gap-1 text-[11px] font-semibold" style={{ color }}>
      <Icon size={11} /> {label}
    </span>
  );
}

const ROW_VARIANTS = {
  hidden: { opacity: 0, y: 6 },
  visible: (i) => ({ opacity: 1, y: 0, transition: { delay: i * 0.03, duration: 0.25 } }),
};

function DetailRow({ label, value, mono }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-[10px] uppercase tracking-widest text-white/65 flex-shrink-0">{label}</span>
      <span className={`text-[12px] text-white/95 text-right truncate ${mono ? "font-mono text-[11px]" : ""}`}>
        {value}
      </span>
    </div>
  );
}

function DetailModal({ payment, onClose }) {
  const user = payment.userId || {};
  const studio = payment.studioId || null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4" onClick={onClose}>
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 16 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 8 }}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md bg-[#0f0f0f] border border-white/10 rounded-2xl p-6 shadow-2xl"
      >
        <div className="flex items-center justify-between mb-5">
          <div>
            <h3 className="text-sm font-semibold text-white">Payment Detail</h3>
            <p className="text-[11px] text-white/80 mt-0.5">{user.email || "Unknown user"}</p>
          </div>
          <button onClick={onClose} className="text-white/95 hover:text-white/95 transition-colors">
            <X size={16} />
          </button>
        </div>

        <div className="space-y-3">
          <DetailRow label="Status" value={<StatusBadge status={payment.status} />} />
          <DetailRow label="Amount" value={formatAmount(payment.amount, payment.currency)} />
          <DetailRow label="Plan" value={<TierTag tier={payment.tier} />} />
          <DetailRow label="Studio" value={studio?.name || "—"} />
          <DetailRow label="Method" value={payment.method || "—"} />
          <DetailRow label="Date" value={formatDate(payment.createdAt, true)} />
          <div className="h-px bg-white/[0.16] my-2" />
          <DetailRow label="Order ID" value={payment.razorpayOrderId} mono />
          <DetailRow label="Payment ID" value={payment.razorpayPaymentId || "—"} mono />
          {payment.status === "failed" && payment.errorReason && (
            <DetailRow label="Failure reason" value={payment.errorReason} />
          )}
        </div>
      </motion.div>
    </div>
  );
}

// prefillSearch/prefillNonce let the Plan Management tab deep-link into a
// specific user's history ("View Payments" row action) without coupling
// the two tabs' internal state together.
export default function PaymentHistory({ prefillSearch = "", prefillNonce = 0 }) {
  const [payments, setPayments]         = useState([]);
  const [pagination, setPagination]     = useState({ page: 1, pages: 1, total: 0, limit: 20 });
  const [page, setPage]                 = useState(1);
  const [loading, setLoading]           = useState(true);
  const [search, setSearch]             = useState(prefillSearch);
  const [debouncedSearch, setDebouncedSearch] = useState(prefillSearch);
  const [status, setStatus]             = useState("");
  const [tier, setTier]                 = useState("");
  const [dateFrom, setDateFrom]         = useState("");
  const [dateTo, setDateTo]             = useState("");
  const [detail, setDetail]             = useState(null);

  useEffect(() => {
    if (prefillNonce > 0) {
      setSearch(prefillSearch);
      setDebouncedSearch(prefillSearch);
      setPage(1);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefillNonce]);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [search]);

  const load = useCallback(() => {
    setLoading(true);
    getAdminPaymentsApi({ page, limit: 20, search: debouncedSearch, status, tier, dateFrom, dateTo })
      .then((d) => {
        setPayments(d.payments || []);
        setPagination(d.pagination || { page: 1, pages: 1, total: 0, limit: 20 });
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [page, debouncedSearch, status, tier, dateFrom, dateTo]);

  useEffect(() => { load(); }, [load]);

  return (
    <div className="rounded-2xl border border-white/[0.16] bg-white/[0.20] overflow-hidden">
      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 px-5 py-4 border-b border-white/[0.16]">
        <Search size={14} className="text-white/65 flex-shrink-0" />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by email, name or studio…"
          className="flex-1 min-w-[180px] bg-transparent text-sm text-white placeholder-white/25 focus:outline-none"
        />
        <select
          value={status}
          onChange={(e) => { setStatus(e.target.value); setPage(1); }}
          className="bg-white/[0.12] border border-white/10 rounded-lg px-3 py-1.5 text-[11px] text-white/95 focus:outline-none focus:border-white/20"
        >
          <option value="">All statuses</option>
          <option value="created">Pending</option>
          <option value="captured">Paid</option>
          <option value="failed">Failed</option>
          <option value="refunded">Refunded</option>
        </select>
        <select
          value={tier}
          onChange={(e) => { setTier(e.target.value); setPage(1); }}
          className="bg-white/[0.12] border border-white/10 rounded-lg px-3 py-1.5 text-[11px] text-white/95 focus:outline-none focus:border-white/20"
        >
          <option value="">All plans</option>
          <option value="studio">Studio</option>
          <option value="agency">Agency</option>
        </select>
        <input
          type="date"
          value={dateFrom}
          onChange={(e) => { setDateFrom(e.target.value); setPage(1); }}
          className="bg-white/[0.12] border border-white/10 rounded-lg px-3 py-1.5 text-[11px] text-white/95 focus:outline-none focus:border-white/20"
        />
        <span className="text-white/90 text-[11px]">to</span>
        <input
          type="date"
          value={dateTo}
          onChange={(e) => { setDateTo(e.target.value); setPage(1); }}
          className="bg-white/[0.12] border border-white/10 rounded-lg px-3 py-1.5 text-[11px] text-white/95 focus:outline-none focus:border-white/20"
        />
        <span className="text-[11px] text-white/65 ml-auto">{pagination.total} payments</span>
      </div>

      {/* Table header */}
      <div className="grid grid-cols-[1.4fr_0.8fr_0.8fr_0.8fr_1fr] gap-4 px-5 py-2.5 border-b border-white/[0.26]">
        {["User", "Plan", "Amount", "Status", "Date"].map((h) => (
          <span key={h} className="text-[9px] uppercase tracking-[0.2em] text-white/65 font-medium">{h}</span>
        ))}
      </div>

      {/* Rows */}
      {loading ? (
        <div className="py-16 text-center text-white/95 text-sm">Loading…</div>
      ) : payments.length === 0 ? (
        <div className="py-16 text-center">
          <CreditCard size={32} className="text-white/85 mx-auto mb-3" />
          <p className="text-white/95 text-sm">No payments found</p>
          <p className="text-white/90 text-xs mt-1">Try adjusting your filters</p>
        </div>
      ) : (
        <div>
          {payments.map((p, i) => {
            const user = p.userId || {};
            return (
              <motion.div
                key={p._id}
                custom={i}
                initial="hidden"
                animate="visible"
                variants={ROW_VARIANTS}
                onClick={() => setDetail(p)}
                className="grid grid-cols-[1.4fr_0.8fr_0.8fr_0.8fr_1fr] gap-4 px-5 py-4 border-b border-white/[0.26] hover:bg-white/[0.20] transition-colors items-center cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  {user.avatar ? (
                    <img src={user.avatar} alt="" className="w-7 h-7 rounded-full flex-shrink-0" referrerPolicy="no-referrer" />
                  ) : (
                    <div className="w-7 h-7 rounded-full bg-white/10 flex items-center justify-center text-[10px] font-bold text-white/85 flex-shrink-0">
                      {(user.name || user.email || "?")[0].toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="text-[12px] font-medium text-white truncate">{user.name || "Unknown"}</p>
                    <p className="text-[10px] text-white/35 truncate">{user.email || "—"}</p>
                  </div>
                </div>

                <TierTag tier={p.tier} />

                <p className="text-[12px] text-white/95 font-medium">{formatAmount(p.amount, p.currency)}</p>

                <StatusBadge status={p.status} />

                <p className="text-[11px] text-white/80">{formatDate(p.createdAt)}</p>
              </motion.div>
            );
          })}
        </div>
      )}

      {/* Pagination */}
      {!loading && payments.length > 0 && (
        <div className="flex items-center justify-between px-5 py-3">
          <span className="text-[11px] text-white/65">
            Page {pagination.page} of {pagination.pages}
          </span>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={pagination.page <= 1}
              className="p-1.5 rounded-lg border border-white/10 text-white/80 hover:text-white/80 hover:border-white/25 transition-colors disabled:opacity-30 disabled:pointer-events-none"
            >
              <ChevronLeft size={14} />
            </button>
            <button
              onClick={() => setPage((p) => Math.min(pagination.pages, p + 1))}
              disabled={pagination.page >= pagination.pages}
              className="p-1.5 rounded-lg border border-white/10 text-white/80 hover:text-white/80 hover:border-white/25 transition-colors disabled:opacity-30 disabled:pointer-events-none"
            >
              <ChevronRight size={14} />
            </button>
          </div>
        </div>
      )}

      <AnimatePresence>
        {detail && <DetailModal payment={detail} onClose={() => setDetail(null)} />}
      </AnimatePresence>
    </div>
  );
}
