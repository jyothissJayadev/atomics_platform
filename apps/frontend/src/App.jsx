import { useEffect, useState } from "react";
import { Navigate, Outlet, Route, Routes } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import { ToastContainer } from "react-toastify";
import { getMeApi } from "./Api/authApi";
import { Menu } from "lucide-react";
import Sidebar from "./components/Sidebar";
import WhatsAppWorkspace from "./pages/WhatsAppWorkspace";
import { PublicPage } from "./pages/Policies";
import { PlanProvider } from "./context/PlanContext";
import { clearAuth, finishAuthCheck, setAuth } from "./store/authSlice";
import Login from "./pages/auth/login";
import Register from "./pages/auth/Register";
import AcceptInvite from "./pages/auth/AcceptInvite";
import Settings from "./pages/settings/Settings";
import "react-toastify/dist/ReactToastify.css";

function Workspace() {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="flex h-screen overflow-hidden bg-[#fcfcfd] text-slate-900">
      <Sidebar mobileOpen={mobileOpen} onMobileClose={() => setMobileOpen(false)} />
      <div className="min-w-0 flex-1 overflow-y-auto">
        <header className="sticky top-0 z-20 flex items-center border-b border-slate-200 bg-white px-4 py-3 lg:hidden">
          <button
            aria-label="Open sidebar"
            aria-expanded={mobileOpen}
            className="rounded-lg p-2 hover:bg-slate-100"
            onClick={() => setMobileOpen(true)}
          >
            <Menu size={20} />
          </button>
        </header>
        <Outlet />
      </div>
    </div>
  );
}

const publicPaths = [
  "/", "/about", "/security", "/data-sharing", "/subprocessors", "/privacy-policy", "/terms-of-service", "/acceptable-use",
  "/data-processing", "/data-deletion", "/contact", "/learn-more",
];

export default function App() {
  const dispatch = useDispatch();
  const { loading, isAuthenticated } = useSelector((state) => state.auth);

  useEffect(() => {
    if (!localStorage.getItem("accessToken")) {
      dispatch(clearAuth());
      return;
    }
    getMeApi()
      .then(({ data }) => dispatch(setAuth(data)))
      .catch((error) => {
        if ([401, 403, 404].includes(error.response?.status)) {
          localStorage.removeItem("accessToken");
          localStorage.removeItem("refreshToken");
          dispatch(clearAuth());
        }
      })
      .finally(() => dispatch(finishAuthCheck()));
  }, [dispatch]);

  const workspace = loading
    ? <main className="p-6">Loading account…</main>
    : isAuthenticated ? <Workspace /> : <Navigate to="/login" replace />;

  return (
    <PlanProvider>
      <Routes>
        {publicPaths.map((path) => <Route key={path} path={path} element={<PublicPage path={path} />} />)}
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/accept-invite" element={<AcceptInvite />} />
        <Route element={workspace}>
          <Route path="/connections" element={<WhatsAppWorkspace key="connections" section="connections" />} />
          <Route path="/whatsapp/numbers" element={<WhatsAppWorkspace key="numbers" section="numbers" />} />
          <Route path="/agents" element={<WhatsAppWorkspace key="agents" section="agents" />} />
          <Route path="/whatsapp/inbox" element={<WhatsAppWorkspace key="inbox" section="inbox" />} />
          <Route path="/whatsapp/templates" element={<WhatsAppWorkspace key="templates" section="templates" />} />
          <Route path="/projects" element={<Navigate to="/connections" replace />} />
          <Route path="/intelligence" element={<Navigate to="/agents" replace />} />
          <Route path="/settings/*" element={<Settings />} />
        </Route>
        <Route path="*" element={<Navigate to={isAuthenticated ? "/connections" : "/"} replace />} />
      </Routes>
      <ToastContainer position="bottom-right" />
    </PlanProvider>
  );
}
