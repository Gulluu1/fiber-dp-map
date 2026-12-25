// Login token ke saath API call karne ka saajha tareeka (browser wala hissa).
// Token sirf is tab ke sessionStorage mein rehta hai — browser band
// karte hi khatam, phir login karna padta hai.

export const SESSION_TOKEN_KEY = "sessionToken";

export function saveSessionToken(token: string) {
  sessionStorage.setItem(SESSION_TOKEN_KEY, token);
}

export function clearSessionToken() {
  sessionStorage.removeItem(SESSION_TOKEN_KEY);
}

export function hasSessionToken(): boolean {
  return Boolean(sessionStorage.getItem(SESSION_TOKEN_KEY));
}

export async function authFetch(
  input: string,
  init: RequestInit = {}
): Promise<Response> {
  const token =
    typeof window !== "undefined"
      ? sessionStorage.getItem(SESSION_TOKEN_KEY)
      : null;
  const headers = new Headers(init.headers || {});
  if (token) headers.set("Authorization", `Bearer ${token}`);
  headers.delete("x-user-role");
  const res = await fetch(input, { ...init, headers });
  // Token khatam/galat — saaf karke login page par bhejo.
  if (res.status === 401 && typeof window !== "undefined") {
    clearSessionToken();
    sessionStorage.removeItem("userRole");
    if (!window.location.pathname.startsWith("/login")) {
      window.location.href = "/login";
    }
  }
  return res;
}
