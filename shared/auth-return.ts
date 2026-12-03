// Classifies what Supabase put in the URL fragment when it sent the browser
// back to NOWRO:
//  - Google (OAuth implicit flow): access_token + refresh_token, no "type".
//  - Email link: access_token + refresh_token + type=signup|magiclink|email.
//  - An error from either.
// Exactly one place in the app reads and clears the fragment, so the Google
// return and the email-link confirmation can no longer steal it from each other.
export type AuthReturn =
  | { kind: "oauth"; access_token: string; refresh_token: string }
  | { kind: "email"; access_token: string; refresh_token: string }
  | { kind: "error" };

export function parseAuthReturn(hash: string): AuthReturn | null {
  const params = new URLSearchParams(String(hash || "").replace(/^#/, ""));
  if (!["access_token", "refresh_token", "error", "error_code"].some((k) => params.has(k))) return null;
  if (params.has("error") || params.has("error_code")) return { kind: "error" };
  const access_token = params.get("access_token") || "";
  const refresh_token = params.get("refresh_token") || "";
  if (!access_token || !refresh_token) return { kind: "error" };
  const type = params.get("type");
  if (!type) return { kind: "oauth", access_token, refresh_token };
  if (["signup", "magiclink", "email"].includes(type)) return { kind: "email", access_token, refresh_token };
  return { kind: "error" }; // recovery, invite and other link types are not sign-ins here
}

// Where to show the account after a Google sign-in completes.
export function afterSignInUrl(lang: string, partner: boolean) {
  return `/${lang === "ko" ? "ko" : "en"}/?tab=TODAY&login=1${partner ? "&account=partner" : ""}`;
}
