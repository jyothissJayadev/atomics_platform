import api from "./api";

export const googleLoginApi = (token) =>
  api.post("/auth/google-login", { token });

export const requestPhoneVerificationApi = (phone) => {
  const googleCredential = sessionStorage.getItem("registrationGoogleCredential");
  return api.post("/auth/request-phone-verification", { phone, googleCredential });
};

export const verifyPhoneOtpApi = (requestId, code) =>
  api.post("/auth/verify-phone-otp", { requestId, code });

export const getMeApi = () => api.get("/auth/me");

export const updateMeApi = (updates) => api.patch("/auth/me", updates);
