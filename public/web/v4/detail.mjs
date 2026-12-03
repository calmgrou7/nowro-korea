// In-site detail view for events and places: a bottom sheet on phones and a
// centred dialog on wider screens. Each open item gets ?item=<key> so it can
// be shared and closed with Back. Extra details load lazily from the server
// (TourAPI detail, KOPIS detail); keys stay server-side.
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const safeUrl = (u) => (/^https?:\/\//.test(u || "") ? String(u).replace(/^http:/, "https:") : "");
const mapLinks = (title, lat, lng) => {
  const q = encodeURIComponent(title);
  const located = Number.isFinite(lat) && Number.isFinite(lng) && lat > 33 && lat < 39;
  return {
    naver: `https://map.naver.com/p/search/${q}`,
    kakao: located ? `https://map.kakao.com/link/map/${q},${lat},${lng}` : `https://map.kakao.com/?q=${q}`,
    kakaoTo: located ? `https://map.kakao.com/link/to/${q},${lat},${lng}` : "",
  };
};
const INFO_LABELS = {
  usetime: ["이용 시간", "Hours"], usetimeculture: ["이용 시간", "Hours"], usetimeleports: ["이용 시간", "Hours"], opentime: ["영업 시간", "Opening hours"], opentimefood: ["영업 시간", "Opening hours"],
  restdate: ["쉬는 날", "Closed"], restdateculture: ["쉬는 날", "Closed"], restdateleports: ["쉬는 날", "Closed"], restdatefood: ["쉬는 날", "Closed"], restdateshopping: ["쉬는 날", "Closed"],
  usefee: ["요금", "Fee"], usetimefestival: ["요금", "Fee"], eventplace: ["장소", "Venue"], playtime: ["공연·행사 시간", "Times"], program: ["프로그램", "Programme"], agelimit: ["관람 연령", "Age"],
  parking: ["주차", "Parking"], parkingculture: ["주차", "Parking"], parkingfood: ["주차", "Parking"], parkingshopping: ["주차", "Parking"], firstmenu: ["대표 메뉴", "Signature menu"], treatmenu: ["메뉴", "Menu"],
  infocenter: ["문의", "Contact"], infocenterculture: ["문의", "Contact"], infocenterfood: ["문의", "Contact"], infocentershopping: ["문의", "Contact"], infocenterleports: ["문의", "Contact"],
  sponsor1: ["주최", "Organiser"], sponsor1tel: ["주최 연락처", "Organiser phone"], chkbabycarriage: ["유모차", "Strollers"], chkpet: ["반려동물", "Pets"],
};

let sheet = null, current = null, opener = null;
export function itemKey(entry) {
  return entry.key || [entry.kind, entry.kopisId || entry.ktoId || entry.id || entry.title].join(":");
}
function close(fromPop = false) {
  if (!sheet) return;
  sheet.remove();
  sheet = null;
  document.documentElement.classList.remove("sheet-open");
  if (!fromPop && new URLSearchParams(location.search).has("item")) history.back();
  opener?.focus?.();
  current = null;
}
if (typeof window !== "undefined") {
  window.addEventListener("popstate", () => { if (sheet && !new URLSearchParams(location.search).has("item")) close(true); });
  window.addEventListener("keydown", (e) => { if (e.key === "Escape" && sheet) close(); });
}

export function openDetail(entry, { t, lang, app, push = true }) {
  if (sheet) close(true);
  current = entry;
  opener = document.activeElement;
  if (push) {
    const q = new URLSearchParams(location.search);
    q.set("item", itemKey(entry));
    history.pushState({ item: itemKey(entry) }, "", location.pathname + "?" + q);
  }
  const m = mapLinks(entry.place || entry.address || entry.title, entry.lat, entry.lng);
  sheet = document.createElement("div");
  sheet.className = "sheet-backdrop";
  sheet.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="sheetTitle" tabindex="-1">
    <div class="sheet-grip" aria-hidden="true"></div>
    <button type="button" class="sheet-close" aria-label="${esc(t("닫기", "Close"))}">×</button>
    ${entry.image ? `<img class="sheet-img" src="${esc(entry.image)}" alt="">` : ""}
    <div class="sheet-body">
      ${entry.tag ? `<span class="tag">${esc(entry.tag)}</span>` : ""}
      <h2 id="sheetTitle">${esc(entry.title)}</h2>
      <dl class="sheet-facts">
        ${entry.dates ? `<dt>${esc(t("기간", "Dates"))}</dt><dd>${esc(entry.dates)}</dd>` : ""}
        ${entry.place ? `<dt>${esc(t("장소", "Venue"))}</dt><dd>${esc(entry.place)}</dd>` : ""}
        ${entry.address ? `<dt>${esc(t("주소", "Address"))}</dt><dd>${esc(entry.address)}</dd>` : ""}
        ${entry.fee ? `<dt>${esc(t("요금", "Fee"))}</dt><dd>${esc(entry.fee)}</dd>` : ""}
        ${entry.tel ? `<dt>${esc(t("문의", "Contact"))}</dt><dd>${esc(entry.tel)}</dd>` : ""}
      </dl>
      <div class="sheet-more" aria-live="polite">${entry.ktoId || entry.kopisId ? `<p class="muted">${esc(t("자세한 정보를 불러오는 중…", "Loading details…"))}</p>` : ""}${entry.text ? `<p class="sheet-text">${esc(entry.text)}</p>` : ""}</div>
      <div class="sheet-actions">
        <a class="btn btn-lime" id="sheetAdd" href="${app("tab=ROUTES&mode=selected&pick=1")}">${esc(t("코스에 넣기", "Add to my route"))}</a>
        ${m.kakaoTo ? `<a class="btn btn-ghost" href="${esc(m.kakaoTo)}" target="_blank" rel="noopener noreferrer">${esc(t("카카오맵 길찾기", "Kakao directions"))}</a>` : ""}
      </div>
      <p class="sheet-links"><a href="${esc(m.naver)}" target="_blank" rel="noopener noreferrer">${esc(t("네이버 지도", "Naver Map"))}</a> · <a href="${esc(m.kakao)}" target="_blank" rel="noopener noreferrer">${esc(t("카카오맵", "Kakao Map"))}</a></p>
      ${entry.sourceUrl || entry.source ? `<p class="sheet-source">${esc(t("출처", "Source"))}: ${entry.sourceUrl ? `<a href="${esc(entry.sourceUrl)}" target="_blank" rel="noopener noreferrer">${esc(entry.source || entry.sourceUrl)}</a>` : esc(entry.source)}</p>` : ""}
    </div></div>`;
  document.body.appendChild(sheet);
  document.documentElement.classList.add("sheet-open");
  sheet.addEventListener("click", (e) => { if (e.target === sheet || e.target.closest(".sheet-close")) close(); });
  sheet.querySelector(".sheet-img")?.addEventListener("error", (e) => e.target.remove());
  // Hand the raw item to the app so route B starts with it selected.
  sheet.querySelector("#sheetAdd").addEventListener("click", () => {
    try { sessionStorage.setItem("nowro-pick", JSON.stringify(entry.raw || {})); } catch { /* storage blocked: the app opens without a pick */ }
  });
  sheet.querySelector(".sheet").focus();
  loadMore(entry, { t, lang });
}

async function loadMore(entry, { t, lang }) {
  const box = () => (current === entry && sheet ? sheet.querySelector(".sheet-more") : null);
  try {
    let rows = [], text = "", homepage = "";
    if (entry.kopisId) {
      const r = await fetch("/api/performance-detail?id=" + encodeURIComponent(entry.kopisId), { signal: AbortSignal.timeout(20000) }).then((x) => x.json());
      const p = r.items?.[0] || {};
      if (p.ADDR1) rows.push([t("주소", "Address"), p.ADDR1]);
      if (p.USAGE_AMOUNT) rows.push([t("요금", "Fee"), p.USAGE_AMOUNT]);
      if (p.CNTCT_TEL) rows.push([t("문의", "Contact"), p.CNTCT_TEL]);
      text = p.ITEMCNTNTS || "";
      if (Number.isFinite(Number(p.LAT))) { entry.lat = Number(p.LAT); entry.lng = Number(p.LNG); }
    } else if (entry.ktoId) {
      const r = await fetch(`/api/v4/detail?lang=${lang}&id=${encodeURIComponent(entry.ktoId)}${entry.ktoType ? "&type=" + encodeURIComponent(entry.ktoType) : ""}`, { signal: AbortSignal.timeout(20000) }).then((x) => x.json());
      if (r.status !== "ok") throw new Error("unavailable");
      if (r.address && !entry.address) rows.push([t("주소", "Address"), r.address]);
      if (r.tel && !entry.tel) rows.push([t("문의", "Contact"), r.tel]);
      // Dates are already shown above; only labelled fields are listed.
      for (const [k, v] of Object.entries(r.info || {})) if (INFO_LABELS[k] && !(k === "eventplace" && entry.place)) rows.push([INFO_LABELS[k][lang === "en" ? 1 : 0], v]);
      text = r.overview || "";
      homepage = safeUrl(r.homepage);
    } else return;
    const el = box();
    if (!el) return;
    el.innerHTML = `${rows.length ? `<dl class="sheet-facts">${rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join("")}</dl>` : ""}${text ? `<p class="sheet-text">${esc(text)}</p>` : ""}${homepage ? `<p><a href="${esc(homepage)}" target="_blank" rel="noopener noreferrer">${esc(t("공식 홈페이지", "Official website"))} ↗</a></p>` : ""}${!rows.length && !text ? `<p class="muted">${esc(t("추가 정보가 없습니다.", "No further details available."))}</p>` : ""}`;
  } catch {
    const el = box();
    if (el) el.innerHTML = `<p class="muted">${esc(t("자세한 정보를 지금 불러올 수 없어요. 아래 출처에서 확인해 주세요.", "Details are unavailable right now. Please check the source below."))}</p>`;
  }
}

// Open the item named in ?item= once the list has loaded.
export function openFromUrl(entries, ctx) {
  const key = new URLSearchParams(location.search).get("item");
  if (!key) return;
  const entry = entries.find((e) => itemKey(e) === key);
  if (entry) openDetail(entry, { ...ctx, push: false });
}
