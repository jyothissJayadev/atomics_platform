import React from "react";
import { Link, useNavigate } from "react-router-dom";
import { AlertCircle, ChevronLeft, Home, Layers } from "lucide-react";

const NotFound = () => {
  const navigate = useNavigate();

  return (
    <div className="flex flex-col items-center justify-center min-h-[80vh] text-white px-6">
      {/* Visual Icon Decoration */}
      <div className="relative mb-8">
        <div className="absolute inset-0 bg-blue-500/20 blur-3xl rounded-full" />
        <div className="relative bg-white/[0.10] border border-white/10 p-6 rounded-2xl">
          <Layers
            size={48}
            className="text-blue-400 opacity-20 absolute -top-4 -left-4"
          />
          <AlertCircle size={64} className="text-blue-500" />
        </div>
      </div>

      {/* Text Content */}
      <div className="text-center max-w-md">
        <h1 className="text-6xl font-black tracking-tighter mb-2 bg-gradient-to-b from-white to-white/40 bg-clip-text text-transparent">
          404
        </h1>
        <h2 className="text-xl font-bold text-white mb-3">
          Resource not found
        </h2>
        <p className="text-white/80 text-sm leading-relaxed mb-8">
          The page you are looking for doesn't exist or has been moved to a
          different canonical version.
        </p>
      </div>

      {/* Actions */}
      <div className="flex flex-col sm:flex-row gap-3">
        <button
          onClick={() => navigate(-1)}
          className="flex items-center justify-center gap-2 px-6 py-3 rounded-xl border border-white/10 bg-white/[0.10] text-white/95 hover:text-white hover:bg-white/[0.16] hover:border-white/35 transition-all text-sm font-medium"
        >
          <ChevronLeft size={16} />
          Go Back
        </button>

        <Link to="/">
          <button className="flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-blue-600 text-white hover:bg-blue-500 shadow-lg shadow-blue-500/20 transition-all text-sm font-medium w-full sm:w-auto">
            <Home size={16} />
            Back to Dashboard
          </button>
        </Link>
      </div>

      {/* Aesthetic Footer Detail */}
      <div className="mt-16 flex items-center gap-2 text-[10px] font-mono text-white/85 uppercase tracking-[0.2em]">
        <div className="h-px w-8 bg-white/10" />
        Estimation Engine Admin
        <div className="h-px w-8 bg-white/10" />
      </div>
    </div>
  );
};

export default NotFound;
