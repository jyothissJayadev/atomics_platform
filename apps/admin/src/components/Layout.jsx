import { Outlet } from "react-router-dom";
import Sidebar from "./Sidebar";
import OtpMonitor from "./OtpMonitor";

export default function Layout() {
  return (
    <div className="flex h-screen w-screen overflow-hidden bg-[#080808] text-white">
      {/* Sidebar stays fixed */}
      <div className="h-full flex-shrink-0">
        <Sidebar />
      </div>

      {/* Main content area */}
      <main className="flex-1 h-full overflow-y-auto bg-[#080808]">
        <div className="max-w-[1600px] mx-auto p-4 md:p-8 min-h-full flex flex-col">
          <div className="flex-1">
            <Outlet />
          </div>
        </div>
      </main>

      {/* Real-time OTP notifications */}
      <OtpMonitor />
    </div>
  );
}
