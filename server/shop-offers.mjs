import { randomUUID, randomBytes } from "node:crypto";
import { ServiceError } from "./store.mjs";

// Shop-owned menus and coupons. An approved business owner is linked to the
// shop page created at approval (users.place_id = "business-<application id>")
// and manages only that shop's menu and coupons.

const fail = (code, status = 400) => {
  throw new ServiceError(code, status);
};
const DISCOUNT_TYPES = ["percent", "amount", "free_item"];
const SERVICE_MODES = ["dine_in", "takeaway", "both"];
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export function initializeShopOffers(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS shop_menu(
    id TEXT PRIMARY KEY, place_id TEXT NOT NULL, name TEXT NOT NULL, price INTEGER NOT NULL,
    description TEXT NOT NULL DEFAULT '', position INTEGER NOT NULL, updated TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS shop_coupons(
    id TEXT PRIMARY KEY, place_id TEXT NOT NULL, data TEXT NOT NULL,
    status TEXT NOT NULL CHECK(status IN ('active','paused')), created TEXT NOT NULL, updated TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS shop_vouchers(
    id TEXT PRIMARY KEY, coupon_id TEXT NOT NULL REFERENCES shop_coupons(id), user_id TEXT NOT NULL,
    status TEXT NOT NULL CHECK(status IN ('held','used')), created TEXT NOT NULL, redeemed TEXT);`);
}

function ownerPlace(store, s) {
  if (s.role !== "partner" || typeof s.place_id !== "string" || !s.place_id.startsWith("business-"))
    fail("SHOP_NOT_LINKED", 403);
  const approved = store.db
    .prepare("SELECT 1 FROM business_applications WHERE owner_id=? AND status='approved'")
    .get(s.user_id);
  if (!approved) fail("BUSINESS_NOT_APPROVED", 403);
  return s.place_id;
}

const text = (v, min, max) => typeof v === "string" && v.trim().length >= min && v.length <= max;
const int = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;

export function saveMenu(store, s, body) {
  const placeId = ownerPlace(store, s);
  const items = body?.items;
  if (!Array.isArray(items) || items.length > 60) fail("INVALID_MENU");
  for (const item of items)
    if (!item || !text(item.name, 1, 80) || !int(item.price, 0, 10000000) || (item.description !== undefined && !text(item.description, 0, 300)))
      fail("INVALID_MENU");
  const now = new Date().toISOString();
  return store.tx(() => {
    store.db.prepare("DELETE FROM shop_menu WHERE place_id=?").run(placeId);
    const insert = store.db.prepare("INSERT INTO shop_menu VALUES (?,?,?,?,?,?,?)");
    items.forEach((item, i) =>
      insert.run(
        typeof item.id === "string" && /^[\w-]{1,60}$/.test(item.id) ? item.id : randomUUID(),
        placeId, item.name.trim(), item.price, (item.description || "").trim(), i, now,
      ),
    );
    store.audit(s.user_id, "shop_menu_saved", { placeId, items: items.length });
    return shopOffers(store, s);
  });
}

function validateCoupon(store, placeId, input) {
  if (!input || typeof input !== "object") fail("INVALID_COUPON");
  const d = {
    title: input.title,
    menuItemId: input.menuItemId ?? null,
    discountType: input.discountType,
    discountValue: input.discountValue,
    minOrder: input.minOrder ?? 0,
    startDate: input.startDate,
    endDate: input.endDate,
    timeStart: input.timeStart ?? "00:00",
    timeEnd: input.timeEnd ?? "23:59",
    quantity: input.quantity,
    perPersonLimit: input.perPersonLimit ?? 1,
    stackable: input.stackable === true,
    serviceMode: input.serviceMode ?? "both",
    courseIds: input.courseIds ?? [],
  };
  if (
    !text(d.title, 2, 80) ||
    !DISCOUNT_TYPES.includes(d.discountType) ||
    !int(d.minOrder, 0, 10000000) ||
    !DATE.test(d.startDate || "") || !DATE.test(d.endDate || "") || d.endDate < d.startDate ||
    !TIME.test(d.timeStart) || !TIME.test(d.timeEnd) || d.timeEnd <= d.timeStart ||
    !int(d.quantity, 1, 100000) ||
    !int(d.perPersonLimit, 1, 10) ||
    !SERVICE_MODES.includes(d.serviceMode) ||
    !Array.isArray(d.courseIds) || d.courseIds.length > 20 || d.courseIds.some((c) => typeof c !== "string" || c.length > 100)
  )
    fail("INVALID_COUPON");
  if (d.discountType === "percent" && !int(d.discountValue, 1, 90)) fail("INVALID_COUPON");
  if (d.discountType === "amount" && !int(d.discountValue, 100, 1000000)) fail("INVALID_COUPON");
  if (d.discountType === "free_item") {
    d.discountValue = 0;
    if (!d.menuItemId) fail("COUPON_MENU_ITEM_REQUIRED");
  }
  if (d.menuItemId !== null) {
    if (typeof d.menuItemId !== "string" || !store.db.prepare("SELECT 1 FROM shop_menu WHERE id=? AND place_id=?").get(d.menuItemId, placeId))
      fail("COUPON_MENU_ITEM_NOT_FOUND");
  }
  d.title = d.title.trim();
  return d;
}

export function saveShopCoupon(store, s, body) {
  const placeId = ownerPlace(store, s);
  const data = validateCoupon(store, placeId, body?.data);
  const now = new Date().toISOString();
  return store.tx(() => {
    if (body.id !== undefined) {
      const row = store.db.prepare("SELECT * FROM shop_coupons WHERE id=?").get(body.id);
      if (!row || row.place_id !== placeId) fail("NOT_FOUND", 404);
      const issued = store.db.prepare("SELECT count(*) n FROM shop_vouchers WHERE coupon_id=?").get(row.id).n;
      if (data.quantity < issued) fail("COUPON_QUANTITY_BELOW_ISSUED");
      store.db.prepare("UPDATE shop_coupons SET data=?,updated=? WHERE id=?").run(JSON.stringify({ ...data, adminHold: !!JSON.parse(row.data).adminHold }), now, row.id);
    } else {
      if (store.db.prepare("SELECT count(*) n FROM shop_coupons WHERE place_id=?").get(placeId).n >= 30) fail("COUPON_LIMIT");
      store.db.prepare("INSERT INTO shop_coupons VALUES (?,?,?,?,?,?)").run("shop-" + randomUUID(), placeId, JSON.stringify(data), "active", now, now);
    }
    store.audit(s.user_id, "shop_coupon_saved", { placeId });
    return shopOffers(store, s);
  });
}

export function setShopCouponStatus(store, s, body) {
  const placeId = ownerPlace(store, s);
  const row = store.db.prepare("SELECT * FROM shop_coupons WHERE id=?").get(body?.id);
  if (!row || row.place_id !== placeId) fail("NOT_FOUND", 404);
  if (!["active", "paused"].includes(body.status)) fail("INVALID_COUPON");
  // A coupon an admin put on hold can only be released by an admin.
  if (body.status === "active" && JSON.parse(row.data).adminHold) fail("COUPON_ADMIN_HOLD", 403);
  store.db.prepare("UPDATE shop_coupons SET status=?,updated=? WHERE id=?").run(body.status, new Date().toISOString(), row.id);
  store.audit(s.user_id, "shop_coupon_status", { id: row.id, status: body.status });
  return shopOffers(store, s);
}

function couponView(store, row) {
  const n = (sql) => store.db.prepare(sql).get(row.id).n;
  return {
    id: row.id,
    placeId: row.place_id,
    status: row.status,
    ...JSON.parse(row.data),
    issued: n("SELECT count(*) n FROM shop_vouchers WHERE coupon_id=?"),
    used: n("SELECT count(*) n FROM shop_vouchers WHERE coupon_id=? AND status='used'"),
  };
}

export function shopOffers(store, s) {
  const placeId = ownerPlace(store, s);
  return {
    placeId,
    menu: store.db.prepare("SELECT id,name,price,description FROM shop_menu WHERE place_id=? ORDER BY position").all(placeId),
    coupons: store.db.prepare("SELECT * FROM shop_coupons WHERE place_id=? ORDER BY created").all(placeId).map((r) => couponView(store, r)),
  };
}

// Korea-time helpers (UTC+9, no daylight saving).
function koreaNow(at = Date.now()) {
  const iso = new Date(at + 9 * 3600000).toISOString();
  return { date: iso.slice(0, 10), time: iso.slice(11, 16) };
}

export function publicShopOffers(store, placeId) {
  if (typeof placeId !== "string" || !/^business-[\w-]{1,80}$/.test(placeId)) fail("NOT_FOUND", 404);
  const today = koreaNow().date;
  return {
    menu: store.db.prepare("SELECT id,name,price,description FROM shop_menu WHERE place_id=? ORDER BY position").all(placeId),
    coupons: store.db
      .prepare("SELECT * FROM shop_coupons WHERE place_id=? AND status='active'")
      .all(placeId)
      .map((r) => couponView(store, r))
      .filter((c) => c.endDate >= today)
      .map(({ issued, used, ...c }) => ({ ...c, remaining: Math.max(0, c.quantity - issued) })),
  };
}

export function issueShopCoupon(store, s, couponId, { now = Date.now() } = {}) {
  store.traveler(s);
  // Coupons belong to an account so per-person limits cannot be reset with a new guest session.
  if (!store.db.prepare("SELECT 1 FROM auth_accounts WHERE user_id=?").get(s.user_id)) fail("SIGN_IN_REQUIRED", 401);
  return store.tx(() => {
    const row = store.db.prepare("SELECT * FROM shop_coupons WHERE id=?").get(couponId);
    if (!row) fail("NOT_FOUND", 404);
    const c = JSON.parse(row.data);
    if (row.status !== "active") fail("COUPON_PAUSED");
    const { date } = koreaNow(now);
    if (date < c.startDate || date > c.endDate) fail("EXPIRED");
    const mine = store.db.prepare("SELECT count(*) n FROM shop_vouchers WHERE coupon_id=? AND user_id=?").get(row.id, s.user_id).n;
    if (mine >= c.perPersonLimit) fail("ALREADY_ISSUED", 409);
    if (store.db.prepare("SELECT count(*) n FROM shop_vouchers WHERE coupon_id=?").get(row.id).n >= c.quantity) fail("SOLD_OUT", 409);
    const id = randomBytes(8).toString("hex");
    store.db.prepare("INSERT INTO shop_vouchers VALUES (?,?,?,?,?,?)").run(id, row.id, s.user_id, "held", new Date(now).toISOString(), null);
    store.audit(s.user_id, "shop_coupon_issue", { couponId: row.id });
    return { id };
  });
}

export function redeemShopCoupon(store, s, body, { now = Date.now() } = {}) {
  const placeId = ownerPlace(store, s);
  return store.tx(() => {
    const v = store.db.prepare("SELECT * FROM shop_vouchers WHERE id=?").get(body?.voucherId);
    if (!v) fail("NOT_FOUND", 404);
    const row = store.db.prepare("SELECT * FROM shop_coupons WHERE id=?").get(v.coupon_id);
    if (!row || row.place_id !== placeId) fail("FORBIDDEN", 403);
    const c = JSON.parse(row.data);
    if (v.status !== "held") fail("ALREADY_REDEEMED", 409);
    if (row.status !== "active") fail("COUPON_PAUSED");
    const { date, time } = koreaNow(now);
    if (date < c.startDate || date > c.endDate) fail("EXPIRED");
    if (time < c.timeStart || time > c.timeEnd) fail("OUTSIDE_COUPON_HOURS");
    if (!Number.isFinite(body.total) || body.total < c.minOrder) fail("MINIMUM_SPEND");
    if (c.serviceMode !== "both" && body.mode !== c.serviceMode) fail("SERVICE_MODE_MISMATCH");
    if (!c.stackable && body.otherDiscount === true) fail("COUPON_NOT_STACKABLE");
    store.db.prepare("UPDATE shop_vouchers SET status='used',redeemed=? WHERE id=? AND status='held'").run(new Date(now).toISOString(), v.id);
    store.audit(s.user_id, "shop_coupon_redeem", { voucher: v.id, total: body.total });
    return { status: "used" };
  });
}

// The traveller's own shop coupons (codes to show at the counter).
export function myShopVouchers(store, s) {
  return store.db
    .prepare(
      "SELECT v.id,v.status,v.created,v.redeemed,c.place_id placeId,c.data FROM shop_vouchers v JOIN shop_coupons c ON c.id=v.coupon_id WHERE v.user_id=? ORDER BY v.created DESC LIMIT 50",
    )
    .all(s.user_id)
    .map(({ data, ...v }) => {
      const d = JSON.parse(data);
      return { ...v, title: d.title, endDate: d.endDate, timeStart: d.timeStart, timeEnd: d.timeEnd, minOrder: d.minOrder, serviceMode: d.serviceMode };
    });
}

// Admin moderation: every shop coupon with its shop, and the power to pause one.
export function adminShopCoupons(store, s) {
  if (s.role !== "admin") fail("FORBIDDEN", 403);
  return store.db.prepare("SELECT c.*, l.data listing FROM shop_coupons c LEFT JOIN listings l ON l.id=c.place_id ORDER BY c.updated DESC LIMIT 200").all().map((r) => {
    const v = couponView(store, r);
    const l = r.listing ? JSON.parse(r.listing) : {};
    return { ...v, shop: l.titleKo || l.businessName || r.place_id };
  });
}
export function adminSetShopCouponStatus(store, s, body) {
  if (s.role !== "admin") fail("FORBIDDEN", 403);
  const row = store.db.prepare("SELECT id,data FROM shop_coupons WHERE id=?").get(body?.id);
  if (!row) fail("NOT_FOUND", 404);
  if (!["active", "paused"].includes(body.status)) fail("INVALID_COUPON");
  const data = { ...JSON.parse(row.data), adminHold: body.status === "paused" };
  store.db.prepare("UPDATE shop_coupons SET status=?,data=?,updated=? WHERE id=?").run(body.status, JSON.stringify(data), new Date().toISOString(), row.id);
  store.audit(s.user_id, "admin_shop_coupon_status", { id: row.id, status: body.status });
  return adminShopCoupons(store, s);
}
