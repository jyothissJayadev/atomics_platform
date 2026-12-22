import React, { useState, useEffect } from "react";
import { requestPhoneVerificationApi, verifyPhoneOtpApi } from "../../Api/authApi";
import { useNavigate } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import { ArrowLeft } from "lucide-react";
import { setAuth } from "../../store/authSlice";
import api from "../../Api/api";
import { OtpInput } from "../../components/shared/OtpInput";

const REQUEST_ID_KEY = "designerVerifyRequestId";
const PHONE_KEY = "designerVerifyPhone";
const EXPIRES_KEY = "designerVerifyExpiresAt";

// Security: an OTP-entry screen with no live code behind it is a dead end
// that shouldn't linger — once the code's actual expiry passes, drop the
// user back to the phone-entry screen instead of leaving a stale form open.
function formatCountdown(ms) {
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export default function Register() {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const { isAuthenticated } = useSelector((state) => state.auth);
  const tempUser = (() => {
    try {
      return JSON.parse(sessionStorage.getItem("tempUser"));
    } catch {
      return null;
    }
  })();

  // Resume mid-verification on mount (survives a page refresh) — if a
  // requestId + expiresAt are already stored and not yet expired, jump
  // straight to the OTP screen instead of asking for the phone number again.
  const storedExpiresAt = localStorage.getItem(EXPIRES_KEY);
  const storedRequestId = localStorage.getItem(REQUEST_ID_KEY);
  const resumable = storedRequestId && storedExpiresAt && new Date(storedExpiresAt).getTime() > Date.now();

  const [phone, setPhone] = useState(() => localStorage.getItem(PHONE_KEY) || "");
  const [requestId, setRequestId] = useState(() => (resumable ? storedRequestId : null));
  const [expiresAt, setExpiresAt] = useState(() => (resumable ? storedExpiresAt : null));
  const [phase, setPhase] = useState(() => (resumable ? "otp" : "phone"));
  const [code, setCode] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [error, setError] = useState(null);
  const [msLeft, setMsLeft] = useState(() => (resumable ? new Date(storedExpiresAt).getTime() - Date.now() : null));

  useEffect(() => {
    if (isAuthenticated) {
      navigate("/settings/profile", { replace: true });
    }
  }, [isAuthenticated, navigate]);

  const handleBackToLogin = () => {
    sessionStorage.removeItem("tempUser");
    sessionStorage.removeItem("registrationGoogleCredential");
    localStorage.removeItem(REQUEST_ID_KEY);
    localStorage.removeItem(PHONE_KEY);
    localStorage.removeItem(EXPIRES_KEY);
    navigate("/login");
  };

  // A stale requestId/expiresAt in storage (expired while the tab was
  // closed) shouldn't resume onto the OTP screen — clean it up on mount.
  useEffect(() => {
    if (!resumable && storedRequestId) {
      localStorage.removeItem(REQUEST_ID_KEY);
      localStorage.removeItem(PHONE_KEY);
      localStorage.removeItem(EXPIRES_KEY);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // read once from the mount-time snapshot above, not on every render

  const completeLogin = (data) => {
    localStorage.setItem("accessToken", data.accessToken);
    localStorage.setItem("refreshToken", data.refreshToken);
    sessionStorage.removeItem("tempUser");
    sessionStorage.removeItem("registrationGoogleCredential");
    localStorage.removeItem(REQUEST_ID_KEY);
    localStorage.removeItem(PHONE_KEY);
    localStorage.removeItem(EXPIRES_KEY);
    dispatch(setAuth({ user: data.user }));
    api.get("/auth/me").then(({ data: me }) => {
      dispatch(setAuth({ user: me.user, plan: me.plan, studio: me.studio, usage: me.usage, limits: me.limits }));
    }).catch(() => {});
    const pendingInvite = sessionStorage.getItem("pendingInviteToken");
    if (pendingInvite) navigate(`/accept-invite?token=${pendingInvite}`, { replace: true });
    else navigate("/settings/profile", { replace: true });
  };

  // Drop back to the phone-entry screen — used both for the automatic
  // countdown-expiry redirect and for terminal verify failures (too many
  // attempts / expired-on-submit).
  function backToPhone(notice) {
    localStorage.removeItem(REQUEST_ID_KEY);
    localStorage.removeItem(EXPIRES_KEY);
    setRequestId(null);
    setExpiresAt(null);
    setCode("");
    setError(notice || null);
    setPhase("phone");
  }

  // Live countdown + automatic redirect the moment the code's real expiry
  // passes, so the user can't sit on this screen trying a dead code.
  useEffect(() => {
    if (phase !== "otp" || !expiresAt) return;
    const tick = () => {
      const remaining = new Date(expiresAt).getTime() - Date.now();
      setMsLeft(remaining);
      if (remaining <= 0) {
        backToPhone("Your code expired. Please try again.");
      }
    };
    tick();
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [phase, expiresAt]);

  async function sendVerification() {
    if (phone.length < 10) return;
    setIsLoading(true);
    setError(null);
    try {
      const res = await requestPhoneVerificationApi(phone);
      localStorage.setItem(REQUEST_ID_KEY, res.data.requestId);
      localStorage.setItem(PHONE_KEY, phone);
      localStorage.setItem(EXPIRES_KEY, res.data.expiresAt);
      setRequestId(res.data.requestId);
      setExpiresAt(res.data.expiresAt);
      setCode("");
      setPhase("otp");
    } catch (err) {
      setError(err?.response?.data?.error || "Failed to send verification. Please try again.");
    } finally {
      setIsLoading(false);
    }
  }

  async function verifyOtp(submittedCode) {
    const otp = submittedCode ?? code;
    if (otp.length < 4 || isVerifying) return;
    setIsVerifying(true);
    setError(null);
    try {
      const res = await verifyPhoneOtpApi(requestId, otp);
      completeLogin(res.data);
    } catch (err) {
      const message = err?.response?.data?.error || "Verification failed. Please try again.";
      if (/too many/i.test(message)) {
        backToPhone("Too many incorrect attempts. Please try again.");
      } else if (/expired/i.test(message)) {
        backToPhone("Your code expired. Please try again.");
      } else {
        setError(message);
        setCode("");
      }
    } finally {
      setIsVerifying(false);
    }
  }

  function changeNumber() {
    backToPhone(null);
  }

  const formattedPhone = phone ? `+91 ${phone.slice(0, 5)} ${phone.slice(5)}` : "";

  if (!tempUser) {
    return (
      <div className="min-h-screen bg-black flex flex-col items-center justify-center p-6 relative overflow-hidden font-sans">
        {/* Background Decorative Glows */}
        <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] bg-white/10 rounded-full blur-[120px]" />
        <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] bg-white/10 rounded-full blur-[120px]" />

        <div className="w-full max-w-[440px] relative z-10">
          {/* Agentic Bot Branding */}
          <div className="text-center mb-10">
            <div className="flex items-center justify-center gap-3 mb-2">
              <div className="w-9 h-9 bg-transparent flex items-center justify-center overflow-hidden">
                <img src="/logo.png" alt="Agentic Bot logo" className="w-full h-full object-contain" />
              </div>
              <h1 className="text-3xl font-light text-white tracking-[0.35em] uppercase">
                Agentic Bot
              </h1>
            </div>
            <p className="text-zinc-300 text-xs font-medium tracking-[0.3em] uppercase">
              Precision Management
            </p>
          </div>

          {/* Card Container */}
          <div className="bg-zinc-950/90 border border-white/20 p-8 sm:p-10 shadow-2xl backdrop-blur-xl text-center space-y-6 rounded-xl">
            <h2 className="text-base font-semibold tracking-[0.2em] text-white uppercase">
              Registration
            </h2>
            <p className="text-zinc-200 text-sm tracking-wide leading-relaxed">
              No active registration session found. Please start by signing in on the login page.
            </p>
            <button
              type="button"
              onClick={handleBackToLogin}
              className="w-full bg-white text-black py-4 text-xs font-bold tracking-[0.3em] uppercase hover:bg-zinc-100 transition-all active:scale-[0.98] inline-flex items-center justify-center gap-2 cursor-pointer shadow-lg"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to Login</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-black flex flex-col items-center justify-center p-6 relative overflow-hidden font-sans">
      {/* Background Decorative Glows */}
      <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] bg-white/10 rounded-full blur-[120px]" />
      <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] bg-white/10 rounded-full blur-[120px]" />

      <div className="w-full max-w-[440px] relative z-10">
        {/* Agentic Bot Branding */}
        <div className="text-center mb-10">
          <div className="flex items-center justify-center gap-3 mb-2">
            <div className="w-9 h-9 bg-transparent flex items-center justify-center overflow-hidden">
              <img src="/logo.png" alt="Agentic Bot logo" className="w-full h-full object-contain" />
            </div>
            <h1 className="text-3xl font-light text-white tracking-[0.35em] uppercase">
              Agentic Bot
            </h1>
          </div>
          <p className="text-zinc-300 text-xs font-medium tracking-[0.3em] uppercase">
            Precision Management
          </p>
        </div>

        {/* Card Container */}
        <div className="bg-zinc-950/90 border border-white/20 p-8 sm:p-10 shadow-2xl backdrop-blur-xl rounded-xl">
          {/* Top Bar: Back to login option */}
          <div className="flex items-center justify-between mb-8 pb-4 border-b border-white/10">
            <button
              type="button"
              onClick={handleBackToLogin}
              className="inline-flex items-center gap-2 text-xs text-zinc-200 hover:text-white font-medium transition-colors tracking-[0.15em] uppercase group cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4 transition-transform group-hover:-translate-x-1" />
              <span>Back to Login</span>
            </button>
            {tempUser?.email && (
              <span className="text-xs text-zinc-300 font-mono truncate max-w-[170px]" title={tempUser.email}>
                {tempUser.email}
              </span>
            )}
          </div>

          <h2 className="text-base font-semibold tracking-[0.2em] text-white uppercase mb-8 text-center">
            {phase === "phone" ? "Secure Registration" : "Identity Verification"}
          </h2>

          <div className="space-y-8">
            {phase === "phone" && (
              <div className="space-y-6">
                <div className="relative group">
                  <label className="text-xs text-zinc-100 tracking-[0.2em] uppercase font-bold block mb-2 transition-colors group-focus-within:text-white">
                    Phone Number
                  </label>
                  <input
                    type="tel"
                    autoFocus
                    className="w-full bg-white/[0.04] border-b-2 border-white/30 focus:border-white py-3.5 px-3 text-xl font-medium text-white focus:outline-none transition-all tracking-widest placeholder-zinc-400 rounded-t"
                    placeholder="+91 00000 00000"
                    value={phone}
                    onChange={(e) =>
                      setPhone(
                        e.target.value.replace(/[^0-9]/g, "").slice(0, 10),
                      )
                    }
                  />
                </div>
                {error && (
                  <p className="text-red-300 text-xs font-semibold tracking-wide text-center bg-red-950/60 border border-red-500/40 p-2.5 rounded">
                    {error}
                  </p>
                )}
                <button
                  className="w-full bg-white text-black py-4 text-xs font-bold tracking-[0.3em] uppercase hover:bg-zinc-100 disabled:opacity-30 transition-all active:scale-[0.98] cursor-pointer shadow-lg"
                  onClick={sendVerification}
                  disabled={isLoading || phone.length < 10}
                >
                  {isLoading ? "Sending..." : "Verify via WhatsApp"}
                </button>
                <div className="text-center pt-2">
                  <button
                    type="button"
                    onClick={handleBackToLogin}
                    className="text-xs text-zinc-200 hover:text-white font-medium transition-colors uppercase tracking-[0.15em] cursor-pointer inline-flex items-center gap-1.5"
                  >
                    <span>Already have an account?</span>
                    <span className="text-white font-bold underline underline-offset-4 hover:text-zinc-100">Log In</span>
                  </button>
                </div>
              </div>
            )}

            {phase === "otp" && (
              <div className="space-y-7 text-center">
                <div>
                  <p className="text-white text-base font-semibold mb-2">Enter the code we sent you</p>
                  <p className="text-zinc-200 text-sm leading-relaxed">
                    We sent a 4-digit code via WhatsApp to <span className="text-white font-bold">{formattedPhone}</span>.
                  </p>
                  {msLeft != null && (
                    <p className="text-amber-300 text-xs font-semibold mt-2.5 tabular-nums">
                      Expires in {formatCountdown(msLeft)}
                    </p>
                  )}
                </div>
                <OtpInput
                  length={4}
                  value={code}
                  onChange={setCode}
                  onComplete={verifyOtp}
                  disabled={isVerifying}
                  digitClassName="w-12 h-14 text-center text-2xl font-bold text-white bg-white/[0.06] border-b-2 border-white/40 focus:border-white focus:bg-white/[0.1] outline-none transition-all rounded-t"
                />
                {error && (
                  <p className="text-red-300 text-xs font-semibold tracking-wide text-center bg-red-950/60 border border-red-500/40 p-2.5 rounded">
                    {error}
                  </p>
                )}
                <button
                  className="w-full bg-white text-black py-4 text-xs font-bold tracking-[0.3em] uppercase hover:bg-zinc-100 disabled:opacity-30 transition-all active:scale-[0.98] cursor-pointer shadow-lg"
                  onClick={() => verifyOtp()}
                  disabled={isVerifying || code.length < 4}
                >
                  {isVerifying ? "Verifying..." : "Verify Code"}
                </button>
                <div className="flex items-center justify-center gap-5 pt-1">
                  <button
                    onClick={sendVerification}
                    disabled={isLoading}
                    className="text-xs text-zinc-300 hover:text-white font-medium transition-colors uppercase tracking-[0.15em] disabled:opacity-40 cursor-pointer"
                  >
                    {isLoading ? "Sending..." : "Resend code"}
                  </button>
                  <span className="text-zinc-600">•</span>
                  <button
                    onClick={changeNumber}
                    className="text-xs text-zinc-300 hover:text-white font-medium transition-colors uppercase tracking-[0.15em] cursor-pointer"
                  >
                    Use different number
                  </button>
                </div>
                <div className="pt-3 text-center border-t border-white/10">
                  <button
                    type="button"
                    onClick={handleBackToLogin}
                    className="text-xs text-zinc-200 hover:text-white font-medium transition-colors uppercase tracking-[0.15em] cursor-pointer inline-flex items-center gap-2"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Back to Login</span>
                  </button>
                </div>
              </div>
            )}

            <div className="pt-2 border-t border-white/5">
              <p className="text-center text-[11px] text-zinc-400 font-medium tracking-[0.2em] uppercase">
                Security powered by Agentic Bot Cloud
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
