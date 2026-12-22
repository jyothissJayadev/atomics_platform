import { useState, useEffect } from "react";
import { CheckCircle, Clock, ImageIcon, Filter } from "lucide-react";
import api from "../../api/api";

const STATUS_TABS = ["all", "open", "resolved"];

export default function SupportTickets() {
  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("all");
  const [resolving, setResolving] = useState(null);
  const [lightbox, setLightbox] = useState(null);

  const fetchTickets = (status) => {
    setLoading(true);
    const params = status !== "all" ? `?status=${status}` : "";
    api
      .get(`/api/support${params}`)
      .then((res) => setTickets(res.data.tickets))
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchTickets(filter);
  }, [filter]);

  const handleResolve = async (id) => {
    setResolving(id);
    try {
      await api.patch(`/api/support/${id}/resolve`);
      setTickets((prev) =>
        prev.map((t) =>
          t._id === id ? { ...t, status: "resolved", resolvedAt: new Date() } : t
        )
      );
      window.dispatchEvent(new Event("support:resolved"));
    } catch {
      // ignore
    } finally {
      setResolving(null);
    }
  };

  return (
    <div className="space-y-6 max-w-5xl">
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-white text-xl font-light tracking-tight">
          Support{" "}
          <span className="font-semibold text-white/90">Tickets</span>
        </h1>
        <p className="text-white/95 text-[11px] uppercase tracking-[0.2em] mt-1">
          Issues reported by users
        </p>
      </div>

      {/* Filter tabs */}
      <div className="flex items-center gap-1 mb-6 border-b border-white/5 pb-4">
        <Filter size={12} className="text-white/90 mr-2" />
        {STATUS_TABS.map((tab) => (
          <button
            key={tab}
            onClick={() => setFilter(tab)}
            className={`px-3 py-1.5 text-[10px] uppercase tracking-[0.15em] font-bold transition-colors ${
              filter === tab
                ? "text-white border-b-2 border-white"
                : "text-white/95 hover:text-white/90"
            }`}
          >
            {tab}
          </button>
        ))}
        <span className="ml-auto text-[10px] text-white/90">
          {tickets.length} ticket{tickets.length !== 1 ? "s" : ""}
        </span>
      </div>

      {/* Ticket list */}
      {loading ? (
        <p className="text-white/90 text-[12px] animate-pulse">Loading...</p>
      ) : tickets.length === 0 ? (
        <div className="py-20 text-center border border-white/5">
          <p className="text-white/90 text-[12px]">No tickets found</p>
        </div>
      ) : (
        <div className="space-y-2">
          {tickets.map((t) => {
            const user = t.userId;
            const initials = user?.name
              ? user.name.split(" ").map((n) => n[0]).join("").slice(0, 2).toUpperCase()
              : "?";
            const isOpen = t.status === "open";

            return (
              <div
                key={t._id}
                className="bg-white/[0.10] border border-white/5 px-5 py-4 flex items-start gap-4 hover:bg-white/[0.14] transition-colors"
              >
                {/* User avatar */}
                <div className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center flex-shrink-0 mt-0.5">
                  {user?.avatar ? (
                    <img
                      src={user.avatar}
                      alt={user.name}
                      className="w-full h-full rounded-full object-cover"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <span className="text-[9px] font-bold text-white/90">
                      {initials}
                    </span>
                  )}
                </div>

                {/* Content */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-[12px] font-semibold text-white/80">
                      {user?.name || "Unknown"}
                    </span>
                    <span className="text-[11px] text-white/95">{user?.email}</span>
                  </div>

                  <p className="text-[12px] text-white/85 leading-relaxed mb-2">
                    {t.description}
                  </p>

                  {t.screenshotUrl && (
                    <button
                      onClick={() => setLightbox(t.screenshotUrl)}
                      className="flex items-center gap-1.5 text-[10px] text-white/95 hover:text-white/90 transition-colors mb-2"
                    >
                      <ImageIcon size={10} />
                      View screenshot
                    </button>
                  )}

                  <p className="text-[10px] text-white/90">
                    {new Date(t.createdAt).toLocaleString("en-IN", {
                      day: "numeric", month: "short", year: "numeric",
                      hour: "2-digit", minute: "2-digit",
                    })}
                    {t.resolvedAt && (
                      <span className="ml-3 text-emerald-500/40">
                        Resolved{" "}
                        {new Date(t.resolvedAt).toLocaleString("en-IN", {
                          day: "numeric", month: "short",
                        })}
                      </span>
                    )}
                  </p>
                </div>

                {/* Status + action */}
                <div className="flex flex-col items-end gap-2 flex-shrink-0">
                  <span
                    className={`flex items-center gap-1 text-[9px] font-bold uppercase tracking-widest px-2 py-1 ${
                      isOpen
                        ? "bg-amber-500/10 text-amber-400"
                        : "bg-emerald-500/10 text-emerald-400"
                    }`}
                  >
                    {isOpen ? <Clock size={8} /> : <CheckCircle size={8} />}
                    {t.status}
                  </span>

                  {isOpen && (
                    <button
                      onClick={() => handleResolve(t._id)}
                      disabled={resolving === t._id}
                      className="text-[9px] font-bold uppercase tracking-widest px-3 py-1.5 border border-white/10 text-white/80 hover:border-emerald-500/40 hover:text-emerald-400 transition-all disabled:opacity-30"
                    >
                      {resolving === t._id ? "..." : "Resolve"}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Screenshot lightbox */}
      {lightbox && (
        <div
          className="fixed inset-0 bg-black/80 z-50 flex items-center justify-center p-8"
          onClick={() => setLightbox(null)}
        >
          <img
            src={lightbox}
            alt="screenshot"
            className="max-w-full max-h-full object-contain shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </div>
  );
}
