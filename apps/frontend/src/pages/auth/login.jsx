import { useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useSelector } from "react-redux";
import GoogleButton from "../../components/GoogleButton";

export default function Login() {
  const navigate = useNavigate();
  const { isAuthenticated } = useSelector((state) => state.auth);

  useEffect(() => {
    if (isAuthenticated) navigate("/connections", { replace: true });
  }, [isAuthenticated, navigate]);

  return (
    <div className="min-h-screen bg-black flex flex-col items-center justify-center p-4 sm:p-6 relative overflow-hidden font-sans">
      {/* Premium Background Effects */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(255,255,255,0.03),transparent_70%)] pointer-events-none z-0" />
      <div className="absolute inset-0 bg-[linear-gradient(to_right,rgba(255,255,255,0.015)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.015)_1px,transparent_1px)] bg-[size:4rem_4rem] pointer-events-none z-0" />
      
      {/* Decorative Glows */}
      <div className="absolute top-[-10%] left-[-10%] w-[50%] h-[50%] bg-white/[0.03] rounded-full blur-[140px] pointer-events-none z-0" />
      <div className="absolute bottom-[-10%] right-[-10%] w-[50%] h-[50%] bg-white/[0.03] rounded-full blur-[140px] pointer-events-none z-0" />

      <div className="w-full max-w-4xl grid lg:grid-cols-12 gap-6 lg:gap-16 items-center relative z-10">

        {/* Branding (7 cols) */}
        <div className="lg:col-span-7 text-center lg:text-left space-y-6 lg:space-y-8 select-none">
          <div className="flex flex-col lg:flex-row items-center lg:items-center justify-center lg:justify-start gap-3 lg:gap-6">
            <div className="w-12 h-12 lg:w-14 lg:h-14 bg-white/5 border border-white/10 rounded-xl flex items-center justify-center overflow-hidden p-2 shadow-2xl transition-transform hover:scale-105 duration-300">
              <img src="/logo.png" alt="Agentic Bot logo" className="w-full h-full object-contain rounded-md" />
            </div>
            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black text-transparent bg-clip-text bg-gradient-to-r from-white via-white to-zinc-400 tracking-[0.18em] lg:tracking-[0.25em] uppercase transition-all duration-300 hover:tracking-[0.28em]">
              Agentic Bot
            </h1>
          </div>
          
          <div className="hidden lg:block h-[2px] bg-gradient-to-r from-white/20 via-white/5 to-transparent w-full lg:w-4/5" />
          
        </div>

        {/* Login card (5 cols) */}
        <div className="w-full max-w-md mx-auto lg:max-w-none lg:col-span-5 bg-zinc-950/40 border border-white/10 p-6 sm:p-8 md:p-10 backdrop-blur-2xl shadow-2xl relative group hover:border-white/20 transition-all duration-500 rounded-2xl">
          <div className="absolute -inset-px bg-gradient-to-b from-white/10 to-transparent rounded-2xl pointer-events-none opacity-50 group-hover:opacity-100 transition-opacity duration-500" />
          
          <div className="space-y-6 sm:space-y-8 relative z-10">
            <div className="space-y-2 text-center lg:text-left">
              <h2 className="text-base sm:text-lg font-semibold tracking-[0.15em] sm:tracking-[0.2em] text-white uppercase">
                Access Portal
              </h2>
              <p className="text-[10px] sm:text-xs text-zinc-400 tracking-wider">
                Authenticate to enter your workspace
              </p>
            </div>

            {/* Registration & Login Clarification Box */}
            <div className="p-3.5 sm:p-4 bg-white/[0.02] border border-white/5 rounded-xl text-center">
              <p className="text-[10px] sm:text-[11px] text-zinc-400 tracking-wide leading-relaxed">
                New user or returning? The button below handles both <span className="text-white font-semibold">registration and login</span> automatically.
              </p>
            </div>

            <div className="py-1 border-y border-white/5">
              <GoogleButton />
            </div>

            <nav aria-label="Legal and support" className="flex flex-wrap gap-3 text-xs text-zinc-300">
              <Link to="/privacy-policy" className="hover:underline">Privacy</Link>
              <Link to="/terms-of-service" className="hover:underline">Terms</Link>
              <Link to="/data-deletion" className="hover:underline">Data deletion</Link>
              <Link to="/contact" className="hover:underline">Support</Link>
            </nav>
          </div>
        </div>

      </div>
    </div>
  );
}

