import axios from "axios";
import { toast } from "react-toastify";
import { dispatch } from "../store/store";
import { setAuth, clearAuth } from "../store/authSlice";

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL,
});

const API_ROOT = () => import.meta.env.VITE_API_URL || "http://localhost:5000/api";

// Tracks whether we've already told the user the backend is unreachable, so
// a burst of parallel failed requests only fires one toast/banner instead of
// one per request. Cleared as soon as any request succeeds again.
let backendDown = false;

function isConnectivityFailure(error) {
  // No response at all = network error, timeout, server process down/restarting.
  // 5xx = server reached but erroring. Both mean "backend has an issue" from
  // the user's point of view, as opposed to a 4xx which is a normal app error.
  return !error.response || error.response.status >= 500;
}

function markBackendUp() {
  if (backendDown) {
    backendDown = false;
    window.dispatchEvent(new CustomEvent("backend:recovered"));
  }
}

function markBackendDown() {
  if (!backendDown) {
    backendDown = true;
    window.dispatchEvent(new CustomEvent("backend:unreachable"));
  }
  toast.error("Can't reach the server. Please check your connection and try again.", {
    toastId: "backend-unreachable",
  });
}

// Lightweight connectivity check used by manual "Retry" actions (e.g. the
// main-content error state). Hits /health directly, bypassing the `api`
// instance's /api-prefixed baseURL, and reuses the same up/down signalling
// as regular request traffic so the banner and content error stay in sync.
export async function pingServer() {
  const root = API_ROOT().replace(/\/api\/?$/, "");
  try {
    await axios.get(`${root}/health`, { timeout: 5000 });
    markBackendUp();
    return true;
  } catch (err) {
    if (isConnectivityFailure(err)) markBackendDown();
    return false;
  }
}

// ─── Token refresh ──────────────────────────────────────────────────────────
//
// Two layers of coordination keep a long-idle session from getting logged
// out by its own refresh flow:
//
//  1. Same-tab dedup (`inFlightRefresh`): if five components each hit a 401
//     around the same moment, they all await the *same* refresh call instead
//     of firing five requests.
//
//  2. Cross-tab dedup (Web Locks API): tabs of the same browser share one
//     `accessToken`/`refreshToken` pair in localStorage. Without a lock, two
//     tabs waking up at once (e.g. after hours idle) can both try to rotate
//     the same refresh token — one wins server-side, the other used to give
//     up after a fixed timeout and wipe localStorage, logging out the tab
//     that was actually about to succeed. `navigator.locks` makes every tab
//     queue for the same named lock, so only one ever makes the network
//     call; the rest just read the token it wrote.

const AUTH_REFRESH_LOCK = "atomics-auth-refresh";
let inFlightRefresh = null;

function performRefresh() {
  if (!inFlightRefresh) {
    inFlightRefresh = doRefresh().finally(() => {
      inFlightRefresh = null;
    });
  }
  return inFlightRefresh;
}

async function doRefresh() {
  const refreshTokenSnapshot = localStorage.getItem("refreshToken");

  const rotate = async () => {
    // Another tab may have already rotated this token while we were
    // waiting for the lock (or, without the Locks API, while this call was
    // queued behind the same-tab dedup above) — reuse its result instead of
    // racing a second rotation against an already-consumed token.
    const currentRT = localStorage.getItem("refreshToken");
    if (currentRT !== refreshTokenSnapshot) {
      const currentAT = localStorage.getItem("accessToken");
      if (currentAT) return currentAT;
    }

    try {
      const res = await axios.post(`${API_ROOT()}/auth/refresh-token`, {
        refreshToken: currentRT ?? refreshTokenSnapshot,
      });

      const { accessToken, refreshToken: newRefreshToken, user } = res.data;
      localStorage.setItem("accessToken", accessToken);
      if (newRefreshToken) localStorage.setItem("refreshToken", newRefreshToken);
      if (user) dispatch(setAuth({ user }));

      scheduleProactiveRefresh();
      return accessToken;
    } catch (err) {
      // Only force logout for genuine auth failures (401/403 = token
      // revoked/invalid, 400 = no refresh token to send at all). Network
      // errors / 5xx (backend restart, cold start, brief outage) must NOT
      // log the user out — the tokens are still valid and will work once
      // the backend answers again.
      const isAuthFailure = err?.response && err.response.status < 500;
      if (isAuthFailure) {
        dispatch(clearAuth());
        localStorage.clear();
        window.location.href = "/login";
      }
      throw err;
    }
  };

  if (typeof navigator !== "undefined" && navigator.locks?.request) {
    return navigator.locks.request(AUTH_REFRESH_LOCK, rotate);
  }
  // Web Locks unavailable (very old browser) — best effort, single tab only.
  return rotate();
}

// ─── Proactive refresh ──────────────────────────────────────────────────────
//
// Refreshing only ever happened reactively, on the first 401 after the
// access token had already expired. A tab left backgrounded for hours wakes
// up already-expired and has to win the refresh race before its first real
// request can succeed. Refreshing a few minutes ahead of expiry — while the
// tab is actually visible — means most tabs never enter that race at all.

const PROACTIVE_REFRESH_LEAD_MS = 5 * 60 * 1000;
let proactiveTimer = null;

function decodeJwtExpiry(token) {
  try {
    const payload = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    const { exp } = JSON.parse(atob(payload));
    return exp ? exp * 1000 : null;
  } catch {
    return null;
  }
}

function scheduleProactiveRefresh() {
  if (proactiveTimer) clearTimeout(proactiveTimer);
  if (localStorage.getItem("impersonating")) return;

  const token = localStorage.getItem("accessToken");
  const expiresAt = token && decodeJwtExpiry(token);
  if (!expiresAt) return;

  const delay = Math.max(0, expiresAt - Date.now() - PROACTIVE_REFRESH_LEAD_MS);
  proactiveTimer = setTimeout(() => {
    if (document.visibilityState === "visible") {
      performRefresh().catch(() => {});
    }
  }, delay);
}

function checkAndRefreshIfNearExpiry() {
  if (localStorage.getItem("impersonating")) return;
  const token = localStorage.getItem("accessToken");
  if (!token) return;

  const expiresAt = decodeJwtExpiry(token);
  if (expiresAt && expiresAt - Date.now() < PROACTIVE_REFRESH_LEAD_MS) {
    performRefresh()
      .then(scheduleProactiveRefresh)
      .catch(() => {});
  } else {
    scheduleProactiveRefresh();
  }
}

if (typeof document !== "undefined") {
  // Covers the common case directly: a tab that was backgrounded/suspended
  // for hours refreshes as soon as it becomes visible again, before it ever
  // issues a real request with an already-dead access token.
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") checkAndRefreshIfNearExpiry();
  });
  // A sibling tab rotating the token doesn't fire in the tab that made the
  // change, but does fire here — keep our own timer in sync with it.
  window.addEventListener("storage", (e) => {
    if (e.key === "accessToken") scheduleProactiveRefresh();
  });
  scheduleProactiveRefresh();
}

// Revokes just this session's refresh token server-side, then clears local
// state. Best-effort — if the request fails, we still log out locally.
export async function logoutSession() {
  const refreshToken = localStorage.getItem("refreshToken");
  if (proactiveTimer) clearTimeout(proactiveTimer);
  if (refreshToken) {
    try {
      await axios.post(`${API_ROOT()}/auth/logout`, { refreshToken });
    } catch {
      // Ignore — local logout proceeds regardless.
    }
  }
  localStorage.clear();
  dispatch(clearAuth());
}

// ─── Request/response interceptors ──────────────────────────────────────────

api.interceptors.request.use((config) => {
  const token = localStorage.getItem("accessToken");
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (res) => {
    markBackendUp();
    return res;
  },
  async (error) => {
    const originalRequest = error.config;

    if (isConnectivityFailure(error)) {
      markBackendDown();
    }

    if (error.response?.status === 401 && !originalRequest._retry) {
      // Impersonation sessions have no user refresh token. Don't attempt a
      // refresh (it would either fail or silently mint a stale real-user
      // identity) — just end the session and bounce back to the admin app.
      const imp = localStorage.getItem("impersonating");
      if (imp) {
        let adminOrigin = "";
        try { adminOrigin = JSON.parse(imp).adminOrigin || ""; } catch { /* ignore */ }
        localStorage.removeItem("accessToken");
        localStorage.removeItem("impersonating");
        window.location.href = adminOrigin ? `${adminOrigin}/users` : "/login";
        return Promise.reject(error);
      }

      originalRequest._retry = true;
      try {
        const accessToken = await performRefresh();
        originalRequest.headers.Authorization = `Bearer ${accessToken}`;
        return api(originalRequest);
      } catch (err) {
        return Promise.reject(err);
      }
    }

    // Broadcast plan limit errors so PlanProvider can intercept globally
    if (error.response?.status === 403 && error.response?.data?.upgradeRequired) {
      window.dispatchEvent(
        new CustomEvent("plan:limit-reached", { detail: error.response.data })
      );
    }

    return Promise.reject(error);
  },
);

export default api;
