import { CONTACT, POLICY_VERSION, businessLine } from "../policies.mjs?v=20261203j";
import { openDetail, openFromUrl } from "./detail.mjs?v=20261203j";

// Sign-in returns (Google OAuth and email links) land on "/" with the tokens in
// the URL fragment. Only the app can finish sign-in, so hand the fragment over
// before anything else runs, exactly as the v3 home did.
if (/(?:^|[#&])(?:access_token|refresh_token|error|error_code|error_description)=/.test(location.hash)) {
  location.replace((location.pathname.startsWith("/en/") ? "/en/" : "/ko/") + "?tab=TODAY" + location.hash);
  throw new Error("Handing sign-in over to the app");
}
// Old in-page anchors now have their own pages.
{
  const moved = { "#live": "events", "#districts": "districts", "#courses": "courses", "#shops": "shops", "#partners": "partners" }[location.hash];
  if (moved) {
    location.replace((location.pathname.startsWith("/en/") ? "/en/" : "/ko/") + moved);
    throw new Error("Moved to the section page");
  }
}

// NOWRO v4 homepage. All event and place data comes from the server's
// /api/v3/listings relay (TourAPI, Busan open data, KOPIS). Nothing here is
// sample data except blocks explicitly labelled as examples.
const params = new URLSearchParams(location.search);
const lang = params.get("lang") === "en" || (!params.has("lang") && location.pathname.startsWith("/en/")) ? "en" : "ko";
const en = lang === "en";
const t = (ko, e) => (en ? e : ko);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const app = (q) => `/${lang}/?${q}`;
const policy = (view) => `/web/v4/page.html?view=${view}&lang=${lang}`;
const safeUrl = (u) => (/^https?:\/\//.test(u || "") ? u.replace(/^http:/, "https:") : "");
document.documentElement.lang = lang;
document.title = t("NOWRO Korea · 오늘의 부산", "NOWRO Korea · Busan today");

// Busan districts used by the tabs. sigungu = TourAPI sigungucode for areaCode 6.
const DISTRICTS = [
  { id: "haeundae", sigungu: "16", gugun: "해운대구", ko: "해운대", en: "Haeundae", img: "haeundae-lights.webp", noteKo: "해변과 겨울 빛축제, 블루라인파크. 처음 오는 여행자가 가장 많이 머무는 곳입니다.", noteEn: "Beach, winter light festival nights and the Blueline Park. The most popular base for first-time visitors." },
  { id: "gwangalli", sigungu: "12", gugun: "수영구", ko: "광안리·수영", en: "Gwangalli", img: "hero.webp", noteKo: "광안대교 야경과 해변 카페, 드론 라이트쇼. 늦은 오후부터 밤까지가 좋습니다.", noteEn: "Bridge views, beach cafés and drone light shows. Best from late afternoon into the night." },
  { id: "nampo", sigungu: "15", gugun: "중구", ko: "남포·자갈치", en: "Nampo · Jagalchi", img: "jagalchi.webp", noteKo: "자갈치시장, BIFF 광장 길거리 음식, 국제시장. 걸어서 둘러보기 좋은 원도심입니다.", noteEn: "Fish market, BIFF Square street food and Gukje Market. Old Busan, easy on foot." },
  { id: "yeongdo", sigungu: "14", gugun: "영도구", ko: "영도", en: "Yeongdo", img: "yeongdo-huinnyeoul.webp", noteKo: "흰여울 절벽 골목, 조선소 자리의 카페, 태종대 해안.", noteEn: "White cliffside alleys, cafés in old shipyards and the Taejongdae coast." },
  { id: "gamcheon", sigungu: "10", gugun: "사하구", ko: "감천", en: "Gamcheon", img: "gamcheon.webp", noteKo: "계단식 파스텔 마을과 예술 골목, 항구가 보이는 옥상 전망.", noteEn: "Stacked pastel houses, art lanes and rooftop views over the harbour." },
  { id: "gijang", sigungu: "3", gugun: "기장군", ko: "기장", en: "Gijang", img: "yonggungsa.webp", noteKo: "바위 위 해동용궁사, 멸치 항구, 바닷가 빵집.", noteEn: "Haedong Yonggungsa on the rocks, anchovy harbours and seaside bakeries." },
];
const TYPE = { 12: ["관광지", "Sight"], 14: ["문화시설", "Culture"], 15: ["행사", "Event"], 28: ["레포츠", "Leisure"], 32: ["숙박", "Stay"], 38: ["쇼핑", "Shopping"], 39: ["음식", "Food"], 76: ["관광지", "Sight"], 78: ["문화시설", "Culture"], 75: ["레포츠", "Leisure"], 79: ["쇼핑", "Shopping"], 80: ["숙박", "Stay"], 82: ["음식", "Food"], 85: ["행사", "Event"] };

const koreaToday = () => new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10);
const fmtDate = (d) => {
  const [y, m, day] = d.split("-").map(Number);
  return en ? new Date(Date.UTC(y, m - 1, day)).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }) : `${m}월 ${day}일`;
};
const fmtTime = (iso) => {
  const d = new Date(Date.parse(iso) + 9 * 3600000).toISOString();
  return d.slice(5, 10).replace("-", ".") + " " + d.slice(11, 16);
};
async function listings(source) {
  const r = await fetch("/api/v3/listings?source=" + source, { signal: AbortSignal.timeout(20000) });
  const j = await r.json();
  if (!r.ok || j.status !== "ok") throw new Error(j.status || "unavailable");
  return j;
}
import {eventRange} from "./dates.mjs?v=20261203j";

// ---------- page skeleton ----------
const sectionUrl = (s) => "/" + lang + "/" + s;
const nav = [["events", t("오늘의 행사", "What's on")], ["districts", t("동네", "Neighborhoods")], ["courses", t("코스", "Courses")], ["shops", t("로컬 가게", "Local shops")], ["partners", t("입점 안내", "For shops")]];
// <base href="/web/v4/"> would send bare "#live" links to /web/v4/#live, so
// every in-page link is qualified with this page's own address.
const here = location.pathname + location.search;
const local = (hash) => here + hash;
document.getElementById("nav").innerHTML = nav.map(([s, l]) => `<a href="${sectionUrl(s)}">${esc(l)}</a>`).join("");
const homeMobileMenu = document.getElementById("homeMobileMenu");
const mobileNav = document.getElementById("homeMobileNav");
if (homeMobileMenu && mobileNav) {
  const summary = homeMobileMenu.querySelector("summary");
  summary.setAttribute("aria-label", t("메뉴", "Menu"));
  mobileNav.setAttribute("aria-label", t("모바일 여행 메뉴", "Mobile travel menu"));
  mobileNav.innerHTML = nav.slice(0, 4).map(([s, label]) =>
    `<a href="${sectionUrl(s)}">${esc(label)}</a>`).join("") +
    `<a href="${app("tab=TODAY&login=1")}">${esc(t("로그인 · 내 계정", "Sign in or my account"))}</a>`;
  mobileNav.addEventListener("click", (event) => {
    if (event.target.closest("a")) homeMobileMenu.open = false;
  });
  homeMobileMenu.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && homeMobileMenu.open) {
      event.preventDefault();
      homeMobileMenu.open = false;
      summary.focus();
    }
  });
}
const langSel = document.getElementById("lang");
langSel.value = lang;
langSel.addEventListener("change", () => { location.href = "/" + langSel.value + "/"; });
document.getElementById("brand").href = "/" + lang + "/";
const signin = document.getElementById("signin");
signin.href = app("tab=TODAY&login=1");
signin.textContent = t("로그인", "Sign in");
const plan = document.getElementById("plan");
plan.href = sectionUrl("courses");
const sessionReady = fetch("/api/status", { signal: AbortSignal.timeout(10000) })
  .then((r) => r.json())
  .then((s) => { if (s?.session?.authenticated) signin.textContent = t("내 계정", "My account"); })
  .catch(() => { /* keep the sign-in link */ });
plan.textContent = t("코스 만들기", "Plan a route");

document.getElementById("main").innerHTML = `
<section class="hero">
  <img class="hero-img" src="images/hero.webp" alt="${esc(t("광안리 해변에서 본 해 질 녘 광안대교", "Gwangan Bridge at dusk seen from Gwangalli Beach"))}">
  <div class="wrap">
    <div class="home-mobile-intro">
      <p class="home-mobile-kicker">${esc(t("부산 여행 가이드", "Busan travel guide"))}</p>
      <h1>${esc(t("오늘 부산에서 어디 갈까?", "Where to go in Busan today?"))}</h1>
      <p>${esc(t("동네, 볼거리, 산책 코스를 한눈에.", "Discover neighborhoods, events, and routes."))}</p>
      <a class="btn btn-lime home-mobile-cta" href="${sectionUrl("events")}">${esc(t("오늘 볼거리 보기", "See things to do today"))} →</a>
    </div>
    <span class="live-pill"><b></b><span id="liveCount">${esc(t("오늘 부산 행사를 불러오는 중", "Loading today's events in Busan"))}</span></span>
    <h1>${en ? "Busan, routed by <em>what's on today.</em>" : "오늘 열리는 것으로<br><em>부산을 잇다.</em>"}</h1>
    <p class="lede">${esc(t("동네와 관심사를 고르면 오늘의 축제·전시·공연을 걷기 좋은 코스로 묶고, 그 사이 동네 가게와 쿠폰을 함께 보여드려요.", "Pick a neighborhood and what you love. NOWRO links today's festivals, exhibitions and shows into one walkable course, with local shops and their coupons between the stops."))}</p>
    <div class="planner" role="group" aria-label="${esc(t("코스 만들기", "Plan a route"))}">
      <div><label for="pDistrict">${esc(t("출발 동네", "Start in"))}</label><select id="pDistrict">${DISTRICTS.map((d) => `<option value="${d.id}"${d.id === "gwangalli" ? " selected" : ""}>${esc(en ? d.en : d.ko)}</option>`).join("")}</select></div>
      <div><label for="pWhen">${esc(t("언제", "When"))}</label><select id="pWhen"><option value="now">${esc(t("지금부터", "From now"))}</option><option value="later">${esc(t("다른 날짜", "Another day"))}</option></select></div>
      <div class="f-int"><label>${esc(t("관심사", "I'm into"))}</label><div class="chips" id="chips"></div></div>
      <a class="btn btn-lime" id="planGo" href="${app("tab=ROUTES")}">${esc(t("코스 만들기 →", "Build my route →"))}</a>
    </div>
    <p class="planner-note">${esc(t("위치 권한 없이도 동네를 골라 시작할 수 있어요. 내 위치(GPS) 사용은 선택입니다.", "You can start by picking a neighborhood. Using your device location is optional."))}</p>
  </div>
</section>

<nav class="wrap home-mobile-shortcuts" aria-label="${esc(t("여행 바로가기", "Travel shortcuts"))}">
  <a href="${sectionUrl("districts")}">${esc(t("동네", "Areas"))}</a>
  <a href="${sectionUrl("courses")}">${esc(t("추천 코스", "Routes"))}</a>
  <a href="${sectionUrl("shops")}">${esc(t("로컬 가게", "Local shops"))}</a>
</nav>

<section class="board-band sec" id="live">
  <div class="wrap">
    <div class="sec-head">
      <div><p class="eyebrow">${esc(t("실시간 보드", "Live board"))} · ${esc(fmtDate(koreaToday()))}</p><h2>${esc(t("오늘과 다가오는 부산 행사", "On in Busan now and soon"))}</h2></div>
      <p>${esc(t("한국관광공사·부산시·KOPIS 공공데이터에서 받아옵니다. 방문 전 주최 측 안내를 한 번 더 확인하세요.", "Pulled from Korea Tourism Organization, Busan city and KOPIS open data. Check with the organiser before you go."))}</p>
    </div>
    <div id="board"><div class="empty">${esc(t("행사 목록을 불러오는 중…", "Loading events…"))}</div></div>
    <div class="board-foot"><span class="checked" id="checked"></span><a href="${policy("help")}" class="report">${esc(t("잘못된 정보 신고", "Report a problem"))}</a></div>
  </div>
</section>

<section class="sec" id="districts">
  <div class="wrap">
    <div class="sec-head">
      <div><p class="eyebrow">${esc(t("동네", "Neighborhoods"))}</p><h2>${esc(t("머무는 곳에서 시작하세요", "Start where you're staying"))}</h2></div>
      <p>${esc(t("동네마다 오늘 열리는 행사와 한국관광공사 등록 장소를 보여드려요.", "Each neighborhood shows what's on today and places listed by the Korea Tourism Organization."))}</p>
    </div>
    <div class="tabs" role="tablist" aria-label="${esc(t("동네", "Neighborhoods"))}" id="tabs"></div>
    <div class="district" id="district" role="tabpanel"></div>
  </div>
</section>

<section class="sec" id="courses" data-flush>
  <div class="wrap">
    <div class="sec-head">
      <div><p class="eyebrow">${esc(t("이번 주 코스 아이디어", "Course ideas this week"))}</p><h2>${esc(t("행사를 둘러보고 코스를 짜 보세요", "Browse events and plan a route"))}</h2></div>
      <p>${esc(t("공공데이터에 등록된 행사입니다. 코스 만들기에서는 출발 동네와 관심사를 직접 고릅니다.", "These events are listed in public data. In the route planner, choose your own starting area and interests."))}</p>
    </div>
    <div class="courses" id="courseCards"></div>
  </div>
</section>

<section class="sec" id="ticket" data-flush>
  <div class="wrap ticket-sec">
    <div class="ticket-copy">
      <p class="eyebrow">${esc(t("루트 티켓 · 예시", "Route ticket · example"))}</p>
      <h2>${esc(t("정류장마다 시간, 우회는 짧게", "Every stop timed, every detour short"))}</h2>
      <p>${esc(t("코스를 만들면 출발 시각, 걷는 시간, 쿠폰이 있는 가게를 한 장의 티켓으로 보여드려요. 쿠폰은 매장에서 1회용 코드로 확인합니다.", "Your course becomes one route ticket with departure times, walking minutes and the shop stops that have coupons. Shops confirm coupons with a one-time code."))}</p>
      <div class="btn-row"><a class="btn btn-lime" href="${app("tab=ROUTES")}">${esc(t("내 코스 만들기", "Build my own"))}</a><a class="btn btn-ghost" href="${local("#faq")}">${esc(t("쿠폰 사용 방법", "How coupons work"))}</a></div>
    </div>
    <div class="ticket" aria-label="${esc(t("루트 티켓 예시", "Example route ticket"))}">
      <div class="main">
        <div class="row"><div class="code"><small>FROM</small>GML</div><div class="arrow"></div><div class="code to"><small>TO</small>HUD</div></div>
        <ul class="legs">
          <li><span class="tm">17:00</span><span class="dot"></span><span>${esc(t("광안리 해변", "Gwangalli Beach"))}</span><span class="walk">start</span></li>
          <li class="shop"><span class="tm">17:40</span><span class="dot"></span><span>${esc(t("오션뷰 카페 (예시)", "Ocean-view café (example)"))}</span><span class="walk">${esc(t("6분 · 쿠폰", "6 min · coupon"))}</span></li>
          <li><span class="tm">18:30</span><span class="dot"></span><span>${esc(t("버스로 해운대 이동", "Bus to Haeundae"))}</span><span class="walk">${esc(t("18분", "18 min"))}</span></li>
          <li><span class="tm">19:00</span><span class="dot"></span><span>${esc(t("해운대 빛축제", "Haeundae Light Festival"))}</span><span class="walk">${esc(t("4분", "4 min"))}</span></li>
        </ul>
      </div>
      <div class="stub"><div><div class="k">${esc(t("예시", "Example"))}</div><div class="v">${esc(fmtDate(koreaToday()))}</div></div><div><div class="k">${esc(t("걷기", "Walk"))}</div><div class="v">2.4 km</div></div><div><div class="k">${esc(t("쿠폰", "Coupons"))}</div><div class="v">1</div></div></div>
    </div>
  </div>
</section>

<section class="sec" id="shops" data-flush>
  <div class="wrap">
    <div class="sec-head">
      <div><p class="eyebrow">${esc(t("로컬 가게", "Local shops"))}</p><h2>${esc(t("잠깐 들를 만한 동네 가게", "Shops worth the short detour"))}</h2></div>
      <p>${esc(t("심사를 거쳐 등록된 식당·카페·소품 가게입니다. 코스 근처에 있을 때만 추천합니다.", "Restaurants, cafés and goods shops that passed our review. We suggest them only when they sit close to your route."))}</p>
    </div>
    <div id="shopList"><div class="empty">${esc(t("가게 목록을 불러오는 중…", "Loading shops…"))}</div></div>
  </div>
</section>

<section class="sec" data-flush>
  <div class="wrap">
    <div class="sec-head"><div><p class="eyebrow">${esc(t("이용 방법", "How it works"))}</p><h2>${esc(t("빈 오후를 꽉 찬 코스로", "From a free afternoon to a full route"))}</h2></div></div>
    <ol class="steps">
      <li><h3>${esc(t("동네와 시간 고르기", "Tell us where and when"))}</h3><p>${esc(t("출발 동네, 날짜, 관심사를 고르세요. 둘러보기는 회원가입 없이 됩니다.", "Pick a starting neighborhood, a day and a few interests. Browsing needs no account."))}</p></li>
      <li><h3>${esc(t("오늘의 코스 받기", "Get today's course"))}</h3><p>${esc(t("진행 중인 행사와 관광지를 가까운 순서로 연결합니다.", "We link live events and sights by the shortest path."))}</p></li>
      <li><h3>${esc(t("동네 가게 들르기", "Stop by local shops"))}</h3><p>${esc(t("경로 가까이 있는 가게와 쿠폰이 정류장 사이에 나타납니다.", "Shops near your path appear between stops, each with its coupon."))}</p></li>
      <li><h3>${esc(t("매장에서 쿠폰 확인", "Show your coupon"))}</h3><p>${esc(t("쿠폰 코드를 보여주면 매장이 사용 처리합니다. 매장에는 쿠폰 유효 여부만 보입니다.", "Show the coupon code at the counter. The shop only sees whether it is valid."))}</p></li>
    </ol>
  </div>
</section>

<section class="partner-band sec" id="partners">
  <div class="wrap partner">
    <div class="partner-copy">
      <p class="eyebrow">${esc(t("가게 사장님께", "For local shops"))}</p>
      <h2>${esc(t("코스 사이에 우리 가게를", "Put your shop between the stops"))}</h2>
      <p class="muted">${esc(t("식당·카페·소품 가게를 등록하면, 근처를 지나는 여행자에게 추천됩니다. 메뉴와 쿠폰 조건은 사장님이 직접 정합니다.", "Register your restaurant, café or goods shop and NOWRO suggests it to travelers passing nearby. You set your own menu and coupon terms."))}</p>
      <ul class="perks">
        <li><b>${esc(t("무료 등록", "Free listing"))}</b>${esc(t("사진, 메뉴, 영업시간", "Photos, menu and hours"))}</li>
        <li><b>${esc(t("코스 노출", "Route placement"))}</b>${esc(t("경로에서 가까울 때 추천", "Shown when you are a short walk away"))}</li>
        <li><b>${esc(t("쿠폰 직접 설정", "Your own coupons"))}</b>${esc(t("할인, 기간, 시간대, 수량, 1인 한도, 중복 사용, 매장/포장", "Discount, dates, hours, quantity, per-person limit, combining, dine-in/takeaway"))}</li>
        <li><b>${esc(t("방문 통계", "Visit insights"))}</b>${esc(t("개인 정보 없이 집계로만", "Aggregates only, never personal data"))}</li>
      </ul>
      <div><a class="btn btn-lime" href="${app("tab=TODAY&login=1&account=partner")}">${esc(t("로그인하고 입점 신청", "Sign in and apply"))}</a></div>
    </div>
    <div class="dash" aria-label="${esc(t("사장님 화면 예시", "Example owner dashboard"))}">
      <div class="dash-h"><h3>${esc(t("이번 주 쿠폰 사용", "Coupons used this week"))}</h3><span>${esc(t("예시", "Example"))}</span></div>
      <div class="kpis"><div><b>412</b><span>${esc(t("코스 노출", "Route views"))}</span></div><div><b>96</b><span>${esc(t("쿠폰 사용", "Coupons used"))}</span></div><div><b>23%</b><span>${esc(t("노출 대비 사용", "Used per view"))}</span></div></div>
      <div class="bars" id="bars"></div>
      <div class="bars-x">${[10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21].map((h) => `<span>${h}</span>`).join("")}</div>
      <p class="src">${esc(t("시간대별 쿠폰 사용 예시입니다. 실제 화면은 승인 후 사장님 계정에서 볼 수 있어요.", "Example of coupon use by hour. Approved owners see their own figures in their account."))}</p>
    </div>
  </div>
</section>

<section class="sec" id="faq">
  <div class="wrap">
    <div class="sec-head"><div><p class="eyebrow">FAQ</p><h2>${esc(t("떠나기 전에", "Before you go"))}</h2></div></div>
    <div class="faq">
      <details open><summary>${esc(t("행사 정보는 어디서 오나요?", "Where does the event information come from?"))}</summary><p>${esc(t("한국관광공사 TourAPI, 부산광역시 공공데이터, KOPIS(공연예술통합전산망)에서 받아오며, 보드에 마지막 확인 시각을 표시합니다.", "From the Korea Tourism Organization TourAPI, Busan open data and KOPIS. The board shows when the data was last checked."))}</p></details>
      <details><summary>${esc(t("쿠폰은 어떻게 쓰나요?", "How do I use a coupon?"))}</summary><p>${esc(t("코스에서 쿠폰을 받고 매장에서 코드를 보여주세요. 사용 시간, 최소 주문, 매장/포장, 다른 할인과의 중복 여부는 쿠폰마다 다르며 매장이 정합니다.", "Collect the coupon in your course and show its code at the counter. Hours, minimum order, dine-in or takeaway and combining with other discounts differ per coupon and are set by the shop."))}</p></details>
      <details><summary>${esc(t("내 위치를 꼭 켜야 하나요?", "Do I have to share my location?"))}</summary><p>${esc(t("아니요. 동네를 골라 시작하면 됩니다. 내 위치 사용에 동의한 경우에만 출발 좌표를 저장하며, 동의를 철회하면 저장된 좌표를 지웁니다.", "No. You can start by choosing a neighborhood. We store your start coordinates only if you agree to location use, and remove them when you withdraw."))}</p></details>
      <details><summary>${esc(t("한국어를 못해도 되나요?", "Do I need to speak Korean?"))}</summary><p>${esc(t("홈페이지는 한국어와 영어로 제공되며, 앱 화면은 일본어·중국어(간체/번체)도 지원합니다.", "The homepage is in Korean and English; the app screens also support Japanese and Chinese (Simplified/Traditional)."))}</p></details>
    </div>
  </div>
</section>`;

// ---------- footer ----------
document.getElementById("footer").innerHTML = `
<div class="wrap foot">
  <div><img class="brand-logo" src="../assets/nowro-logo-transparent.png" width="746" height="182" alt="NOWRO Korea"><p>${esc(t("오늘 열리는 것으로 잇는 부산 여행. 코스 사이에 동네 가게를.", "Routes built from what's on today, with local shops between the stops."))}</p></div>
  <div><h4>${esc(t("여행", "Travel"))}</h4><ul><li><a href="${local("#live")}">${esc(t("오늘의 행사", "Live today"))}</a></li><li><a href="${app("tab=ROUTES")}">${esc(t("코스 만들기", "Plan a route"))}</a></li><li><a href="${app("tab=PASS")}">${esc(t("쿠폰·패스", "Coupons & pass"))}</a></li></ul></div>
  <div><h4>${esc(t("파트너", "Partners"))}</h4><ul><li><a href="${app("tab=TODAY&login=1&account=partner")}">${esc(t("입점 신청", "Register a shop"))}</a></li><li><a href="${local("#partners")}">${esc(t("쿠폰 설정 안내", "Coupon settings"))}</a></li></ul></div>
  <div><h4>${esc(t("안내", "Help"))}</h4><ul><li><a href="${policy("privacy")}"><b>${esc(t("개인정보 처리방침", "Privacy policy"))}</b></a></li><li><a href="${policy("terms")}">${esc(t("이용약관", "Terms of use"))}</a></li><li><a href="${policy("help")}">${esc(t("도움말·문의·문제 신고", "Help, contact & report a problem"))}</a></li><li><button type="button" class="linklike" id="consentOpen">${esc(t("쿠키·동의 설정", "Cookie & consent settings"))}</button></li></ul></div>
</div>
<div class="wrap foot-b">
  <span>${esc(businessLine(en))}</span>
  <span>${esc(t("개인정보 보호책임자", "Privacy officer"))}: ${esc(en ? CONTACT.officer.en.split(" (")[0] : "이헌영")}</span>
  <span>${esc(t("관광 데이터: 한국관광공사 TourAPI · 부산광역시 · KOPIS", "Tourism data: KTO TourAPI · Busan City · KOPIS"))}</span>
  <span class="ai-note">${esc(t("사진: AI로 만든 일러스트", "Photos: AI-generated illustrations"))}</span>
</div>`;

// ---------- interest chips ----------
const interests = [["festival", t("축제", "Festivals"), true], ["culture", t("전시·공연", "Exhibitions & shows"), false], ["food", t("음식·카페", "Food & cafés"), true], ["sea", t("바다", "Sea"), false], ["shopping", t("쇼핑", "Shopping"), false]];
const chips = document.getElementById("chips");
chips.innerHTML = interests.map(([id, label, on]) => `<button type="button" class="chip" data-id="${id}" aria-pressed="${on}">${esc(label)}</button>`).join("");
chips.addEventListener("click", (e) => {
  const b = e.target.closest(".chip");
  if (b) b.setAttribute("aria-pressed", String(b.getAttribute("aria-pressed") !== "true"));
});

// ---------- live board + course ideas ----------
let boardEvents = [];
function renderBoard(items, checkedAt) {
  const today = koreaToday();
  const soon = new Date(Date.parse(today + "T00:00:00Z") + 21 * 86400000).toISOString().slice(0, 10);
  const seen = new Set();
  boardEvents = items
    .map((it) => ({ it, r: eventRange(it) }))
    .filter(({ it, r }) => r && r[1] >= today && r[0] <= soon && !seen.has(it.MAIN_TITLE) && seen.add(it.MAIN_TITLE))
    .map(({ it, r }) => ({ title: it.MAIN_TITLE, place: it.MAIN_PLACE || it.PLACE || "", gugun: it.GUGUN_NM || "", start: r[0], end: r[1], kind: it.kopisId ? "show" : "festival", image: safeUrl(it.MAIN_IMG_NORMAL), source: it.sourceLabel || "", sourceUrl: safeUrl(it.sourceUrl), kopisId: it.kopisId || "", ktoId: it.ktoContentId || "", id: String(it.UC_SEQ || it.kopisId || it.MAIN_TITLE), address: it.ADDR1 && it.ADDR1 !== (it.MAIN_PLACE || it.PLACE) ? it.ADDR1 : "", tel: it.CNTCT_TEL || "", fee: it.USAGE_AMOUNT || "", text: String(it.ITEMCNTNTS || "").slice(0, 1500), lat: Number(it.LAT) || null, lng: Number(it.LNG) || null, raw: it }))
    // Running now first (ending soonest first), then upcoming (starting soonest first).
    .sort((a, b) => {
      const ao = a.start <= today, bo = b.start <= today;
      if (ao !== bo) return ao ? -1 : 1;
      return ao ? a.end.localeCompare(b.end) : a.start.localeCompare(b.start);
    });
  const on = boardEvents.filter((e) => e.start <= today);
  document.getElementById("liveCount").textContent = on.length
    ? t(`오늘 부산에서 진행 중인 행사 ${on.length}개`, `${on.length} events on in Busan today`)
    : t("다가오는 부산 행사", "Upcoming events in Busan");
  document.getElementById("checked").textContent = checkedAt ? t("마지막 확인 ", "Last checked ") + fmtTime(checkedAt) + " KST" : "";
  const rows = boardEvents.slice(0, 10);
  if (!rows.length) {
    document.getElementById("board").innerHTML = `<div class="empty">${esc(t("앞으로 3주 안에 확인된 행사가 없습니다.", "No confirmed events in the next three weeks."))}</div>`;
    return;
  }
  const datesCell = (e) => `<td role="cell" class="t">${esc(e.start.slice(5).replace("-", "."))}<small>– ${esc(e.end.slice(5).replace("-", "."))}</small></td>`;
  const status = (e) => (e.start <= today ? `<td role="cell" class="st on">● ${esc(t(fmtDate(e.end) + "까지", "Until " + fmtDate(e.end)))}</td>` : `<td role="cell" class="st soon">◐ ${esc(t(fmtDate(e.start) + " 시작", "Starts " + fmtDate(e.start)))}</td>`);
  document.getElementById("board").innerHTML = `<div class="board"><div class="board-scroll"><table role="table" aria-label="${esc(t("부산 행사 일정", "Busan event schedule"))}">
    <thead role="rowgroup"><tr role="row"><th role="columnheader" scope="col">${esc(t("행사", "What's on"))}</th><th role="columnheader" scope="col">${esc(t("기간", "Dates"))}</th><th role="columnheader" scope="col">${esc(t("종류", "Type"))}</th><th role="columnheader" scope="col">${esc(t("지역", "Where"))}</th><th role="columnheader" scope="col">${esc(t("상태", "Status"))}</th></tr></thead>
    <tbody role="rowgroup">${rows.map((e, i) => `<tr role="row"><td role="cell" class="ev"><button type="button" class="row-open" data-i="${i}">${esc(e.title)}</button><small>${esc(e.place)}</small><span class="src">${esc(t("출처", "Source"))}: ${e.sourceUrl ? `<a href="${esc(e.sourceUrl)}" target="_blank" rel="noopener noreferrer">${esc(e.source)}</a>` : esc(e.source)}</span></td>${datesCell(e)}<td role="cell"><span class="tag">${esc(e.kind === "show" ? t("공연", "Show") : t("축제", "Festival"))}</span></td><td role="cell">${esc(e.gugun)}</td>${status(e)}</tr>`).join("")}</tbody>
  </table></div></div>`;
  const entryOf = (e) => ({ ...e, key: (e.kind === "show" ? "show" : "festival") + ":" + e.id, tag: e.kind === "show" ? t("공연", "Show") : t("축제", "Festival"), dates: e.start + " – " + e.end });
  document.getElementById("board").onclick = (ev) => { const b = ev.target.closest(".row-open"); if (b) openDetail(entryOf(rows[Number(b.dataset.i)]), { t, lang, app }); };
  openFromUrl(boardEvents.map(entryOf), { t, lang, app });
  renderCourses();
  renderDistrict(currentDistrict);
}
function renderCourses() {
  const today = koreaToday();
  const picks = boardEvents.filter((e) => e.kind === "festival" && e.start <= today).slice(0, 3);
  const box = document.getElementById("courseCards");
  if (!picks.length) {
    box.outerHTML = `<div class="empty">${esc(t("지금 진행 중인 축제가 없어요. 코스 만들기에서 관광지 중심으로 계획해 보세요.", "No festivals are on right now. Plan a route around sights instead."))}<a class="btn btn-lime" href="${app("tab=ROUTES")}">${esc(t("코스 만들기", "Plan a route"))}</a></div>`;
    return;
  }
  box.innerHTML = picks.map((e) => {
    const d = DISTRICTS.find((x) => x.gugun === e.gugun);
    const img = d ? "images/" + d.img : "images/hero.webp";
    return `<article class="course"><div class="ph"><img src="${img}" alt="" loading="lazy"><span class="badge">${esc(t(fmtDate(e.end) + "까지", "Until " + fmtDate(e.end)))}</span></div>
      <div class="body"><h3>${esc(e.title)}</h3><div class="meta"><span>${esc(e.gugun)}</span><span>${esc(e.place)}</span></div>
      <p>${esc(t("이 행사가 코스에 자동으로 추가되지는 않아요.", "This event is not automatically added to your route."))}</p><div class="perforation"></div></div>
      <div class="c-foot"><span class="save">${esc(e.source)}</span><a class="btn" href="${app("tab=ROUTES")}">${esc(t("일반 코스 만들기", "Open route planner"))}</a></div></article>`;
  }).join("");
}
listings("festival")
  .then(async (f) => {
    let items = f.items, checked = f.checkedAt;
    try { const p = await listings("performance"); items = items.concat(p.items.slice(0, 60)); } catch { /* shows are optional */ }
    renderBoard(items, checked);
  })
  .catch(() => {
    document.getElementById("liveCount").textContent = t("행사 정보를 잠시 불러올 수 없어요", "Event listings are unavailable right now");
    document.getElementById("board").innerHTML = `<div class="empty">${esc(t("공공데이터 서버에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요. 오래된 정보는 표시하지 않습니다.", "We could not reach the open-data service. Please try again shortly. We do not show outdated listings."))}</div>`;
    renderCourses();
  });

// ---------- district tabs (TourAPI places, paged on the server) ----------
let places = null, placesFailed = false, currentDistrict = 1;
const tabs = document.getElementById("tabs");
DISTRICTS.forEach((d, i) => {
  const b = document.createElement("button");
  b.className = "tab"; b.setAttribute("role", "tab"); b.textContent = en ? d.en : d.ko;
  b.addEventListener("click", () => renderDistrict(i));
  tabs.appendChild(b);
});
function renderDistrict(i) {
  currentDistrict = i;
  [...tabs.children].forEach((b, j) => b.setAttribute("aria-selected", String(i === j)));
  const d = DISTRICTS[i];
  const today = koreaToday();
  const events = boardEvents.filter((e) => e.gugun === d.gugun && e.start <= today);
  const mine = places ? places.filter((p) => p.sigungucode === d.sigungu && !["32", "80"].includes(String(p.contenttypeid))) : [];
  const list = mine.slice(0, 6).map((p) => `<li><span>${esc((TYPE[p.contenttypeid] || ["", ""])[en ? 1 : 0])}</span>${esc(p.title)}</li>`).join("");
  document.getElementById("district").innerHTML = `<figure><img src="images/${d.img}" alt="${esc(en ? d.en : d.ko)}"></figure>
    <div class="d-body"><p class="ko">${esc(en ? d.ko : d.en)}</p><h3>${esc(en ? d.en : d.ko)}</h3><p>${esc(en ? d.noteEn : d.noteKo)}</p>
    <div class="d-stats"><div><b>${events.length}</b><span>${esc(t("오늘 행사", "On today"))}</span></div><div><b>${places ? mine.length : "–"}</b><span>${esc(t("등록 장소", "Listed places"))}</span></div><div><b>–</b><span>${esc(t("제휴 가게(모집 중)", "Partner shops (joining)"))}</span></div></div>
    ${placesFailed ? `<p class="loading">${esc(t("장소 목록을 불러오지 못했어요.", "Places could not be loaded."))}</p>` : places ? `<ul class="d-list">${events.slice(0, 2).map((e) => `<li><span>${esc(t("행사", "Event"))}</span>${esc(e.title)}</li>`).join("")}${list}</ul><p class="ai-note">${esc(t("장소 출처: 한국관광공사 TourAPI", "Places: Korea Tourism Organization TourAPI"))}</p>` : `<p class="loading">${esc(t("장소를 불러오는 중…", "Loading places…"))}</p>`}
    <div><a class="btn btn-lime" href="${app("tab=ROUTES")}">${esc(t(d.ko + "에서 코스 만들기", "Plan a route in " + d.en))}</a></div></div>`;
}
renderDistrict(1);
listings(en ? "eng" : "kor").then((j) => { places = j.items; renderDistrict(currentDistrict); }).catch(() => { placesFailed = true; renderDistrict(currentDistrict); });

// ---------- partner shops (approved listings only) ----------
fetch("/api/listings", { signal: AbortSignal.timeout(20000) })
  .then((r) => r.json())
  .then((j) => {
    const shops = (j.listings || []).filter((l) => l.data?.kind === "shop");
    const box = document.getElementById("shopList");
    if (!shops.length) {
      box.innerHTML = `<div class="empty"><b>${esc(t("첫 제휴 가게를 모집하고 있어요", "We are welcoming our first partner shops"))}</b>${esc(t("심사를 마친 가게가 여기에 나타납니다. 가게를 운영하신다면 지금 신청하세요.", "Shops appear here once their review is complete. Run a shop? Apply now."))}<a class="btn btn-lime" href="${app("tab=TODAY&login=1&account=partner")}">${esc(t("입점 신청", "Register my shop"))}</a></div>`;
      return;
    }
    box.innerHTML = `<div class="shops">${shops.slice(0, 5).map((s, i) => {
      const d = s.data, img = typeof d.images?.[0] === "string" && d.images[0].startsWith("data:image/") ? d.images[0] : "images/cafe.webp";
      return `<a class="shop-card${i === 0 ? " big" : ""}" href="${app("tab=ROUTES")}"><img src="${esc(img)}" alt="" loading="lazy"><div class="in"><span class="detour">${esc(DISTRICTS.find((x) => x.id === d.areaId)?.[en ? "en" : "ko"] || d.areaId)}</span><h3>${esc(en ? d.titleEn : d.titleKo)}</h3><p>${esc(en ? d.summaryEn : d.summaryKo)}</p></div></a>`;
    }).join("")}</div>`;
  })
  .catch(() => { document.getElementById("shopList").innerHTML = `<div class="empty">${esc(t("가게 목록을 불러오지 못했어요.", "Shops could not be loaded."))}</div>`; });

// Example chart in the partner section (clearly labelled as an example).
const vals = [8, 10, 14, 22, 18, 15, 19, 31, 46, 52, 27, 12], max = Math.max(...vals);
const bars = document.getElementById("bars");
vals.forEach((v, i) => { const bar = document.createElement("i"); if (i === 8 || i === 9) bar.className = "hi"; bar.style.height = (v / max) * 100 + "%"; bars.appendChild(bar); });

// ---------- consent banner (essential cookie only by default) ----------
const CONSENT_KEY = "nowro-consent-" + POLICY_VERSION;
const banner = document.getElementById("consent");
let savingAnalytics = false;
function showConsent() {
  if (savingAnalytics) return;
  banner.innerHTML = `<div class="in"><p>${esc(t("선택 사항인 이용 통계는 동의할 때만 기록합니다. 여기에서 언제든 바꿀 수 있으며 위치 설정은 그대로 유지됩니다.", "Usage statistics are optional and are recorded only if you agree. You can change this here at any time. Your location setting is not changed."))} <a href="${policy("privacy")}">${esc(t("개인정보 처리방침", "Privacy policy"))}</a></p>
    <div class="row"><button type="button" class="btn btn-ghost" data-a="0">${esc(t("통계 허용 안 함", "Do not allow statistics"))}</button><button type="button" class="btn btn-lime" data-a="1">${esc(t("통계 허용", "Allow statistics"))}</button></div><p role="status" id="consentStatus" hidden></p></div>`;
  banner.hidden = false;
}
banner.addEventListener("click", async (e) => {
  const b = e.target.closest("button[data-a]");
  if (!b || savingAnalytics) return;
  const analytics = b.dataset.a === "1";
  const buttons = [...banner.querySelectorAll("button[data-a]")];
  const feedback = document.getElementById("consentStatus");
  savingAnalytics = true;
  for (const btn of buttons) btn.disabled = true;
  feedback.hidden = false;
  feedback.textContent = t("저장 중…", "Saving…");
  try {
    // Wait for the first guest session cookie before saving to the same session.
    await sessionReady;
    const response = await fetch("/api/consent", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-NOWRO-Request": "1" },
      body: JSON.stringify({ analytics }),
      signal: AbortSignal.timeout(12000),
    });
    if (!response.ok || (await response.json()).analytics !== analytics) throw new Error("CONSENT_NOT_CONFIRMED");
    try { localStorage.setItem(CONSENT_KEY, analytics ? "analytics" : "essential"); } catch { /* storage may be blocked */ }
    banner.hidden = true;
  } catch {
    feedback.textContent = t("저장되지 않았어요. 다시 시도해 주세요.", "Not saved. Please try again.");
  } finally {
    savingAnalytics = false;
    for (const btn of buttons) btn.disabled = false;
  }
});
document.getElementById("consentOpen").addEventListener("click", showConsent);
let stored = null;
try { stored = localStorage.getItem(CONSENT_KEY); } catch { stored = null; }
if (!stored) showConsent();

// Qualify any remaining in-page links (skip link, anchors written in templates).
document.querySelectorAll('a[href^="#"]').forEach((a) => a.setAttribute("href", local(a.getAttribute("href"))));

// "See all" links from each home section to its own page.
for (const [id, s, ko, enLabel] of [["live", "events", "행사 전체 보기", "See all events"], ["districts", "districts", "16개 구·군 전체 보기", "All 16 districts"], ["courses", "courses", "코스 만들기 안내", "How courses work"], ["shops", "shops", "가게 전체 보기", "All local shops"], ["partners", "partners", "입점 안내 자세히", "Partner details"]]) {
  const head = document.querySelector(`#${id} .sec-head`) || document.querySelector(`#${id} .partner-copy`);
  if (head) head.insertAdjacentHTML("beforeend", `<a class="more-link" href="${sectionUrl(s)}">${esc(t(ko, enLabel))} →</a>`);
}

// The home planner passes its choices to the app (area + interests).
{
  const areaOf = { haeundae: "haeundae", gwangalli: "gwangalli", nampo: "jung", yeongdo: "yeongdo", gamcheon: "saha", gijang: "gijang" };
  const interestOf = { festival: "event", culture: "culture", food: "food", sea: "sea", shopping: "shopping" };
  const go = document.getElementById("planGo");
  const update = () => {
    const area = areaOf[document.getElementById("pDistrict").value] || "";
    const picks = [...document.querySelectorAll('#chips .chip[aria-pressed="true"]')].map((b) => interestOf[b.dataset.id]).filter(Boolean);
    const q = new URLSearchParams({ tab: "ROUTES", mode: "recommended", when: document.getElementById("pWhen").value });
    if (area) q.set("area", area);
    if (picks.length) q.set("interests", [...new Set(picks.concat(picks.includes("food") ? ["cafe"] : []))].join(","));
    go.href = "/" + lang + "/?" + q;
  };
  document.getElementById("pDistrict").addEventListener("change", update);
  document.getElementById("pWhen").addEventListener("change", update);
  document.getElementById("chips").addEventListener("click", () => setTimeout(update, 0));
  update();
}
