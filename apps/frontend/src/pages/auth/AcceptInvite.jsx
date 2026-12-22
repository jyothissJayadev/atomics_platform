import { useEffect, useState } from "react";
import { useSearchParams, useNavigate } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import { GoogleLogin } from "@react-oauth/google";
import { googleLoginApi } from "../../Api/authApi";
import { setAuth } from "../../store/authSlice";
import api from "../../Api/api";
import { CheckCircle, AlertCircle, Loader } from "lucide-react";

export default function AcceptInvite() {
  const [params] = useSearchParams();
  const navigate  = useNavigate();
  const dispatch  = useDispatch();
  const token     = params.get("token");

  const isLoggedIn = useSelector((s) => s.auth.isAuthenticated);
  const userEmail  = useSelector((s) => s.auth.user?.email);

  const [invite, setInvite] = useState(null);
  const [status, setStatus] = useState("loading"); // loading | ready | accepting | success | error | expired | mismatch
  const [errorMsg, setErrorMsg] = useState("");

  // 1. Fetch invite info (public)
  useEffect(() => {
    if (!token) { setStatus("error"); setErrorMsg("No invite token found in the link."); return; }
    sessionStorage.setItem("pendingInviteToken", token);

    api.get("/studio/invite/info", { params: { token } })
      .then(({ data }) => { setInvite(data.invite); setStatus("ready"); })
      .catch((e) => {
        const msg = e?.response?.data?.error || "Invalid invite link.";
        setStatus(e?.response?.status === 410 ? "expired" : "error");
        setErrorMsg(msg);
      });
  }, [token]);

  // 2. Accept (called once logged in)
  async function accept() {
    setStatus("accepting");
    try {
      const { data } = await api.post("/studio/invite/accept", { token });
      // Refresh auth state so studio shows in sidebar
      const me = await api.get("/auth/me");
      dispatch(setAuth({ user: me.data.user, plan: me.data.plan, studio: me.data.studio, usage: me.data.usage, limits: me.data.limits }));
      sessionStorage.removeItem("pendingInviteToken");
      setStatus("success");
    } catch (e) {
      const msg = e?.response?.data?.error || "Could not accept the invite.";
      setStatus(msg.includes("different email") ? "mismatch" : "error");
      setErrorMsg(msg);
    }
  }

  // 3. Google login handler (for unauthenticated users on this page)
  async function handleGoogleSuccess(res) {
    if (!res.credential) return;
    const result = await googleLoginApi(res.credential);
    if (result.data.status === "LOGIN_SUCCESS") {
      localStorage.setItem("accessToken", result.data.accessToken);
      localStorage.setItem("refreshToken", result.data.refreshToken);
      dispatch(setAuth({ user: result.data.user }));
    } else if (result.data.status === "NEW_USER") {
      sessionStorage.setItem("registrationGoogleCredential", res.credential);
      sessionStorage.setItem("tempUser", JSON.stringify(result.data.tempUser));
      navigate("/register", { replace: true });
      return;
    }
    // Now logged in — accept
    await accept();
  }

  const roleLabel = invite?.role
    ? invite.role.charAt(0).toUpperCase() + invite.role.slice(1)
    : "";

  return (
    <div className="min-h-screen bg-black flex items-center justify-center p-6">
      <div className="w-full max-w-md bg-white/[0.03] border border-white/10 rounded-2xl p-10 backdrop-blur-xl">
        {/* Header */}
        <div className="flex items-center gap-3 mb-8">
          <div className="w-9 h-9 bg-transparent flex items-center justify-center overflow-hidden">
            <img src="/logo.png" alt="Agentic Bot logo" className="w-full h-full object-contain" />
          </div>
          <span className="text-white font-light tracking-[0.3em] uppercase text-sm">Agentic Bot</span>
        </div>

        {status === "loading" && (
          <div className="flex items-center gap-3 text-white/50">
            <Loader size={18} className="animate-spin" />
            <span className="text-sm">Loading invite…</span>
          </div>
        )}

        {(status === "error" || status === "expired" || status === "mismatch") && (
          <div className="text-center">
            <AlertCircle size={32} className="text-red-400 mx-auto mb-4" />
            <h2 className="text-white text-lg font-light mb-2">
              {status === "expired" ? "Invite expired" : "Invalid invite"}
            </h2>
            <p className="text-white/40 text-sm mb-6">{errorMsg}</p>
            <button onClick={() => navigate("/login")} className="text-xs text-white/40 hover:text-white/70 transition-colors">
              Go to sign in →
            </button>
          </div>
        )}

        {(status === "ready" || status === "accepting") && invite && (
          <div>
            {invite.invitedBy?.avatar && (
              <img src={invite.invitedBy.avatar} alt="" className="w-12 h-12 rounded-full mb-5 border border-white/10" />
            )}
            <h2 className="text-white text-xl font-light mb-1">
              {invite.invitedBy?.name || "Someone"} invited you
            </h2>
            <p className="text-white/50 text-sm mb-2">
              Join <strong className="text-white">{invite.studio?.name}</strong> as a{" "}
              <span className="text-indigo-400 font-medium">{roleLabel}</span>
            </p>
            <div className="h-px bg-white/10 my-6" />

            {isLoggedIn ? (
              <>
                {invite.toEmail !== userEmail && (
                  <p className="text-amber-400 text-xs mb-4 flex items-center gap-2">
                    <AlertCircle size={13} />
                    This invite was sent to {invite.toEmail}. You are signed in as {userEmail}.
                  </p>
                )}
                <button
                  onClick={accept}
                  disabled={status === "accepting"}
                  className="w-full py-3 bg-white text-black text-xs font-bold tracking-[0.2em] uppercase rounded-none hover:bg-white/90 transition-colors disabled:opacity-50"
                >
                  {status === "accepting" ? "Joining…" : `Join ${invite.studio?.name}`}
                </button>
              </>
            ) : (
              <div>
                <p className="text-white/40 text-xs tracking-widest uppercase mb-5">Sign in to accept</p>
                <div className="relative bg-white hover:bg-white/90 transition-all">
                  <div className="opacity-0 absolute inset-0 z-10">
                    <GoogleLogin onSuccess={handleGoogleSuccess} onError={() => {}} theme="outline" shape="square" size="large" width="400px" />
                  </div>
                  <div className="flex items-center justify-center gap-3 py-3 px-4 pointer-events-none">
                    <svg className="w-5 h-5" viewBox="0 0 24 24">
                      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                      <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"/>
                      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
                    </svg>
                    <span className="text-black text-xs font-bold tracking-[0.2em] uppercase">Continue with Google</span>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {status === "success" && (
          <div className="text-center">
            <CheckCircle size={36} className="text-emerald-400 mx-auto mb-4" />
            <h2 className="text-white text-lg font-light mb-2">You're in!</h2>
            <p className="text-white/40 text-sm mb-6">Welcome to {invite?.studio?.name}.</p>
            <button
              onClick={() => navigate("/settings/profile", { replace: true })}
              className="w-full py-3 bg-white text-black text-xs font-bold tracking-[0.2em] uppercase hover:bg-white/90 transition-colors"
            >
              Go to workspace →
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
