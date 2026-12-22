import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import { loginAdminApi, getAdminProfileApi } from "../../api/admin.api";

/* ==========================
   LOAD FROM STORAGE
========================== */
const storedAccessToken = localStorage.getItem("adminAccessToken");
const storedRefreshToken = localStorage.getItem("adminRefreshToken");

/* ==========================
   LOGIN
========================== */
export const loginAdmin = createAsyncThunk(
  "admin/login",
  async (credentials, thunkAPI) => {
    try {
      return await loginAdminApi(credentials);
    } catch (err) {
      return thunkAPI.rejectWithValue(
        err.response?.data?.message || "Login failed",
      );
    }
  },
);

/* ==========================
   CHECK AUTH (ON APP LOAD)
========================== */
export const checkAdminAuth = createAsyncThunk(
  "admin/checkAuth",
  async (_, thunkAPI) => {
    try {
      return await getAdminProfileApi();
    } catch (err) {
      return thunkAPI.rejectWithValue("Not authenticated");
    }
  },
);

const adminAuthSlice = createSlice({
  name: "adminAuth",
  initialState: {
    accessToken: storedAccessToken || null,
    refreshToken: storedRefreshToken || null,
    user: null,
    loading: false,
    isAuthenticated: !!storedAccessToken,
    error: null,
  },
  reducers: {
    logout: (state) => {
      state.accessToken = null;
      state.refreshToken = null;
      state.user = null;
      state.isAuthenticated = false;

      localStorage.removeItem("adminAccessToken");
      localStorage.removeItem("adminRefreshToken");
    },
    setAccessToken: (state, action) => {
      state.accessToken = action.payload;
      state.isAuthenticated = true;
      localStorage.setItem("adminAccessToken", action.payload);
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(loginAdmin.fulfilled, (state, action) => {
        state.accessToken = action.payload.accessToken;
        state.refreshToken = action.payload.refreshToken;
        state.isAuthenticated = true;

        localStorage.setItem("adminAccessToken", action.payload.accessToken);
        localStorage.setItem("adminRefreshToken", action.payload.refreshToken);
      })
      .addCase(checkAdminAuth.fulfilled, (state, action) => {
        state.user = action.payload;
        state.isAuthenticated = true;
      })
      .addCase(checkAdminAuth.rejected, (state) => {
        state.isAuthenticated = false;
      });
  },
});

export const { logout, setAccessToken } = adminAuthSlice.actions;

export default adminAuthSlice.reducer;
