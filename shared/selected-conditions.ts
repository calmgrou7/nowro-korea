import type { Conditions, Place } from "./types.ts";

// Builds the conditions for a route made from places the traveller picked.
// The traveller's own needs (children, step-free access, diet) and a future
// start time are kept; only the route-shape fields are reset.
export function selectedConditions(c: Conditions, points: Pick<Place, "id" | "areaId" | "point">[], now = Date.now()): Conditions {
  const start = Date.parse(c.startAt);
  return {
    ...c,
    mode: "selected",
    startAt: Number.isFinite(start) && start > now ? c.startAt : new Date(now).toISOString(),
    areaId: points[0].areaId,
    // A device location (Flow B from "near me") is kept so travel to the first
    // stop counts; otherwise the route starts at the first chosen stop.
    origin: c.originSource === "gps" ? c.origin : points[0].point,
    requiredPlaceId: undefined,
    requiredPlaceIds: [...new Set(points.map((p) => p.id))],
    returnPoint: null,
    deadline: null,
    tripStart: "",
    tripEnd: "",
  };
}
