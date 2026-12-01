import test from "node:test";
import assert from "node:assert/strict";
import { selectedConditions } from "../shared/selected-conditions.ts";
import { AuthService } from "../server/auth.mjs";
import { Store } from "../server/store.mjs";

const base = { areaId: "haeundae", origin: { lat: 35.1, lng: 129.1 }, minutes: 240, budget: 50000, interests: ["food"], transport: "walk", companion: "family", startAt: "2026-12-20T10:00:00+09:00", returnPoint: { lat: 35.2, lng: 129.2 }, deadline: "2026-12-20T20:00:00+09:00", children: true, accessible: true, diet: "vegetarian", tripStart: "2026-12-20", tripEnd: "2026-12-21" };
const points = [{ id: "p1", areaId: "gwangalli", point: { lat: 35.15, lng: 129.11 } }, { id: "p2", areaId: "gwangalli", point: { lat: 35.16, lng: 129.12 } }, { id: "p1", areaId: "gwangalli", point: { lat: 35.15, lng: 129.11 } }];

test("choosing places keeps children, step-free access, diet and a future start time", () => {
  const now = Date.parse("2026-12-02T09:00:00+09:00");
  const c = selectedConditions(base, points, now);
  assert.equal(c.children, true);
  assert.equal(c.accessible, true);
  assert.equal(c.diet, "vegetarian");
  assert.equal(c.startAt, base.startAt);
  assert.equal(c.mode, "selected");
  assert.deepEqual(c.requiredPlaceIds, ["p1", "p2"]);
  assert.deepEqual(c.origin, points[0].point);
  assert.equal(c.returnPoint, null);
  const past = selectedConditions({ ...base, startAt: "2026-11-01T10:00:00+09:00" }, points, now);
  assert.equal(past.startAt, new Date(now).toISOString());
});

test("Google sign-in address comes from SUPABASE_URL, not a hard-coded project", () => {
  const store = new Store();
  try {
    const auth = new AuthService(store, { env: { SUPABASE_URL: "https://example-project.supabase.co", SUPABASE_PUBLISHABLE_KEY: "pk" }, clientFactory: () => ({}) });
    assert.equal(auth.googleAuthUrl, "https://example-project.supabase.co/auth/v1/authorize?provider=google");
    const off = new AuthService(store, { env: {}, clientFactory: () => ({}) });
    assert.equal(off.googleAuthUrl, undefined);
  } finally {
    store.close();
  }
});
