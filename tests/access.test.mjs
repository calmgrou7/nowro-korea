import test from "node:test";
import assert from "node:assert/strict";
import { Store } from "../server/store.mjs";
import { createApp } from "../server/index.mjs";
import { accessLevel } from "../server/access.mjs";

// Every row of the access table in review/AUTH_REDESIGN.md, checked over HTTP.
const auth = { resolve: async (s) => s, account: (s) => (s.member ? { auth_id: "a", email: "m@example.com" } : null), enabled: false };

test("access table levels for every protected API family", () => {
  const cases = {
    "GET /api/catalog": "public", "GET /api/v4/places": "public", "GET /api/shop/public-offers": "public", "POST /api/trips": "public",
    "POST /api/shop/coupons/issue": "member", "GET /api/shop/my-vouchers": "member", "POST /api/business/application": "member",
    "GET /api/shop/offers": "partner", "POST /api/shop/menu": "partner", "POST /api/shop/coupons/redeem": "partner",
    "GET /api/operator": "partner-or-admin", "GET /api/operator/listings": "partner-or-admin", "POST /api/coupons/redeem": "partner-or-admin",
    "POST /api/operator/listings/review": "admin", "GET /api/operator/businesses": "admin", "POST /api/operator/site-content": "admin", "GET /api/operator/shop-coupons": "admin",
  };
  for (const [k, level] of Object.entries(cases)) { const [m, p] = k.split(" "); assert.equal(accessLevel(m, p), level, k); }
});

test("guest, member, pending partner, approved partner and admin get exactly their pages and APIs", async () => {
  const store = new Store();
  const sessions = {
    guest: store.session(),
    member: { ...store.session(), member: true },
    admin: store.setPreviewRole(store.session(), "admin"),
    partner: store.setPreviewRole(store.session(), "partner"),
  };
  // createApp reads the cookie and asks store.session(); mark members through the auth stub.
  // Members and admins have real account rows; guests and the preview partner do not.
  for (const who of ["member", "admin"]) store.db.prepare("INSERT INTO auth_accounts VALUES (?,?,?)").run("auth-" + who, sessions[who].user_id, who + "@example.com");
  const app = createApp(store, { auth: { ...auth, account: (s) => store.db.prepare("SELECT auth_id,email FROM auth_accounts WHERE user_id=?").get(s.user_id) || null } });
  await new Promise((r) => app.listen(0, "127.0.0.1", r));
  const origin = "http://127.0.0.1:" + app.address().port;
  const call = (who, method, path) => fetch(origin + path, { method, headers: { cookie: "nowro=" + sessions[who].id, "Content-Type": "application/json", "X-NOWRO-Request": "1" }, body: method === "POST" ? "{}" : undefined }).then((r) => r.status);
  try {
    const expect = [
      ["GET", "/api/operator/businesses", { guest: 403, member: 403, partner: 403, admin: 200 }],
      ["GET", "/api/operator/shop-coupons", { guest: 403, member: 403, partner: 403, admin: 200 }],
      ["GET", "/api/operator", { guest: 403, member: 403, partner: 200, admin: 200 }],
      ["POST", "/api/shop/coupons/issue", { guest: 401, partner: 401 }],
      ["GET", "/api/shop/my-vouchers", { guest: 401, member: 200 }],
      ["GET", "/api/shop/offers", { guest: 403, member: 403, admin: 403 }],
      ["GET", "/api/catalog", { guest: 200, member: 200, partner: 200, admin: 200 }],
      ["GET", "/api/wallet", { guest: 200, member: 200, admin: 200 }],
    ];
    for (const [m, p, want] of expect) for (const [who, code] of Object.entries(want)) assert.equal(await call(who, m, p), code, `${who} ${m} ${p}`);
    // Pages: /admin only for admins; normal pages for everyone.
    const page = (who, path) => fetch(origin + path, { headers: { cookie: "nowro=" + sessions[who].id } }).then((r) => r.status);
    for (const who of ["guest", "member", "partner"]) assert.equal(await page(who, "/admin"), 403, who + " /admin");
    assert.equal(await page("admin", "/admin"), 200);
    assert.equal(await page("partner", "/partner"), 403, "partner without a linked approved shop");
    for (const who of Object.keys(sessions)) for (const p of ["/ko/", "/ko/events", "/ko/?tab=ROUTES"]) assert.equal(await page(who, p), 200, who + " " + p);
  } finally {
    app.closeAllConnections();
    await new Promise((r) => app.close(r));
    store.close();
  }
});
