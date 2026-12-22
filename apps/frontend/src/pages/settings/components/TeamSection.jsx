import { useState, useEffect, useCallback } from "react";
import { Send, X, Clock, Crown, Loader2 } from "lucide-react";
import { toast } from "react-toastify";
import { useSelector } from "react-redux";
import api from "../../../Api/api";
import { usePlan } from "../../../hooks/usePlan";
import { usePlanModal } from "../../../context/PlanContext";

const ROLE_STYLES = {
  admin:    "bg-indigo-50 text-indigo-600",
  designer: "bg-zinc-100 text-zinc-600",
  viewer:   "bg-slate-50 text-slate-500",
};

const ROLES = ["designer", "viewer", "admin"];

export default function TeamSection() {
  const { limits, tier } = usePlan();
  const { openUpgrade } = usePlanModal();
  const currentUser = useSelector((s) => s.auth.user);
  const studioFromStore = useSelector((s) => s.auth.studio);

  const [members, setMembers] = useState([]);
  const [pendingInvites, setPendingInvites] = useState([]);
  const [isAdmin, setIsAdmin] = useState(false);
  const [loading, setLoading] = useState(true);

  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState("designer");
  const [inviting, setInviting] = useState(false);
  const [inviteError, setInviteError] = useState(null);
  const [inviteSuccess, setInviteSuccess] = useState(false);

  const maxMembers = limits?.teamMembers ?? 0;
  const totalSlots = members.length + pendingInvites.length;
  const atLimit = maxMembers > 0 && totalSlots >= maxMembers;

  const fetchMembers = useCallback(async () => {
    try {
      const { data } = await api.get("/studio/members");
      setMembers(data.members || []);
      setPendingInvites(data.pendingInvites || []);
      // Determine if current user is admin by checking their membership
      const myMembership = (data.members || []).find(
        (m) => String(m.userId?._id) === String(currentUser?._id)
      );
      setIsAdmin(myMembership?.role === "admin");
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, [currentUser?._id]);

  useEffect(() => {
    if (studioFromStore) {
      fetchMembers();
    } else {
      setLoading(false);
    }
  }, [studioFromStore, fetchMembers]);

  async function handleInvite() {
    if (!inviteEmail.trim()) return;
    setInviting(true);
    setInviteError(null);
    try {
      const { data } = await api.post("/studio/invite", {
        toEmail: inviteEmail.trim().toLowerCase(),
        role: inviteRole,
      });
      setPendingInvites((prev) => [...prev, data.invite]);
      setInviteEmail("");
      setInviteSuccess(true);
      setTimeout(() => setInviteSuccess(false), 2500);
    } catch (err) {
      const msg = err.response?.data?.error || "Failed to send invite";
      if (err.response?.data?.upgradeRequired) {
        setInviteError(null);
        openUpgrade(msg);
      } else {
        setInviteError(msg);
      }
    } finally {
      setInviting(false);
    }
  }

  async function handleRemoveMember(userId) {
    try {
      await api.delete(`/studio/members/${userId}`);
      setMembers((prev) => prev.filter((m) => String(m.userId?._id) !== String(userId)));
    } catch (err) {
      toast.error(err.response?.data?.error || "Failed to remove member");
    }
  }

  async function handleCancelInvite(inviteId) {
    try {
      await api.delete(`/studio/invites/${inviteId}`);
      setPendingInvites((prev) => prev.filter((i) => String(i._id) !== String(inviteId)));
    } catch (err) {
      toast.error(err.response?.data?.error || "Failed to cancel invite");
    }
  }

  if (loading) {
    return (
      <div className="max-w-2xl flex items-center gap-2 py-12 text-zinc-500">
        <Loader2 size={16} className="animate-spin" />
        <span className="text-sm">Loading team…</span>
      </div>
    );
  }

  // No studio — user hasn't upgraded yet
  if (!studioFromStore) {
    return (
      <div className="max-w-2xl animate-in fade-in duration-500">
        <SectionHeader />
        <div className="border border-zinc-100 p-6 text-center">
          <Crown size={20} className="mx-auto mb-3 text-zinc-500" />
          <p className="text-sm font-medium text-zinc-700 mb-1">Team management requires a paid plan</p>
          <p className="text-xs text-zinc-500 mb-4">Upgrade to Studio or Agency to invite collaborators.</p>
          <button
            onClick={() => openUpgrade()}
            className="bg-zinc-900 text-white px-5 py-2 text-[10px] font-bold uppercase tracking-widest hover:bg-indigo-600 transition-all active:scale-95"
          >
            Upgrade Plan
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-2xl animate-in fade-in duration-500">
      <SectionHeader />

      {/* Member count vs limit */}
      <div className="mb-6 flex items-center justify-between">
        <span className="text-[10px] font-bold uppercase tracking-[0.15em] text-zinc-550">
          Members · {members.length}{maxMembers > 0 ? ` / ${maxMembers}` : ""}
        </span>
        {tier === "free" && (
          <button
            onClick={() => openUpgrade("Upgrade to add team members")}
            className="text-[10px] font-bold uppercase tracking-widest text-indigo-500 hover:text-indigo-700"
          >
            Upgrade to invite
          </button>
        )}
      </div>

      {/* Invite row — admin only */}
      {isAdmin && (
        <div className="mb-8">
          <label className="text-[10px] font-bold uppercase tracking-[0.15em] text-zinc-550 block mb-2">
            Invite by email
          </label>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="email"
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && !atLimit && handleInvite()}
              placeholder="colleague@example.com"
              disabled={atLimit}
              className="flex-1 border border-zinc-200 px-3 py-2.5 text-sm text-zinc-900 bg-white focus:border-indigo-500 outline-none transition-colors disabled:bg-zinc-50 disabled:text-zinc-500 w-full"
            />
            <select
              value={inviteRole}
              onChange={(e) => setInviteRole(e.target.value)}
              disabled={atLimit}
              className="border border-zinc-200 px-3 py-2.5 text-xs text-zinc-700 bg-white outline-none focus:border-indigo-500 disabled:bg-zinc-50 w-full sm:w-auto"
            >
              {ROLES.map((r) => (
                <option key={r} value={r}>{r.charAt(0).toUpperCase() + r.slice(1)}</option>
              ))}
            </select>
            <button
              onClick={handleInvite}
              disabled={inviting || atLimit || !inviteEmail.trim()}
              className={`flex items-center justify-center gap-2 px-5 py-2.5 text-[10px] font-bold uppercase tracking-widest transition-all active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed w-full sm:w-auto ${
                inviteSuccess
                  ? "bg-emerald-600 text-white"
                  : "bg-zinc-900 text-white hover:bg-indigo-600"
              }`}
            >
              {inviting ? <Loader2 size={12} className="animate-spin" /> : <Send size={12} />}
              {inviteSuccess ? "Sent!" : "Invite"}
            </button>
          </div>
          {atLimit && (
            <p className="text-[11px] text-amber-600 mt-1.5">
              Seat limit reached ({totalSlots}/{maxMembers}).{" "}
              <button onClick={() => openUpgrade()} className="underline font-medium">Upgrade</button> to add more.
            </p>
          )}
          {inviteError && (
            <p className="text-[11px] text-red-500 mt-1.5">{inviteError}</p>
          )}
        </div>
      )}

      {/* Active members */}
      <div className="border border-zinc-100 divide-y divide-zinc-50 mb-6">
        {members.map((member) => {
          const user = member.userId;
          if (!user) return null;
          const initials = (user.name || user.email)
            .split(" ").map((n) => n[0]).join("").slice(0, 2).toUpperCase();
          const isSelf = String(user._id) === String(currentUser?._id);
          return (
            <div
              key={member._id}
              className="flex items-center justify-between px-4 py-3 bg-white hover:bg-zinc-50/60 transition-colors"
            >
              <div className="flex items-center gap-3">
                <div className="w-7 h-7 rounded-full bg-indigo-100 flex items-center justify-center flex-shrink-0">
                  {user.avatar ? (
                    <img src={user.avatar} alt="" className="w-7 h-7 rounded-full object-cover" />
                  ) : (
                    <span className="text-[9px] font-bold text-indigo-600 uppercase">{initials}</span>
                  )}
                </div>
                <div>
                  <p className="text-[13px] font-medium text-zinc-900">
                    {user.name || user.email}
                    {isSelf && <span className="ml-1 text-[10px] text-zinc-500">(you)</span>}
                  </p>
                  <p className="text-[11px] text-zinc-500">{user.email}</p>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <span className={`text-[9px] font-bold uppercase tracking-widest px-2 py-1 ${ROLE_STYLES[member.role] || ROLE_STYLES.viewer}`}>
                  {member.role}
                </span>
                {isAdmin && !isSelf && member.role !== "admin" && (
                  <button
                    onClick={() => handleRemoveMember(user._id)}
                    className="w-6 h-6 flex items-center justify-center text-zinc-500 hover:text-red-400 hover:bg-red-50 rounded transition-colors"
                    title="Remove member"
                  >
                    <X size={13} />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Pending invites — admin only */}
      {isAdmin && pendingInvites.length > 0 && (
        <div>
          <label className="text-[10px] font-bold uppercase tracking-[0.15em] text-zinc-555 block mb-3">
            Pending invites · {pendingInvites.length}
          </label>
          <div className="border border-zinc-100 divide-y divide-zinc-50">
            {pendingInvites.map((invite) => (
              <div
                key={invite._id}
                className="flex items-center justify-between px-4 py-3 bg-white hover:bg-zinc-50/60 transition-colors"
              >
                <div className="flex items-center gap-3">
                  <div className="w-7 h-7 rounded-full bg-zinc-100 flex items-center justify-center flex-shrink-0">
                    <Clock size={12} className="text-zinc-500" />
                  </div>
                  <div>
                    <p className="text-[13px] font-medium text-zinc-900">{invite.toEmail}</p>
                    <p className="text-[11px] text-zinc-500">
                      Invited · expires {new Date(invite.expiresAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <span className={`text-[9px] font-bold uppercase tracking-widest px-2 py-1 ${ROLE_STYLES[invite.role] || ROLE_STYLES.viewer}`}>
                    {invite.role}
                  </span>
                  <button
                    onClick={() => handleCancelInvite(invite._id)}
                    className="w-6 h-6 flex items-center justify-center text-zinc-500 hover:text-red-400 hover:bg-red-50 rounded transition-colors"
                    title="Cancel invite"
                  >
                    <X size={13} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function SectionHeader() {
  return (
    <div className="mb-8 pb-6 border-b border-zinc-100">
      <h2 className="text-xl font-light tracking-tight text-zinc-900">
        Team <span className="font-semibold text-indigo-600">Members</span>
      </h2>
      <p className="text-[10px] text-zinc-500 font-bold uppercase tracking-[0.15em] mt-1">
        Manage workspace access
      </p>
    </div>
  );
}
