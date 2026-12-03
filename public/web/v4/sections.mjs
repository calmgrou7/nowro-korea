// Section pages for the top menu: /ko|en/events, districts, courses, shops, partners.
// All listings come from the server's public-data relays; keys stay server-side.
import { openDetail, openFromUrl } from "./detail.mjs?v=20261203i";
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const safeUrl = (u) => (/^https?:\/\//.test(u || "") ? String(u).replace(/^http:/, "https:") : "");
const koreaToday = () => new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10);
const addDays = (d, n) => new Date(Date.parse(d + "T00:00:00Z") + n * 86400000).toISOString().slice(0, 10);
const fmtTime = (iso) => { const d = new Date(Date.parse(iso) + 9 * 3600000).toISOString(); return d.slice(5, 10).replace("-", ".") + " " + d.slice(11, 16); };
async function getJson(url) {
  const r = await fetch(url, { signal: AbortSignal.timeout(25000) });
  const j = await r.json();
  if (!r.ok || (j.status && j.status !== "ok")) throw new Error(j.status || "unavailable");
  return j;
}
export function mapLinks(title, lat, lng) {
  const q = encodeURIComponent(title);
  const kakao = Number.isFinite(lat) && Number.isFinite(lng) ? `https://map.kakao.com/link/map/${q},${lat},${lng}` : `https://map.kakao.com/?q=${q}`;
  return { naver: `https://map.naver.com/p/search/${q}`, kakao };
}

// ---------- events ----------
function range(item) {
  const iso = /^\d{4}-\d{2}-\d{2}$/;
  if (iso.test(item.eventStart || "") && iso.test(item.eventEnd || "")) return [item.eventStart, item.eventEnd];
  const m = String(item.USAGE_DAY_WEEK_AND_TIME || "").match(/(\d{4}-\d{2}-\d{2})\s*[–~-]\s*(\d{4}-\d{2}-\d{2})/);
  if (m) return [m[1], m[2]];
  if (/^\d{4}-\d{2}-\d{2}$/.test(item.op_st_dt || "") && /^\d{4}-\d{2}-\d{2}$/.test(item.op_ed_dt || "") && !item.op_st_dt.startsWith("0000")) return [item.op_st_dt, item.op_ed_dt];
  return null;
}
export function normalizeEvents(sets) {
  const out = [], seen = new Set();
  for (const [kind, items, label, fallbackUrl] of sets)
    for (const it of items || []) {
      const title = it.MAIN_TITLE || it.title || "";
      if (!title || seen.has(kind + title)) continue;
      // Marine experiences and dateless exhibition venues are open regularly.
      const r = kind === "experience" ? ["0000-01-01", "9999-12-31"] : range(it) || (kind === "exhibition" && it.title ? ["0000-01-01", "9999-12-31"] : null);
      if (!r) continue;
      seen.add(kind + title);
      out.push({
        kind, title, start: r[0], end: r[1],
        place: it.MAIN_PLACE || it.PLACE || (/선택/.test(it.place_nm || "") ? "" : it.place_nm || ""),
        gugun: it.GUGUN_NM || "",
        lat: Number(it.LAT) || null, lng: Number(it.LNG) || null,
        image: safeUrl(it.MAIN_IMG_NORMAL),
        source: it.sourceLabel || label, sourceUrl: safeUrl(it.sourceUrl) || fallbackUrl,
        address: it.ADDR1 && it.ADDR1 !== (it.MAIN_PLACE || it.PLACE) ? it.ADDR1 : "",
        tel: it.CNTCT_TEL || "", fee: it.USAGE_AMOUNT || "",
        text: String(it.ITEMCNTNTS || it.SUBTITLE || "").slice(0, 1500),
        kopisId: it.kopisId || "", ktoId: it.ktoContentId || "",
        id: String(it.UC_SEQ || it.res_no || it.kopisId || title),
        raw: it,
      });
    }
  return out;
}
export function filterEvents(list, { kind = "all", gugun = "all", when = "upcoming" }, today = koreaToday()) {
  const until = when === "today" ? today : when === "week" ? addDays(today, 7) : when === "month" ? addDays(today, 31) : "9999-12-31";
  return list
    .filter((e) => (kind === "all" || e.kind === kind) && (gugun === "all" || e.gugun === gugun) && e.end >= today && e.start <= until)
    .sort((a, b) => {
      const ao = a.start <= today, bo = b.start <= today;
      if (ao !== bo) return ao ? -1 : 1;
      return ao ? a.end.localeCompare(b.end) : a.start.localeCompare(b.start);
    });
}
async function renderEvents(ctx) {
  const { t, el, app } = ctx;
  const kinds = [["all", t("전체", "All")], ["festival", t("축제", "Festivals")], ["show", t("공연", "Shows")], ["exhibition", t("전시", "Exhibitions")], ["experience", t("체험", "Experiences")]];
  el.innerHTML = `<div class="filters" role="group" aria-label="${esc(t("행사 필터", "Event filters"))}">
    <div class="chips" id="fKind">${kinds.map(([k, l], i) => `<button type="button" class="chip" data-k="${k}" aria-pressed="${i === 0}">${esc(l)}</button>`).join("")}</div>
    <label>${esc(t("지역", "District"))} <select id="fGu"><option value="all">${esc(t("부산 전체", "All Busan"))}</option></select></label>
    <label>${esc(t("기간", "When"))} <select id="fWhen"><option value="today">${esc(t("오늘", "Today"))}</option><option value="week" selected>${esc(t("이번 주", "This week"))}</option><option value="month">${esc(t("이번 달", "This month"))}</option><option value="upcoming">${esc(t("예정 전체", "All upcoming"))}</option></select></label>
  </div><p class="result-line" id="fCount" aria-live="polite">${esc(t("불러오는 중…", "Loading…"))}</p><div class="grid-cards" id="fList"></div><p class="checked" id="fChecked"></p>`;
  const settled = await Promise.allSettled(["festival", "performance", "exhibition", "experience"].map((s) => getJson("/api/v3/listings?source=" + s)));
  const pick = (i) => (settled[i].status === "fulfilled" ? settled[i].value : { items: [] });
  const list = normalizeEvents([
    ["festival", pick(0).items, t("한국관광공사·부산시", "KTO · Busan City"), "https://www.data.go.kr/data/15063500/openapi.do"],
    ["show", pick(1).items, "KOPIS", "https://www.kopis.or.kr/"],
    ["exhibition", pick(2).items, t("부산 문화 전시", "Busan exhibitions"), "https://www.data.go.kr/data/15063737/openapi.do"],
    ["experience", pick(3).items, t("부산 해양 체험", "Busan marine experiences"), "https://www.data.go.kr/data/15063564/openapi.do"],
  ]);
  const gus = [...new Set(list.map((e) => e.gugun).filter(Boolean))].sort();
  el.querySelector("#fGu").insertAdjacentHTML("beforeend", gus.map((g) => `<option>${esc(g)}</option>`).join(""));
  const checked = settled.map((s) => s.status === "fulfilled" && s.value.checkedAt).filter(Boolean).sort().pop();
  el.querySelector("#fChecked").textContent = checked ? t("마지막 확인 ", "Last checked ") + fmtTime(checked) + " KST · " + t("출처: 한국관광공사 TourAPI, 부산광역시, KOPIS", "Sources: KTO TourAPI, Busan City, KOPIS") : "";
  const failed = settled.filter((s) => s.status !== "fulfilled").length;
  const state = { kind: "all", gugun: "all", when: "week" };
  const label = Object.fromEntries(kinds);
  const draw = () => {
    const rows = filterEvents(list, state);
    el.querySelector("#fCount").textContent = t(`${rows.length}개 행사`, `${rows.length} events`) + (failed ? t(" · 일부 출처를 잠시 불러오지 못했어요", " · some sources are temporarily unavailable") : "");
    el.querySelector("#fList").innerHTML = rows.length ? rows.slice(0, 120).map((e) => {
      const m = mapLinks(e.place || e.title, e.lat, e.lng), permanent = e.start === "0000-01-01";
      return `<article class="card" data-i="${rows.indexOf(e)}">${e.image ? `<img src="${esc(e.image)}" alt="" loading="lazy">` : ""}<div class="card-b"><span class="tag">${esc(label[e.kind])}</span><h3><button type="button" class="card-open">${esc(e.title)}</button></h3>
        <p class="meta">${permanent ? esc(t("상시 운영", "Open regularly")) : esc(e.start.slice(5).replace("-", ".") + " – " + e.end.slice(5).replace("-", "."))}${e.gugun ? " · " + esc(e.gugun) : ""}</p>${e.place ? `<p class="meta">${esc(e.place)}</p>` : ""}
        <p class="links"><a href="${esc(m.naver)}" target="_blank" rel="noopener noreferrer">${esc(t("네이버 지도", "Naver Map"))}</a> · <a href="${esc(m.kakao)}" target="_blank" rel="noopener noreferrer">${esc(t("카카오맵", "Kakao Map"))}</a>${e.sourceUrl ? ` · <a href="${esc(e.sourceUrl)}" target="_blank" rel="noopener noreferrer">${esc(t("출처", "Source"))}</a>` : ""}</p>
        <button type="button" class="btn btn-lime card-open">${esc(t("자세히 보기", "View details"))}</button></div></article>`;
    }).join("") : `<div class="empty">${esc(t("조건에 맞는 행사가 없어요. 기간을 넓혀 보세요.", "No events match. Try a longer period."))}</div>`;
  };
  const entryOf = (e) => ({ ...e, key: e.kind + ":" + e.id, tag: label[e.kind], dates: e.start === "0000-01-01" ? t("상시 운영", "Open regularly") : e.start + " – " + e.end });
  el.querySelector("#fList").addEventListener("click", (ev) => {
    if (!ev.target.closest(".card-open")) return;
    const card = ev.target.closest(".card"); const rows = filterEvents(list, state);
    const e = rows[Number(card?.dataset.i)]; if (e) openDetail(entryOf(e), { t, lang: ctx.lang, app });
  });
  el.querySelector("#fKind").addEventListener("click", (ev) => { const b = ev.target.closest(".chip"); if (!b) return; el.querySelectorAll("#fKind .chip").forEach((c) => c.setAttribute("aria-pressed", String(c === b))); state.kind = b.dataset.k; draw(); });
  el.querySelector("#fGu").addEventListener("change", (ev) => { state.gugun = ev.target.value; draw(); });
  el.querySelector("#fWhen").addEventListener("change", (ev) => { state.when = ev.target.value; draw(); });
  draw();
  openFromUrl(list.map(entryOf), { t, lang: ctx.lang, app });
}

// ---------- districts ----------
const TYPE = { 12: ["관광지", "Sight", "sight"], 14: ["문화시설", "Culture", "culture"], 15: ["행사", "Event", "event"], 28: ["레포츠", "Leisure", "leisure"], 38: ["쇼핑", "Shopping", "shopping"], 39: ["음식", "Food", "food"], 76: ["관광지", "Sight", "sight"], 78: ["문화시설", "Culture", "culture"], 75: ["레포츠", "Leisure", "leisure"], 79: ["쇼핑", "Shopping", "shopping"], 82: ["음식", "Food", "food"], 85: ["행사", "Event", "event"] };
async function renderDistricts(ctx) {
  const { t, el, en, app, lang } = ctx;
  const { districts } = await getJson("/api/v4/districts").catch(() => ({ districts: [] }));
  const start = new URLSearchParams(location.search).get("d");
  let current = districts.find((d) => d.id === start) || districts.find((d) => d.id === "haeundae") || districts[0];
  el.innerHTML = `<div class="tabs" role="tablist" id="dTabs">${districts.map((d) => `<button type="button" class="tab" role="tab" data-id="${d.id}">${esc(en ? d.en : d.ko)}</button>`).join("")}</div>
    <div class="filters"><div class="chips" id="dType"></div></div><p class="result-line" id="dCount" aria-live="polite"></p><div class="grid-cards" id="dList"></div><p class="checked" id="dChecked"></p>`;
  let typeFilter = "all", seq = 0;
  const load = async () => {
    const mine = ++seq;
    el.querySelectorAll("#dTabs .tab").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.id === current.id)));
    { const q = new URLSearchParams(location.search); q.set("d", current.id); history.replaceState(history.state, "", location.pathname + "?" + q); }
    el.querySelector("#dCount").textContent = t("불러오는 중…", "Loading…");
    el.querySelector("#dList").innerHTML = "";
    let data;
    try { data = await getJson(`/api/v4/places?lang=${lang}&district=${current.id}`); } catch { data = null; }
    if (mine !== seq) return; // a newer district was chosen meanwhile
    if (!data) { el.querySelector("#dCount").textContent = t("장소를 잠시 불러올 수 없어요. 잠시 후 다시 시도해 주세요.", "Places are unavailable right now. Please try again shortly."); return; }
    const items = data.items.filter((p) => !["32", "80"].includes(String(p.contenttypeid)));
    const types = [...new Set(items.map((p) => (TYPE[p.contenttypeid] || [])[2]).filter(Boolean))];
    el.querySelector("#dType").innerHTML = [["all", t("전체", "All")], ...types.map((k) => { const row = Object.values(TYPE).find((r) => r[2] === k); return [k, en ? row[1] : row[0]]; })]
      .map(([k, l]) => `<button type="button" class="chip" data-k="${k}" aria-pressed="${k === typeFilter}">${esc(l)}</button>`).join("");
    el.querySelector("#dChecked").textContent = t("출처: 한국관광공사 TourAPI · 마지막 확인 ", "Source: Korea Tourism Organization TourAPI · last checked ") + fmtTime(data.checkedAt || data.updatedAt) + " KST";
    const draw = () => {
      const rows = items.filter((p) => typeFilter === "all" || (TYPE[p.contenttypeid] || [])[2] === typeFilter);
      el.querySelector("#dCount").textContent = t(`${en ? current.en : current.ko} · 장소 ${rows.length}곳`, `${current.en} · ${rows.length} places`);
      el.querySelector("#dList").innerHTML = rows.length ? rows.slice(0, shown).map((p) => {
        const lat = Number(p.mapy), lng = Number(p.mapx), m = mapLinks(p.title, lat, lng), img = safeUrl(p.firstimage || p.firstimage2);
        return `<article class="card" data-id="${esc(p.contentid)}">${img ? `<img src="${esc(img)}" alt="" loading="lazy">` : ""}<div class="card-b"><span class="tag">${esc((TYPE[p.contenttypeid] || ["", ""])[en ? 1 : 0])}</span><h3><button type="button" class="card-open">${esc(p.title)}</button></h3><p class="meta">${esc(p.addr1 || "")}</p>
          <p class="links"><a href="${esc(m.naver)}" target="_blank" rel="noopener noreferrer">${esc(t("네이버 지도", "Naver Map"))}</a> · <a href="${esc(m.kakao)}" target="_blank" rel="noopener noreferrer">${esc(t("카카오맵", "Kakao Map"))}</a></p><button type="button" class="btn btn-lime card-open">${esc(t("자세히 보기", "View details"))}</button></div></article>`;
      }).join("") + (rows.length > shown ? `<button type="button" class="btn btn-ghost" id="dMore">${esc(t(`더 보기 (${rows.length - shown}곳 더)`, `Show more (${rows.length - shown} more)`))}</button>` : "") : `<div class="empty">${esc(t("이 조건의 장소가 아직 없어요.", "No places for this filter yet."))}</div>`;
      el.querySelector("#dMore")?.addEventListener("click", () => { shown += 120; draw(); });
    };
    let shown = 120;
    const placeEntry = (p) => ({ kind: "place", key: "place:" + p.contentid, id: p.contentid, ktoId: p.contentid, ktoType: p.contenttypeid, title: p.title, address: p.addr1 || "", tel: p.tel || "", lat: Number(p.mapy), lng: Number(p.mapx), image: safeUrl(p.firstimage || p.firstimage2), tag: (TYPE[p.contenttypeid] || ["", ""])[en ? 1 : 0], source: t("한국관광공사 TourAPI", "Korea Tourism Organization TourAPI"), sourceUrl: "https://api.visitkorea.or.kr/", raw: p });
    el.querySelector("#dList").onclick = (ev) => {
      if (!ev.target.closest(".card-open")) return;
      const p = items.find((x) => String(x.contentid) === ev.target.closest(".card")?.dataset.id);
      if (p) openDetail(placeEntry(p), { t, lang, app });
    };
    openFromUrl(items.map(placeEntry), { t, lang, app });
    el.querySelector("#dType").onclick = (ev) => { const b = ev.target.closest(".chip"); if (!b) return; typeFilter = b.dataset.k; el.querySelectorAll("#dType .chip").forEach((c) => c.setAttribute("aria-pressed", String(c === b))); draw(); };
    draw();
  };
  el.querySelector("#dTabs").addEventListener("click", (ev) => { const b = ev.target.closest(".tab"); if (!b) return; current = districts.find((d) => d.id === b.dataset.id); typeFilter = "all"; load(); });
  el.insertAdjacentHTML("beforeend", `<p><a class="btn btn-lime" href="${app("tab=ROUTES")}">${esc(t("이 동네에서 코스 만들기", "Plan a route here"))}</a></p>`);
  if (current) await load();
}

// ---------- courses ----------
function renderCourses(ctx) {
  const { t, el, app } = ctx;
  el.innerHTML = `<div class="course-choices">
    <article class="choice"><p class="eyebrow">A</p><h3>${esc(t("내 위치에서 추천받기", "Recommend from where I am"))}</h3>
      <p>${esc(t("지금 있는 곳 근처에서 오늘 열리는 축제·공연·전시와 가볼 곳을 걷거나 대중교통으로 이어 드려요. 위치는 동의할 때만 쓰고, 동네를 골라도 됩니다.", "We link today's festivals, shows, exhibitions and sights near you by walking or transit. Your location is used only if you allow it; you can pick a neighborhood instead."))}</p>
      <ol><li>${esc(t("위치 허용 또는 동네 선택", "Allow location or pick a neighborhood"))}</li><li>${esc(t("시간·예산·동행 선택", "Choose time, budget and company"))}</li><li>${esc(t("오늘 갈 수 있는 코스와 길찾기", "Get today's route with directions"))}</li></ol>
      <a class="btn btn-lime" href="${app("tab=ROUTES&start=near")}">${esc(t("내 위치로 시작", "Start near me"))}</a></article>
    <article class="choice"><p class="eyebrow">B</p><h3>${esc(t("가고 싶은 곳 골라서 만들기", "Pick what I want"))}</h3>
      <p>${esc(t("관심 분야와 시간, 동행, 예산을 정하고 최대 4곳을 고르면, 영업시간과 이동 시간을 고려한 순서로 정리해 드려요.", "Choose interests, time, company and budget, pick up to four places, and we order them around opening hours and travel time."))}</p>
      <ol><li>${esc(t("관심 분야·조건 선택", "Choose interests and conditions"))}</li><li>${esc(t("최대 4곳 고르기", "Pick up to four places"))}</li><li>${esc(t("최적 순서와 이동 안내", "Best order and travel guide"))}</li></ol>
      <a class="btn btn-lime" href="${app("tab=ROUTES&mode=selected")}">${esc(t("직접 골라서 시작", "Start picking"))}</a></article>
  </div><p class="result-line">${esc(t("코스 사이 정류장에는 근처의 심사된 가게와 쿠폰이 함께 표시돼요.", "Nearby reviewed shops and their coupons appear between the stops."))}</p>`;
}

// ---------- shops ----------
async function renderShops(ctx) {
  const { t, el, en, app } = ctx;
  el.innerHTML = `<p class="result-line" id="sCount">${esc(t("불러오는 중…", "Loading…"))}</p><div class="grid-cards" id="sList"></div>`;
  let shops = [];
  try { shops = ((await getJson("/api/listings")).listings || []).filter((l) => l.data?.kind === "shop"); } catch { shops = []; }
  if (!shops.length) {
    el.innerHTML = `<div class="empty"><b>${esc(t("첫 제휴 가게를 모집하고 있어요", "We are welcoming our first partner shops"))}</b>${esc(t("심사를 마친 가게가 여기에 나타나고, 코스 근처에 있을 때 추천됩니다.", "Reviewed shops appear here and are suggested when they are near a route."))}<a class="btn btn-lime" href="${app("tab=TODAY&login=1&account=partner")}">${esc(t("입점 신청", "Register my shop"))}</a></div>`;
    return;
  }
  el.querySelector("#sCount").textContent = t(`제휴 가게 ${shops.length}곳`, `${shops.length} partner shops`);
  el.querySelector("#sList").innerHTML = shops.map((s) => {
    const d = s.data, img = typeof d.images?.[0] === "string" && d.images[0].startsWith("data:image/") ? d.images[0] : "", m = mapLinks((en ? d.titleEn : d.titleKo) + " " + (d.address || ""), NaN, NaN);
    return `<article class="card" data-place="${esc(s.id)}" data-i="${shops.indexOf(s)}">${img ? `<img src="${esc(img)}" alt="" loading="lazy">` : ""}<div class="card-b"><h3><button type="button" class="card-open">${esc(en ? d.titleEn : d.titleKo)}</button></h3><p>${esc(en ? d.summaryEn : d.summaryKo)}</p><p class="meta">${esc(d.address || "")}${d.hours ? " · " + esc(d.hours) : ""}</p><p class="coupons"></p>
      <p class="links"><a href="${esc(m.naver)}" target="_blank" rel="noopener noreferrer">${esc(t("네이버 지도", "Naver Map"))}</a> · <a href="${esc(m.kakao)}" target="_blank" rel="noopener noreferrer">${esc(t("카카오맵", "Kakao Map"))}</a></p></div></article>`;
  }).join("");
  const shopEntry = (s) => { const d = s.data; return { kind: "shop", key: "shop:" + s.id, id: s.id, title: en ? d.titleEn : d.titleKo, address: d.address || "", tel: d.contact || "", text: [en ? d.descriptionEn : d.descriptionKo, d.hours ? t("영업시간: ", "Hours: ") + d.hours : "", d.menu ? t("메뉴: ", "Menu: ") + d.menu : ""].filter(Boolean).join("\n\n"), image: typeof d.images?.[0] === "string" && d.images[0].startsWith("data:image/") ? d.images[0] : "", tag: t("제휴 가게", "Partner shop"), raw: { routePlaceId: s.id, title: d.titleKo, MAIN_TITLE: d.titleKo } }; };
  el.querySelector("#sList").addEventListener("click", (ev) => { if (!ev.target.closest(".card-open")) return; const s = shops[Number(ev.target.closest(".card")?.dataset.i)]; if (s) openDetail(shopEntry(s), { t, lang: ctx.lang, app }); });
  openFromUrl(shops.map(shopEntry), { t, lang: ctx.lang, app });
  for (const card of el.querySelectorAll("[data-place]")) {
    getJson("/api/shop/public-offers?placeId=" + encodeURIComponent(card.dataset.place)).then((o) => {
      if (o.coupons?.length) card.querySelector(".coupons").textContent = t("쿠폰: ", "Coupons: ") + o.coupons.map((c) => c.title).join(" · ");
    }).catch(() => {});
  }
}

// ---------- partners ----------
function renderPartners(ctx) {
  const { t, el, app } = ctx;
  el.innerHTML = `<div class="course-choices">
    <article class="choice"><h3>${esc(t("무엇을 얻나요", "What you get"))}</h3><ul>
      <li>${esc(t("무료 등록: 사진, 메뉴, 영업시간", "Free listing: photos, menu, hours"))}</li><li>${esc(t("코스 노출: 근처를 지나는 여행자에게 추천", "Route placement: suggested to travelers passing nearby"))}</li>
      <li>${esc(t("쿠폰 직접 설정: 할인, 기간, 시간대, 수량, 1인 한도, 중복 사용, 매장/포장, 적용 코스", "Your own coupons: discount, dates, hours, quantity, per-person limit, combining, dine-in/takeaway, courses"))}</li><li>${esc(t("방문 통계: 개인 정보 없이 집계로만", "Visit insights: aggregates only"))}</li></ul></article>
    <article class="choice"><h3>${esc(t("등록 절차", "How to join"))}</h3><ol>
      <li>${esc(t("Google 또는 이메일로 로그인", "Sign in with Google or email"))}</li><li>${esc(t("업체 정보, 사업자등록증, 매장 사진 제출", "Submit business details, registration certificate and shop photos"))}</li>
      <li>${esc(t("운영자 확인 후 승인 (보통 1~2 영업일)", "Approval after review (usually 1–2 business days)"))}</li><li>${esc(t("승인되면 메뉴와 쿠폰을 직접 설정", "Once approved, set up your menu and coupons"))}</li></ol>
      <a class="btn btn-lime" href="${app("tab=TODAY&login=1&account=partner")}">${esc(t("로그인하고 입점 신청", "Sign in and apply"))}</a></article></div>`;
}

// Remove pictures the provider will not serve, instead of showing grey boxes.
if (typeof document !== "undefined") document.addEventListener("error", (ev) => { const img = ev.target; if (img instanceof HTMLImageElement && img.closest(".card")) img.remove(); }, true);
export const SECTIONS = { events: renderEvents, districts: renderDistricts, courses: renderCourses, shops: renderShops, partners: renderPartners };
