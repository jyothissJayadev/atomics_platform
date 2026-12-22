import { useState, useEffect } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useNavigate } from "react-router-dom";
import { loginAdmin } from "../store/slices/adminAuth.slice";
import toast from "react-hot-toast";

export default function Login() {
  const dispatch = useDispatch();
  const navigate = useNavigate();

  const { isAuthenticated, loading } = useSelector((state) => state.adminAuth);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  /* ==========================
      Navigation Logic (Unchanged)
  ========================== */
  useEffect(() => {
    if (isAuthenticated) {
      toast.success("Welcome back, Agentic Bot Admin", {
        style: {
          borderRadius: "0px", // Sharp toast
          background: "#111",
          color: "#fff",
          border: "1px solid #333",
        },
      });

      const timer = setTimeout(() => {
        navigate("/", { replace: true });
      }, 1200);

      return () => clearTimeout(timer);
    }
  }, [isAuthenticated, navigate]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const resultAction = await dispatch(loginAdmin({ email, password }));

    if (loginAdmin.rejected.match(resultAction)) {
      toast.error(resultAction.payload || "Invalid credentials", {
        style: {
          borderRadius: "0px",
          background: "#111",
          color: "#fff",
          border: "1px solid #333",
        },
      });
    }
  };

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-[#050505] selection:bg-white selection:text-black font-sans">
      {/* LEFT SIDE: BRAND HERO */}
      <div className="hidden md:flex md:w-1/2 flex-col justify-between p-16 relative border-r border-white/5 bg-[#080808]">
        {/* Subtle Grainy Texture Overlay */}
        <div className="absolute inset-0 opacity-[0.03] pointer-events-none bg-[url('https://grainy-gradients.vercel.app/noise.svg')]" />

        {/* Logo Section */}
        <div className="relative z-10 flex items-center gap-4">
          <div className="w-12 h-12 border border-white/20 p-1">
            <img
              src="/logo.png"
              alt="Agentic Bot Logo"
              className="w-full h-full object-cover grayscale"
            />
          </div>
          <h1 className="text-xl font-bold tracking-[0.4em] text-white uppercase">
            Agentic Bot
          </h1>
        </div>

        {/* Hero Text */}
        <div className="relative z-10">
          <h2 className="text-7xl font-bold text-white tracking-tighter leading-[0.9]">
            SYSTEM <br />
            <span className="text-white/90">CONTROL.</span>
          </h2>
          <div className="h-1 w-20 bg-white mt-8" />
          <p className="text-gray-500 mt-8 max-w-sm text-sm leading-relaxed uppercase tracking-widest">
            High-performance administration interface. <br />
            Access restricted to authorized personnel.
          </p>
        </div>

        {/* Status indicator */}
        <div className="relative z-10 flex items-center gap-3">
          <span className="flex h-2 w-2 rounded-full bg-green-500 animate-pulse" />
          <span className="text-[10px] text-gray-500 tracking-[0.2em] uppercase">
            Systems Operational
          </span>
        </div>
      </div>

      {/* RIGHT SIDE: LOGIN FORM */}
      <div className="flex-1 flex items-center justify-center p-8 relative">
        <div className="w-full max-w-sm space-y-12">
          <div className="space-y-2">
            <h3 className="text-white text-3xl font-light tracking-tight">
              Identity Verification
            </h3>
            <p className="text-gray-500 text-xs uppercase tracking-[0.2em]">
              Secure encrypted gateway
            </p>
          </div>

          <form
            onSubmit={handleSubmit}
            method="post"
            autoComplete="on"
            className="space-y-8"
          >
            {/* Email Field */}
            <div className="space-y-3 group">
              <label className="block text-[10px] font-black text-gray-500 tracking-[0.3em] uppercase transition-colors group-focus-within:text-white">
                Admin Identifier
              </label>
              <input
                id="username"
                type="email"
                name="username"
                autoComplete="username"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="EMAIL@ATOMICS.COM"
                className="w-full bg-transparent border-b border-white/10 py-4 text-white placeholder:text-gray-800 focus:outline-none focus:border-white transition-all tracking-widest text-sm"
                required
              />
            </div>

            {/* Password Field */}
            <div className="space-y-3 group">
              <label className="block text-[10px] font-black text-gray-500 tracking-[0.3em] uppercase transition-colors group-focus-within:text-white">
                Access Token
              </label>
              <input
                id="password"
                type="password"
                name="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••••••"
                className="w-full bg-transparent border-b border-white/10 py-4 text-white placeholder:text-gray-800 focus:outline-none focus:border-white transition-all tracking-widest"
                required
              />
            </div>

            {/* Action Button */}
            <div className="pt-4">
              <button
                type="submit"
                disabled={loading}
                className="group relative w-full bg-white py-5 text-black font-black text-[11px] tracking-[0.4em] uppercase hover:bg-gray-200 transition-all active:scale-[0.99] disabled:opacity-20 disabled:cursor-not-allowed"
              >
                <div className="relative z-10 flex items-center justify-center gap-3">
                  {loading ? (
                    <>
                      <svg
                        className="animate-spin h-4 w-4 text-black"
                        xmlns="http://www.w3.org/2000/svg"
                        fill="none"
                        viewBox="0 0 24 24"
                      >
                        <circle
                          className="opacity-25"
                          cx="12"
                          cy="12"
                          r="10"
                          stroke="currentColor"
                          strokeWidth="4"
                        ></circle>
                        <path
                          className="opacity-75"
                          fill="currentColor"
                          d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                        ></path>
                      </svg>
                      <span>AUTHORIZING...</span>
                    </>
                  ) : (
                    "ESTABLISH CONNECTION"
                  )}
                </div>
              </button>
            </div>
          </form>

          {/* Footer info */}
          <div className="flex flex-col gap-1 border-t border-white/5 pt-8">
            <p className="text-[9px] text-gray-700 tracking-[0.2em] uppercase">
              Terminal: {window.location.hostname}
            </p>
            <p className="text-[9px] text-gray-700 tracking-[0.2em] uppercase">
              &copy; {new Date().getFullYear()} Agentic Bot
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
