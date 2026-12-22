import { useState, useRef, useEffect } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import { motion as Motion, AnimatePresence } from "framer-motion";
import {
  Link2,
  Phone,
  Inbox,
  FileText,
  UserCircle,
  HelpCircle,
  Info,
  ArrowUpCircle,
  LogOut,
  Brain,
  ChevronRight as ChevronIcon,
  ChevronDown,
  Building2,
  PanelLeftClose,
  PanelLeftOpen,
} from "lucide-react";
import { useSelector } from "react-redux";
import { logoutSession } from "../Api/api";
import { usePlanModal } from "../context/PlanContext";
import { usePlan } from "../hooks/usePlan";

function useIsMobile(breakpoint = 1024) {
  const [isMobile, setIsMobile] = useState(
    typeof window !== "undefined" ? window.innerWidth < breakpoint : false
  );
  useEffect(() => {
    const fn = () => setIsMobile(window.innerWidth < breakpoint);
    window.addEventListener("resize", fn);
    return () => window.removeEventListener("resize", fn);
  }, [breakpoint]);
  return isMobile;
}

const Sidebar = ({ mobileOpen, onMobileClose }) => {
  const [isCollapsed, setIsCollapsed] = useState(() => {
    const saved = localStorage.getItem("atomics:sidebar-collapsed") ?? localStorage.getItem("velocity:sidebar-collapsed");
    return saved === "true";
  });
  const [isHovered, setIsHovered] = useState(false);
  const [ignoreHoverUntilLeave, setIgnoreHoverUntilLeave] = useState(false);
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);

  const leaveTimerRef = useRef(null);

  const isMobile = useIsMobile();
  const location = useLocation();
  const navigate = useNavigate();
  const menuRef = useRef(null);
  const userButtonRef = useRef(null);
  const { user } = useSelector((state) => state.auth);
  const studio = useSelector((state) => state.auth.studio);
  const { openUpgrade } = usePlanModal();
  const { tier, isPaid } = usePlan();

  // Clear hover timers on unmount
  useEffect(() => {
    return () => {
      if (leaveTimerRef.current) clearTimeout(leaveTimerRef.current);
    };
  }, []);

  // Close mobile sidebar on route change
  useEffect(() => {
    if (isMobile && mobileOpen) {
      onMobileClose?.();
    }
  }, [location.pathname]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (
        menuRef.current &&
        !menuRef.current.contains(event.target) &&
        userButtonRef.current &&
        !userButtonRef.current.contains(event.target)
      ) {
        setShowProfileMenu(false);
      }
    };
    const handleEscape = (event) => {
      if (event.key !== "Escape") return;
      if (showLogoutConfirm) setShowLogoutConfirm(false);
      else if (showProfileMenu) {
        setShowProfileMenu(false);
        userButtonRef.current?.focus();
      } else if (mobileOpen) onMobileClose?.();
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [mobileOpen, onMobileClose, showLogoutConfirm, showProfileMenu]);

  const handleMouseEnter = () => {
    if (leaveTimerRef.current) {
      clearTimeout(leaveTimerRef.current);
      leaveTimerRef.current = null;
    }
    if (!isMobile && isCollapsed && !ignoreHoverUntilLeave) {
      setIsHovered(true);
    }
  };

  const handleMouseLeave = () => {
    setIgnoreHoverUntilLeave(false);
    if (!isMobile) {
      leaveTimerRef.current = setTimeout(() => {
        setIsHovered(false);
      }, 150);
    }
  };

  const toggleCollapse = () => {
    const nextVal = !isCollapsed;
    setIsCollapsed(nextVal);
    setIsHovered(false);
    if (nextVal === true) {
      setIgnoreHoverUntilLeave(true);
    }
    localStorage.setItem("atomics:sidebar-collapsed", nextVal.toString());
  };

  const handleLogout = async () => {
    const impersonation = localStorage.getItem("impersonating");
    const returnToAdmin = impersonation && JSON.parse(impersonation).adminOrigin;
    await logoutSession();
    if (returnToAdmin) {
      window.location.assign(`${returnToAdmin}/users`);
      return;
    }
    navigate("/login", { replace: true });
  };

  const menuItems = [
    { path: "/connections", title: "Meta connections", icon: <Link2 size={15} strokeWidth={1.75} /> },
    { path: "/whatsapp/inbox", title: "Inbox", icon: <Inbox size={15} strokeWidth={1.75} /> },
    { path: "/whatsapp/templates", title: "Templates", icon: <FileText size={15} strokeWidth={1.75} /> },
    { path: "/whatsapp/numbers", title: "WhatsApp numbers", icon: <Phone size={15} strokeWidth={1.75} /> },
    {
      path: "/agents",
      title: "Agents",
      icon: <Brain size={15} strokeWidth={1.75} />,
      special: true,
    },
  ];

  const avatarUrl = user?.avatar || user?.picture || null;
  const initials = user?.name
    ? user.name
        .split(" ")
        .map((n) => n[0])
        .join("")
        .slice(0, 2)
    : "U";

  // Sidebar is effectively expanded if pinned open, hovered while collapsed, profile menu open, or on mobile
  const isExpanded = !isCollapsed || isHovered || showProfileMenu || isMobile;
  const isImpersonating = Boolean(localStorage.getItem("impersonating"));

  return (
    <>
      {/* Mobile backdrop */}
      <AnimatePresence>
        {isMobile && mobileOpen && (
          <Motion.div
            key="sidebar-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 bg-black/30 z-[90] lg:hidden"
            onClick={onMobileClose}
          />
        )}
      </AnimatePresence>

      {/* Logout confirmation overlay */}
      <AnimatePresence>
        {showLogoutConfirm && (
          <Motion.div
            key="logout-modal-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs"
            onClick={() => setShowLogoutConfirm(false)}
          >
            <Motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="logout-title"
              initial={{ scale: 0.95, y: 16, opacity: 0 }}
              animate={{ scale: 1, y: 0, opacity: 1 }}
              exit={{ scale: 0.95, y: 16, opacity: 0 }}
              transition={{ type: "spring", duration: 0.3 }}
              className="bg-white rounded-2xl shadow-2xl border border-slate-100 w-full max-w-[340px] p-5 relative overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Top gradient border accent */}
              <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-red-400 via-rose-500 to-amber-500" />

              <div className="flex flex-col items-center text-center mt-1">
                <div className="w-11 h-11 bg-rose-50 rounded-full flex items-center justify-center mb-3 text-rose-500 ring-4 ring-rose-50/50">
                  <LogOut size={20} className="stroke-[2.5]" />
                </div>

                <h3 id="logout-title" className="text-sm font-bold text-slate-900 tracking-tight mb-1.5">
                  {isImpersonating ? "Confirm exit from impersonation" : "Confirm Log Out"}
                </h3>

                <p className="text-xs text-slate-500 leading-relaxed mb-5 px-1">
                  {isImpersonating
                    ? "End this session and return to the admin app."
                    : "Sign out of your studio workspace?"}
                </p>

                <div className="flex items-center gap-2.5 w-full">
                  <button
                    onClick={() => setShowLogoutConfirm(false)}
                    className="flex-1 py-2 px-3 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 active:bg-slate-300 rounded-lg transition-all duration-200 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleLogout}
                    className="flex-1 py-2 px-3 text-xs font-semibold text-white bg-slate-900 hover:bg-indigo-600 active:scale-[0.98] shadow-md shadow-slate-900/10 rounded-lg transition-all duration-200 cursor-pointer"
                  >
                    {isImpersonating ? "Exit impersonation" : "Log out"}
                  </button>
                </div>
              </div>
            </Motion.div>
          </Motion.div>
        )}
      </AnimatePresence>

      {/* Aside */}
      <Motion.aside
        key={isMobile ? "mobile" : "desktop"}
        inert={isMobile && !mobileOpen}
        initial={isMobile ? { x: -240 } : false}
        animate={
          isMobile
            ? { x: mobileOpen ? 0 : -240 }
            : { width: isExpanded ? 240 : 64 }
        }
        transition={{ duration: 0.28, ease: [0.4, 0, 0.2, 1] }}
        style={isMobile ? { width: 240 } : {}}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
        className={`${
          isMobile ? "fixed inset-y-0 left-0 z-[100]" : "relative"
        } flex shrink-0 flex-col h-full bg-white border-r border-slate-200 select-none`}
      >
        {/* Content container with overflow-hidden for butter-smooth edge clipping */}
        <div className="flex-1 flex flex-col min-h-0 w-full overflow-hidden">
          {/* Brand */}
          <div className="h-14 flex items-center justify-between px-4 border-b border-slate-50 flex-shrink-0 overflow-hidden">
            <div className="flex items-center">
              <div className="w-8 h-8 flex items-center justify-center flex-shrink-0">
                <img
                  src="/logo.png"
                  alt=""
                  className="w-6 h-6 object-contain"
                />
              </div>

              <span
                className={`ml-3 font-bold text-sm tracking-tight text-slate-900 uppercase whitespace-nowrap transition-opacity duration-200 ${
                  isExpanded ? "opacity-100" : "opacity-0 pointer-events-none"
                }`}
              >
                Agentic Bot
              </span>
            </div>

            {!isMobile && (
              <button
                onClick={toggleCollapse}
                aria-label={isCollapsed ? "Pin sidebar" : "Collapse sidebar"}
                title={isCollapsed ? "Pin sidebar" : "Collapse sidebar"}
                className={`w-7 h-7 rounded-full border border-slate-200/90 bg-white hover:bg-slate-50 text-slate-500 hover:text-slate-900 flex items-center justify-center transition-all duration-150 cursor-pointer flex-shrink-0 shadow-2xs ${isExpanded ? "" : "absolute left-[18px] top-3 opacity-0 focus-visible:opacity-100"}`}
              >
                {isCollapsed ? (
                  <PanelLeftOpen size={14} strokeWidth={1.75} />
                ) : (
                  <PanelLeftClose size={14} strokeWidth={1.75} />
                )}
              </button>
            )}
          </div>

          {/* Navigation */}
          <nav className="flex-1 px-2.5 py-4 space-y-1.5 overflow-y-auto overflow-x-hidden no-scrollbar">
            {menuItems.map((item) => {
              const isActive = location.pathname.startsWith(item.path);

              return (
                <NavLink
                  key={item.path}
                  to={item.path}
                  className="block relative group"
                >
                  <div
                    className={`flex items-center h-10 px-2 rounded-lg transition-colors duration-150 ${
                      item.special
                        ? isActive
                          ? "bg-violet-50 text-violet-600"
                          : "text-slate-500 hover:bg-violet-50/60 hover:text-violet-600"
                        : isActive
                        ? "bg-indigo-50 text-indigo-600"
                        : "text-slate-500 hover:bg-slate-50 hover:text-slate-900"
                    }`}
                  >
                    <div className="w-7 h-7 flex items-center justify-center flex-shrink-0 text-slate-500">
                      {item.icon}
                    </div>

                    <div
                      className={`min-w-0 flex-1 ml-3 flex items-center justify-between transition-opacity duration-200 overflow-hidden ${
                        isExpanded ? "opacity-100" : "opacity-0 pointer-events-none"
                      }`}
                    >
                      <span className="text-[13px] font-medium tracking-tight truncate whitespace-nowrap">
                        {item.title}
                      </span>

                      {isActive && (
                        <div
                          className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ml-2 ${
                            item.special ? "bg-violet-600" : "bg-indigo-600"
                          }`}
                        />
                      )}
                    </div>
                  </div>
                </NavLink>
              );
            })}
          </nav>

          {/* User section button */}
          <div className="p-2.5 border-t border-slate-100 mt-auto flex-shrink-0">
            <button
              ref={userButtonRef}
              onClick={() => setShowProfileMenu(!showProfileMenu)}
              aria-label="Account details"
              aria-expanded={showProfileMenu}
              className="flex items-center h-11 w-full px-2 rounded-lg hover:bg-slate-50 transition-colors duration-150 cursor-pointer overflow-hidden"
            >
              <div className="w-7 h-7 rounded-full overflow-hidden bg-indigo-600 flex items-center justify-center flex-shrink-0 text-white text-[10px] font-bold">
                {avatarUrl ? (
                  <img
                    src={avatarUrl}
                    alt={user?.name}
                    className="w-full h-full object-cover"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <span className="uppercase">{initials}</span>
                )}
              </div>

              <div
                className={`min-w-0 flex-1 ml-3 flex items-center justify-between transition-opacity duration-200 overflow-hidden ${
                  isExpanded ? "opacity-100" : "opacity-0 pointer-events-none"
                }`}
              >
                <div className="min-w-0 flex-1 flex flex-col text-left">
                  <span className="text-xs font-semibold text-slate-900 truncate whitespace-nowrap">
                    {user?.name || "User"}
                  </span>
                  <span className="text-[10px] text-slate-400 font-medium truncate whitespace-nowrap">
                    {user?.email || "Free Plan"}
                  </span>
                </div>
                <ChevronDown size={13} strokeWidth={1.75} className="text-slate-400 flex-shrink-0 ml-1.5" />
              </div>
            </button>
          </div>
        </div>

        {/* Account Menu Overlay - outside overflow-hidden so it is never clipped */}
        <AnimatePresence>
          {showProfileMenu && (
            <Motion.div
              ref={menuRef}
              initial={{ opacity: 0, y: 10, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.95 }}
              transition={{ duration: 0.15 }}
              className="absolute bottom-16 left-3 w-64 max-w-[calc(100vw-1.5rem)] bg-white border border-slate-200 rounded-xl shadow-xl py-2 z-[130]"
            >
              {/* User & Studio Header */}
              <div className="px-4 py-3 mb-1 border-b border-slate-100">
                <div className="flex items-center gap-2.5">
                  <div className="flex-shrink-0 w-8 h-8 rounded-full overflow-hidden bg-indigo-600 flex items-center justify-center text-white text-[11px] font-bold">
                    {avatarUrl ? (
                      <img
                        src={avatarUrl}
                        alt={user?.name}
                        className="w-full h-full object-cover"
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      <span className="uppercase">{initials}</span>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-slate-900 truncate">
                      {user?.name || "User"}
                    </p>
                    <p className="text-[11px] text-slate-400 truncate font-medium">
                      {user?.email}
                    </p>
                  </div>
                </div>

                {studio?.name && (
                  <div className="mt-2.5 flex items-center gap-2 px-2.5 py-1.5 bg-slate-50 border border-slate-100 rounded-lg">
                    <Building2 size={13} className="text-indigo-500 flex-shrink-0" />
                    <div className="min-w-0 flex-1">
                      <p className="text-[11px] font-semibold text-slate-700 truncate leading-tight">
                        {studio.name}
                      </p>
                      {studio.role && (
                        <p className="text-[9px] text-slate-400 font-medium uppercase tracking-wider leading-tight capitalize">
                          {studio.role}
                        </p>
                      )}
                    </div>
                  </div>
                )}
              </div>

              <div className="pb-2 mb-2 border-b border-slate-100">
                <MenuOption
                  icon={<UserCircle size={15} strokeWidth={1.75} />}
                  label="Account"
                  onClick={() => {
                    setShowProfileMenu(false);
                    navigate("/settings/profile");
                  }}
                />
                <MenuOption
                  icon={<HelpCircle size={15} strokeWidth={1.75} />}
                  label="Get help"
                  onClick={() => {
                    setShowProfileMenu(false);
                    navigate("/settings/help");
                  }}
                />
                <MenuOption
                  icon={<Info size={15} strokeWidth={1.75} />}
                  label="Learn more"
                  showChevron
                  onClick={() => {
                    setShowProfileMenu(false);
                    navigate("/learn-more");
                  }}
                />
              </div>

              <div className="pb-2 mb-2 border-b border-slate-100">
                {!isPaid && (
                  <MenuOption
                    icon={<ArrowUpCircle size={15} strokeWidth={1.75} />}
                    label="Upgrade plan"
                    onClick={() => {
                      setShowProfileMenu(false);
                      openUpgrade();
                    }}
                  />
                )}
                {isPaid && (
                  <MenuOption
                    icon={<ArrowUpCircle size={15} strokeWidth={1.75} />}
                    label={`Plan: ${tier === "studio" ? "Studio" : tier === "agency" ? "Agency" : tier}`}
                    onClick={() => {
                      setShowProfileMenu(false);
                      navigate("/settings/billing");
                    }}
                  />
                )}
              </div>

              <div className="pt-1">
                <MenuOption
                  icon={<LogOut size={15} strokeWidth={1.75} />}
                  label={isImpersonating ? "Exit impersonation" : "Log out"}
                  className="text-red-500 hover:bg-red-50"
                  onClick={() => {
                    setShowProfileMenu(false);
                    setShowLogoutConfirm(true);
                  }}
                />
              </div>
            </Motion.div>
          )}
        </AnimatePresence>
      </Motion.aside>
    </>
  );
};

const MenuOption = ({ icon, label, className = "", showChevron = false, onClick }) => (
  <button
    onClick={onClick}
    className={`flex items-center justify-between w-full px-4 py-2 text-[13px] text-slate-600 hover:bg-slate-50 transition-colors group ${className}`}
  >
    <div className="flex items-center gap-3">
      <span className="text-slate-400 group-hover:text-slate-600">{icon}</span>
      <span>{label}</span>
    </div>
    {showChevron && <ChevronIcon size={13} className="text-slate-300" />}
  </button>
);

export default Sidebar;
