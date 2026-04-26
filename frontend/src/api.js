export const API_BASE = "http://127.0.0.1:8000";

export function getToken() {
  return localStorage.getItem("access_token");
}

export function authHeaders(extra = {}) {
  const token = getToken();

  return {
    ...extra,
    Authorization: token ? `Bearer ${token}` : "",
  };
}

export async function authFetch(url, options = {}) {
  const token = getToken();

  const headers = {
    ...(options.headers || {}),
    Authorization: token ? `Bearer ${token}` : "",
  };

  const response = await fetch(url, {
    ...options,
    headers,
  });

  if (response.status === 401 || response.status === 403) {
    throw new Error("Not authorized. Please log in with the correct account.");
  }

  return response;
}