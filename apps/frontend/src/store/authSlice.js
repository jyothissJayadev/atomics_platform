import { createSlice } from "@reduxjs/toolkit";

const storedUser = localStorage.getItem("user");

const initialState = {
  user: storedUser ? JSON.parse(storedUser) : null,
  isAuthenticated: !!storedUser,
  loading: true,
  // Plan & studio — populated from /api/auth/me after login
  plan: null,
  studio: null,
  usage: null,
  limits: null,
};

const authSlice = createSlice({
  name: "auth",
  initialState,
  reducers: {
    setAuth(state, action) {
      state.user = action.payload.user;
      state.isAuthenticated = true;
      state.loading = false;
      if (action.payload.plan    !== undefined) state.plan    = action.payload.plan;
      if (action.payload.studio  !== undefined) state.studio  = action.payload.studio;
      if (action.payload.usage   !== undefined) state.usage   = action.payload.usage;
      if (action.payload.limits  !== undefined) state.limits  = action.payload.limits;
      localStorage.setItem("user", JSON.stringify(action.payload.user));
    },

    // Call after Razorpay payment success or any plan change
    setPlanData(state, action) {
      if (action.payload.plan    !== undefined) state.plan    = action.payload.plan;
      if (action.payload.studio  !== undefined) state.studio  = action.payload.studio;
      if (action.payload.usage   !== undefined) state.usage   = action.payload.usage;
      if (action.payload.limits  !== undefined) state.limits  = action.payload.limits;
    },

    clearAuth(state) {
      state.user = null;
      state.isAuthenticated = false;
      state.loading = false;
      state.plan   = null;
      state.studio = null;
      state.usage  = null;
      state.limits = null;
      localStorage.removeItem("user");
    },

    finishAuthCheck(state) {
      state.loading = false;
    },
  },
});

export const { setAuth, setPlanData, clearAuth, finishAuthCheck } = authSlice.actions;
export default authSlice.reducer;
