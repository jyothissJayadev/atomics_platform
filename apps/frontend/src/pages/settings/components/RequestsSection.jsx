import { useState, useEffect, useCallback } from "react";
import { CheckCircle, XCircle, Building2, Loader2, Inbox } from "lucide-react";
import { toast } from "react-toastify";
import { useDispatch } from "react-redux";
import { setAuth } from "../../../store/authSlice";
import api from "../../../Api/api";

export default function RequestsSection() {
  const dispatch = useDispatch();
  const [invites, setInvites] = useState([]);
  const [loading, setLoading] = useState(true);
  const [acting, setActing] = useState(null); // inviteId being processed

  const fetchInvites = useCallback(async () => {
    try {
      const { data } = await api.get("/studio/my-invites");
      setInvites(data.invites || []);
    } catch {
      // silent — user may not have invites
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchInvites();
  }, [fetchInvites]);

  async function handleAccept(inviteId) {
    setActing(inviteId);
    try {
      await api.post("/studio/invite/accept", { inviteId });
      // Refresh full auth state so sidebar & billing update immediately
      const { data } = await api.get("/auth/me");
      dispatch(setAuth({
        user: data.user,
        plan: data.plan,
        studio: data.studio,
        usage: data.usage,
        limits: data.limits,
      }));
      setInvites((prev) => prev.filter((i) => i._id !== inviteId));
    } catch (err) {
      toast.error(err.response?.data?.error || "Could not accept invite");
    } finally {
      setActing(null);
    }
  }

  async function handleDecline(inviteId) {
    setActing(inviteId);
    try {
      await api.post("/studio/invite/decline", { inviteId });
      setInvites((prev) => prev.filter((i) => i._id !== inviteId));
    } catch (err) {
      toast.error(err.response?.data?.error || "Could not decline invite");
    } finally {
      setActing(null);
    }
  }

  return (
    <div className="max-w-lg animate-in fade-in duration-500">
      <div className="mb-8 pb-6 border-b border-zinc-100">
        <h2 className="text-xl font-light tracking-tight text-zinc-900">
          Studio <span className="font-semibold text-indigo-600">Invitations</span>
        </h2>
        <p className="text-[10px] text-zinc-500 font-bold uppercase tracking-[0.15em] mt-1">
          Pending requests to join a workspace
        </p>
      </div>

      {loading ? (
        <div className="flex items-center gap-2 py-10 text-zinc-500">
          <Loader2 size={16} className="animate-spin" />
          <span className="text-sm">Loading invitations…</span>
        </div>
      ) : invites.length === 0 ? (
        <div className="flex flex-col items-center py-16 text-center">
          <Inbox size={28} className="text-zinc-200 mb-3" strokeWidth={1.5} />
          <p className="text-sm font-medium text-zinc-650 mb-1">No pending invitations</p>
          <p className="text-xs text-zinc-500">
            When a studio admin adds you, the invitation will appear here.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {invites.map((invite) => {
            const studio = invite.studioId;
            const inviter = invite.fromUser;
            const isProcessing = acting === invite._id;
            const roleLabel = invite.role.charAt(0).toUpperCase() + invite.role.slice(1);

            return (
              <div
                key={invite._id}
                className="border border-zinc-100 bg-white p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4"
              >
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 bg-indigo-50 flex items-center justify-center rounded-lg flex-shrink-0">
                    {studio?.logo ? (
                      <img src={studio.logo} alt="" className="w-10 h-10 rounded-lg object-cover" />
                    ) : (
                      <Building2 size={18} className="text-indigo-500" />
                    )}
                  </div>
                  <div>
                    <p className="text-[14px] font-semibold text-zinc-800">
                      {studio?.name || "Unknown Studio"}
                    </p>
                    <p className="text-[12px] text-zinc-500 mt-0.5">
                      Invited by <span className="font-medium text-zinc-700">{inviter?.name || "someone"}</span>
                      {" · "}
                      <span className="text-indigo-500 font-medium">{roleLabel}</span>
                    </p>
                    <p className="text-[11px] text-zinc-500 mt-1">
                      Expires {new Date(invite.expiresAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 w-full sm:w-auto justify-end sm:justify-start border-t border-zinc-50 sm:border-t-0 pt-3 sm:pt-0">
                  <button
                    onClick={() => handleDecline(invite._id)}
                    disabled={isProcessing}
                    className="flex-1 sm:flex-none flex items-center justify-center gap-1.5 px-3 py-1.5 text-[10px] font-bold uppercase tracking-widest text-zinc-700 border border-zinc-200 hover:border-red-300 hover:text-red-500 transition-colors disabled:opacity-40"
                  >
                    {isProcessing ? <Loader2 size={11} className="animate-spin" /> : <XCircle size={11} />}
                    Decline
                  </button>
                  <button
                    onClick={() => handleAccept(invite._id)}
                    disabled={isProcessing}
                    className="flex-1 sm:flex-none flex items-center justify-center gap-1.5 px-3 py-1.5 text-[10px] font-bold uppercase tracking-widest text-white bg-indigo-600 hover:bg-indigo-700 transition-colors disabled:opacity-40"
                  >
                    {isProcessing ? <Loader2 size={11} className="animate-spin" /> : <CheckCircle size={11} />}
                    Accept
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
