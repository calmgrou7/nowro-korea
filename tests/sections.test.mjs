import test from "node:test";
import assert from "node:assert/strict";
import { sectionRequest, renderSectionHtml, SECTION_PAGES, v3Api } from "../server/v3-home.mjs";
import { BUSAN_DISTRICTS, fetchDistrictPlaces } from "../server/busan-openapi.mjs";
import { normalizeEvents, filterEvents, mapLinks } from "../public/web/v4/sections.mjs";

test("menu pages have their own address, title and description in ko and en", () => {
  for (const view of Object.keys(SECTION_PAGES))
    for (const lang of ["ko", "en"]) {
      assert.deepEqual(sectionRequest(new URL(`https://n/${lang}/${view}`)), { lang, view });
      const html = renderSectionHtml('<html lang="ko"><head><title>x</title><meta name="description" content="d"></head></html>', { lang, view });
      assert.ok(html.includes(`<html lang="${lang}">`));
      assert.ok(html.includes(SECTION_PAGES[view][lang][0]));
      assert.ok(html.includes(`hreflang="en" href="https://nowrokorea.com/en/${view}"`));
    }
  assert.equal(sectionRequest(new URL("https://n/ko/")), null);
  assert.equal(sectionRequest(new URL("https://n/ko/admin")), null);
});

test("all 16 Busan districts are queried separately, with a legacy fallback, and invalid ones are refused", async () => {
  assert.equal(BUSAN_DISTRICTS.length, 16);
  const calls = [];
  const fetchImpl = async (url) => {
    const u = new URL(url); calls.push(Object.fromEntries(u.searchParams));
    const legacy = u.searchParams.has("sigunguCode");
    const item = legacy ? [{ contentid: "1", title: "A", contenttypeid: "12" }] : [];
    return new Response(JSON.stringify({ response: { header: { resultCode: "0000" }, body: { totalCount: item.length, items: item.length ? { item } : "" } } }));
  };
  const r = await fetchDistrictPlaces("en", "haeundae", { fetchImpl, env: { KTO_ENGLISH_API_KEY: "k" } });
  assert.equal(r.status, "ok");
  assert.equal(r.items.length, 1);
  assert.equal(calls[0].lDongRegnCd, "26");
  assert.equal(calls[0].lDongSignguCd, "350");
  assert.equal(calls[1].sigunguCode, "16");
  assert.equal((await fetchDistrictPlaces("ko", "nowhere", { fetchImpl, env: { KTO_KOREAN_API_KEY: "k" } })).status, "invalid_district");
  let code; await v3Api({ method: "GET" }, new URL("https://n/api/v4/places?lang=ko&district=../../x"), (c) => { code = c; });
  assert.equal(code, 400);
});

test("events from every source are normalised and filtered by kind, district and date", () => {
  const list = normalizeEvents([
    ["festival", [{ MAIN_TITLE: "Light", eventStart: "2026-11-28", eventEnd: "2027-01-10", GUGUN_NM: "해운대구" }, { MAIN_TITLE: "Old", eventStart: "2026-01-01", eventEnd: "2026-02-01" }], "KTO", ""],
    ["show", [{ MAIN_TITLE: "Concert", USAGE_DAY_WEEK_AND_TIME: "2026-12-20 – 2026-12-20" }], "KOPIS", ""],
    ["exhibition", [{ title: "No dates", op_st_dt: "0000-00-00", op_ed_dt: "0000-00-00" }, { title: "Art", op_st_dt: "2026-12-01", op_ed_dt: "2026-12-31" }], "Busan", ""],
    ["experience", [{ MAIN_TITLE: "Aquarium", GUGUN_NM: "해운대구" }], "Busan", ""],
  ]);
  assert.deepEqual(list.map((e) => e.title).sort(), ["Aquarium", "Art", "Concert", "Light", "No dates", "Old"]);
  const today = "2026-12-03";
  assert.deepEqual(filterEvents(list, { when: "today" }, today).map((e) => e.title).sort(), ["Art", "Light"]);
  assert.deepEqual(filterEvents(list, { when: "month" }, today).map((e) => e.title).sort(), ["Art", "Concert", "Light"]);
  assert.deepEqual(filterEvents(list, { kind: "show", when: "upcoming" }, today).map((e) => e.title), ["Concert"]);
  assert.deepEqual(filterEvents(list, { gugun: "해운대구", when: "upcoming" }, today).map((e) => e.title).sort(), ["Light"]);
  const m = mapLinks("광안리 해변", 35.15, 129.12);
  assert.ok(m.kakao.startsWith("https://map.kakao.com/link/map/") && m.naver.startsWith("https://map.naver.com/"));
});

test("place and festival details come from TourAPI detail endpoints with input checks", async () => {
  const { fetchPlaceDetail } = await import("../server/busan-openapi.mjs");
  const calls = [];
  const fetchImpl = async (url) => {
    const u = new URL(url); calls.push(u.pathname.split("/").pop());
    const op = calls.at(-1);
    const item = op === "detailCommon2"
      ? { title: "해동용궁사", overview: "바다 위 <b>사찰</b><br>일출 명소", addr1: "부산 기장군", tel: "051-722-7744", homepage: '<a href="https://www.yongkungsa.or.kr">홈</a>', contenttypeid: "12", mapx: "129.22", mapy: "35.18" }
      : { usetime: "04:30~19:20", restdate: "연중무휴", parking: "가능" };
    return new Response(JSON.stringify({ response: { header: { resultCode: "0000" }, body: { items: { item: [item] } } } }));
  };
  const d = await fetchPlaceDetail("ko", "126516", "", { fetchImpl, env: { KTO_KOREAN_API_KEY: "k" } });
  assert.equal(d.status, "ok");
  assert.deepEqual(calls, ["detailCommon2", "detailIntro2"]);
  assert.equal(d.overview, "바다 위 사찰\n일출 명소");
  assert.equal(d.homepage, "https://www.yongkungsa.or.kr");
  assert.equal(d.info.usetime, "04:30~19:20");
  assert.equal((await fetchPlaceDetail("ko", "../x", "", { fetchImpl, env: { KTO_KOREAN_API_KEY: "k" } })).status, "invalid_id");
  let code; await v3Api({ method: "GET" }, new URL("https://n/api/v4/detail?lang=ko&id=1&evil=1"), (c) => { code = c; });
  assert.equal(code, 400);
});

test("every card opens an in-site detail with a shareable address", async () => {
  const { readFileSync } = await import("node:fs");
  const sec = readFileSync(new URL("../public/web/v4/sections.mjs", import.meta.url), "utf8");
  const det = readFileSync(new URL("../public/web/v4/detail.mjs", import.meta.url), "utf8");
  const home = readFileSync(new URL("../public/web/v4/v4.mjs", import.meta.url), "utf8");
  for (const s of ["openDetail(entryOf", "openDetail(placeEntry", "openDetail(shopEntry"]) assert.ok(sec.includes(s), s);
  assert.ok(home.includes("openDetail(entryOf(rows["));
  assert.ok(det.includes('q.set("item", itemKey(entry))') && det.includes('addEventListener("popstate"'));
  assert.ok(det.includes("/api/performance-detail?id=") && det.includes("/api/v4/detail?lang="));
  assert.ok(det.includes('sessionStorage.setItem("nowro-pick"'));
  assert.ok(!/style="/.test(det), "no inline styles (CSP)");
});

test("missing dates stay separate and expired experiences never appear as current", () => {
 const list=normalizeEvents([["experience",[
 {MAIN_TITLE:"Expired",eventStart:"2026-01-01",eventEnd:"2026-01-02"},
 {MAIN_TITLE:"Unknown"},
 {MAIN_TITLE:"Invalid",eventStart:"2026-02-30",eventEnd:"2026-12-31"},
 {MAIN_TITLE:"Reversed",eventStart:"2026-12-31",eventEnd:"2026-01-01"},
 {MAIN_TITLE:"Today",eventStart:"2026-12-03",eventEnd:"2026-12-03"}
 ],"",""]]);
 assert.deepEqual(filterEvents(list,{when:"today"},"2026-12-03").map(x=>x.title),["Today"]);
 assert.deepEqual(filterEvents(list,{when:"unconfirmed"},"2026-12-03").map(x=>x.title).sort(),["Invalid","Reversed","Unknown"]);
});
test("missing and invalid coordinates use name search instead of a false map pin",()=>{
 for(const [lat,lng] of [[0,0],[null,null],[NaN,129],[35,0],[90,129]]){
  const m=mapLinks("Place",lat,lng);assert.equal(m.kakao,"https://map.kakao.com/?q=Place");assert.equal(m.kakaoTo,"");
 }
 assert.match(mapLinks("Place",35.15,129.12).kakaoTo,/link\/to\/Place,35.15,129.12$/);
});
