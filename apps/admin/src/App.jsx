import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import Layout from "./components/Layout";
import ProtectedRoute from "./auth/ProtectedRoute";
import Login from "./pages/Login";
import Users from "./pages/users/Users";
import SupportTickets from "./pages/support/SupportTickets";
import Plans from "./pages/plans/Plans";
import OtpPage from "./pages/otp/OtpPage";
import NotFound from "./pages/NotFound";
import FailurePage from "./pages/app/FailurePage";

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/" element={<ProtectedRoute><Layout /></ProtectedRoute>}>
          <Route index element={<Navigate to="/users" replace />} />
          <Route path="users" element={<Users />} />
          <Route path="plans" element={<Plans />} />
          <Route path="otp" element={<OtpPage />} />
          <Route path="support" element={<SupportTickets />} />
          <Route path="app/support" element={<Navigate to="/support" replace />} />
          <Route path="app/failure" element={<FailurePage />} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
