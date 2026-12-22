import { NavLink, useNavigate } from "react-router-dom";
import { useDispatch } from "react-redux";
import { AlertTriangle, CreditCard, KeyRound, LifeBuoy, LogOut, Users } from "lucide-react";
import { logout } from "../store/slices/adminAuth.slice";
import { disconnectAdminSocket } from "../socket";

const items = [
  ["/users", "Users", Users],
  ["/plans", "Plans and payments", CreditCard],
  ["/otp", "Login codes", KeyRound],
  ["/support", "Support", LifeBuoy],
  ["/app/failure", "Error logs", AlertTriangle],
];

export default function Sidebar() {
  const dispatch = useDispatch();
  const navigate = useNavigate();

  function signOut() {
    disconnectAdminSocket();
    dispatch(logout());
    navigate("/login", { replace: true });
  }

  return (
    <aside className="flex h-full w-52 flex-col border-r border-white/10 p-4">
      <p className="mb-7 px-2 pt-2 text-sm font-semibold">Agentic Bot Admin</p>
      <nav className="space-y-1">
        {items.map(([path, label, Icon]) => (
          <NavLink key={path} to={path} className={({ isActive }) =>
            `flex items-center gap-2 rounded px-2 py-2 text-sm ${isActive ? "bg-white/15" : "text-zinc-300 hover:bg-white/10"}`
          }>
            <Icon size={16} /> {label}
          </NavLink>
        ))}
      </nav>
      <button className="mt-auto flex items-center gap-2 px-2 py-2 text-left text-sm" onClick={signOut}>
        <LogOut size={16} /> Sign out
      </button>
    </aside>
  );
}
