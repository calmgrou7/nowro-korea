import {apiTranslation} from '../shared/api-translations';
import { matchesDistrict } from "../shared/location-quality";
import { distinctEvents } from "../shared/event-identity";
import { PlaceMaps } from "./PlaceMaps";
import {track} from './analytics';
import {showEvent} from '../shared/visitor-content';
import {LocalizedDescription} from './LocalizedDescription';
import {AffiliateOffers} from './AffiliateOffers';
import { visitorText } from "./visitor-copy";
import { useEffect, useState } from "react";
import { api } from "./api";
import { Modal } from "./Modal";
import { MapPin, Clock3, Bookmark, Check, Route } from "lucide-react";
import { savePlace, readSavedPlaces, savedPlaceId } from "./SavedPlaces";
import { NearbyShops } from "./NearbyShops";
import { eventExpired, eventEndDate } from "../shared/event-dates";
import {eventDayGroup,eventStartDate} from '../shared/event-day';
function TourismImage({
  src,
  title,
  lang,
  poster = false,
}: {
  src?: string;
  title: string;
  lang: string;
  poster?: boolean;
}) {
  const valid = /^https?:\/\//.test(src || "") || /^\/images\//.test(src || "");
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);
  const fallback = !valid || failed;
  return (
    <figure
      className={
        "tourism-image" + (poster ? " is-poster" : "") + (fallback ? " tourism-image-placeholder" : "")
      }
    >
      {fallback ? (
        <div
          className="tourism-placeholder"
          role="img"
          aria-label={
            visitorText(lang, "장소 사진 준비 중", "Venue photo unavailable")
          }
        >
          <img src="/brand/logo.webp" alt="NOWRO" />
        </div>
      ) : (
        <img
          src={src!.replace(
            /^http:\/\/tong.visitkorea.or.kr\//,
            "https://tong.visitkorea.or.kr/",
          )}
          alt={title}
          loading="lazy"
          onError={() => setFailed(true)}
        />
      )}
      {src?.includes('haeundae-light-festival.webp') && <figcaption>{visitorText(lang,'지난 회차 공식 자료사진','Official photo from a past edition')}</figcaption>}
    </figure>
  );
}
export function OfficialPlaces({
  lang,
  onPlan,
  onPlanMany,
  districtNames = [],
  onClearDistrict,
  regional = false,
  searchQuery,
}: {
  lang: string;
  onPlan?: (item?: any) => void | boolean | Promise<void | boolean>;
  onPlanMany?: (items: any[]) => void | boolean | Promise<void | boolean>;
  districtNames?: string[];
  onClearDistrict?: () => void;
  regional?: boolean;
  searchQuery?: string;
}) {
  const [translateContent,setTranslateContent]=useState(true);
  const tr=(value:unknown)=>apiTranslation(value,lang,translateContent);
  const [items, setItems] = useState<any[]>([]);
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [feedReason, setFeedReason] = useState("");
  const [originFallback, setOriginFallback] = useState(false);
  const [originPartial, setOriginPartial] = useState(false);
  const [category, setCategory] = useState(regional ? "places" : "festivals");
  const [query, setQuery] = useState("");
  useEffect(()=>{if(searchQuery!==undefined)setQuery(searchQuery);},[searchQuery]);
  const [limit, setLimit] = useState(6);
  useEffect(() => setLimit(6), [districtNames.join("|")]);
  const [retry, setRetry] = useState(0);
  const [includePast, setIncludePast] = useState(false);
  const [today, setToday] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setToday(new Date()), 60000);
    return () => clearInterval(timer);
  }, []);
  const eventCategory = [
    "festivals",
    "performances",
    "exhibitions",
    "ocean",
  ].includes(category);
  const [savedIds, setSavedIds] = useState<string[]>(() =>
    readSavedPlaces().map(savedPlaceId),
  );
  useEffect(() => {
    const update = () => setSavedIds(readSavedPlaces().map(savedPlaceId));
    window.addEventListener("nowro-saved", update);
    return () => window.removeEventListener("nowro-saved", update);
  }, []);
  const [selected, setSelected] = useState<any>(null);
  const [routeBusy, setRouteBusy] = useState(false);
  const [detailMessage, setDetailMessage] = useState("");
  useEffect(() => setDetailMessage(""), [selected?.UC_SEQ]);
  useEffect(()=>{if(selected?.UC_SEQ)track('view_item',String(selected.UC_SEQ),{content_type:eventCategory?'event':'place'});},[selected?.UC_SEQ]);
  useEffect(() => {
    if (!selected?.kopisId) return;
    let active = true;
    const id = selected.kopisId;
    api("performance-detail?id=" + encodeURIComponent(id))
      .then((feed) => {
        const detail = feed.items?.[0];
        if (active && detail)
          setSelected((previous: any) =>
            previous?.kopisId === id
              ? {
                  ...previous,
                  ...detail,
                  SUBTITLE: detail.ADDR1 || previous.SUBTITLE,
                }
              : previous,
          );
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [selected?.kopisId]);
  useEffect(() => {
    if (
      category !== "exhibitions" ||
      !selected?.res_no ||
      (selected.LAT && selected.LNG)
    )
      return;
    let active = true;
    const id = selected.res_no;
    api("exhibition-location?id=" + encodeURIComponent(id))
      .then((value) => {
        if (!active) return;
        setSelected((previous: any) =>
          previous?.res_no === id
            ? {
                ...previous,
                ...value.location,
                SUBTITLE: value.location?.ADDR1 || previous.SUBTITLE,
                locationRequested: true,
              }
            : previous,
        );
        setItems((previous) =>
          previous.map((p) =>
            p.res_no === id
              ? { ...p, ...value.location, locationRequested: true }
              : p,
          ),
        );
      })
      .catch(() => {
        if (active)
          setSelected((previous: any) =>
            previous?.res_no === id
              ? { ...previous, locationRequested: true }
              : previous,
          );
      });
    return () => {
      active = false;
    };
  }, [category, selected?.res_no]);
  useEffect(() => {
    if (category !== "exhibitions") return;
    let active = true;
    // Fill the public venue metadata in small cached batches without blocking the list or search.
    const pending = items
      .filter((p) => p.res_no && !p.locationRequested)
      .slice(0, 3);
    if (!pending.length) return;
    Promise.all(
      pending.map(async (p) => {
        try {
          const value = await api(
            "exhibition-location?id=" + encodeURIComponent(p.res_no),
          );
          return { id: p.res_no, location: value.location || {} };
        } catch {
          return { id: p.res_no, location: {} };
        }
      }),
    ).then((results) => {
      if (!active) return;
      setItems((previous) =>
        previous.map((p) => {
          const found = results.find((r) => r.id === p.res_no);
          return found
            ? { ...p, ...found.location, locationRequested: true }
            : p;
        }),
      );
      setSelected((previous: any) => {
        const found = results.find((r) => r.id === previous?.res_no);
        return found
          ? {
              ...previous,
              ...found.location,
              SUBTITLE: found.location.ADDR1 || previous.SUBTITLE,
              locationRequested: true,
            }
          : previous;
      });
    });
    return () => {
      active = false;
    };
  }, [category, items]);
  const [listings, setListings] = useState<any[]>([]);
  useEffect(() => {
    api("listings")
      .then((v) => setListings(v.listings || []))
      .catch(() => {});
  }, []);
  useEffect(() => {
    setQuery("");
    setLimit(6);
  }, [category, lang]);
  const extra = listings
    .filter((v) =>
      category === "festivals"
        ? v.data.kind === "event"
        : category === "ocean"
          ? v.data.kind === "experience" || v.data.kind === "service"
          : false,
    )
    .map((v) => ({
      UC_SEQ: v.id,
      lookupTitle: v.data.titleKo,
      MAIN_TITLE: lang === "ko" ? v.data.titleKo : v.data.titleEn,
      ADDR1: v.data.address,
      ITEMCNTNTS: lang === "ko" ? v.data.descriptionKo : v.data.descriptionEn,
      MAIN_IMG_NORMAL: v.data.images[0],
      USAGE_DAY_WEEK_AND_TIME: v.data.eventStart
        ? v.data.eventStart + " – " + v.data.eventEnd
        : v.data.hours,
      sourceLabel: "NOWRO · " + v.data.businessName,
    }));
  const combined = [...items, ...extra];
  const visibleItems = eventCategory ? distinctEvents(combined) : combined;
  const expiredCount = visibleItems.filter(
    (item) => eventCategory && eventExpired(item, today),
  ).length;
  const undatedCount=category==='festivals'?visibleItems.filter(item=>!eventEndDate(item)).length:0;
  const matching = visibleItems.filter((item) => {
    const text = [
      item.title,
      item.MAIN_TITLE,
      item.addr1,
      item.ADDR1,
      item.GUGUN_NM,
      item.PLACE,
    ]
      .join(" ")
      .toLocaleLowerCase();
    return (
      showEvent(item,category,includePast,today) &&
      text.includes(query.trim().toLocaleLowerCase()) &&
      matchesDistrict(item, districtNames)
    );
  });
  const splitByDate=!regional&&eventCategory;
  const matched=splitByDate?matching.filter(item=>eventDayGroup(item,today)==='today'):matching;
  const upcoming=splitByDate?matching.filter(item=>eventDayGroup(item,today)==='upcoming').sort((a,b)=>(eventStartDate(a)||'').localeCompare(eventStartDate(b)||'')):[];
  const otherDates=splitByDate?matching.filter(item=>eventDayGroup(item,today)==='other'):[];
  const openEvent=(original:any)=>setSelected({...original,UC_SEQ:category+'-'+(original.contentid||original.UC_SEQ||original.res_no),routePlaceId:original.contentid?'kto-'+original.contentid:original.routePlaceId||null,MAIN_TITLE:original.title||original.MAIN_TITLE,SUBTITLE:original.addr1||original.ADDR1||original.PLACE,MAIN_IMG_NORMAL:original.firstimage||original.MAIN_IMG_NORMAL,ITEMCNTNTS:original.ITEMCNTNTS||original.addr2});
  useEffect(() => {
    let active = true;
    setItems([]);
    setLoading(true);
    setFailed(false);
    setFeedReason("");
    setOriginFallback(false);
    setOriginPartial(false);
    const tourism = lang === "ko" ? "kor" : "eng";
    const food = (item: any) =>
      ["39", "82"].includes(String(item.contenttypeid));
    const paths = [
      category === "places" || category === "foodie"
        ? tourism
        : category === "localguides"
          ? "foodie"
          : category,
    ];
    Promise.allSettled(
      paths.map((path) =>
        api(path === "performances" ? "performances" : "openapi/" + path),
      ),
    )
      .then((results) => {
        if (!active) return;
        const feeds = results
          .filter(
            (r): r is PromiseFulfilledResult<any> => r.status === "fulfilled",
          )
          .map((r) => r.value);
        setFeedReason(feeds.find((v) => v.reason)?.reason || "");
        setOriginFallback(feeds.some((v) => v.transport === "official_portal"));
        setOriginPartial(feeds.some((v) => v.partial));
        const rows = feeds
          .flatMap((v) => (Array.isArray(v.items) ? v.items : []))
          .map((item) =>
            item.res_no
              ? {
                  ...item,
                  UC_SEQ: item.res_no,
                  MAIN_TITLE: item.title,
                  ADDR1: item.ADDR1 || item.place_nm,
                  USAGE_DAY_WEEK_AND_TIME: [item.op_st_dt, item.op_ed_dt]
                    .filter(Boolean)
                    .join(" – "),
                  ITEMCNTNTS:
                    item.ITEMCNTNTS ||
                    [item.showtime, item.rating, item.price, item.casting]
                      .filter(Boolean)
                      .join("\n"),
                  sourceLabel: item.sourceLabel || "부산문화포털 다봄",
                }
              : item,
          );
        const filtered =
          category === "places"
            ? rows.filter((item) => !food(item))
            : category === "foodie"
              ? rows.filter(food)
              : rows;
        setItems(filtered);
        setFailed(!feeds.some((v) => v.status === "ok") && !filtered.length);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [lang, category, retry]);
  return (
    <section className="data-sources">
      <div className="section-heading">
        <h2>
          {regional
            ? visitorText(lang, "동네의 장소와 미식", "Places and dining by district")
            : visitorText(lang, "어디를 찾아볼까요?", "Find your next stop")}
        </h2>
        {onPlan && (
          <button className="primary" onClick={() => onPlan()}>
            {visitorText(lang, "코스", "Routes")}
          </button>
        )}
      </div>
      {!!districtNames.length && (
        <div className="event-filter">
          <strong>
            {lang === "ko"
              ? districtNames[0]
              : districtNames[1] || districtNames[0]}
          </strong>
          <button className="text-btn" onClick={onClearDistrict}>
            {visitorText(lang, "전체 지역 보기", "All districts")}
          </button>
        </div>
      )}
      <div className="quick-categories">
        {(regional
          ? [
              ["places", "관광지", "Places"],
              ["foodie", "음식점", "Restaurants"],
              ["localguides", "미식 여행 가이드", "Food travel guides"],
            ]
          : [
              ["festivals", "축제", "Festivals"],
              ["performances", "공연", "Performances"],
              ["exhibitions", "전시", "Exhibitions"],
              ["ocean", "체험", "Experiences"],
            ]
        ).map(([id, ko, en]) => (
          <button
            key={id}
            aria-pressed={category === id}
            onClick={() => setCategory(id)}
          >
            {visitorText(lang, ko, en)}
          </button>
        ))}
      </div>
      {category === "festivals" && (
        <details className="event-help"><summary>{visitorText(lang,'행사 일정 안내','About event schedules')}</summary><p>
          {visitorText(lang, "진행 중·개최 예정 행사를 한국관광공사와 부산시 공식 자료에서 불러옵니다. 방문 전 주최기관에서 운영 일정을 확인하세요.", "Current and upcoming events from official Korea Tourism Organization and Busan sources. Confirm operating schedules with the organizer before visiting.")}
        </p></details>
      )}
      {category === "exhibitions" && originFallback && (
        <p className="notice">
          {visitorText(lang, "전시 API 응답 지연으로 부산문화포털의 공식 공개 일정을 자동으로 보완해 보여드립니다.", "The exhibition API is delayed. Listings are supplemented automatically from the official Busan Culture Portal.")}
          {originPartial &&
            (visitorText(lang, " 일부 일정만 불러왔습니다. 전체 일정은 공식 원문에서 확인해주세요.", " Some listings could not be loaded. Check the official portal for the full schedule."))}
        </p>
      )}
      {lang!=='ko'&&<div className="api-translation-pilot"><span>{visitorText(lang,'번역 시험 · 준비된 항목만 번역하며 원문을 보존합니다.','Translation preview · available translations only; original text is preserved.')}</span><button className="text-btn" aria-pressed={!translateContent} onClick={()=>setTranslateContent(v=>!v)}>{translateContent?visitorText(lang,'한국어 원문 보기','Show Korean originals'):visitorText(lang,'번역 보기','Show translations')}</button></div>}
      {loading && (
        <p role="status">
          {visitorText(lang, "관광정보를 불러오는 중입니다.", "Loading places…")}
        </p>
      )}
      {eventCategory && (
        <div className="event-filter">
          <label>
            <input
              type="checkbox"
              checked={includePast}
              onChange={(e) => {
                setIncludePast(e.target.checked);
                setLimit(6);
              }}
            />
            {category==='festivals'?({ko:'지난·일정 미확인 자료 포함',en:'Include past or undated listings',ja:'終了・日程未確認の資料も表示','zh-CN':'显示往届及日期未确认资料','zh-TW':'顯示往屆及日期未確認資料'} as Record<string,string>)[lang]||'Include past or undated listings':visitorText(lang, "지난 행사 포함", "Include past events")}
          </label>
          <small className="muted">
            {lang === "ko"
              ? `검색 결과 ${matched.length}건 · 지난 일정 ${expiredCount}건${category==='festivals'?` / 일정 미확인 ${undatedCount}건`:''}${includePast ? " 포함" : " 숨김"}${category==='festivals'?'':' · 종료일 미확인 자료 포함'}`
              : lang==='ja'?`検索結果 ${matched.length}件 · 終了 ${expiredCount}件${includePast?'を含む':'を非表示'}`: lang==='zh-CN'?`搜索结果 ${matched.length}项 · 已结束 ${expiredCount}项${includePast?'（已显示）':'（已隐藏）'}`:lang==='zh-TW'?`搜尋結果 ${matched.length}項 · 已結束 ${expiredCount}項${includePast?'（已顯示）':'（已隱藏）'}`: `${matched.length} results · ${expiredCount} past listings${category==='festivals'?` / ${undatedCount} undated`:''} ${includePast ? "included" : "hidden"}`}
          </small>
          {category === "festivals" && !includePast && expiredCount > 0 && <small className="muted">{visitorText(lang,"이 숫자는 부산 전체 축제 수가 아닙니다. 지난 회차 자료는 ‘지난 행사 포함’에서 볼 수 있습니다.","This is not a count of all Busan festivals. Turn on Include past events to browse past editions.")}</small>}
        </div>
      )}
      {searchQuery===undefined&&<label>
        {visitorText(lang, "이 목록에서 장소·지역 찾기", "Find a place or neighborhood in this list")}
        <input
          type="search"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setLimit(6);
          }}
        />
      </label>}
      {failed && (
        <div role="status">
          <p>
            {feedReason === "upstream_timeout"
              ? visitorText(lang, "자료 제공처의 응답이 지연되고 있습니다. 잠시 후 다시 확인해주세요.", "The data provider is taking longer to respond. Please try again later.")
              : visitorText(lang, "정보를 불러오지 못했습니다. 잠시 후 다시 시도해주세요.", "Information is temporarily unavailable. Please try again shortly.")}
          </p>
          <button onClick={() => setRetry((v) => v + 1)}>
            {visitorText(lang, "다시 불러오기", "Try again")}
          </button>
          {category === "exhibitions" && (
            <a
              className="action-link"
              href="https://busandabom.net/play/list.nm?menuCd=8&lang=ko&url=play&prg_cd=140"
              target="_blank"
              rel="noreferrer"
            >
              {visitorText(lang, "부산문화포털에서 확인", "Visit Busan Culture Portal")}{" "}
              ↗
            </a>
          )}
        </div>
      )}
      {!loading && !failed && !items.length && (
        <p>
          {visitorText(lang, "현재 제공된 정보가 없습니다.", "No information is currently available.")}
        </p>
      )}
      {splitByDate&&!loading&&<div className="section-heading"><h3>{visitorText(lang,'오늘의 행사','On today')}</h3><span className="muted">{new Date(today.getTime()+9*3600000).toISOString().slice(0,10)} · {visitorText(lang,'부산 현지 날짜','Busan date')}</span></div>}
      {splitByDate&&!loading&&<p className="muted">{visitorText(lang,'오늘이 개최 기간에 포함된 행사입니다. 운영시간·예약 여부는 상세 안내를 확인해주세요.','These events include today in their dates. Check details for opening hours and reservations.')}</p>}
      {!loading && items.length > 0 && !matched.length && (
        <p role="status">
          {splitByDate?visitorText(lang,'오늘 일정이 확인된 행사가 없습니다. 아래에서 이어서 열리는 행사와 상시·일정 미확인 정보를 확인하세요.','No events with confirmed dates for today. See upcoming and other listings below.'):visitorText(lang, "검색 결과가 없습니다.", "No matching places.")}
        </p>
      )}
      <div className="source-grid">
        {matched.slice(0, limit).map((original) => {
          const item = {
            ...original,
            UC_SEQ: category + "-" + (original.contentid || original.UC_SEQ),
                    routePlaceId: original.contentid
              ? "kto-" + original.contentid
              : original.routePlaceId || null,
            MAIN_TITLE: original.title || original.MAIN_TITLE,
            SUBTITLE: original.addr1 || original.ADDR1 || original.PLACE,
            MAIN_IMG_NORMAL: original.firstimage || original.MAIN_IMG_NORMAL,
            ITEMCNTNTS: original.ITEMCNTNTS || original.addr2,
          };
          return (
            <article className="source-card tourism-card" key={item.UC_SEQ}>
              <div className="tourism-card-media">
                <TourismImage
                  src={item.MAIN_IMG_NORMAL}
                  poster={!!(original.ktoContentId || original.kopisId || original.res_no)}
                  title={item.MAIN_TITLE || item.TITLE}
                  lang={lang}
                />
                <button
                  className="tourism-save"
                  aria-label={
                    savedIds.includes(savedPlaceId(item))
                      ? visitorText(lang, "저장 취소", "Unsave place")
                      : visitorText(lang, "장소 저장", "Save place")
                  }
                  aria-pressed={savedIds.includes(savedPlaceId(item))}
                  onClick={() => savePlace(item)}
                >
                  {savedIds.includes(savedPlaceId(item)) ? (
                    <Check size={17} aria-hidden="true" />
                  ) : (
                    <Bookmark size={17} aria-hidden="true" />
                  )}
                </button>
                <span className="tourism-district">
                  <MapPin size={12} aria-hidden="true" />
                  {tr(original.GUGUN_NM ||
                    String(item.SUBTITLE || "").match(
                      /[가-힣]+[구군](?=\s|$)|[A-Za-z]+-(?:gu|gun)/,
                    )?.[0] ||
                    (category === "exhibitions"
                      ? original.locationRequested
                        ? visitorText(lang, "지역 미확인", "Area unverified")
                        : visitorText(lang, "위치 확인 중", "Locating venue")
                      : visitorText(lang, "부산", "Busan")))}
                </span>
              </div>
              {eventCategory && eventExpired(item, today) && (
                <span className="event-ended">
                  {visitorText(lang, "종료된 일정", "Event ended")}
                </span>
              )}
              <h3 title={item.MAIN_TITLE || item.TITLE}>
                {tr(item.MAIN_TITLE || item.TITLE)}
              </h3>
              {category === 'festivals' && !eventEndDate(item) && <small className="muted">{visitorText(lang,'개최 일정 미확인 · 올해 행사로 확정된 정보가 아닙니다.','Dates unconfirmed · This listing does not confirm this year’s event.')}</small>}
              <p
                className="tourism-address"
                title={item.SUBTITLE || item.PLACE}
              >
                <MapPin size={14} aria-hidden="true" />
                <span>
                  {tr(item.SUBTITLE || item.PLACE || visitorText(lang, "주소 확인 필요", "Address unverified"))}
                </span>
              </p>
              <LocalizedDescription text={tr(item.ITEMCNTNTS)} lang={lang} compact/>
              {original.USAGE_DAY_WEEK_AND_TIME && (
                <p
                  className="tourism-schedule"
                  title={original.USAGE_DAY_WEEK_AND_TIME}
                >
                  <Clock3 size={14} aria-hidden="true" />
                  <span>{original.USAGE_DAY_WEEK_AND_TIME}</span>
                </p>
              )}
              <div className="tourism-actions">
                <button onClick={() => setSelected(item)}>
                  {visitorText(lang, "상세보기 ›", "Details ›")}
                </button>
                {onPlan && (
                  <button
                    disabled={
                      (eventCategory && eventExpired(item, today)) ||
                      (category === 'festivals' && !eventEndDate(item)) ||
                      (category === "exhibitions" &&
                        original.res_no &&
                        !original.locationRequested)
                    }
                    onClick={() => onPlan(item)}
                  >
                    {visitorText(lang, "이 장소 포함 코스 ＋", "Add to route ＋")}
                  </button>
                )}
              </div>
            </article>
          );
        })}
      </div>
      {matched.length > limit && (
        <div className="places-more-wrap">
          <button type="button" className="places-more-button" onClick={() => setLimit((v) => v + 6)}>
            <span>{visitorText(lang, "장소 더 보기", "Show more places")}</span>
            <span className="places-more-count">{Math.min(limit, matched.length)} / {matched.length}</span>
            <span className="places-more-chevron" aria-hidden="true" />
          </button>
        </div>
      )}
      {splitByDate&&!loading&&<section className="upcoming-events" aria-label={visitorText(lang,'이어서 열리는 행사','Coming up')}>
        <div className="section-heading"><h3>{visitorText(lang,'이어서 열리는 행사','Coming up')}</h3><span>{upcoming.length}{visitorText(lang,'건',' events')}</span></div>
        <p className="muted">{visitorText(lang,'아직 시작하지 않은 행사입니다. 시작일순으로 살펴보세요.','These events have not started yet. Browse in start-date order.')}</p>
        {!upcoming.length&&<p>{visitorText(lang,'검색 조건에 맞는 예정 행사가 없습니다.','No upcoming events match your search.')}</p>}
        {upcoming.map(item=><button className="upcoming-event-row" key={item.UC_SEQ||item.contentid||item.res_no} onClick={()=>openEvent(item)}><time dateTime={eventStartDate(item)||undefined}>{eventStartDate(item)}</time><span><strong>{tr(item.title||item.MAIN_TITLE)}</strong><small>{tr(item.addr1||item.ADDR1||item.PLACE||item.place_nm)}</small></span><span aria-hidden="true">→</span></button>)}
      </section>}
      {splitByDate&&!loading&&otherDates.length>0&&<details className="other-event-dates"><summary>{visitorText(lang,'상시·일정 미확인 자료','Ongoing or dates unconfirmed')} {includePast&&visitorText(lang,'· 지난 행사 포함','· includes past events')} ({otherDates.length})</summary><p className="muted">{visitorText(lang,'오늘 개최 여부를 확인하지 못했거나 지난 일정인 자료입니다. 상세 안내를 확인해주세요.','Today’s availability is unconfirmed, or the dates have passed. Check the details.')}</p>{otherDates.map(item=><button className="upcoming-event-row" key={item.UC_SEQ||item.contentid||item.res_no} onClick={()=>openEvent(item)}><span><strong>{tr(item.title||item.MAIN_TITLE)}</strong><small>{tr(item.addr1||item.ADDR1||item.PLACE||item.place_nm)}</small></span><span aria-hidden="true">→</span></button>)}</details>}
      <p>
        <small className="muted">
          {category === "exhibitions" && originFallback
            ? visitorText(lang, "출처: 부산문화포털 다봄 · 공식 전시 일정", "Source: Busan Culture Portal · official exhibition listings")
            : category === "performances"
              ? "출처: KOPIS · 공연예술통합전산망 / 부산문화포털"
              : category === "places" || category === "foodie"
                ? visitorText(lang, "출처: 한국관광공사", "Source: Korea Tourism Organization")
                : visitorText(lang, "출처: 한국관광공사 · 부산광역시 / NOWRO 등록 콘텐츠", "Source: Korea Tourism Organization · Busan Metropolitan City / NOWRO listings")}
        </small>
      </p>
      {selected && (
        <Modal className="official-detail-modal" title={tr(selected.MAIN_TITLE)} close={() => setSelected(null)}>
          {eventCategory && eventExpired(selected, today) && (
            <p className="event-ended">
              {visitorText(lang, "종료된 일정입니다. 지난 행사 자료로 확인해주세요.", "This event has ended. This listing is for reference.")}
            </p>
          )}
          <div className="official-detail-layout"><TourismImage
            src={selected.MAIN_IMG_NORMAL}
            title={selected.MAIN_TITLE}
            lang={lang}
          />
          <div className="official-detail-summary"><h3>{visitorText(lang, "위치", "Location")}</h3>
          {category === "exhibitions" &&
            selected.res_no &&
            !selected.locationRequested && (
              <p role="status">
                {visitorText(lang, "공식 시설의 주소와 지도 위치를 확인하고 있습니다.", "Checking the address and map location of the official venue…")}
              </p>
            )}
          <p>
            {selected.SUBTITLE ||
              (visitorText(lang, "주소 확인 필요", "Address to be confirmed"))}
          </p>
          <h3>{visitorText(lang, "운영시간·일정", "Hours and dates")}</h3>
          <p>
            {selected.USAGE_DAY_WEEK_AND_TIME ||
              (visitorText(lang, "방문 전 운영기관에 확인해주세요.", "Confirm with the venue before visiting."))}
          </p>
          {selected.CNTCT_TEL && <p>{selected.CNTCT_TEL}</p>}
          {selected.locationBasis === "official_linked_venue" && (
            <p className="muted">
              {visitorText(lang, "공식 전시 안내에 연결된 시설 기준: ", "Officially linked venue: ")}
              {tr(selected.venueName)}
              {visitorText(lang, " · 다른 지점에서 관람한다면 공식 원문의 장소를 확인해주세요.", " · Check the official listing if you plan to visit another branch.")}
            </p>
          )}
          <div
            className="detail-primary-actions"
            aria-label={
              visitorText(lang, "현재 장소 저장 및 코스 선택", "Save this place or select it for a route")
            }
          >
            <button
              className="detail-save"
              aria-pressed={savedIds.includes(savedPlaceId(selected))}
              onClick={() => savePlace(selected)}
            >
              {savedIds.includes(savedPlaceId(selected)) ? (
                <Check size={18} aria-hidden="true" />
              ) : (
                <Bookmark size={18} aria-hidden="true" />
              )}
              {savedIds.includes(savedPlaceId(selected))
                ? visitorText(lang, "저장됨 · 취소", "Saved · remove")
                : visitorText(lang, "저장", "Save")}
            </button>
            {onPlan && (
              <button
                className="detail-plan"
                disabled={
                  routeBusy ||
                  (eventCategory && eventExpired(selected, today)) ||
                  (category === 'festivals' && !eventEndDate(selected)) ||
                  (category === "exhibitions" &&
                    selected.res_no &&
                    !selected.locationRequested)
                }
                aria-busy={routeBusy}
                onClick={async () => {
                  setRouteBusy(true);
                  setDetailMessage("");
                  try {
                    const ok = await onPlan(selected);
                    if (ok !== false) setSelected(null);
                    else
                      setDetailMessage(
                        visitorText(lang, "현재 장소의 위치·일정 확인이 필요해 코스에 연결하지 못했습니다.", "This place needs verified location or schedule information before it can be added."),
                      );
                  } catch {
                    setDetailMessage(
                      visitorText(lang, "코스 연결에 실패했습니다. 잠시 후 다시 시도해주세요.", "Unable to connect this place to a route. Please try again."),
                    );
                  } finally {
                    setRouteBusy(false);
                  }
                }}
              >
                <Route size={18} aria-hidden="true" />
                {routeBusy
                  ? visitorText(lang, "연결 중…", "Connecting…")
                  : visitorText(lang, "코스 선택", "Select for route")}
              </button>
            )}
          </div>
          {detailMessage && (
            <p className="notice" role="status">
              {detailMessage}
            </p>
          )}
          </div></div>
          <section className="official-detail-about"><h3>{visitorText(lang, "소개", "About")}</h3>
          <LocalizedDescription text={selected.ITEMCNTNTS || visitorText(lang, "상세 소개가 제공되지 않았습니다.", "A detailed description is not available.")} lang={lang}/>
          {!(eventCategory&&eventExpired(selected,today))&&!(category==='festivals'&&!eventEndDate(selected))&&<AffiliateOffers lang={lang} placeIds={[selected.routePlaceId||selected.contentid&&'kto-'+selected.contentid||selected.UC_SEQ]} />}
          </section>
          <NearbyShops
            item={selected}
            lang={lang}
            onPlan={async (item) => {
              const ok = await onPlan?.(item);
              if (ok !== false) setSelected(null);
            }}
            onPlanMany={
              onPlanMany
                ? async (items) => {
                    const ok = await onPlanMany(items);
                    if (ok !== false) setSelected(null);
                  }
                : undefined
            }
          />
          <PlaceMaps item={selected} lang={lang} />

          <p>
            <small className="muted">
              {["https://www.kopis.or.kr/", "https://busandabom.net/"].some(
                (prefix) => selected.sourceUrl?.startsWith(prefix),
              ) ? (
                <a href={selected.sourceUrl} target="_blank" rel="noreferrer">
                  {selected.sourceLabel} ↗
                </a>
              ) : (
                selected.sourceLabel ||
                (category === "places"
                  ? "Korea Tourism Organization"
                  : "Busan Metropolitan City")
              )}
            </small>
          </p>
        </Modal>
      )}
    </section>
  );
}
