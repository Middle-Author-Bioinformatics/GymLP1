const base = (import.meta.env.VITE_COACH_API_URL ?? "").replace(/\/$/, "");
const auth = (import.meta.env.VITE_COACH_COGNITO_URL ?? "").replace(/\/$/, "");
const client = import.meta.env.VITE_COACH_CLIENT_ID ?? "";
const redirect = window.location.origin + "/";
export const configured = Boolean(base && auth && client);
const tokenKey = "iron-lion-access";
const encode = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
export function signedIn() {
  return Boolean(sessionStorage.getItem(tokenKey));
}
export async function login() {
  const verifier = encode(crypto.getRandomValues(new Uint8Array(48)));
  const state = encode(crypto.getRandomValues(new Uint8Array(24)));
  sessionStorage.setItem("iron-lion-verifier", verifier);
  sessionStorage.setItem("iron-lion-state", state);
  const challenge = encode(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)),
    ),
  );
  const params = new URLSearchParams({
    client_id: client,
    response_type: "code",
    redirect_uri: redirect,
    scope: "openid email",
    state,
    code_challenge: challenge,
    code_challenge_method: "S256",
  });
  window.location.assign(auth + "/oauth2/authorize?" + params);
}
export async function finishLogin() {
  const p = new URLSearchParams(window.location.search);
  if (!p.has("code") && !p.has("error")) return;
  const verifier = sessionStorage.getItem("iron-lion-verifier");
  const state = sessionStorage.getItem("iron-lion-state");
  sessionStorage.removeItem("iron-lion-verifier");
  sessionStorage.removeItem("iron-lion-state");
  history.replaceState({}, "", redirect);
  if (!verifier || !state || p.get("state") !== state || !p.get("code"))
    throw new Error("Sign-in could not be verified. Please try again.");
  const body = new URLSearchParams({
    grant_type: "authorization_code",
    client_id: client,
    redirect_uri: redirect,
    code: p.get("code")!,
    code_verifier: verifier,
  });
  const response = await fetch(auth + "/oauth2/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body,
  });
  if (!response.ok) throw new Error("Sign-in failed. Please try again.");
  const data = await response.json();
  sessionStorage.setItem(tokenKey, data.access_token);
}
export function logout() {
  sessionStorage.removeItem(tokenKey);
  window.location.assign(
    auth +
      "/logout?" +
      new URLSearchParams({ client_id: client, logout_uri: redirect }),
  );
}
export async function request<T>(path: string, data?: object): Promise<T> {
  const response = await fetch(base + path, {
    method: data === undefined ? "GET" : "POST",
    headers: {
      authorization: "Bearer " + sessionStorage.getItem(tokenKey),
      "content-type": "application/json",
    },
    body: data === undefined ? undefined : JSON.stringify(data),
  });
  if (response.status === 401) {
    sessionStorage.removeItem(tokenKey);
    throw new Error("Your session expired. Sign in again.");
  }
  const result = await response.json();
  if (!response.ok) throw new Error(result.message || "Request failed");
  return result as T;
}
