import api from "./api";

export const loginAdminApi        = async (data)       => { const r = await api.post("/admin/login", data);                                    return r.data; };
export const getPendingOtpsApi    = async ()           => { const r = await api.get("/admin/pending-otps");                                      return r.data; };
export const getAdminProfileApi   = async ()           => { const r = await api.get("/admin/me");                                               return r.data; };
export const getAdminUsersApi     = async ()           => { const r = await api.get("/admin/users");                                            return r.data; };
export const impersonateUserApi   = async (userId)     => { const r = await api.post(`/admin/impersonate/${userId}`);                           return r.data; };

// ── Plans ─────────────────────────────────────────────────────────────────────
export const getAdminPlansApi         = async ()                   => { const r = await api.get("/admin/plans");                                                                   return r.data; };
export const getPlanDetailApi         = async (userId)             => { const r = await api.get(`/admin/plans/${userId}`);                                                          return r.data; };
export const overridePlanApi          = async (userId, payload)    => { const r = await api.patch(`/admin/plans/${userId}`, payload);                                               return r.data; };

// ── Payments ──────────────────────────────────────────────────────────────────
export const getAdminPaymentsApi      = async (params)             => { const r = await api.get("/admin/payments", { params });                                                    return r.data; };

