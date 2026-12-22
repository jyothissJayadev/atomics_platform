import { NavLink, useLocation } from "react-router-dom";
import { Shield, User, Users, CreditCard, Inbox, LifeBuoy, Building2 } from "lucide-react";

const navItems = [
  { path: "/settings/profile",      label: "Profile",     icon: User },
  { path: "/settings/team",         label: "Team",         icon: Users },
  { path: "/settings/studio",       label: "Studio",       icon: Building2 },
  { path: "/settings/billing",      label: "Billing",      icon: CreditCard },
  { path: "/settings/requests",     label: "Requests",     icon: Inbox },
  { path: "/settings/privacy", label: "Privacy and data", icon: Shield },
  { path: "/settings/help",         label: "Get Help",     icon: LifeBuoy },
];

const SettingsNav = () => {
  const location = useLocation();
  return (
    <nav className="w-full md:w-52 flex-shrink-0 pt-0 md:pt-10 pb-4 md:pb-0 pr-0 md:pr-4 sticky top-0 md:top-0 self-start h-auto md:h-[calc(100vh-80px)] bg-[#FCFCFD] md:bg-transparent z-40 border-b border-zinc-100 md:border-b-0 mb-4 md:mb-0">
      <p className="hidden md:block px-3 mb-3 text-[10px] font-bold text-zinc-500 uppercase tracking-[0.15em]">
        Settings
      </p>
      <div className="flex flex-row md:flex-col gap-1 md:gap-0 md:space-y-0.5 overflow-x-auto no-scrollbar pb-1 md:pb-0">
        {/* eslint-disable-next-line no-unused-vars */}
        {navItems.map(({ path, label, icon: Icon }) => {
          const isActive = location.pathname === path || location.pathname.startsWith(path);
          return (
            <NavLink key={path} to={path} className="block group relative flex-shrink-0 whitespace-nowrap">
              <div
                className={`flex items-center gap-3 px-3 py-2 rounded-md transition-all duration-150 ${
                  isActive
                    ? "bg-indigo-50 text-indigo-600"
                    : "text-zinc-600 hover:bg-slate-50 hover:text-zinc-900"
                }`}
              >
                <Icon size={15} className="flex-shrink-0" />
                <span className="text-[13px] font-medium tracking-tight">{label}</span>
                {isActive && (
                  <div className="ml-auto w-1 h-1 rounded-full bg-indigo-600" />
                )}
              </div>
            </NavLink>
          );
        })}
      </div>
    </nav>
  );
};

export default SettingsNav;
