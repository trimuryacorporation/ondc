// In development, Vite proxies /api and /ondc to Express. This also keeps
// staff cookies same-origin when Vite needs to move from port 3000 to 3001+.
const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || "").replace(/\/$/, "");

export async function readApiHealth() {
  const response = await fetch(`${API_BASE_URL}/api/health`, {
    headers: { Accept: "application/json" },
  });
  const body = await response.json();
  return { reachable: true, ...body };
}

export async function getOndcStatus() {
  const response = await fetch(`${API_BASE_URL}/api/ondc/status`, { headers: { Accept: "application/json" } });
  const body = await response.json();
  if (!response.ok) throw new Error(body.error?.message || "ONDC status could not be loaded.");
  return body;
}

export async function requestOndcSearch({ city, query = "", gps, signal }) {
  const response = await fetch(`${API_BASE_URL}/api/ondc/search`, {
    method: "POST",
    headers: { Accept: "application/json", "Content-Type": "application/json" },
    body: JSON.stringify({ city, query, gps }),
    signal,
  });
  const body = await response.json();
  if (!response.ok) {
    const error = new Error(body.error?.message || "ONDC search could not be completed.");
    error.code = body.error?.code || "ONDC_ERROR";
    error.status = response.status;
    throw error;
  }
  return body;
}

export async function readOndcSearch(transactionId, signal) {
  const response = await fetch(`${API_BASE_URL}/api/ondc/search/${encodeURIComponent(transactionId)}`, {
    headers: { Accept: "application/json" }, signal,
  });
  const body = await response.json();
  if (!response.ok) {
    const error = new Error(body.error?.message || "Search results could not be loaded.");
    error.status = response.status;
    error.code = body.error?.code;
    throw error;
  }
  return body;
}

export async function requestLoginOtp(phoneNumber) {
  const response = await fetch(`${API_BASE_URL}/api/auth/otp/request`, {
    method: "POST",
    headers: { Accept: "application/json", "Content-Type": "application/json" },
    body: JSON.stringify({ phoneNumber }),
  });
  const body = await response.json();

  if (!response.ok) {
    const error = new Error(body.error?.message || "We could not start phone verification.");
    error.code = body.error?.code || "AUTH_ERROR";
    error.status = response.status;
    throw error;
  }

  return body;
}

async function staffRequest(path, options = {}) {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    credentials: "include",
    headers: { Accept: "application/json", ...(options.body ? { "Content-Type": "application/json" } : {}), ...options.headers },
  });
  const body = await response.json();
  if (!response.ok) {
    const error = new Error(body.error?.message || "The request could not be completed.");
    error.status = response.status;
    error.code = body.error?.code;
    throw error;
  }
  return body;
}

export function loginStaff(credentials) {
  return staffRequest("/api/auth/login", { method: "POST", body: JSON.stringify(credentials) });
}

export function getStaffSession() {
  return staffRequest("/api/auth/me");
}

export function logoutStaff() {
  return staffRequest("/api/auth/logout", { method: "POST" });
}

export function listStaffUsers() {
  return staffRequest("/api/staff/users");
}

export function createStaffUser(user) {
  return staffRequest("/api/staff/users", { method: "POST", body: JSON.stringify(user) });
}

export function updateStaffUser(id, changes) {
  return staffRequest(`/api/staff/users/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(changes) });
}

export function getStaffOndcSummary() {
  return staffRequest("/api/staff/ondc-summary");
}
