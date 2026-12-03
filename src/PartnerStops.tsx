import { useEffect, useState } from "react";
import { Store } from "lucide-react";
import { api } from "./api";

// Reviewed partner shops in the neighborhoods a route passes through, with
// their coupons. Collecting a coupon gives a code to show at the counter.
type Shop = { id: string; data: any; coupons: any[] };
export function PartnerStops({ lang, areaIds }: { lang: string; areaIds: string[] }) {
  const ko = lang === "ko";
  const L = (k: string, e: string) => (ko ? k : e);
  const [shops, setShops] = useState<Shop[]>([]);
  const [mine, setMine] = useState<any[]>([]);
  const [note, setNote] = useState("");
  const key = areaIds.slice().sort().join(",");
  useEffect(() => {
    let live = true;
    if (!areaIds.length) { setShops([]); return; }
    api("listings")
      .then(async (r) => {
        const near = (r.listings || []).filter((l: any) => l.data?.kind === "shop" && areaIds.includes(l.data.areaId)).slice(0, 6);
        const withOffers = await Promise.all(near.map(async (l: any) => {
          try { const o = await api(`shop/public-offers?placeId=${encodeURIComponent(l.id)}`); return { id: l.id, data: l.data, coupons: o.coupons || [] }; }
          catch { return { id: l.id, data: l.data, coupons: [] }; }
        }));
        if (live) setShops(withOffers);
      })
      .catch(() => live && setShops([]));
    api("shop/my-vouchers").then((r) => live && setMine(r.vouchers || [])).catch(() => {});
    return () => { live = false; };
  }, [key]);
  if (!shops.length) return null;
  const collect = async (couponId: string) => {
    setNote("");
    try {
      await api("shop/coupons/issue", { couponId });
      setMine((await api("shop/my-vouchers")).vouchers || []);
      setNote(L("쿠폰을 받았어요. 매장에서 아래 코드를 보여주세요.", "Coupon collected. Show the code below at the counter."));
    } catch (e: any) {
      const m = e.message;
      setNote(m === "SIGN_IN_REQUIRED" ? L("쿠폰은 로그인 후 받을 수 있어요. 상단 사람 아이콘에서 로그인해주세요.", "Sign in to collect coupons (person icon at the top).") : m === "ALREADY_ISSUED" ? L("이미 받은 쿠폰이에요.", "You already have this coupon.") : m === "SOLD_OUT" ? L("쿠폰이 모두 소진됐어요.", "This coupon has run out.") : m === "EXPIRED" ? L("사용 기간이 아니에요.", "This coupon is not valid today.") : L("쿠폰을 받지 못했어요. 잠시 후 다시 시도해주세요.", "Could not collect the coupon. Please try again."));
    }
  };
  return (
    <section className="partner-stops panel">
      <h3><Store size={18} /> {L("코스 근처 제휴 가게", "Partner shops near your route")}</h3>
      <p className="muted">{L("이 코스가 지나는 동네의 심사된 가게입니다. 들르면 쿠폰을 쓸 수 있어요.", "Reviewed shops in the neighborhoods this route passes. Drop in and use a coupon.")}</p>
      {shops.map((s) => (
        <article key={s.id} className="partner-stop">
          <strong>{ko ? s.data.titleKo : s.data.titleEn}</strong>
          <small>{s.data.address}{s.data.hours ? " · " + s.data.hours : ""}</small>
          <a className="action-link" href={`https://map.kakao.com/?q=${encodeURIComponent((s.data.titleKo || "") + " " + (s.data.address || ""))}`} target="_blank" rel="noreferrer">{L("카카오맵", "Kakao Map")} ↗</a>
          {s.coupons.map((c) => (
            <div key={c.id} className="partner-coupon">
              <span>{c.title} · {c.timeStart}–{c.timeEnd}{c.minOrder ? ` · ${L("최소", "min")} ${c.minOrder.toLocaleString()}${L("원", " KRW")}` : ""}{c.serviceMode !== "both" ? ` · ${c.serviceMode === "dine_in" ? L("매장", "dine-in") : L("포장", "takeaway")}` : ""}</span>
              <button className="secondary" disabled={c.remaining <= 0} onClick={() => void collect(c.id)}>{c.remaining <= 0 ? L("소진", "Sold out") : L("쿠폰 받기", "Collect")}</button>
            </div>
          ))}
        </article>
      ))}
      {note && <p className="notice" role="status">{note}</p>}
      {mine.filter((v) => v.status === "held").length > 0 && (
        <div className="my-codes">
          <h4>{L("내 쿠폰 코드", "My coupon codes")}</h4>
          {mine.filter((v) => v.status === "held").map((v) => (
            <p key={v.id}><code>{v.id}</code> · {v.title} · {L("~", "until ")}{v.endDate}</p>
          ))}
        </div>
      )}
    </section>
  );
}
