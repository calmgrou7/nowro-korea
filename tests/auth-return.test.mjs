import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseAuthReturn, afterSignInUrl } from "../shared/auth-return.ts";

test("Google returns, email links and errors are told apart so only one handler takes each", () => {
  const google = "#access_token=a1&expires_at=1&expires_in=3600&provider_token=p&refresh_token=r1&token_type=bearer";
  assert.deepEqual(parseAuthReturn(google), { kind: "oauth", access_token: "a1", refresh_token: "r1" });
  for (const type of ["signup", "magiclink", "email"])
    assert.deepEqual(parseAuthReturn(`#access_token=a&refresh_token=r&type=${type}`), { kind: "email", access_token: "a", refresh_token: "r" });
  for (const bad of ["#error=access_denied&error_description=x", "#access_token=only", "#access_token=a&refresh_token=r&type=recovery"])
    assert.deepEqual(parseAuthReturn(bad), { kind: "error" });
  assert.equal(parseAuthReturn("#live"), null);
  assert.equal(parseAuthReturn(""), null);
});

test("after Google sign-in the account opens in the right language and view", () => {
  assert.equal(afterSignInUrl("ko", false), "/ko/?tab=TODAY&login=1");
  assert.equal(afterSignInUrl("en", true), "/en/?tab=TODAY&login=1&account=partner");
  assert.equal(afterSignInUrl("ja", false), "/en/?tab=TODAY&login=1");
});

test("the app reads the sign-in fragment in exactly one place", () => {
  const app = readFileSync(new URL("../src/App.tsx", import.meta.url), "utf8");
  const email = readFileSync(new URL("../src/EmailLinkSignIn.tsx", import.meta.url), "utf8");
  assert.ok(!/location\.hash/.test(app), "App must not read location.hash directly");
  assert.ok(!/location\.hash/.test(email), "EmailLinkSignIn must not read location.hash directly");
  assert.ok(app.includes('takeAuthReturn("oauth")'));
  assert.ok(email.includes('takeAuthReturn(["email", "error"])'));
  const appImports = app.indexOf('from "./auth-return"'), emailImport = app.indexOf('from "./EmailLinkSignIn"');
  assert.ok(appImports > 0 && appImports < emailImport, "capture module loads before the email-link handler");
  const v4 = readFileSync(new URL("../public/web/v4/v4.mjs", import.meta.url), "utf8");
  assert.ok(v4.includes('"?tab=TODAY" + location.hash'), "v4 hands the fragment to the app unchanged");
});

test("v4 pages never write bare #anchors (the base href would send them to /web/v4/)", () => {
  for (const f of ["../public/web/v4/v4.mjs", "../public/web/v4/page.mjs"]) {
    const js = readFileSync(new URL(f, import.meta.url), "utf8");
    assert.ok(!/href="#/.test(js), f);
    assert.ok(js.includes("a[href^=\"#\"]") || js.includes("a[href^='#']"), f + " qualifies remaining anchors");
  }
});

test("Google sign-in without a refresh token is refused instead of creating a session that expires in an hour", async () => {
  const { Store } = await import("../server/store.mjs");
  const { AuthService } = await import("../server/auth.mjs");
  const store = new Store();
  try {
    const user = { id: "u1", email: "g@example.com", email_confirmed_at: new Date().toISOString() };
    const auth = new AuthService(store, { env: { SUPABASE_URL: "https://x.supabase.co", SUPABASE_PUBLISHABLE_KEY: "pk" }, clientFactory: () => ({ auth: { getUser: async () => ({ data: { user }, error: null }) } }) });
    await assert.rejects(auth.oauth(store.session(), { accessToken: "a".repeat(40), refreshToken: "" }), /AUTH_TOKEN_REJECTED/);
    const s = await auth.oauth(store.session(), { accessToken: "a".repeat(40), refreshToken: "r".repeat(20) });
    assert.equal(auth.account(s).email, "g@example.com");
  } finally { store.close(); }
});

test("other requests wait while a Google sign-in is being completed", () => {
  const api = readFileSync(new URL("../src/api.ts", import.meta.url), "utf8");
  const ret = readFileSync(new URL("../src/auth-return.ts", import.meta.url), "utf8");
  assert.ok(api.includes('if (gate && path !== "auth/oauth") await gate;'));
  assert.ok(ret.includes('if (pending?.kind === "oauth") holdRequests('));
});
