import React, { useCallback, useEffect, useState, useRef } from "react";
import { Link } from "react-router-dom";
import {
  AlertTriangle, ArrowLeft, RefreshCw, Filter, CheckCircle2, Clock,
  XCircle, AlertCircle, Search, X, Server, Globe, Cpu, MonitorSmartphone,
  ArrowUpDown, ArrowUp, ArrowDown, CheckSquare, Square, Minus,
} from "lucide-react";
import toast from "react-hot-toast";
import { getErrorStats, listErrors, getErrorDetail, updateError, updateErrorsBatch } from "../../api/errorsApi";

const SERVICE_META = {
  backend:  { label: "Node backend", Icon: Server },
  frontend: { label: "Client app",   Icon: Globe },
  admin:    { label: "Admin panel",  Icon: MonitorSmartphone },
};

const SEVERITY_STYLES = {
  critical: "bg-red-500/20 text-red-400 border-red-500/30",
  error:    "bg-amber-500/20 text-amber-300 border-amber-500/30",
  warning:  "bg-blue-500/20 text-blue-400 border-blue-500/30",
};

const STATUS_STYLES = {
  unresolved:    "text-red-400",
  investigating: "text-amber-400",
  resolved:      "text-green-400",
  ignored:       "text-white/40",
};

const SINCE_OPTIONS = [
  { value: "24h", label: "24h" },
  { value: "7d", label: "7 days" },
  { value: "30d", label: "30 days" },
];

function fmt(ts) {
  if (!ts) return "—";
  return new Date(ts).toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata", month: "short", day: "numeric",
    hour: "2-digit", minute: "2-digit",
  });
}

// Keep the sidebar "App" badge in sync — it listens for this event and
// mirrors the count into localStorage (see components/Sidebar.jsx).
function publishBadgeCount(count) {
  localStorage.setItem("admin_failure_count", String(count));
  window.dispatchEvent(new CustomEvent("failure:updated", { detail: { count } }));
}

export default function FailurePage() {
  const [since, setSince] = useState("7d");
  const [service, setService] = useState("");
  const [severity, setSeverity] = useState("");
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");

  const [sortBy, setSortBy] = useState("lastSeen");
  const [sortOrder, setSortOrder] = useState("desc"); // Latest first by default

  const [stats, setStats] = useState(null);
  const [list, setList] = useState({ items: [], total: 0, pages: 0, retentionDays: 30 });
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState(null);

  // Batch selection
  const [selectedIds, setSelectedIds] = useState([]);
  const [batchUpdating, setBatchUpdating] = useState(false);
  const selectAllRef = useRef(null);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search.trim()), 350);
    return () => clearTimeout(t);
  }, [search]);

  const load = useCallback(async () => {
    setLoading(true);
    const [s, l] = await Promise.all([
      getErrorStats(since),
      listErrors({
        since,
        ...(service && { service }),
        ...(severity && { severity }),
        ...(status && { status }),
        ...(debouncedSearch && { q: debouncedSearch }),
        sortBy,
        sortOrder,
        limit: 100,
      }),
    ]);
    setStats(s);
    setList(l);
    setLoading(false);
    if (!s.error) {
      const open = (s.byStatus?.unresolved || 0) + (s.byStatus?.investigating || 0);
      publishBadgeCount(open);
    }
  }, [since, service, severity, status, debouncedSearch, sortBy, sortOrder]);

  useEffect(() => { load(); }, [load]);

  // Clean up selectedIds that are no longer in the fetched list
  useEffect(() => {
    if (list.items) {
      const validIds = new Set(list.items.map((i) => i._id));
      setSelectedIds((prev) => prev.filter((id) => validIds.has(id)));
    }
  }, [list.items]);

  const handleSort = (field) => {
    if (sortBy === field) {
      setSortOrder((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(field);
      setSortOrder("desc"); // Default to latest / descending
    }
  };

  const renderSortIndicator = (field) => {
    if (sortBy !== field) {
      return <ArrowUpDown size={11} className="text-white/20 group-hover:text-white/40 ml-1 transition-colors" />;
    }
    return sortOrder === "asc" ? (
      <ArrowUp size={12} className="text-amber-400 ml-1" />
    ) : (
      <ArrowDown size={12} className="text-amber-400 ml-1" />
    );
  };

  const visibleIds = list.items.map((i) => i._id);
  const allSelected = visibleIds.length > 0 && visibleIds.every((id) => selectedIds.includes(id));
  const someSelected = selectedIds.length > 0 && !allSelected;

  useEffect(() => {
    if (selectAllRef.current) {
      selectAllRef.current.indeterminate = someSelected;
    }
  }, [someSelected]);

  const toggleSelectAll = () => {
    if (allSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(visibleIds);
    }
  };

  const toggleSelectItem = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleBatchStatusChange = async (targetStatus) => {
    if (selectedIds.length === 0 || batchUpdating) return;
    setBatchUpdating(true);
    const count = selectedIds.length;
    const res = await updateErrorsBatch(selectedIds, { status: targetStatus });
    setBatchUpdating(false);

    if (res.error) {
      toast.error(res.error || "Failed to update issues");
    } else {
      toast.success(`Updated ${res.data?.modifiedCount ?? count} issues to "${targetStatus}"`);
      setSelectedIds([]);
      load();
    }
  };

  const bySeverity = stats?.bySeverity || {};
  const byStatus = stats?.byStatus || {};

  return (
    <div className="space-y-6 max-w-6xl">
      <div>
        <Link
          to="/"
          className="inline-flex items-center gap-2 text-xs text-white/60 hover:text-white mb-4 transition-colors"
        >
          <ArrowLeft size={14} />
          Back to App Hub
        </Link>

        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-white/10 pb-6">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center">
              <AlertTriangle className="w-5 h-5 text-amber-400" />
            </div>
            <div>
              <h1 className="text-2xl font-light text-white tracking-tight">Failure Center</h1>
              <p className="text-xs text-white/60 mt-0.5">
                Live backend and client-app errors. Auto-purged after {list.retentionDays} days.
              </p>
            </div>
          </div>
          <button
            onClick={load}
            className="inline-flex items-center gap-2 text-xs px-3 py-1.5 rounded-lg border border-white/10 text-white/70 hover:text-white hover:bg-white/10 transition-colors self-start"
          >
            <RefreshCw size={13} className={loading ? "animate-spin" : ""} />
            Refresh
          </button>
        </div>
      </div>

      {stats?.error && (
        <div className="p-3 rounded-lg border border-red-500/20 bg-red-500/5 text-xs text-red-300">
          {stats.error}
        </div>
      )}

      {/* Metrics */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <MetricCard label="Error groups" value={stats?.groups ?? "—"} hint={`${stats?.occurrences ?? 0} total occurrences`} Icon={AlertCircle} />
        <MetricCard label="Critical" value={bySeverity.critical ?? 0} hint="Process / auth / payment" tone="red" Icon={XCircle} />
        <MetricCard label="Investigating" value={byStatus.investigating ?? 0} hint="Under triage" tone="amber" Icon={Clock} />
        <MetricCard label="Resolved" value={byStatus.resolved ?? 0} hint="Marked fixed" tone="green" Icon={CheckCircle2} />
      </div>

      {/* Controls */}
      <div className="flex flex-col gap-3 bg-[#111113] p-4 rounded-xl border border-white/10">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-white/40" />
            <input
              type="text"
              placeholder="Search message, error type, or path…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-4 py-1.5 text-xs bg-white/5 border border-white/10 rounded-lg text-white placeholder-white/40 focus:outline-none focus:border-white/30"
            />
          </div>
          <div className="flex items-center gap-1">
            {SINCE_OPTIONS.map((o) => (
              <button
                key={o.value}
                onClick={() => setSince(o.value)}
                className={`text-[11px] px-3 py-1.5 rounded-lg transition-colors ${
                  since === o.value ? "bg-white/20 text-white font-medium" : "text-white/60 hover:text-white hover:bg-white/10"
                }`}
              >
                {o.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <Filter className="w-3.5 h-3.5 text-white/40" />
            <Select value={service} onChange={setService} placeholder="All services"
              options={[["backend", "Node backend"], ["frontend", "Client app"], ["admin", "Admin panel"]]} />
            <Select value={severity} onChange={setSeverity} placeholder="Any severity"
              options={[["critical", "Critical"], ["error", "Error"], ["warning", "Warning"]]} />
            <Select value={status} onChange={setStatus} placeholder="Any status"
              options={[["unresolved", "Unresolved"], ["investigating", "Investigating"], ["resolved", "Resolved"], ["ignored", "Ignored"]]} />
            {(service || severity || status) && (
              <button
                onClick={() => { setService(""); setSeverity(""); setStatus(""); }}
                className="text-[11px] px-2 py-1 rounded-lg text-white/50 hover:text-white hover:bg-white/10"
              >
                Clear
              </button>
            )}
          </div>

          <div className="text-[11px] text-white/40 flex items-center gap-1">
            <span>Sort:</span>
            <span className="text-amber-400 font-medium">
              {sortBy === "lastSeen" ? (sortOrder === "desc" ? "Latest seen first" : "Oldest seen first") : `${sortBy} (${sortOrder})`}
            </span>
          </div>
        </div>
      </div>

      {/* Batch Action Toolbar */}
      {selectedIds.length > 0 && (
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 p-3.5 bg-[#17171c] border border-amber-500/30 rounded-xl shadow-lg animate-in fade-in duration-200">
          <div className="flex items-center gap-2 text-xs text-amber-300 font-medium">
            <span className="flex items-center justify-center w-5 h-5 rounded-full bg-amber-500/20 text-amber-400 text-[11px]">
              {selectedIds.length}
            </span>
            <span>{selectedIds.length === 1 ? "1 issue selected" : `${selectedIds.length} issues selected`}</span>
            <button
              onClick={() => setSelectedIds([])}
              className="text-[11px] text-white/40 hover:text-white underline ml-2 transition-colors"
            >
              Deselect all
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] text-white/50 mr-1">Change status to:</span>
            <button
              disabled={batchUpdating}
              onClick={() => handleBatchStatusChange("unresolved")}
              className="text-[11px] px-2.5 py-1 rounded-lg border border-red-500/30 bg-red-500/10 text-red-400 hover:bg-red-500/20 transition-colors disabled:opacity-40"
            >
              Unresolved
            </button>
            <button
              disabled={batchUpdating}
              onClick={() => handleBatchStatusChange("investigating")}
              className="text-[11px] px-2.5 py-1 rounded-lg border border-amber-500/30 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20 transition-colors disabled:opacity-40"
            >
              Investigating
            </button>
            <button
              disabled={batchUpdating}
              onClick={() => handleBatchStatusChange("resolved")}
              className="text-[11px] px-2.5 py-1 rounded-lg border border-green-500/30 bg-green-500/10 text-green-400 hover:bg-green-500/20 transition-colors disabled:opacity-40"
            >
              Resolved
            </button>
            <button
              disabled={batchUpdating}
              onClick={() => handleBatchStatusChange("ignored")}
              className="text-[11px] px-2.5 py-1 rounded-lg border border-white/20 bg-white/5 text-white/60 hover:bg-white/10 hover:text-white transition-colors disabled:opacity-40"
            >
              Ignored
            </button>
            {batchUpdating && <RefreshCw size={13} className="animate-spin text-amber-400 ml-1" />}
          </div>
        </div>
      )}

      {/* Table */}
      <div className="rounded-xl border border-white/10 bg-[#111113] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-white/80">
            <thead className="bg-white/5 text-[10px] tracking-wider uppercase text-white/50 border-b border-white/10 select-none">
              <tr>
                <th className="w-10 px-4 py-3">
                  <div className="flex items-center">
                    <input
                      ref={selectAllRef}
                      type="checkbox"
                      checked={allSelected}
                      onChange={toggleSelectAll}
                      disabled={list.items.length === 0}
                      className="w-4 h-4 rounded border-white/20 bg-white/5 text-amber-500 focus:ring-0 focus:outline-none cursor-pointer accent-amber-500"
                    />
                  </div>
                </th>
                <th
                  onClick={() => handleSort("errorName")}
                  className="px-4 py-3 font-medium cursor-pointer hover:text-white transition-colors group"
                >
                  <span className="inline-flex items-center">
                    Error
                    {renderSortIndicator("errorName")}
                  </span>
                </th>
                <th
                  onClick={() => handleSort("service")}
                  className="px-4 py-3 font-medium cursor-pointer hover:text-white transition-colors group"
                >
                  <span className="inline-flex items-center">
                    Service
                    {renderSortIndicator("service")}
                  </span>
                </th>
                <th
                  onClick={() => handleSort("occurrences")}
                  className="px-4 py-3 font-medium cursor-pointer hover:text-white transition-colors group"
                >
                  <span className="inline-flex items-center">
                    Count
                    {renderSortIndicator("occurrences")}
                  </span>
                </th>
                <th
                  onClick={() => handleSort("lastSeen")}
                  className="px-4 py-3 font-medium cursor-pointer hover:text-white transition-colors group text-white/90"
                >
                  <span className="inline-flex items-center">
                    Last seen
                    {renderSortIndicator("lastSeen")}
                  </span>
                </th>
                <th
                  onClick={() => handleSort("severity")}
                  className="px-4 py-3 font-medium cursor-pointer hover:text-white transition-colors group"
                >
                  <span className="inline-flex items-center">
                    Severity
                    {renderSortIndicator("severity")}
                  </span>
                </th>
                <th
                  onClick={() => handleSort("status")}
                  className="px-4 py-3 font-medium cursor-pointer hover:text-white transition-colors group"
                >
                  <span className="inline-flex items-center">
                    Status
                    {renderSortIndicator("status")}
                  </span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {list.error ? (
                <tr><td colSpan={7} className="px-4 py-8 text-center text-red-300/70 text-xs">{list.error}</td></tr>
              ) : loading ? (
                <tr><td colSpan={7} className="px-4 py-8 text-center text-white/40 text-xs">Loading…</td></tr>
              ) : list.items.length === 0 ? (
                <tr><td colSpan={7} className="px-4 py-8 text-center text-white/40 text-xs">No errors match the current filters. 🎉</td></tr>
              ) : (
                list.items.map((item) => {
                  const meta = SERVICE_META[item.service] || { label: item.service, Icon: Server };
                  const isSelected = selectedIds.includes(item._id);

                  return (
                    <tr
                      key={item._id}
                      onClick={() => setSelectedId(item._id)}
                      className={`transition-colors cursor-pointer ${
                        isSelected ? "bg-amber-500/[0.08] hover:bg-amber-500/[0.12]" : "hover:bg-white/[0.03]"
                      }`}
                    >
                      <td
                        className="w-10 px-4 py-3"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="flex items-center">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => toggleSelectItem(item._id)}
                            className="w-4 h-4 rounded border-white/20 bg-white/5 text-amber-500 focus:ring-0 focus:outline-none cursor-pointer accent-amber-500"
                          />
                        </div>
                      </td>
                      <td className="px-4 py-3 max-w-md">
                        <div className="font-mono text-[10px] text-amber-300/90">{item.errorName}</div>
                        <div className="text-white/70 truncate">{item.message}</div>
                      </td>
                      <td className="px-4 py-3">
                        <span className="inline-flex items-center gap-1.5 text-white/70">
                          <meta.Icon size={12} className="text-white/40" />
                          {meta.label}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-mono text-white/90">{item.occurrences}</td>
                      <td className="px-4 py-3 text-white/50 text-[11px]">{fmt(item.lastSeen)}</td>
                      <td className="px-4 py-3">
                        <span className={`inline-block px-2 py-0.5 rounded text-[10px] uppercase font-semibold border ${SEVERITY_STYLES[item.severity] || ""}`}>
                          {item.severity}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span className={`inline-block px-2 py-0.5 rounded text-[10px] capitalize font-medium ${STATUS_STYLES[item.status] || "text-white/60"}`}>
                          {item.status}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        {list.total > list.items.length && (
          <div className="px-4 py-2 text-[10px] text-white/40 border-t border-white/10">
            Showing {list.items.length} of {list.total} — narrow the filters to see more.
          </div>
        )}
      </div>

      {selectedId && (
        <ErrorDetailModal
          id={selectedId}
          onClose={() => setSelectedId(null)}
          onChanged={load}
        />
      )}
    </div>
  );
}

function MetricCard({ label, value, hint, tone, Icon }) {
  const toneMap = {
    red: "border-red-500/20 bg-red-500/5 text-red-400",
    amber: "border-amber-500/20 bg-amber-500/5 text-amber-400",
    green: "border-green-500/20 bg-green-500/5 text-green-400",
  };
  const cls = tone ? toneMap[tone] : "border-white/10 bg-[#111113] text-white";
  return (
    <div className={`p-4 rounded-xl border ${cls}`}>
      <div className="flex items-center justify-between">
        <span className={`text-xs font-medium ${tone ? "" : "text-white/50"}`}>{label}</span>
        <Icon className={`w-4 h-4 ${tone ? "" : "text-white/40"}`} />
      </div>
      <p className={`text-2xl font-light mt-2 ${tone ? "" : "text-white"}`}>{value}</p>
      <p className={`text-[10px] mt-1 ${tone ? "opacity-60" : "text-white/40"}`}>{hint}</p>
    </div>
  );
}

function Select({ value, onChange, placeholder, options }) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="text-[11px] px-2 py-1.5 rounded-lg bg-white/5 border border-white/10 text-white/80 focus:outline-none focus:border-white/30"
    >
      <option value="">{placeholder}</option>
      {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
    </select>
  );
}

function ErrorDetailModal({ id, onClose, onChanged }) {
  const [state, setState] = useState({ loading: true, data: null, error: null });
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let alive = true;
    getErrorDetail(id).then((r) => {
      if (!alive) return;
      setState({ loading: false, data: r.data, error: r.error });
      setNote(r.data?.note || "");
    });
    return () => { alive = false; };
  }, [id]);

  const patch = async (body) => {
    setSaving(true);
    const r = await updateError(id, body);
    setSaving(false);
    if (r.data) {
      setState((s) => ({ ...s, data: r.data }));
      onChanged?.();
    }
  };

  const d = state.data;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/60 p-4 overflow-y-auto" onClick={onClose}>
      <div
        className="w-full max-w-3xl bg-[#0d0d0f] border border-white/10 rounded-xl my-8 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between p-5 border-b border-white/10">
          <div className="min-w-0">
            <div className="font-mono text-[11px] text-amber-300/90">{d?.errorName || "…"}</div>
            <div className="text-sm text-white/90 mt-1 break-words">{d?.message}</div>
          </div>
          <button onClick={onClose} className="text-white/40 hover:text-white shrink-0 ml-4"><X size={18} /></button>
        </div>

        {state.loading ? (
          <div className="p-8 text-center text-white/40 text-xs">Loading…</div>
        ) : state.error ? (
          <div className="p-8 text-center text-red-300/70 text-xs">{state.error}</div>
        ) : (
          <div className="p-5 space-y-5">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <KV k="Service" v={SERVICE_META[d.service]?.label || d.service} />
              <KV k="Occurrences" v={d.occurrences} />
              <KV k="First seen" v={fmt(d.firstSeen)} />
              <KV k="Last seen" v={fmt(d.lastSeen)} />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {["unresolved", "investigating", "resolved", "ignored"].map((s) => (
                <button
                  key={s}
                  disabled={saving}
                  onClick={() => patch({ status: s })}
                  className={`text-[11px] px-3 py-1.5 rounded-lg capitalize transition-colors disabled:opacity-40 ${
                    d.status === s ? "bg-white/20 text-white font-medium" : "text-white/60 hover:text-white hover:bg-white/10 border border-white/10"
                  }`}
                >
                  {s}
                </button>
              ))}
              {d.resolvedBy && d.status === "resolved" && (
                <span className="text-[10px] text-white/40">by {d.resolvedBy}</span>
              )}
            </div>

            <div>
              <label className="text-[10px] uppercase tracking-wider text-white/40">Triage note</label>
              <div className="flex gap-2 mt-1">
                <input
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="e.g. missing null check in commit.py"
                  className="flex-1 px-3 py-1.5 text-xs bg-white/5 border border-white/10 rounded-lg text-white placeholder-white/30 focus:outline-none focus:border-white/30"
                />
                <button
                  disabled={saving || note === (d.note || "")}
                  onClick={() => patch({ note })}
                  className="text-[11px] px-3 py-1.5 rounded-lg bg-white/10 text-white/80 hover:bg-white/20 disabled:opacity-40"
                >
                  Save
                </button>
              </div>
            </div>

            {d.stack && (
              <div>
                <label className="text-[10px] uppercase tracking-wider text-white/40">Stack trace</label>
                <pre className="mt-1 p-3 rounded-lg bg-black/40 border border-white/10 text-[10px] leading-relaxed text-white/70 overflow-x-auto max-h-64">
                  {d.stack}
                </pre>
              </div>
            )}

            <div>
              <label className="text-[10px] uppercase tracking-wider text-white/40">
                Recent occurrences ({d.samples?.length || 0})
              </label>
              <div className="mt-1 space-y-2">
                {(d.samples || []).slice().reverse().map((s, i) => (
                  <div key={i} className="p-3 rounded-lg bg-white/[0.03] border border-white/10 text-[11px] space-y-1">
                    <div className="flex flex-wrap gap-x-3 gap-y-1 text-white/60">
                      <span className="text-white/80">{fmt(s.at)}</span>
                      {s.method && <span className="font-mono">{s.method} {s.path}</span>}
                      {s.statusCode ? <span>→ {s.statusCode}</span> : null}
                      {s.requestId && <span className="text-white/30">req {s.requestId}</span>}
                    </div>
                    {(s.userId || s.userType) && (
                      <div className="text-white/40">{s.userType || "actor"}: {s.userId || "—"}</div>
                    )}
                    {s.extra && Object.keys(s.extra).length > 0 && (
                      <pre className="text-[10px] text-white/50 overflow-x-auto">{JSON.stringify(s.extra, null, 2)}</pre>
                    )}
                    {s.body && (
                      <pre className="text-[10px] text-white/50 overflow-x-auto">body: {JSON.stringify(s.body, null, 2)}</pre>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function KV({ k, v }) {
  return (
    <div>
      <div className="text-[10px] uppercase tracking-wider text-white/40">{k}</div>
      <div className="text-white/80 mt-0.5">{v}</div>
    </div>
  );
}
