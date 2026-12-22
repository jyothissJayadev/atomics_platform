import { useState, useEffect } from "react";
import { Building2, Loader2, AlertTriangle, X, Save } from "lucide-react";
import { toast } from "react-toastify";
import { useDispatch, useSelector } from "react-redux";
import { useNavigate } from "react-router-dom";
import api from "../../../Api/api";
import { setAuth } from "../../../store/authSlice";

export default function StudioSection() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const studioFromStore = useSelector((s) => s.auth.studio);

  const [studioData, setStudioData] = useState(null);
  const [role, setRole] = useState(null);
  const [memberCount, setMemberCount] = useState(0);
  const [adminCount, setAdminCount] = useState(0);
  const [loading, setLoading] = useState(true);

  // Edit state
  const [editName, setEditName] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [saveError, setSaveError] = useState(null);

  // Leave modal state
  const [leaveModal, setLeaveModal] = useState(false); // "confirm" | "last-admin" | false
  const [leaving, setLeaving] = useState(false);
  const [countdown, setCountdown] = useState(5);

  const isAdmin = role === "admin";
  const isLastAdmin = isAdmin && adminCount === 1;
  const nameChanged = editName.trim() && editName.trim() !== studioData?.name;

  useEffect(() => {
    if (!studioFromStore) { setLoading(false); return; }
    api.get("/studio")
      .then(({ data }) => {
        setStudioData(data.studio);
        setRole(data.role);
        setMemberCount(data.memberCount);
        setAdminCount(data.adminCount);
        setEditName(data.studio?.name || "");
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [studioFromStore]);

  useEffect(() => {
    if (!leaveModal) {
      setCountdown(5);
      return;
    }

    setCountdown(5);
    const interval = setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [leaveModal]);

  async function handleSave() {
    if (!nameChanged) return;
    setSaving(true);
    setSaveError(null);
    try {
      const { data } = await api.patch("/studio", { name: editName.trim() });
      setStudioData(data.studio);
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 2000);
    } catch (err) {
      setSaveError(err.response?.data?.error || "Failed to save changes");
    } finally {
      setSaving(false);
    }
  }

  async function createStudio(event) {
    event.preventDefault();
    if (!editName.trim()) return;
    setSaving(true);
    setSaveError(null);
    try {
      await api.post("/studio", { name: editName.trim() });
      const { data } = await api.get("/auth/me");
      dispatch(setAuth(data));
    } catch (error) {
      setSaveError(error.response?.data?.error || "Could not create the Studio");
    } finally {
      setSaving(false);
    }
  }

  function handleLeaveClick() {
    setLeaveModal(isLastAdmin ? "last-admin" : "confirm");
  }

  async function handleLeaveConfirm() {
    setLeaving(true);
    try {
      await api.post("/studio/leave");
      // Refresh auth — studio will be null after leaving
      const { data } = await api.get("/auth/me");
      dispatch(setAuth({
        user: data.user,
        plan: data.plan,
        studio: data.studio,
        usage: data.usage,
        limits: data.limits,
      }));
      navigate("/settings/profile", { replace: true });
    } catch (err) {
      toast.error(err.response?.data?.error || "Failed to leave studio");
      setLeaving(false);
      setLeaveModal(false);
    }
  }

  if (loading) {
    return (
      <div className="max-w-lg flex items-center gap-2 py-12 text-zinc-500">
        <Loader2 size={16} className="animate-spin" />
        <span className="text-sm">Loading studio…</span>
      </div>
    );
  }

  if (!studioFromStore) {
    return (
      <div className="max-w-lg animate-in fade-in duration-500">
        <SectionHeader />
        <div className="border border-zinc-100 p-8 text-center">
          <Building2 size={24} className="mx-auto mb-3 text-zinc-200" strokeWidth={1.5} />
          <form className="mx-auto max-w-sm space-y-3" onSubmit={createStudio}>
            <label className="block text-left text-sm" htmlFor="new-studio-name">Studio name</label>
            <input id="new-studio-name" className="w-full border border-zinc-300 p-2"
              required value={editName} onChange={(event) => setEditName(event.target.value)} />
            {saveError && <p className="text-sm text-red-700" role="alert">{saveError}</p>}
            <button className="bg-zinc-900 px-4 py-2 text-sm text-white" disabled={saving || !editName.trim()}>
              {saving ? "Creating…" : "Create Studio"}
            </button>
          </form>
          <p className="text-xs text-zinc-500">
            Accept a studio invitation from the Requests tab to join a workspace.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-lg animate-in fade-in duration-500">
      <SectionHeader />

      {/* Studio info card */}
      <div className="border border-zinc-100 mb-8">
        {/* Logo + name */}
        <div className="px-5 py-5 flex items-start gap-4 border-b border-zinc-50">
          <div className="w-12 h-12 bg-indigo-50 flex items-center justify-center rounded-lg flex-shrink-0">
            {studioData?.logo ? (
              <img src={studioData.logo} alt="" className="w-12 h-12 rounded-lg object-cover" />
            ) : (
              <Building2 size={20} className="text-indigo-500" />
            )}
          </div>
          <div className="flex-1 min-w-0">
            {isAdmin ? (
              <input
                type="text"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="w-full text-[15px] font-semibold text-zinc-900 bg-transparent border-b border-transparent hover:border-zinc-200 focus:border-indigo-400 outline-none transition-colors pb-0.5 mb-1"
                placeholder="Studio name"
              />
            ) : (
              <p className="text-[15px] font-semibold text-zinc-900 mb-1">{studioData?.name}</p>
            )}
            <p className="text-[11px] text-zinc-500">@{studioData?.slug}</p>
          </div>
        </div>

        {/* Meta rows */}
        <div className="divide-y divide-zinc-50">
          <MetaRow label="Your role" value={<span className="capitalize font-medium text-zinc-700">{role}</span>} />
          <MetaRow label="Members" value={<span className="text-zinc-700">{memberCount}</span>} />
          <MetaRow
            label="Created"
            value={
              <span className="text-zinc-700">
                {studioData?.createdAt
                  ? new Date(studioData.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })
                  : "—"}
              </span>
            }
          />
        </div>

        {/* Save button — admin only, shown when name changed */}
        {isAdmin && (
          <div className="px-5 py-3 border-t border-zinc-50 flex items-center gap-3">
            <button
              onClick={handleSave}
              disabled={!nameChanged || saving}
              className={`flex items-center gap-2 px-4 py-2 text-[10px] font-bold uppercase tracking-widest transition-all disabled:opacity-40 disabled:cursor-not-allowed ${
                saveSuccess
                  ? "bg-emerald-600 text-white"
                  : "bg-zinc-900 text-white hover:bg-indigo-600"
              }`}
            >
              {saving ? <Loader2 size={11} className="animate-spin" /> : <Save size={11} />}
              {saveSuccess ? "Saved!" : "Save Changes"}
            </button>
            {saveError && <p className="text-[11px] text-red-500">{saveError}</p>}
          </div>
        )}
      </div>

      {/* Danger zone */}
      <div className="border border-zinc-100">
        <div className="px-5 py-3 border-b border-zinc-50">
          <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-zinc-550">Danger Zone</p>
        </div>
        <div className="px-5 py-4 flex items-start justify-between gap-4">
          <div>
            <p className="text-[13px] font-medium text-zinc-800 mb-0.5">Leave Studio</p>
            <p className="text-[11px] text-zinc-500 leading-relaxed max-w-xs">
              {isLastAdmin
                ? "You are the last admin. Leaving will dissolve the studio."
                : "You will leave this Studio."}
            </p>
          </div>
          <button
            onClick={handleLeaveClick}
            className="flex-shrink-0 px-4 py-2 text-[10px] font-bold uppercase tracking-widest text-red-600 border border-red-200 hover:bg-red-50 transition-colors"
          >
            Leave
          </button>
        </div>
      </div>

      {/* Confirm leave modal — non-last-admin / designer / viewer */}
      {leaveModal === "confirm" && (
        <Modal onClose={() => setLeaveModal(false)}>
          <p className="text-[10px] font-bold uppercase tracking-widest text-zinc-500 mb-3">Leave Studio</p>
          <h3 className="text-base font-semibold text-zinc-900 mb-2">
            Leave {studioData?.name}?
          </h3>
          <p className="text-sm text-zinc-600 mb-6">
            You will leave this Studio. Other members will not be affected.
          </p>
          <div className="flex gap-3">
            <button
              onClick={handleLeaveConfirm}
              disabled={leaving || countdown > 0}
              className="flex-1 flex items-center justify-center gap-2 py-2.5 text-[10px] font-bold uppercase tracking-widest text-white bg-red-600 hover:bg-red-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {leaving && <Loader2 size={11} className="animate-spin" />}
              Leave Studio {countdown > 0 ? `(${countdown}s)` : ""}
            </button>
            <button
              onClick={() => setLeaveModal(false)}
              disabled={leaving}
              className="px-4 py-2.5 text-[10px] font-bold uppercase tracking-widest text-zinc-700 border border-zinc-200 hover:bg-zinc-50 transition-colors"
            >
              Cancel
            </button>
          </div>
        </Modal>
      )}

      {/* Last admin warning modal */}
      {leaveModal === "last-admin" && (
        <Modal onClose={() => !leaving && setLeaveModal(false)}>
          <div className="flex items-center gap-2 mb-3">
            <AlertTriangle size={15} className="text-amber-500 flex-shrink-0" />
            <p className="text-[10px] font-bold uppercase tracking-widest text-amber-600">Last Admin</p>
          </div>
          <h3 className="text-base font-semibold text-zinc-900 mb-2">
            Dissolve {studioData?.name}?
          </h3>
          <p className="text-sm text-zinc-600 mb-2">
            You are the only admin. Leaving will:
          </p>
          <ul className="text-sm text-zinc-605 mb-6 space-y-1 ml-4 list-disc">
            <li>Dissolve the studio permanently</li>
            <li>Remove all other members' access</li>
          </ul>
          <div className="flex gap-3">
            <button
              onClick={handleLeaveConfirm}
              disabled={leaving || countdown > 0}
              className="flex-1 flex items-center justify-center gap-2 py-2.5 text-[10px] font-bold uppercase tracking-widest text-white bg-red-600 hover:bg-red-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {leaving && <Loader2 size={11} className="animate-spin" />}
              Leave &amp; Dissolve {countdown > 0 ? `(${countdown}s)` : ""}
            </button>
            <button
              onClick={() => setLeaveModal(false)}
              disabled={leaving}
              className="px-4 py-2.5 text-[10px] font-bold uppercase tracking-widest text-zinc-700 border border-zinc-200 hover:bg-zinc-50 transition-colors"
            >
              Cancel
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}

function SectionHeader() {
  return (
    <div className="mb-8 pb-6 border-b border-zinc-100">
      <h2 className="text-xl font-light tracking-tight text-zinc-900">
        Studio <span className="font-semibold text-indigo-600">Settings</span>
      </h2>
      <p className="text-[10px] text-zinc-500 font-bold uppercase tracking-[0.15em] mt-1">
        Workspace details and membership
      </p>
    </div>
  );
}

function MetaRow({ label, value }) {
  return (
    <div className="flex items-center justify-between px-5 py-3">
      <span className="text-[10px] font-bold uppercase tracking-[0.15em] text-zinc-550">{label}</span>
      <span className="text-[13px]">{value}</span>
    </div>
  );
}

function Modal({ children, onClose }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm">
      <div className="bg-white w-full max-w-sm mx-4 p-7 shadow-2xl relative">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 text-zinc-450 hover:text-zinc-650 transition-colors"
        >
          <X size={15} />
        </button>
        {children}
      </div>
    </div>
  );
}
