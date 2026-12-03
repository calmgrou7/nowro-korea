import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Store } from "../server/store.mjs";
import { submitBusiness, reviewBusiness } from "../server/businesses.mjs";
import {
  saveMenu,
  saveShopCoupon,
  setShopCouponStatus,
  shopOffers,
  publicShopOffers,
  issueShopCoupon,
  redeemShopCoupon,
} from "../server/shop-offers.mjs";

const photo = "data:image/png;base64," + readFileSync(new URL("../public/icon-192.png", import.meta.url)).toString("base64");
const application = {
  businessName: "Millak Bridge Cafe", areaId: "gwangalli", address: "Busan Suyeong-gu Millak-dong sample",
  contactName: "Owner", contactEmail: "owner@example.com", contactPhone: "+82 10 0000 0000", website: "",
  description: "Ocean view cafe used only for automated tests of coupon rules.", consent: true,
  schemaVersion: 2, category: "cafe", blog: "", hours: "10:00-22:00", menu: "Yuja ade", publicPhone: "",
  registrationImage: photo, shopImages: [photo], imageRights: true,
};
function member(store, email) {
  const s = store.session();
  store.db.prepare("INSERT INTO auth_accounts VALUES (?,?,?)").run(crypto.randomUUID(), s.user_id, email);
  return s;
}
// 2026-12-15 15:00 in Korea.
const at = (time = "15:00", date = "2026-12-15") => Date.parse(`${date}T${time}:00+09:00`);
function approvedShop(store) {
  const owner = member(store, "owner@example.com");
  const admin = store.setPreviewRole(store.session(), "admin");
  const app = submitBusiness(store, owner, { data: application });
  reviewBusiness(store, admin, { id: app.id, revision: app.revision, action: "approve", note: "Checked registration and shop on site.", verificationMethod: "documents", ownershipVerified: true });
  return { owner: store.session(owner.id), app, admin };
}
const coupon = (over = {}) => ({
  title: "Yuja ade 1,000 won off", discountType: "amount", discountValue: 1000, minOrder: 5000,
  startDate: "2026-12-01", endDate: "2026-12-31", timeStart: "14:00", timeEnd: "18:00",
  quantity: 2, perPersonLimit: 1, stackable: false, serviceMode: "dine_in", courseIds: ["gwangalli-evening"], ...over,
});

test("approval links the owner to the shop; the owner sets menu and coupon rules; others cannot", () => {
  const store = new Store();
  try {
    const { owner, app } = approvedShop(store);
    assert.equal(owner.place_id, "business-" + app.id);
    let offers = saveMenu(store, owner, { items: [{ name: "Yuja ade", price: 6500 }, { name: "Seed hotteok", price: 3000 }] });
    const ade = offers.menu[0].id;
    offers = saveShopCoupon(store, owner, { data: coupon({ menuItemId: ade }) });
    assert.equal(offers.coupons.length, 1);
    const c = offers.coupons[0];
    for (const [k, v] of Object.entries({ menuItemId: ade, discountType: "amount", minOrder: 5000, timeStart: "14:00", quantity: 2, perPersonLimit: 1, stackable: false, serviceMode: "dine_in" }))
      assert.equal(c[k], v, k);
    assert.deepEqual(c.courseIds, ["gwangalli-evening"]);
    assert.throws(() => saveShopCoupon(store, owner, { data: coupon({ discountType: "percent", discountValue: 95 }) }), /INVALID_COUPON/);
    assert.throws(() => saveShopCoupon(store, owner, { data: coupon({ timeStart: "18:00", timeEnd: "14:00" }) }), /INVALID_COUPON/);
    assert.throws(() => saveShopCoupon(store, owner, { data: coupon({ discountType: "free_item", menuItemId: null }) }), /COUPON_MENU_ITEM_REQUIRED/);
    assert.throws(() => saveShopCoupon(store, owner, { data: coupon({ menuItemId: "someone-elses-item" }) }), /COUPON_MENU_ITEM_NOT_FOUND/);
    const stranger = member(store, "stranger@example.com");
    assert.throws(() => saveMenu(store, stranger, { items: [] }), /SHOP_NOT_LINKED/);
    assert.throws(() => setShopCouponStatus(store, stranger, { id: c.id, status: "paused" }), /SHOP_NOT_LINKED/);
    const pub = publicShopOffers(store, owner.place_id);
    assert.equal(pub.menu.length, 2);
    assert.equal(pub.coupons[0].remaining, 2);
    assert.equal("issued" in pub.coupons[0], false);
  } finally {
    store.close();
  }
});

test("coupon rules are enforced at issue and at the counter", () => {
  const store = new Store();
  try {
    const { owner, admin, app } = approvedShop(store);
    const id = saveShopCoupon(store, owner, { data: coupon() }).coupons[0].id;
    const t1 = member(store, "t1@example.com"), t2 = member(store, "t2@example.com"), t3 = member(store, "t3@example.com");
    const v1 = issueShopCoupon(store, t1, id, { now: at() }).id;
    assert.throws(() => issueShopCoupon(store, t1, id, { now: at() }), /ALREADY_ISSUED/);
    issueShopCoupon(store, t2, id, { now: at() });
    assert.throws(() => issueShopCoupon(store, t3, id, { now: at() }), /SOLD_OUT/);
    assert.throws(() => issueShopCoupon(store, t3, id, { now: at("12:00", "2027-01-02") }), /EXPIRED/);
    const redeem = (body, time) => redeemShopCoupon(store, owner, { voucherId: v1, total: 8000, mode: "dine_in", ...body }, { now: at(time) });
    assert.throws(() => redeem({}, "19:30"), /OUTSIDE_COUPON_HOURS/);
    assert.throws(() => redeem({ total: 3000 }), /MINIMUM_SPEND/);
    assert.throws(() => redeem({ mode: "takeaway" }), /SERVICE_MODE_MISMATCH/);
    assert.throws(() => redeem({ otherDiscount: true }), /COUPON_NOT_STACKABLE/);
    const other = member(store, "other@example.com");
    assert.throws(() => redeemShopCoupon(store, other, { voucherId: v1, total: 8000, mode: "dine_in" }, { now: at() }), /SHOP_NOT_LINKED/);
    assert.deepEqual(redeem({}), { status: "used" });
    assert.throws(() => redeem({}), /ALREADY_REDEEMED/);
    assert.equal(shopOffers(store, owner).coupons[0].used, 1);
    // Revoking the business pauses its coupons and unlinks the owner.
    const current = store.db.prepare("SELECT revision FROM business_applications WHERE id=?").get(app.id).revision;
    reviewBusiness(store, admin, { id: app.id, revision: current, action: "revoke", note: "Business closed, ownership ended." });
    assert.equal(store.db.prepare("SELECT status FROM shop_coupons WHERE id=?").get(id).status, "paused");
    assert.equal(store.session(owner.id).place_id, null);
  } finally {
    store.close();
  }
});

test("travellers see their own coupon codes; admins can review and pause any shop coupon", async () => {
  const { myShopVouchers, adminShopCoupons, adminSetShopCouponStatus } = await import("../server/shop-offers.mjs");
  const store = new Store();
  try {
    const { owner, admin } = approvedShop(store);
    const id = saveShopCoupon(store, owner, { data: coupon() }).coupons[0].id;
    assert.throws(() => issueShopCoupon(store, store.session(), id, { now: at() }), /SIGN_IN_REQUIRED/);
    const traveller = member(store, "trav@example.com");
    const v = issueShopCoupon(store, traveller, id, { now: at() }).id;
    const mine = myShopVouchers(store, traveller);
    assert.equal(mine.length, 1);
    assert.equal(mine[0].id, v);
    assert.equal(mine[0].title, coupon().title);
    assert.deepEqual(myShopVouchers(store, store.session()), []);
    assert.throws(() => adminShopCoupons(store, owner), /FORBIDDEN/);
    const rows = adminShopCoupons(store, admin);
    assert.equal(rows[0].shop, "Millak Bridge Cafe");
    adminSetShopCouponStatus(store, admin, { id, status: "paused" });
    assert.throws(() => issueShopCoupon(store, member(store, "late@example.com"), id, { now: at() }), /COUPON_PAUSED/);
    assert.throws(() => setShopCouponStatus(store, owner, { id, status: "active" }), /COUPON_ADMIN_HOLD/);
    adminSetShopCouponStatus(store, admin, { id, status: "active" });
    assert.equal(setShopCouponStatus(store, owner, { id, status: "paused" }).coupons[0].status, "paused");
  } finally {
    store.close();
  }
});
