import { parseAuthReturn, type AuthReturn } from "../shared/auth-return";
import { holdRequests } from "./api";

// Read the sign-in return once, at startup, and remove the tokens from the
// address bar before anything renders or sends requests.
let pending: AuthReturn | null = parseAuthReturn(location.hash);
if (pending) history.replaceState(null, "", location.pathname + location.search);

// For a Google return, hold every other request until App has finished the
// sign-in (it navigates away on success; on failure it calls releaseRequests).
let release: () => void = () => {};
if (pending?.kind === "oauth") holdRequests(new Promise<void>((r) => (release = r)));
export function releaseRequests() {
  release();
}

export function peekAuthReturn() {
  return pending;
}
export function takeAuthReturn(kind: AuthReturn["kind"] | AuthReturn["kind"][]) {
  const kinds = Array.isArray(kind) ? kind : [kind];
  if (!pending || !kinds.includes(pending.kind)) return null;
  const value = pending;
  pending = null;
  return value;
}

// Remember whether a Google sign-in was started from the partner view.
const KEY = "nowro-signin-from";
export function rememberSignInStart(partner: boolean, lang: string) {
  try { sessionStorage.setItem(KEY, JSON.stringify({ partner, lang })); } catch { /* storage blocked */ }
}
export function takeSignInStart(): { partner: boolean; lang: string | null } {
  try {
    const v = JSON.parse(sessionStorage.getItem(KEY) || "null");
    sessionStorage.removeItem(KEY);
    return { partner: !!v?.partner, lang: typeof v?.lang === "string" ? v.lang : null };
  } catch { return { partner: false, lang: null }; }
}
