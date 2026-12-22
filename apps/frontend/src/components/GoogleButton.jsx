import { useState } from "react";
import { GoogleLogin } from "@react-oauth/google";
import { googleLoginApi } from "../Api/authApi";
import { useNavigate } from "react-router-dom";
import { useDispatch } from "react-redux";
import { setAuth } from "../store/authSlice";
import api from "../Api/api";

export default function GoogleButton() {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const [error, setError] = useState(null);

  async function handleSuccess(res) {
    if (!res.credential) return;
    setError(null);
    try {
      const result = await googleLoginApi(res.credential);

      if (result.data.status === "LOGIN_SUCCESS") {
        localStorage.setItem("accessToken", result.data.accessToken);
        localStorage.setItem("refreshToken", result.data.refreshToken);
        dispatch(setAuth({ user: result.data.user }));
        // Fetch plan + studio state (fire-and-forget — doesn't block navigation)
        api.get("/auth/me").then(({ data }) => {
          dispatch(setAuth({ user: data.user, plan: data.plan, studio: data.studio, usage: data.usage, limits: data.limits }));
        }).catch(() => {});
        // Check for a pending invite token saved before sign-in
        const pendingInvite = sessionStorage.getItem("pendingInviteToken");
        if (pendingInvite) navigate(`/accept-invite?token=${pendingInvite}`, { replace: true });
        else navigate("/settings/profile", { replace: true });
      }

      if (result.data.status === "NEW_USER") {
        sessionStorage.setItem("registrationGoogleCredential", res.credential);
        sessionStorage.setItem("tempUser", JSON.stringify(result.data.tempUser));
        navigate("/register", { replace: true });
      }
    } catch (err) {
      setError(err?.response?.data?.error || "Sign-in failed. Please try again.");
    }
  }

  function handleError() {
    setError("Google sign-in was cancelled or failed. Please try again.");
  }

  return (
    <div className="w-full group">
      {/* WHITE BACKGROUND WRAPPER 
          Matches the "Primary Button" style: White bg, Sharp edges, 
          Black text logic.
      */}
      <div className="relative w-full bg-white transition-all duration-300 hover:bg-white/90 active:scale-[0.98] shadow-[0_0_20px_rgba(255,255,255,0.1)]">
        {/* We use 'outline' or 'standard' theme here so Google's 
            internal white matches our wrapper perfectly. 
        */}
        <div className="opacity-0 absolute inset-0 z-10">
          <GoogleLogin
            onSuccess={handleSuccess}
            onError={handleError}
            theme="outline"
            shape="square"
            size="large"
            width="320px" // Ensure this matches your container width
            text="continue_with"
          />
        </div>

        {/* CUSTOM UI OVERLAY 
            This makes it look exactly like your other Agentic Bot buttons 
        */}
        <div className="flex items-center justify-center gap-3 py-3 px-4 pointer-events-none">
          <svg className="w-5 h-5" viewBox="0 0 24 24">
            <path
              fill="#4285F4"
              d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
            />
            <path
              fill="#34A853"
              d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
            />
            <path
              fill="#FBBC05"
              d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"
            />
            <path
              fill="#EA4335"
              d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
            />
          </svg>
          <span className="text-black text-xs font-bold tracking-[0.2em] uppercase">
            Continue with Google
          </span>
        </div>
      </div>

      {error ? (
        <p className="mt-4 text-[11px] text-red-400 text-center tracking-wide">
          {error}
        </p>
      ) : (
        <p className="mt-4 text-[9px] text-zinc-450 tracking-[0.25em] uppercase font-bold text-center pointer-events-none">
          One-click sign-in & registration
        </p>
      )}
    </div>
  );
}
