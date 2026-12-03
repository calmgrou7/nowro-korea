import { policyHtml, businessLine, CONTACT } from "../policies.mjs?v=20261203h";
import { SECTIONS } from "./sections.mjs?v=20261203h";

// One page shell for the menu pages (/ko|en/events, districts, courses, shops,
// partners) and the policy pages (page.html?view=privacy|terms|help&lang=).
const params = new URLSearchParams(location.search);
const pathMatch = location.pathname.match(/^\/(ko|en)\/(events|districts|courses|shops|partners)\/?$/);
const en = pathMatch ? pathMatch[1] === "en" : params.get("lang") === "en";
const lang = en ? "en" : "ko";
const view = pathMatch ? pathMatch[2] : ["privacy", "terms", "help"].includes(params.get("view")) ? params.get("view") : "help";
const isSection = !!SECTIONS[view];
const t = (ko, e) => (en ? e : ko);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const home = `/${lang}/`;
const app = (q) => `/${lang}/?${q}`;
const section = (v, l = lang) => `/${l}/${v}`;
const page = (v, l = lang) => `/web/v4/page.html?view=${v}&lang=${l}`;
const titles = {
  privacy: t("개인정보 처리방침", "Privacy policy"), terms: t("이용약관", "Terms of use"), help: t("도움말·문의", "Help & contact"),
  events: t("오늘의 행사", "What's on"), districts: t("동네", "Neighborhoods"), courses: t("코스", "Courses"), shops: t("로컬 가게", "Local shops"), partners: t("입점 안내", "For shops"),
};
const intros = {
  events: t("부산의 축제·공연·전시·체험을 지역과 날짜로 찾아보세요. 공공데이터를 실시간으로 받아옵니다.", "Find Busan festivals, shows, exhibitions and experiences by district and date, from live public data."),
  districts: t("부산 16개 구·군의 관광지, 문화시설, 맛집 거리, 쇼핑을 한국관광공사 자료로 보여드려요.", "Sights, culture, food streets and shopping in all 16 Busan districts, from the Korea Tourism Organization."),
  courses: t("두 가지 방법으로 오늘의 부산 코스를 만들 수 있어요.", "Two ways to build today's Busan route."),
  shops: t("코스 근처에서 들르기 좋은, 심사를 거친 동네 가게입니다.", "Reviewed local shops worth a short detour from your route."),
  partners: t("부산 식당·카페·가게 사장님을 위한 안내입니다.", "For Busan restaurants, cafés and shop owners."),
};
document.documentElement.lang = lang;
if (!isSection) document.title = "NOWRO Korea · " + titles[view];

document.getElementById("brand").href = home;
const navItems = ["events", "districts", "courses", "shops", "partners"];
document.getElementById("nav").innerHTML = navItems.map((v) => `<a href="${section(v)}"${v === view ? ' aria-current="page"' : ""}>${esc(titles[v])}</a>`).join("");
const langSel = document.getElementById("lang");
langSel.value = lang;
langSel.addEventListener("change", () => { location.href = isSection ? section(view, langSel.value) + location.search : page(view, langSel.value); });
const signin = document.getElementById("signin");
signin.href = app("tab=TODAY&login=1");
signin.textContent = t("로그인", "Sign in");
fetch("/api/status", { signal: AbortSignal.timeout(10000) }).then((r) => r.json()).then((s) => { if (s?.session?.authenticated) signin.textContent = t("내 계정", "My account"); }).catch(() => {});
const plan = document.getElementById("plan");
plan.href = section("courses");
plan.textContent = t("코스 만들기", "Plan a route");

const main = document.getElementById("main");
if (isSection) {
  main.innerHTML = `<section class="sec"><div class="wrap section-page"><p class="eyebrow">NOWRO · ${esc(t("부산", "Busan"))}</p><h2>${esc(titles[view])}</h2><p class="lede-dark">${esc(intros[view])}</p><div id="sectionBody"></div></div></section>`;
  Promise.resolve().then(() => SECTIONS[view]({ t, en, lang, app, el: document.getElementById("sectionBody") })).catch(() => {
    document.getElementById("sectionBody").innerHTML = `<div class="empty">${esc(t("정보를 불러오지 못했어요. 잠시 후 다시 시도해 주세요.", "This page could not load. Please try again shortly."))}</div>`;
  });
} else {
  main.innerHTML = `<section class="sec"><div class="wrap policy-page">
  <p class="eyebrow">NOWRO</p><h2>${esc(titles[view])}</h2>
  <nav class="tabs policy-tabs" aria-label="${esc(t("안내 문서", "Policies"))}">${["privacy", "terms", "help"].map((v) => `<a class="tab" href="${page(v)}"${v === view ? ' aria-current="page" aria-selected="true"' : ""}>${esc(titles[v])}</a>`).join("")}</nav>
  ${policyHtml(view, en)}
  <p><a class="btn btn-lime" href="${app("tab=TODAY&login=1")}">${esc(t("동의·계정 설정 열기", "Open consent and account settings"))}</a> <a class="btn btn-ghost" href="${home}">${esc(t("홈으로", "Back to home"))}</a></p>
</div></section>`;
}

document.getElementById("footer").innerHTML = `<div class="wrap foot-b">
  <span>${esc(businessLine(en))}</span>
  <span>${navItems.map((v) => `<a href="${section(v)}">${esc(titles[v])}</a>`).join(" · ")}</span>
  <span><a href="${page("privacy")}"><b>${esc(titles.privacy)}</b></a> · <a href="${page("terms")}">${esc(titles.terms)}</a> · <a href="${page("help")}">${esc(titles.help)}</a></span>
  <span>${esc(t("전화", "Phone"))} ${esc(CONTACT.phone)}</span>
</div>`;

// <base href> would send "#main" to /web/v4/#main; keep it on this page.
document.querySelectorAll('a[href^="#"]').forEach((a) => a.setAttribute("href", location.pathname + location.search + a.getAttribute("href")));
