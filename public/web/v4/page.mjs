import { policyHtml, businessLine, CONTACT } from "../policies.mjs?v=20261203b";

// Privacy policy, terms and help in the v4 look. Links: page.html?view=privacy|terms|help&lang=ko|en
const params = new URLSearchParams(location.search);
const en = params.get("lang") === "en";
const lang = en ? "en" : "ko";
const view = ["privacy", "terms", "help"].includes(params.get("view")) ? params.get("view") : "help";
const t = (ko, e) => (en ? e : ko);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const home = `/${lang}/`;
const app = (q) => `/${lang}/?${q}`;
const page = (v) => `/web/v4/page.html?view=${v}&lang=${lang}`;
const titles = { privacy: t("개인정보 처리방침", "Privacy policy"), terms: t("이용약관", "Terms of use"), help: t("도움말·문의", "Help & contact") };
document.documentElement.lang = lang;
document.title = "NOWRO Korea · " + titles[view];

document.getElementById("brand").href = home;
document.getElementById("nav").innerHTML = [
  [home + "#live", t("오늘의 행사", "Live today")],
  [home + "#districts", t("동네", "Neighborhoods")],
  [home + "#courses", t("코스", "Courses")],
  [home + "#shops", t("로컬 가게", "Local shops")],
  [home + "#partners", t("입점 안내", "For shops")],
].map(([h, l]) => `<a href="${h}">${esc(l)}</a>`).join("");
const langSel = document.getElementById("lang");
langSel.value = lang;
langSel.addEventListener("change", () => { location.href = page(view).replace(/lang=(ko|en)/, "lang=" + langSel.value); });
const signin = document.getElementById("signin");
signin.href = app("tab=TODAY&login=1");
signin.textContent = t("로그인", "Sign in");
const plan = document.getElementById("plan");
plan.href = app("tab=ROUTES");
plan.textContent = t("코스 만들기", "Plan a route");

document.getElementById("main").innerHTML = `<section class="sec"><div class="wrap policy-page">
  <p class="eyebrow">NOWRO</p><h2>${esc(titles[view])}</h2>
  <nav class="tabs policy-tabs" aria-label="${esc(t("안내 문서", "Policies"))}">${["privacy", "terms", "help"].map((v) => `<a class="tab" href="${page(v)}"${v === view ? ' aria-current="page" aria-selected="true"' : ""}>${esc(titles[v])}</a>`).join("")}</nav>
  ${policyHtml(view, en)}
  <p><a class="btn btn-lime" href="${app("tab=TODAY&login=1")}">${esc(t("동의·계정 설정 열기", "Open consent and account settings"))}</a> <a class="btn btn-ghost" href="${home}">${esc(t("홈으로", "Back to home"))}</a></p>
</div></section>`;

document.getElementById("footer").innerHTML = `<div class="wrap foot-b">
  <span>${esc(businessLine(en))}</span>
  <span><a href="${page("privacy")}"><b>${esc(titles.privacy)}</b></a> · <a href="${page("terms")}">${esc(titles.terms)}</a> · <a href="${page("help")}">${esc(titles.help)}</a></span>
  <span>${esc(t("전화", "Phone"))} ${esc(CONTACT.phone)}</span>
</div>`;

// <base href> would send "#main" to /web/v4/#main; keep it on this page.
document.querySelectorAll('a[href^="#"]').forEach((a) => a.setAttribute("href", location.pathname + location.search + a.getAttribute("href")));
