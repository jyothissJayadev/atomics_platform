import PrivacySection from "./components/PrivacySection";
import { Routes, Route, Navigate } from "react-router-dom";
import SettingsNav from "./components/SettingsNav";
import ProfileSection from "./components/ProfileSection";
import TeamSection from "./components/TeamSection";
import StudioSection from "./components/StudioSection";
import BillingSection from "./components/BillingSection";
import RequestsSection from "./components/RequestsSection";
import GetHelpSection from "./components/GetHelpSection";

const Settings = () => {
  return (
    <div className="w-full max-w-5xl mx-auto px-4 md:px-8 py-6 md:py-10 animate-in fade-in duration-700">
      <div className="flex flex-col md:flex-row gap-6 md:gap-10">
        <SettingsNav />

        <div className="flex-1 min-w-0 pt-2 md:pt-10 min-h-[500px]">
          <Routes>
            <Route index element={<Navigate to="profile" replace />} />
            <Route path="profile" element={<ProfileSection />} />
            <Route path="team" element={<TeamSection />} />
            <Route path="studio" element={<StudioSection />} />
            <Route path="billing" element={<BillingSection />} />
            <Route path="requests" element={<RequestsSection />} />
            <Route path="privacy" element={<PrivacySection />} />
            <Route path="help" element={<GetHelpSection />} />
          </Routes>
        </div>
      </div>
    </div>
  );
};

export default Settings;
