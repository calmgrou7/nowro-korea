import { useEffect, useState } from "react";
import { api } from "./api";

// Shop owner workspace: the owner's own menu and coupons, plus counter redemption.
type MenuItem = { id?: string; name: string; price: number; description?: string };
type Coupon = {
  id?: string; status?: string; title: string; menuItemId: string | null;
  discountType: "percent" | "amount" | "free_item"; discountValue: number; minOrder: number;
  startDate: string; endDate: string; timeStart: string; timeEnd: string;
  quantity: number; perPersonLimit: number; stackable: boolean;
  serviceMode: "dine_in" | "takeaway" | "both"; courseIds: string[];
  issued?: number; used?: number;
};
const today = () => new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10);
const blank = (): Coupon => ({
  title: "", menuItemId: null, discountType: "amount", discountValue: 1000, minOrder: 0,
  startDate: today(), endDate: today(), timeStart: "10:00", timeEnd: "21:00",
  quantity: 50, perPersonLimit: 1, stackable: false, serviceMode: "both", courseIds: [],
});

export function ShopOffers({ ko }: { ko: boolean }) {
  const L = (en: string, k: string) => (ko ? k : en);
  const [offers, setOffers] = useState<{ menu: MenuItem[]; coupons: Coupon[] } | null>(null);
  const [menu, setMenu] = useState<MenuItem[]>([]);
  const [draft, setDraft] = useState<Coupon>(blank());
  const [voucher, setVoucher] = useState({ voucherId: "", total: 0, mode: "dine_in", otherDiscount: false });
  const [note, setNote] = useState("");
  const load = (data: any) => { setOffers(data); setMenu(data.menu); };
  useEffect(() => { api("shop/offers").then(load).catch((e) => setNote(e.message)); }, []);
  const run = async (fn: () => Promise<any>, done: string) => {
    setNote("");
    try { const r = await fn(); if (r?.menu) load(r); setNote(done); return true; } catch (e: any) { setNote(L("Not saved: ", "저장 안 됨: ") + e.message); return false; }
  };
  if (!offers) return note ? <p className="notice" role="alert">{note === "SHOP_NOT_LINKED" ? L("Your shop is not linked yet. It is linked when the business is approved.", "아직 매장이 연결되지 않았어요. 업체 승인 후 연결됩니다.") : note}</p> : null;
  const num = (v: string) => Math.max(0, Math.floor(Number(v) || 0));
  return (
    <section className="panel shop-offers">
      <h2>{L("Menu and coupons", "메뉴와 쿠폰")}</h2>
      <h3>{L("Menu", "메뉴")}</h3>
      {menu.map((m, i) => (
        <div className="operator-row" key={m.id || i}>
          <input aria-label={L("Item name", "메뉴 이름")} id={`menu-name-${i}`} value={m.name} maxLength={80} onChange={(e) => setMenu(menu.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} />
          <input aria-label={L("Price (KRW)", "가격(원)")} id={`menu-price-${i}`} type="number" min={0} value={m.price} onChange={(e) => setMenu(menu.map((x, j) => (j === i ? { ...x, price: num(e.target.value) } : x)))} />
          <button type="button" className="secondary" onClick={() => setMenu(menu.filter((_, j) => j !== i))}>{L("Remove", "삭제")}</button>
        </div>
      ))}
      <div className="actions">
        <button type="button" className="secondary" onClick={() => setMenu([...menu, { name: "", price: 0 }])}>{L("Add item", "메뉴 추가")}</button>
        <button type="button" onClick={() => run(() => api("shop/menu", { items: menu }), L("Menu saved", "메뉴를 저장했어요"))}>{L("Save menu", "메뉴 저장")}</button>
      </div>

      <h3>{L("New coupon", "새 쿠폰")}</h3>
      <div className="form-grid">
        <label>{L("Title", "쿠폰 이름")}<input id="coupon-title" value={draft.title} maxLength={80} onChange={(e) => setDraft({ ...draft, title: e.target.value })} /></label>
        <label>{L("Menu item", "적용 메뉴")}<select id="coupon-item" value={draft.menuItemId || ""} onChange={(e) => setDraft({ ...draft, menuItemId: e.target.value || null })}><option value="">{L("Whole order", "주문 전체")}</option>{offers.menu.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select></label>
        <label>{L("Discount", "할인 방식")}<select id="coupon-type" value={draft.discountType} onChange={(e) => setDraft({ ...draft, discountType: e.target.value as Coupon["discountType"] })}><option value="amount">{L("Amount off (KRW)", "금액 할인(원)")}</option><option value="percent">{L("Percent off", "% 할인")}</option><option value="free_item">{L("Free item", "메뉴 무료 제공")}</option></select></label>
        {draft.discountType !== "free_item" && <label>{draft.discountType === "percent" ? "%" : L("Amount (KRW)", "금액(원)")}<input id="coupon-value" type="number" min={1} value={draft.discountValue} onChange={(e) => setDraft({ ...draft, discountValue: num(e.target.value) })} /></label>}
        <label>{L("Minimum order (KRW)", "최소 주문 금액(원)")}<input id="coupon-min" type="number" min={0} value={draft.minOrder} onChange={(e) => setDraft({ ...draft, minOrder: num(e.target.value) })} /></label>
        <label>{L("From", "시작일")}<input id="coupon-start" type="date" value={draft.startDate} onChange={(e) => setDraft({ ...draft, startDate: e.target.value })} /></label>
        <label>{L("Until", "종료일")}<input id="coupon-end" type="date" value={draft.endDate} onChange={(e) => setDraft({ ...draft, endDate: e.target.value })} /></label>
        <label>{L("Daily start", "사용 시작 시각")}<input id="coupon-time-start" type="time" value={draft.timeStart} onChange={(e) => setDraft({ ...draft, timeStart: e.target.value })} /></label>
        <label>{L("Daily end", "사용 종료 시각")}<input id="coupon-time-end" type="time" value={draft.timeEnd} onChange={(e) => setDraft({ ...draft, timeEnd: e.target.value })} /></label>
        <label>{L("Quantity", "발행 수량")}<input id="coupon-qty" type="number" min={1} value={draft.quantity} onChange={(e) => setDraft({ ...draft, quantity: num(e.target.value) })} /></label>
        <label>{L("Per person", "1인당 한도")}<input id="coupon-per" type="number" min={1} max={10} value={draft.perPersonLimit} onChange={(e) => setDraft({ ...draft, perPersonLimit: num(e.target.value) })} /></label>
        <label>{L("Service", "이용 방식")}<select id="coupon-mode" value={draft.serviceMode} onChange={(e) => setDraft({ ...draft, serviceMode: e.target.value as Coupon["serviceMode"] })}><option value="both">{L("Dine-in or takeaway", "매장·포장 모두")}</option><option value="dine_in">{L("Dine-in only", "매장 이용만")}</option><option value="takeaway">{L("Takeaway only", "포장만")}</option></select></label>
        <label>{L("Courses (IDs, comma-separated)", "적용 코스(ID, 쉼표로 구분)")}<input id="coupon-courses" value={draft.courseIds.join(",")} onChange={(e) => setDraft({ ...draft, courseIds: e.target.value.split(",").map((x) => x.trim()).filter(Boolean) })} /></label>
        <label className="check"><input id="coupon-stack" type="checkbox" checked={draft.stackable} onChange={(e) => setDraft({ ...draft, stackable: e.target.checked })} />{L("Can be combined with other discounts", "다른 할인과 함께 사용 가능")}</label>
      </div>
      <button type="button" onClick={() => run(() => api("shop/coupons", { data: draft }), L("Coupon saved", "쿠폰을 저장했어요")).then((ok) => { if (ok) setDraft(blank()); })}>{L("Save coupon", "쿠폰 저장")}</button>

      <h3>{L("Your coupons", "내 쿠폰")}</h3>
      {offers.coupons.length === 0 && <p className="muted">{L("No coupons yet.", "아직 쿠폰이 없어요.")}</p>}
      {offers.coupons.map((c) => (
        <div className="operator-row" key={c.id}>
          <span><b>{c.title}</b> · {c.startDate}–{c.endDate} {c.timeStart}–{c.timeEnd} · {L("issued", "발급")} {c.issued}/{c.quantity} · {L("used", "사용")} {c.used}</span>
          <button type="button" className="secondary" onClick={() => run(() => api("shop/coupons/status", { id: c.id, status: c.status === "active" ? "paused" : "active" }), L("Updated", "변경했어요"))}>{c.status === "active" ? L("Pause", "중지") : L("Resume", "재개")}</button>
        </div>
      ))}

      <h3>{L("Confirm a coupon at the counter", "매장에서 쿠폰 확인")}</h3>
      <div className="form-grid">
        <label>{L("Coupon code", "쿠폰 코드")}<input id="redeem-code" value={voucher.voucherId} maxLength={40} onChange={(e) => setVoucher({ ...voucher, voucherId: e.target.value.trim() })} /></label>
        <label>{L("Order total (KRW)", "주문 금액(원)")}<input id="redeem-total" type="number" min={0} value={voucher.total} onChange={(e) => setVoucher({ ...voucher, total: num(e.target.value) })} /></label>
        <label>{L("Service", "이용 방식")}<select id="redeem-mode" value={voucher.mode} onChange={(e) => setVoucher({ ...voucher, mode: e.target.value })}><option value="dine_in">{L("Dine-in", "매장")}</option><option value="takeaway">{L("Takeaway", "포장")}</option></select></label>
        <label className="check"><input id="redeem-other" type="checkbox" checked={voucher.otherDiscount} onChange={(e) => setVoucher({ ...voucher, otherDiscount: e.target.checked })} />{L("Another discount is applied", "다른 할인 적용 중")}</label>
      </div>
      <button type="button" onClick={() => run(() => api("shop/coupons/redeem", voucher).then(() => api("shop/offers")), L("Coupon used", "쿠폰 사용 처리했어요"))}>{L("Mark as used", "사용 처리")}</button>
      {note && <p className="notice" role="status">{note}</p>}
    </section>
  );
}

// Admin: review and pause any shop coupon.
export function AdminShopCoupons({ ko }: { ko: boolean }) {
  const L = (k: string, e: string) => (ko ? k : e);
  const [rows, setRows] = useState<any[] | null>(null);
  useEffect(() => { api("operator/shop-coupons").then((r) => setRows(r.coupons)).catch(() => setRows([])); }, []);
  if (!rows) return null;
  return (
    <section className="panel shop-offers">
      <h2>{L("가게 쿠폰 검수", "Shop coupon review")}</h2>
      {!rows.length && <p className="muted">{L("등록된 가게 쿠폰이 없습니다.", "No shop coupons yet.")}</p>}
      {rows.map((c) => (
        <div className="operator-row" key={c.id}>
          <span><b>{c.shop}</b> · {c.title} · {c.startDate}–{c.endDate} · {L("발급", "issued")} {c.issued}/{c.quantity} · {L("사용", "used")} {c.used} · {c.status}</span>
          <button type="button" className="secondary" onClick={() => api("operator/shop-coupons/status", { id: c.id, status: c.status === "active" ? "paused" : "active" }).then((r) => setRows(r.coupons)).catch(() => {})}>{c.status === "active" ? L("중지", "Pause") : L("재개", "Resume")}</button>
        </div>
      ))}
    </section>
  );
}
