import api from "./api";

// Failure Center data. Mirrors the never-throw style of aiApi.js: callers
// get a well-formed shape even when the request fails, with an `error`
// string to render an honest failure state.

export async function getErrorStats(since = "24h") {
  try {
    const res = await api.get("/admin/errors/stats", { params: { since } });
    return { ...res.data, error: null };
  } catch (err) {
    return {
      since,
      groups: 0,
      occurrences: 0,
      byStatus: {},
      bySeverity: {},
      byService: {},
      error: err?.response?.data?.error || err?.message || "Could not load stats.",
    };
  }
}

export async function listErrors(params = {}) {
  try {
    const res = await api.get("/admin/errors", { params });
    return { ...res.data, error: null };
  } catch (err) {
    return {
      items: [],
      total: 0,
      page: 1,
      pages: 0,
      retentionDays: 30,
      error: err?.response?.data?.error || err?.message || "Could not load the error log.",
    };
  }
}

export async function getErrorDetail(id) {
  try {
    const res = await api.get(`/admin/errors/${id}`);
    return { data: res.data, error: null };
  } catch (err) {
    return { data: null, error: err?.response?.data?.error || err?.message || "Could not load this error." };
  }
}

export async function updateError(id, patch) {
  try {
    const res = await api.patch(`/admin/errors/${id}`, patch);
    return { data: res.data, error: null };
  } catch (err) {
    return { data: null, error: err?.response?.data?.error || err?.message || "Could not update this error." };
  }
}

export async function updateErrorsBatch(ids, patch) {
  try {
    const res = await api.patch("/admin/errors/batch", { ids, ...patch });
    return { data: res.data, error: null };
  } catch (err) {
    return { data: null, error: err?.response?.data?.error || err?.message || "Could not update errors." };
  }
}
