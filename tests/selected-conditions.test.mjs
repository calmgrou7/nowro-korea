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

test("Flow B keeps a device start point so travel to the first stop counts; other starts begin at the first stop", async () => {
  const { recommend, estimate } = await import("../shared/engine.ts");
  const { places } = await import("../shared/catalog.ts");
  const ps = [0, 1].map((n) => ({ ...places[0], id: "pick-" + n, point: { lat: 35.15, lng: 129.1 + n * 0.02 }, published: true, planningEstimate: true, category: "culture", availableFrom: undefined, availableUntil: undefined }));
  const here = { lat: 35.15, lng: 129.06 };
  const c = { mode: "selected", areaId: ps[0].areaId, origin: here, originSource: "gps", requiredPlaceIds: ["pick-1", "pick-0"], minutes: 240, budget: 0, interests: [], transport: "walk", companion: "solo", startAt: "2026-11-19T10:00:00+09:00", returnPoint: null, deadline: null, children: false, accessible: false, diet: "", tripStart: "", tripEnd: "", allowPlanningEstimates: true };
  const [r] = recommend(c, ps);
  assert.equal(r.stops[0].placeId, "pick-0", "nearest chosen stop first from where I am");
  assert.equal(r.stops[0].travel, estimate(here, ps[0].point, "walk"));
  const [r2] = recommend({ ...c, originSource: "area" }, ps);
  assert.equal(r2.stops[0].travel, 0);
});

test("Flow A puts an event happening today ahead of an equal permanent sight", async () => {
  const { recommend } = await import("../shared/engine.ts");
  const { places } = await import("../shared/catalog.ts");
  const base = { ...places[0], published: true, planningEstimate: true, availableFrom: undefined, availableUntil: undefined, point: { lat: 35.15, lng: 129.1 } };
  const sights = Array.from({ length: 9 }, (_, n) => ({ ...base, id: "sight-" + n, category: "culture", point: { lat: 35.15, lng: 129.1 + n * 0.0005 } }));
  const fest = { ...base, id: "fest", category: "event", availableFrom: "2026-11-01", availableUntil: "2026-12-31", point: { lat: 35.15, lng: 129.11 } };
  const c = { areaId: base.areaId, origin: { lat: 35.15, lng: 129.1 }, minutes: 300, budget: 1000000, interests: [], transport: "walk", companion: "solo", startAt: "2026-11-19T10:00:00+09:00", returnPoint: null, deadline: null, children: false, accessible: false, diet: "", tripStart: "", tripEnd: "", allowPlanningEstimates: true };
  const routes = recommend(c, [...sights, fest]);
  assert.ok(routes.length > 0);
  assert.ok(routes.some((r) => r.stops.some((s) => s.placeId === "fest")), "today's festival is among the candidates even though nine sights are closer");
});

test("Flow B compares every order from the same start", async () => {
  const { recommend, estimate } = await import("../shared/engine.ts");
  const { places } = await import("../shared/catalog.ts");
  const near = { ...places[0], id: "near", point: { lat: 35.15, lng: 129.07 }, published: true, planningEstimate: true, category: "culture", availableFrom: undefined, availableUntil: undefined };
  const far = { ...near, id: "far", point: { lat: 35.4, lng: 129.5 } };
  const c = { mode: "selected", areaId: near.areaId, origin: { lat: 35.15, lng: 129.06 }, originSource: "gps", requiredPlaceIds: ["far", "near"], minutes: 240, budget: 0, interests: [], transport: "car", companion: "solo", startAt: "2026-11-19T10:00:00+09:00", returnPoint: null, deadline: null, children: false, accessible: false, diet: "", tripStart: "", tripEnd: "", allowPlanningEstimates: true };
  const [r] = recommend(c, [near, far]);
  assert.equal(r.stops[0].placeId, "near", "a distant first stop no longer gets free travel");
  assert.equal(r.stops[0].travel, estimate(c.origin, near.point, "car"));
});
