// Browser-side example. Keep the short-lived access token in memory,
// not localStorage. The refresh token is an HttpOnly cookie managed by the server.

let accessToken = null;
let refreshInFlight = null;

export function setAccessToken(token) {
  accessToken = token;
}

export function clearAccessToken() {
  accessToken = null;
}

async function refreshAccessToken(baseUrl) {
  if (!refreshInFlight) {
    refreshInFlight = fetch(`${baseUrl}/auth/refresh`, {
      method: "POST",
      credentials: "include"
    })
      .then(async (response) => {
        if (!response.ok) throw new Error("Session expired; please sign in again");
        const data = await response.json();
        accessToken = data.accessToken;
        return accessToken;
      })
      .finally(() => {
        refreshInFlight = null;
      });
  }
  return refreshInFlight;
}

export async function apiFetch(path, options = {}, baseUrl = "") {
  const send = () => {
    const headers = new Headers(options.headers || {});
    if (accessToken) headers.set("Authorization", `Bearer ${accessToken}`);
    if (options.body && !headers.has("Content-Type")) {
      headers.set("Content-Type", "application/json");
    }

    return fetch(`${baseUrl}${path}`, {
      ...options,
      headers,
      credentials: "include"
    });
  };

  let response = await send();
  if (response.status !== 401 || path.startsWith("/auth/")) return response;

  try {
    await refreshAccessToken(baseUrl);
    response = await send();
    return response;
  } catch (error) {
    clearAccessToken();
    throw error;
  }
}
