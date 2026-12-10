import { PlaceMaps } from "./PlaceMaps";
import {Analytics} from './AnalyticsLoader';
import {track} from './analytics';
import {syncPageMetadata} from '../shared/page-metadata';
import {AffiliateOffers} from './AffiliateOffers';
import {LocalizedDescription} from './LocalizedDescription';
import {RouteShare} from './RouteShare';
import {languagePath,urlLanguage} from '../shared/site-language';
import {koreaInput,koreaISO} from '../shared/korea-time';
import { visitorText } from "./visitor-copy";
import { useState, useEffect, useRef, lazy, Suspense } from "react";
import { recommendationMessage } from "./recommendation-copy";
import {
  ArrowUpRight,
  ArrowRight,
  ArrowLeft,
  MapPin,
  Clock,
  Compass,
  Map,
  Route as RouteIcon,
  Ticket,
  BookOpen,
  SlidersHorizontal,
  LocateFixed,
  ChevronDown,
  Check,
  Plus,
  X,
  RefreshCw,
  Bookmark,
  Footprints,
  Users,
  Wallet,
  Waves,
  Coffee,
  Utensils,
  Palette,
  ShoppingBag,
  Sparkles,
  Leaf,
  Trash2,
  ArrowUp,
  Copy,
  Navigation,
  ShieldCheck,
  Search,
  CalendarDays,
  UserRound,
} from "lucide-react";
import QRCode from "qrcode";
import type { Area, Place, Conditions, Route, Lang } from "../shared/types.ts";
import { distance } from "../shared/engine.ts";
import { placeMedia, scenery } from "../shared/media.ts";
import { api } from "./api";
import { t, initialLanguage, languages, names } from "./i18n";
import { MerchantListings, PublicListings, ListingDetail } from "./Listings";
import { Shop, CompletionRewards, AdminRewards } from "./Rewards";
import { Account } from "./Account";
import { BusinessApplicationPanel, AdminBusinesses } from "./Businesses";
import { ShopOffers, AdminShopCoupons } from "./ShopOffers";
import { PartnerStops } from "./PartnerStops";
import { takeAuthReturn, takeSignInStart, releaseRequests } from "./auth-return";
import { afterSignInUrl } from "../shared/auth-return";
import { EmailLinkSignIn } from "./EmailLinkSignIn";
import { useTabNavigation } from "./AppNavigation";
import { Modal } from "./Modal";
import { DistrictDirectory } from "./DistrictDirectory";
import { starterStampAreaIds } from "../shared/catalog";
import { AdminDashboard } from "./AdminDashboard";
import { AdminWorkspace, type AdminPage } from './AdminWorkspace';
import { OfficialPlaces } from "./OfficialPlaces";
import { SavedPlaces, resetSavedPlaceSession, readSavedPlaces, writeSavedPlaces, savedPlaceId } from "./SavedPlaces";
import {savedRouteStatus} from '../shared/saved-route';
import {shortenTrip} from '../shared/trip-edit';
import {selectedConditions} from '../shared/selected-conditions';
import { Boards } from "./Boards";
import { RouteBenefits } from "./RouteBenefits";
import {RouteCost,feeLabel} from './RouteCost';
import {itineraryHoursText,itineraryPlaceTitle} from './itinerary-display';
import {visitHoursStatus} from '../shared/visit-hours';
import {placePricing} from '../shared/pricing';
import { eventExpired } from "../shared/event-dates";
import type { Listing } from "../shared/listings.ts";
const LiveMap = lazy(() => import("./MapView"));
type Tab = "NOW" | "MAP" | "ROUTES" | "TRIP" | "PASS" | "PASSPORT" | "ABOUT";
const tabs = [
  { id: "NOW" as Tab, icon: Compass },
  { id: "MAP" as Tab, icon: Map },
  { id: "ROUTES" as Tab, icon: RouteIcon },
];
const icons: Record<string, typeof Waves> = {
  sea: Waves,
  cafe: Coffee,
  food: Utensils,
  culture: Palette,
  shopping: ShoppingBag,
  experience: Sparkles,
  wellness: Leaf,
  event: CalendarDays,
};
const krw = (n: number) =>
  new Intl.NumberFormat("ko-KR", {
    style: "currency",
    currency: "KRW",
    maximumFractionDigits: 0,
  }).format(n);
const clock = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Seoul",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(new Date(iso));
const defaults: Conditions = {
  areaId: "",
  origin: { lat: 0, lng: 0 },
  minutes: 120,
  budget: 60000,
  interests: ["sea", "cafe"],
  transport: "walk",
  companion: "solo",
  startAt: new Date().toISOString(),
  returnPoint: null,
  deadline: null,
  children: false,
  accessible: false,
  diet: "",
  tripStart: "",
  tripEnd: "",
};
export default function App() {
  const [selectedTrips,setSelectedTrips]=useState<string[]>([]);
  const [tab, setTab] = useTabNavigation();
  const [guideDistrict, setGuideDistrict] = useState("");
  const [listing, setListing] = useState<Listing | null>(null);
  const [allListings, setAllListings] = useState<Listing[]>([]);
  const [festivalCover, setFestivalCover] = useState<any>(null);
  useEffect(() => {
    api("festival-hero")
      .then(setFestivalCover)
      .catch(() => {});
  }, []);
  // Screen mode comes from the address, never from the signed-in role:
  // /admin is the admin workspace, /partner the shop workspace, everything
  // else is the traveller site for everyone (admins included).
  const workspace: "admin" | "partner" | "traveler" = location.pathname.startsWith("/admin") ? "admin" : location.pathname.startsWith("/partner") ? "partner" : "traveler";
  const [oauthHandled, setOauthHandled] = useState(false);
  const [locationAsk, setLocationAsk] = useState(false);
  const [consentReady, setConsentReady] = useState(false);
  useEffect(() => {
    const id = new URLSearchParams(location.search).get("listing");
    if (id)
      api("listings")
        .then((v) =>
          setListing(v.listings.find((x: Listing) => x.id === id) ?? null),
        )
        .catch(() => {});
  }, []);
  // Finish a Google sign-in. ./auth-return already took the tokens out of the
  // address bar; on success show the signed-in account, on failure the login.
  useEffect(() => {
    if (oauthHandled) return;
    const ret = takeAuthReturn("oauth");
    if (!ret || ret.kind !== "oauth") return;
    setOauthHandled(true);
    const start = takeSignInStart();
    const partner = start.partner;
    const lng = start.lang || initialLanguage();
    void api("auth/oauth", { accessToken: ret.access_token, refreshToken: ret.refresh_token })
      .then(() => window.location.replace(afterSignInUrl(lng, partner)))
      .catch(() => {
        releaseRequests();
        window.location.replace(afterSignInUrl(lng, partner) + "&signin_error=1");
      });
  }, [oauthHandled]);
  function openListing(v: Listing) {
    setListing(v);
    track('view_item','listing-'+v.id);
    if (!allListings.length)
      api("listings")
        .then((response) => setAllListings(response.listings))
        .catch(() => {});
  }
  function closeListing() {
    setListing(null);
  }
  const [lang, setLang] = useState<Lang>(initialLanguage),
    [catalog, setCatalog] = useState<{
      areas: Area[];
      places: Place[];
      coupons: any[];
      cities: any[];
    } | null>(null),
    [status, setStatus] = useState<any>(null),
    [wallet, setWallet] = useState<any>({
      trips: [],
      vouchers: [],
      stamps: [],
    }),
    [c, setC] = useState<Conditions>(() => {
      try {
        const v = sessionStorage.getItem("nowro-conditions");
        return v ? { ...defaults, ...JSON.parse(v),requiredPlaceId:undefined,requiredPlaceIds:undefined } : defaults;
      } catch {
        return defaults;
      }
    }),
    [routes, setRoutes] = useState<Route[] | null>(null),
    [routeFeedback, setRouteFeedback] = useState(""),
    [emptyReason, setEmptyReason] = useState(""),
    [selected, setSelected] = useState<Route | null>(null),
    [place, setPlace] = useState<Place | null>(null),
    [settings, setSettings] = useState(new URLSearchParams(location.search).get("login")==="1"),
    [accountView, setAccountView] = useState<'traveler'|'partner'|'preferences'>(new URLSearchParams(location.search).get('account')==='partner'?'partner':'traveler'),
    [adminPage,setAdminPage] = useState<AdminPage>('operations'),
    [busy, setBusy] = useState(false),
    [loadError, setLoadError] = useState(false),
    [toast, setToast] = useState(""),
    [query, setQuery] = useState(""),
    [homeSearch, setHomeSearch] = useState(""),
    [homeSearchQuery, setHomeSearchQuery] = useState(""),
    [routeSettingsOpen, setRouteSettingsOpen] = useState(true),
    [browseArea, setBrowseArea] = useState("all"),
    [filter, setFilter] = useState("all"),
    [mapView, setMapView] = useState(false),
    [natural, setNatural] = useState(""),
    [extracted, setExtracted] = useState<any>(null),
    [consent, setConsent] = useState({ analytics: false, location: false }),
    [consentFeedback, setConsentFeedback] = useState(""),
    [token, setToken] = useState(
      new URLSearchParams(location.search).get("stamp") || "",
    ),
    [operator, setOperator] = useState<any>(null),
    [siteContent, setSiteContent] = useState<any>(null),
    [openApiSources, setOpenApiSources] = useState<any[]>([]),
    [role, setRole] = useState("traveler"),
    [voucherCode, setVoucherCode] = useState(""),
    [spend, setSpend] = useState(7000),
    [paymentId, setPaymentId] = useState(""),
    [paymentRef, setPaymentRef] = useState(""),
    [paymentAmount, setPaymentAmount] = useState(7000),
    [qr, setQr] = useState<{
      token: string;
      expires: number;
      image: string;
    } | null>(null),
    [proposalCost, setProposalCost] = useState(11000),
    [proposalStay, setProposalStay] = useState(35),
    [report, setReport] = useState(false),
    [reportText, setReportText] = useState("");
  const T = (key: string) => t(key, lang);
  useEffect(() => {
    api("site-content")
      .then((v) => setSiteContent(v.content))
      .catch(() => {});
    api("openapi/sources")
      .then((v) => setOpenApiSources(v.sources || []))
      .catch(() => {});
  }, []);
  const scannedOnce = useRef(false);
  useEffect(() => {
    const scanned = new URLSearchParams(location.search).get("stamp");
    if (!status || !status.canTravel || !scanned || scannedOnce.current) return;
    scannedOnce.current = true;
    void action(async () => {
      await api("stamps/claim", { token: scanned });
      setToken("");
      history.replaceState({}, "", location.pathname);
      await refresh();
      setToast(
        visitorText(lang, "결제 확인 스탬프가 등록되었습니다.", "Paid-visit stamp registered."),
      );
    });
  }, [status]);
  const name = (p: { name: Record<Lang, string> }) => p.name[lang] || p.name.en;
  const refresh = async () => {
    const [cat, st] = await Promise.all([api("catalog"), api("status")]);
    // Load private data for the verified session before publishing a new identity to the UI.
    let records: any, nextConsent: any, nextWallet: any;
    try {
      [records, nextConsent, nextWallet] = await Promise.all([
        st.session.role === "traveler"
          ? Promise.resolve(null)
          : api("operator"),
        api("consent"),
        st.canTravel
          ? api("wallet")
          : Promise.resolve({ trips: [], vouchers: [], stamps: [] }),
      ]);
    } catch (error) {
      setWallet({ trips: [], vouchers: [], stamps: [] });
      setOperator(null);
      throw error;
    }
    setCatalog(cat);
    setC((old) =>
      cat.areas.some((a: Area) => a.id === old.areaId)
        ? old
        : {
            ...old,
            areaId: cat.cities[0].defaultAreaId || cat.areas[0].id,
            origin: (
              cat.areas.find(
                (a: Area) => a.id === cat.cities[0].defaultAreaId,
              ) || cat.areas[0]
            ).point,
          },
    );
    if(resetSavedPlaceSession(st.session.authenticated?st.session.email||'member':'guest')){setRoutes(null);setC(old=>({...old,requiredPlaceId:undefined,requiredPlaceIds:undefined}));}
    setStatus(st);
    setRole(
      workspace === "admin" && st.session.role === "admin"
        ? "admin"
        : workspace === "partner" && (st.session.role === "partner" || st.session.role === "admin")
          ? st.session.role
          : "traveler",
    );
    setWallet(nextWallet);
    setOperator(records);
    setConsentReady(true);
    setConsent({
      analytics: !!nextConsent.analytics && nextConsent.version === 'analytics-2026-11-08',
      location: !!nextConsent.location,
    });
    return st;
  };
  useEffect(() => {
    refresh().catch(() => setLoadError(true));
  }, []);
  useEffect(() => {
    const report = () => setToast(visitorText(lang, '저장하지 못했습니다. 기존 자료는 유지됩니다. 저장 공간과 브라우저 설정을 확인해주세요.', 'Could not save. Existing data is unchanged. Check browser storage and settings.'));
    window.addEventListener('nowro-storage-error', report);
    return () => window.removeEventListener('nowro-storage-error', report);
  }, [lang]);
  useEffect(() => {
    document.documentElement.lang = lang;
    const current=new URL(location.href);current.pathname=languagePath(lang);current.searchParams.delete('lang');history.replaceState(history.state,'',current);syncPageMetadata();
    try {
      localStorage.setItem("nowro-language", lang);
    } catch {}
  }, [lang]);
  useEffect(()=>{const restore=()=>{const next=urlLanguage(new URL(location.href));if(next)setLang(next);};addEventListener('popstate',restore);return()=>removeEventListener('popstate',restore);},[]);
  const recommendationSeq = useRef(0);
  const selectedRequest = useRef<Conditions|null>(null);
  const [catalogSyncing,setCatalogSyncing]=useState(false);
  useEffect(()=>{
    let active=true,sequence=0;
    const sync=async()=>{
      const request=++sequence;setCatalogSyncing(true);
      try{const latest=await api('catalog');if(active&&request===sequence)setCatalog(latest);}
      catch{/* Keep the last usable catalog; the explicit refresh remains available. */}
      finally{if(active&&request===sequence)setCatalogSyncing(false);}
    };
    window.addEventListener('nowro-saved',sync);
    if(tab==='ROUTES')void sync();
    return()=>{active=false;window.removeEventListener('nowro-saved',sync);};
  },[tab]);
  useEffect(() => {
    recommendationSeq.current++;
    setRoutes(null);
    setEmptyReason("");
    setRouteFeedback("");
    try { sessionStorage.setItem("nowro-conditions", JSON.stringify(c)); } catch {}
    if(selectedRequest.current===c){selectedRequest.current=null;void generate(c);}
  }, [c]);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(""), 7000);
    return () => clearTimeout(timer);
  }, [toast]);
  useEffect(() => {
    if (token) setTab("PASSPORT");
  }, []);
  const consentUpdateInFlight = useRef(false);
  async function saveConsent(kind: "analytics" | "location", granted: boolean) {
    if (!consentReady || consentUpdateInFlight.current) return false;
    consentUpdateInFlight.current = true;
    setConsentFeedback(visitorText(lang, "저장 중…", "Saving…"));
    try {
      const saved = await api<{ analytics: boolean; location: boolean; version: string }>(
        "consent", { [kind]: granted },
      );
      if (saved[kind] !== granted || typeof saved.analytics !== "boolean" ||
          typeof saved.location !== "boolean") throw new Error("CONSENT_NOT_CONFIRMED");
      setConsent({
        analytics: saved.analytics && saved.version === "analytics-2026-11-08",
        location: saved.location,
      });
      setConsentFeedback("");
      return true;
    } catch {
      setConsentFeedback(visitorText(lang, "저장되지 않았어요. 다시 시도해 주세요.", "Not saved. Please try again."));
      return false;
    } finally {
      consentUpdateInFlight.current = false;
    }
  }
  async function action(fn: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      const code = (e as Error).message;
      setToast(
        T(
          code === "INFEASIBLE_ROUTE" || code === "INVALID_CONDITIONS"
            ? "invalidRoute"
            : /ALREADY|EXPIRED|REPLAY|SOLD_OUT|PAUSED|INVALID_QR/.test(code)
              ? "duplicate"
              : "error",
        ),
      );
    } finally {
      setBusy(false);
    }
  }
  function update<K extends keyof Conditions>(key: K, v: Conditions[K]) {
    setRoutes(null);
    setC((old) => ({ ...old, [key]: v }));
  }
  function areaChange(id: string) {
    setRoutes(null);
    const a = catalog?.areas.find((a) => a.id === id);
    if (a)
      setC((old) => ({
        ...old,
        areaId: id,
        origin: a.point,
        requiredPlaceId: undefined,
        requiredPlaceIds: undefined,
      }));
  }
  async function generate(conditions = c) {
    if (busy) return;
    const attempt = ++recommendationSeq.current;
    setBusy(true);
    setRouteFeedback("");
    setRoutes(null);
    try {
      const data = await api("recommend", { conditions });
      if (attempt !== recommendationSeq.current) return;
      if (!Array.isArray(data.routes)) throw new Error("INVALID_RESPONSE");
      if (Array.isArray(data.places)) {
        setCatalog(previous => previous ? {...previous, places: [...previous.places.filter(p => !data.places.some((next:Place) => next.id === p.id)), ...data.places]} : previous);
      }
      if (data.routes.length)
        setToast(visitorText(lang, "예상 코스입니다. 미확인 요금과 운영시간은 각 장소에서 확인해주세요.", "This is a planning estimate. Check any unverified hours or fees with each venue."));
      setRoutes(data.routes);
      if(data.routes.length)track('generate_route');
      setEmptyReason(data.diagnostic || "conditions_too_restrictive");
      setTab("ROUTES");
      api("events", { name: "recommend" }).catch(() => {});
      setTimeout(
        () =>
          document
            .getElementById("results")
            ?.scrollIntoView({ behavior: "smooth", block: "start" }),
        100,
      );
    } catch (error) {
      if (attempt === recommendationSeq.current)
        setRouteFeedback(recommendationMessage(error instanceof Error && error.message === "INVALID_CONDITIONS" ? "invalid_conditions" : "connection_error", lang));
    } finally { setBusy(false); }
  }
  async function openPlanner(item?:any){
    if(item?.UC_SEQ||item?.contentid||item?.kopisId||item?.res_no)return planSaved([item]);
    setC(old=>({...old,mode:'recommended'}));setTab('ROUTES');setRouteSettingsOpen(true);
    requestAnimationFrame(()=>requestAnimationFrame(()=>document.getElementById('planner')?.scrollIntoView({behavior:'smooth',block:'start'})));
    return true;
  }
  async function deleteSavedTrips(ids:string[]) {
    const targets=ids.filter(id=>wallet.trips.some((t:any)=>t.id===id));
    if(!targets.length||!window.confirm(visitorText(lang,`${targets.length}개 코스를 삭제할까요? 저장한 장소는 유지됩니다.`,`Delete ${targets.length} routes? Saved places will be kept.`)))return;
    await action(async()=>{await api('trips/delete-many',{ids:targets});setSelectedTrips([]);await refresh();});
  }
  async function recheckSaved(items:any[]) {
    const paths=new Set<string>();
    for(const item of items){
      const id=String(item.routePlaceId||item.UC_SEQ||'');
      if(id.includes('festivals')||item.ktoContentId)paths.add('openapi/festivals');
      if(id.includes('ocean'))paths.add('openapi/ocean');
      if(item.kopisId)paths.add('performance-detail?id='+encodeURIComponent(item.kopisId));
      const exhibitionId=item.res_no||id.match(/(?:busan-)?exhibitions-(\d+)$/)?.[1];
      if(exhibitionId)paths.add('exhibition-location?id='+encodeURIComponent(exhibitionId));
    }
    const requests=[...paths];
    const responses=await Promise.allSettled(requests.map(path=>api(path)));
    const updates=responses.flatMap((r,i)=>{
      if(r.status!=='fulfilled')return [];
      if(r.value.location?.routePlaceId){
        const res_no=new URLSearchParams(requests[i].split('?')[1]).get('id');
        return [{...r.value.location,res_no,locationNeedsReview:false}];
      }
      return r.value.items||[];
    });
    if(updates.length)writeSavedPlaces(readSavedPlaces().map(saved=>{
      const match=updates.find((u:any)=>savedPlaceId(u)===savedPlaceId(saved)||(u.res_no&&String(u.res_no)===String(saved.res_no)));
      return match?{...saved,...match}:saved;
    }));
    const latest=await api('catalog');setCatalog(latest);return latest;
  }
  async function planSaved(items: any[]) {
    if (!items.length || items.length > 4) return false;
    const missing = items.filter(item => {const reason=savedRouteStatus(item,catalog?.places||[]).reason;return reason&&reason!=='upcoming';});
    const refreshed = await (missing.length ? recheckSaved(missing) : api("catalog")).catch(() => catalog);
    if (refreshed) setCatalog(refreshed);
    const savedNow=readSavedPlaces();
    const chosen = items.map(item=>savedRouteStatus(savedNow.find(saved=>savedPlaceId(saved)===savedPlaceId(item))||item,refreshed?.places||[]));
    const points=chosen.flatMap(result=>result.place?[result.place]:[]);
    if (chosen.some(result=>result.reason)) {
      if (points.length && !window.confirm(visitorText(lang,
        `${items.length-points.length}곳은 행사 시작 전이거나 위치·일정 확인이 필요해 지금 방문할 수 없습니다. 지금 가능한 ${points.length}곳만으로 진행할까요?`,
        `${items.length-points.length} stops are not available now (upcoming events or unverified details). Continue with the ${points.length} available stops?`))) return false;
    }
    if (!points.length) {
      setToast(chosen.some(r=>r.reason==='upcoming')?visitorText(lang,'선택한 행사는 아직 시작 전입니다. 카드에 표시된 시작일을 확인해주세요. 현재 동선은 지금 방문 가능한 장소로 만듭니다.','These events have not started yet. Check the start dates on the cards. This itinerary is for visiting now.'):visitorText(lang, "선택한 장소의 코스용 위치나 일정을 확인할 수 없어요. 다른 장소를 선택해주세요.", "These stops have no verified location or schedule. Choose another place."));
      return false;
    }
    const conditions:Conditions=selectedConditions(c,points);
    if(points.some(p=>p.planningEstimate)&&!conditions.allowPlanningEstimates){
      if(!window.confirm(visitorText(lang,'영업시간·요금 미확인 장소가 포함됩니다. 예상 동선으로 진행할까요?','Some stops have unverified hours and fees. Continue with an estimated itinerary?')))return false;
      conditions.allowPlanningEstimates=true;
    }
    selectedRequest.current=conditions;setC(conditions);setRouteSettingsOpen(false);setTab('ROUTES');return true;
  }

  function gps(consented: boolean = consent.location) {
    if (!consented) {
      setLocationAsk(true);
      return;
    }
    if (!navigator.geolocation) {
      setToast(T("gpsFail"));
      return;
    }
    setBusy(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const point = {
          lat: position.coords.latitude,
          lng: position.coords.longitude,
        };
        const a = [...(catalog?.areas || [])].sort(
          (a, b) => distance(a.point, point) - distance(b.point, point),
        )[0];
        if (!a || distance(a.point, point) > 8) setToast(T("gpsOutside"));
        else {
          setC((old) => ({ ...old, areaId: a.id, origin: point, originSource: "gps" }));
          setToast(T("districtSuggested"));
        }
        setBusy(false);
      },
      () => {
        setToast(T("gpsFail"));
        setBusy(false);
      },
      { timeout: 10000, maximumAge: 60000, enableHighAccuracy: false },
    );
  }
  async function changeRoute(ids: string[]) {
    if (!selected) return;
    await action(async () => {
      const data = await api("recalculate", {
        placeIds: ids,
        conditions: selected.conditions,
      });
      setSelected(data.route);
    });
  }
  const openPlace = (p: Place) => {
    setPlace(p);
    track('view_item',p.id);
    setReport(false);
    api("events", { name: "place_view" }).catch(() => {});
  };
  const toggleInterest = (id: string) =>
    update(
      "interests",
      c.interests.includes(id)
        ? c.interests.filter((x) => x !== id)
        : [...c.interests, id],
    );
  const area = catalog?.areas.find((a) => a.id === c.areaId);
  const mapOrigin =
    catalog?.areas.find((a) => a.id === browseArea)?.point || c.origin;
  const matchingPlaces =
    catalog?.places.filter((p) => {
      const words = query
        .trim()
        .toLocaleLowerCase()
        .split(/\s+/)
        .filter(Boolean);
      const region = catalog.areas.find((a) => a.id === p.areaId);
      const text = [
        ...Object.values(p.name),
        ...Object.values(region?.name ?? {}),
        ...Object.values(region?.aliases ?? {}),
        p.address,
        T(p.category),
        p.category,
      ]
        .join(" ")
        .toLocaleLowerCase();
      return (
        (browseArea === "all" || p.areaId === browseArea) &&
        (filter === "all" || p.category === filter) &&
        words.every((word) => text.includes(word))
      );
    }) ?? [];
  function explore(category = "all", scope = "all") {
    setFilter(category);
    setBrowseArea(scope);
    setTab("MAP");
    window.scrollTo({ top: 0, behavior: "instant" });
  }
  // The public home is now the v4 page served at /ko/ and /en/. "Home" in the
  // app (logo, menu, bottom bar) goes there instead of the old in-app home.
  function goPublicHome() {
    window.location.assign(lang === "ko" ? "/ko/" : "/en/");
  }
  // The old in-app home (tab NOW) is retired: travellers who end up there
  // (bare /ko/, ?tab=TODAY, old links, Back) are sent to the v4 home, except
  // while a dialog is open or a shared listing/board link is being shown.
  useEffect(() => {
    if (!import.meta.env.PROD || tab !== "NOW" || role !== "traveler" || settings || locationAsk) return;
    const q = new URLSearchParams(location.search);
    if (["listing", "board", "post", "place", "login", "signin_error"].some((k) => q.has(k))) return;
    window.location.replace(lang === "ko" ? "/ko/" : "/en/");
  }, [tab, role, settings, locationAsk]);
  // Entry links from the course page and the home planner.
  const entryHandled = useRef(false);
  useEffect(() => {
    if (entryHandled.current || !catalog || !consentReady) return;
    entryHandled.current = true;
    const q = new URLSearchParams(location.search);
    const area = q.get("area");
    const interests = (q.get("interests") || "").split(",").filter((x) => ["sea","food","cafe","culture","experience","shopping","wellness","event"].includes(x));
    if ((area && catalog.areas.some((x) => x.id === area)) || interests.length)
      setC((old) => {
        const pick = catalog.areas.find((x) => x.id === area);
        return { ...old, ...(pick ? { areaId: pick.id, origin: pick.point, originSource: "area" } : {}), ...(interests.length ? { interests: interests.slice(0, 8) } : {}) };
      });
    if (q.get("tab") === "ROUTES" && q.get("mode") !== "selected") {
      setTab("ROUTES"); setRouteSettingsOpen(true);
      setC(old => ({ ...old, mode: "recommended", requiredPlaceId: undefined, requiredPlaceIds: undefined }));
    }
    if (q.get("start") === "near") { setTab("ROUTES"); gps(); }
    // "Add to my route" from a detail sheet on the public pages hands over
    // the item; it is added to the saved places used by route B.
    if (q.get("pick") === "1") {
      try {
        const item = JSON.parse(sessionStorage.getItem("nowro-pick") || "null");
        sessionStorage.removeItem("nowro-pick");
        if (item && savedPlaceId(item) && !readSavedPlaces().some((p) => savedPlaceId(p) === savedPlaceId(item))) writeSavedPlaces([...readSavedPlaces(), item]);
      } catch { /* storage blocked or bad data: open route B without a pick */ }
    }
    if (q.get("mode") === "selected") openRouteLibrary();
  }, [catalog, consentReady]);
  // Closing the sign-in dialog on the old in-app home returns to the public home.
  function closeAccount() {
    setSettings(false);
    if (tab === "NOW" && role === "traveler") goPublicHome();
  }
  function navigate(id: Tab) {
    if (id === "NOW" && role === "traveler") return goPublicHome();
    setTab(id);
    window.scrollTo({ top: 0, behavior: "instant" });
  }
  function startRecommendedRoute() {
    ++recommendationSeq.current;
    setRoutes(null);
    setRouteFeedback("");
    setC(old => ({ ...old, mode: "recommended", requiredPlaceId: undefined, requiredPlaceIds: undefined }));
    void openPlanner();
  }
  function openRouteLibrary() {
    setC(old=>({...old,mode:"selected"}));setRoutes(null);
    setRouteSettingsOpen(false);
    setTab("ROUTES");
    requestAnimationFrame(() => requestAnimationFrame(() => document.getElementById("route-library")?.scrollIntoView({behavior:"smooth",block:"start"})));
  }
  const art = (p: Place, small = false) => (
    <div className={`place-art photo ${small ? "small" : ""}`}>
      <img
        src={placeMedia(p).src}
        alt={placeMedia(p).alt}
        loading="lazy"
        decoding="async"
      />
      {placeMedia(p).generated && (
        <small className="media-badge">{T("aiImage")}</small>
      )}
      <span>{T(p.category)}</span>
    </div>
  );
  const placeCard = (p: Place) => (
    <button className="place-card" key={p.id} onClick={() => openPlace(p)}>
      {art(p)}
      <div className="card-copy">
        <span className="eyebrow">
          {name(catalog!.areas.find((a) => a.id === p.areaId)!)}
        </span>
        <h3>{name(p)}</h3>
        <p>
          <Clock size={14} />
          {p.stay} min <span>·</span> {feeLabel(p,lang)}
        </p>
        {p.sample && <span className="sample-label">{T("sample")}</span>}
        <ArrowUpRight className="corner-arrow" size={20} />
      </div>
    </button>
  );
  const routePlace = (r: Route, id: string) => catalog?.places.find(p=>p.id===id) || r.placeSnapshots?.find(p=>p.id===id);
  const stopHours = (r: Route, s: Route['stops'][number]) => {
    const p = routePlace(r,s.placeId);
    return s.hoursStatus || (p ? visitHoursStatus(p) : 'unknown');
  };
  const routeHoursLabel = (r: Route) => {
    if (r.sample) return T('sample');
    const unknown=r.stops.filter(s=>stopHours(r,s)==='unknown').length;
    return unknown
      ? visitorText(lang,`운영시간 미확인 ${unknown}곳 · 방문 전 확인`,`${unknown} ${unknown===1?'stop has':'stops have'} unverified hours · check before visiting`)
      : visitorText(lang,'공개 운영시간에 맞춘 예상 코스','Planning estimate matched to published hours');
  };
  const routeCard = (r: Route, i: number) => (
    <article className="route-card" key={r.id}>
      <div className="route-top">
        <span className="route-number">0{i + 1}</span>
        <span className="pill">
          <Check size={13} />
          {T("estimated")}
        </span>
      </div>
      <h3>
        {r.stops
          .map((s) => { const p = routePlace(r,s.placeId); return itineraryPlaceTitle(p?.name || {},lang); })
          .join(" → ")}
      </h3>
      <p>{r.conditions.mode==='selected'?visitorText(lang,'선택한 장소만 연결 · 예상 이동시간이 가장 짧은 방문 순서 · 첫 장소까지 이동 제외','Only your chosen stops · shortest estimated travel order · excludes travel to first stop'):T('reason')}</p>
      <div className="route-metrics">
        <span>
          <Clock size={17} />
          <strong>{r.minutes} min</strong>
        </span>
        <div className="route-price-metric">
          <Wallet size={17} />
          <RouteCost route={r} lang={lang}/>
        </div>
        <span>
          {r.stops.length} {T("stops")}
        </span>
      </div>
      <small>
        {clock(r.startAt)}–{clock(r.endAt)} · {T(r.conditions.transport)} ·{" "}
        {routeHoursLabel(r)}
      </small>
      <button className="secondary full" onClick={() => setSelected(r)}>
        {T("view")}
        <ArrowRight size={16} />
      </button>
    </article>
  );
  // Switching role means going to that workspace's address; the server
  // decides what each address may show.
  const changeRole = (r: string) =>
    action(async () => {
      if (status?.operatorPreview) await api("preview-role", { role: r });
      window.location.assign(r === "admin" ? "/admin" : r === "partner" ? "/partner" : lang === "ko" ? "/ko/" : "/en/");
    });  if (loadError)
    return (
      <main className="load-error">
        <h1>
          NOWRO<span>↗</span>
        </h1>
        <p>{T("error")}</p>
        <button
          className="primary"
          onClick={() =>
            action(async () => {
              await refresh();
              setLoadError(false);
            })
          }
        >
          {T("retry")}
        </button>
      </main>
    );
  if (!catalog)
    return (
      <main className="load-error">
        <h1>
          NOWRO<span>↗</span>
        </h1>
        <p>{visitorText(lang, "여행 정보를 불러오고 있어요.", "Loading your travel guide…")}</p>
      </main>
    );
  const plannerView = (
    <section id="planner" className="planner" aria-label={T("plan")}>
      {c.requiredPlaceId && (
        <p className="notice">
          {visitorText(lang, "포함할 장소: ", "Include: ")}
          {itineraryPlaceTitle(catalog.places.find(p=>p.id===c.requiredPlaceId)?.name || {},lang)}
          <button
            className="text-btn"
            onClick={() => update("requiredPlaceId", undefined)}
          >
            {visitorText(lang, "선택 해제", "Clear")}
          </button>
        </p>
      )}
      {!!c.requiredPlaceIds?.length && (
        <p className="notice">
          {visitorText(lang, "선택한 장소: ", "Selected places: ")}
          {c.requiredPlaceIds
            .map(
              (id) => itineraryPlaceTitle(catalog.places.find(p=>p.id===id)?.name || {},lang),
            )
            .join(" · ")}
          <button
            className="text-btn"
            onClick={() => update("requiredPlaceIds", undefined)}
          >
            {visitorText(lang, "선택 해제", "Clear")}
          </button>
        </p>
      )}
      <div className="planner-heading">
        <div>

          <h2>{c.requiredPlaceId || c.requiredPlaceIds?.length ? visitorText(lang, "선택한 장소의 여행 조건", "Preferences for your selected stops") : visitorText(lang, "추천 코스 조건 설정", "Recommended route preferences")}</h2>
        </div>
        <span className="no-login">
          <ShieldCheck size={15} />
          {T("noSignup")}
        </span>
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          generate();
        }}
      >
        <div className="route-date-row"><label>{T('startAt')}<input type="datetime-local" required value={koreaInput(c.startAt)} onInput={e=>{const value=koreaISO(e.currentTarget.value);if(value)update('startAt',value);}} onChange={e=>{const value=koreaISO(e.target.value);if(value)update('startAt',value);}}/></label><p className="muted">{lang==='ko'?'부산 현지 시간(UTC+9)입니다. 행사를 포함했다면 해당 행사 기간에 맞는 날짜를 선택하세요.':'Busan local time (UTC+9). If your route includes an event, choose a date within its scheduled period.'}</p></div>
        <div className="planner-grid">
          <div className="form-block">
            <label htmlFor="area">
              <MapPin size={17} />
              {T("where")}
            </label>
            <select
              id="area"
              value={c.areaId}
              onChange={(e) => areaChange(e.target.value)}
            >
              {catalog.areas.map((a) => (
                <option value={a.id} key={a.id}>
                  {lang === "ko" ? a.name.ko : `${name(a)} / ${a.name.ko}`}
                </option>
              ))}
            </select>
            {area && <small className="muted">{area.aliases[lang]}</small>}
            <small className="muted">{visitorText(lang, "출발점 기준 도보 3km · 대중교통/차량 8km 내 인접 구·군도 함께 추천합니다. 실제 이동시간은 예상치입니다.", "Includes nearby districts within 3 km on foot or 8 km by transit/car from your start. Travel times are estimates.")}</small>
            <button
              type="button"
              className="text-btn"
              disabled={busy}
              onClick={() => gps()}
            >
              <LocateFixed size={14} />
              {T("gps")}
            </button>
          </div>
          <div className="form-block time-block">
            <label>
              <Clock size={17} />
              {T("time")}
            </label>
            <div className="time-options">
              {[
                ["two", 120],
                ["four", 240],
                ["half", 360],
                ["day", 540],
              ].map(([key, n]) => (
                <button
                  type="button"
                  aria-pressed={c.minutes === n}
                  className={c.minutes === n ? "chosen" : ""}
                  key={key}
                  onClick={() => update("minutes", n as number)}
                >
                  {T(key as string)}
                </button>
              ))}
            </div>
            <label className="compact-label">
              {T("minutes")}
              <input
                aria-label={T("minutes")}
                type="number"
                min="30"
                max="720"
                value={c.minutes}
                onChange={(e) => update("minutes", Number(e.target.value))}
              />
            </label>
          </div>
          <div className="form-block">
            <label htmlFor="budget">
              <Wallet size={17} />
              {T("budget")}
            </label>
            <div className="budget-input">
              <span>₩</span>
              <input
                id="budget"
                type="number"
                min="0"
                max="10000000"
                step="1000"
                value={c.budget}
                onChange={(e) => update("budget", Number(e.target.value))}
              />
              <span>KRW</span>
            </div>
          </div>
        </div>
        <div className="planner-bottom">
          <div>
            <label>{T("interests")}</label>
            <div className="interest-chips">
              {Object.entries(icons).map(([id, Icon]) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={c.interests.includes(id)}
                  className={c.interests.includes(id) ? "chosen" : ""}
                  onClick={() => toggleInterest(id)}
                >
                  <Icon size={15} />
                  {T(id)}
                </button>
              ))}
            </div>
          </div>
          <div className="planner-submit">
      {(
        <label className="estimate-consent">
          <input
            id="planning-estimates" type="checkbox"
            checked={!!c.allowPlanningEstimates}
            onChange={(e) => update("allowPlanningEstimates", e.target.checked)}
          />
          {visitorText(lang, "운영시간을 확인하지 못한 장소는 낮 시간(06:00~20:00)에만 계획용 후보로 포함합니다. 방문 가능 여부와 미확인 비용은 직접 확인해주세요.", "Include stops with unverified hours for daytime planning only (06:00–20:00 Busan time). Confirm availability and any unverified fees before visiting.")}
        </label>
      )}
          <button className="primary main-cta" disabled={busy}>
            {busy ? T("loading") : T("go")}
            <ArrowUpRight size={21} />
          </button>
{routeFeedback && <p className="route-feedback" role="alert">{routeFeedback}</p>}
          </div>
        </div>
        <p className="cost-note">{T("costNote")}</p>
        <details className="advanced">
          <summary>
            {T("advanced")}
            <ChevronDown size={15} />
          </summary>
          <div className="advanced-grid">
            <label>
              {T("companion")}
              <select
                value={c.companion}
                onChange={(e) => update("companion", e.target.value)}
              >
                {["solo", "couple", "friends", "family"].map((x) => (
                  <option key={x} value={x}>
                    {T(x)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {T("transport")}
              <select
                value={c.transport}
                onChange={(e) =>
                  update("transport", e.target.value as Conditions["transport"])
                }
              >
                {["walk", "transit", "car"].map((x) => (
                  <option key={x} value={x}>
                    {T(x)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {T("lat")}
              <input
                type="number"
                step="any"
                min="-90"
                max="90"
                value={c.origin.lat}
                onChange={(e) =>
                  update("origin", {
                    ...c.origin,
                    lat: Number(e.target.value),
                  })
                }
              />
            </label>
            <label>
              {T("lng")}
              <input
                type="number"
                step="any"
                min="-180"
                max="180"
                value={c.origin.lng}
                onChange={(e) =>
                  update("origin", {
                    ...c.origin,
                    lng: Number(e.target.value),
                  })
                }
              />
            </label>
            <label>
              {T("diet")}
              <select
                value={c.diet}
                onChange={(e) => update("diet", e.target.value)}
              >
                <option value="">{T("none")}</option>
                <option value="vegetarian">Vegetarian / 채식</option>
                <option value="halal">Halal / 할랄</option>
              </select>
            </label>
            <label className="checkbox">
              <input
                type="checkbox"
                checked={c.children}
                onChange={(e) => update("children", e.target.checked)}
              />
              {T("children")}
            </label>
            <label className="checkbox">
              <input
                type="checkbox"
                checked={c.accessible}
                onChange={(e) => update("accessible", e.target.checked)}
              />
              {T("accessible")}
            </label>
            <label className="checkbox">
              <input
                type="checkbox"
                checked={!!c.returnPoint}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setC((old) => ({
                    ...old,
                    returnPoint: checked ? { ...old.origin } : null,
                    deadline: checked ? old.deadline : null,
                  }));
                }}
              />
              {T("returnTo")}
            </label>
            {c.returnPoint && (
              <>
                <label>
                  {T("lat")}
                  <input
                    type="number"
                    step="any"
                    min="-90"
                    max="90"
                    value={c.returnPoint.lat}
                    onChange={(e) =>
                      update("returnPoint", {
                        ...c.returnPoint!,
                        lat: Number(e.target.value),
                      })
                    }
                  />
                </label>
                <label>
                  {T("lng")}
                  <input
                    type="number"
                    step="any"
                    min="-180"
                    max="180"
                    value={c.returnPoint.lng}
                    onChange={(e) =>
                      update("returnPoint", {
                        ...c.returnPoint!,
                        lng: Number(e.target.value),
                      })
                    }
                  />
                </label>
                <label>
                  {T("deadline")}
                  <input
                    type="datetime-local"
                    value={c.deadline ? koreaInput(c.deadline) : ""}
                    onChange={(e) =>
                      update(
                        "deadline",
                        e.target.value ? koreaISO(e.target.value) : null,
                      )
                    }
                  />
                </label>
              </>
            )}
            <label>
              {T("tripDates")}
              <div className="inline">
                <input
                  aria-label="Trip start"
                  type="date"
                  value={c.tripStart}
                  onChange={(e) => update("tripStart", e.target.value)}
                />
                <input
                  aria-label="Trip end"
                  type="date"
                  min={c.tripStart}
                  value={c.tripEnd}
                  onChange={(e) => update("tripEnd", e.target.value)}
                />
              </div>
            </label>
          </div>
        </details>
      </form>
      {status?.ai && <details className="natural">
        <summary>
          <Sparkles size={15} />
          {T("natural")}
        </summary>
        <p className="muted">{T("aiPrivacy")}</p>
        <textarea
          value={natural}
          maxLength={500}
          onChange={(e) => setNatural(e.target.value)}
          placeholder="Gwangalli, 4 hours, ocean and coffee, under KRW 60,000."
          aria-label={T("natural")}
        />
        <button
          className="secondary"
          disabled={busy || natural.length < 2}
          onClick={() =>
            action(async () => {
              const data = await api("ai/extract", {
                text: natural,
              });
              setExtracted(data.conditions);
              if (!data.conditions) setToast(T("aiOff"));
            })
          }
        >
          {T("extract")}
        </button>
        {extracted && (
          <div className="extracted">
            <p>
              {extracted.areaId || c.areaId} · {extracted.minutes ?? c.minutes}{" "}
              min · {krw(extracted.budget ?? c.budget)} ·{" "}
              {extracted.interests.map((x: string) => T(x)).join(", ")}
            </p>
            <button
              className="secondary"
              onClick={() => {
                setC((old) => ({
                  ...old,
                  areaId: extracted.areaId || old.areaId,
                  origin:
                    catalog.areas.find((a) => a.id === extracted.areaId)
                      ?.point || old.origin,
                  minutes: extracted.minutes ?? old.minutes,
                  budget: extracted.budget ?? old.budget,
                  interests: extracted.interests.length
                    ? extracted.interests
                    : old.interests,
                }));
                setExtracted(null);
              }}
            >
              {T("apply")}
              <Check size={15} />
            </button>
          </div>
        )}
      </details>}
    </section>
  );
  return (
    <div className={tab === "ROUTES" && role === "traveler" ? "route-v4" : undefined}>
      <Analytics consent={consent.analytics && status?.session?.role==='traveler'} tab={tab} lang={lang}/>
      <EmailLinkSignIn lang={lang} onChange={refresh} />

      <header className="topbar">
        <button
          className="brand brand-logo"
          aria-label={`NOWRO Korea · ${T("navNOW")}`}
          onClick={() => {
            navigate("NOW");
            // The brand is a true home escape from the operator dashboard.
            // Keep the authenticated role on the server, but show traveler UI.
            setRole("traveler");
          }}
        >
          <img
            src="/web/assets/nowro-logo-transparent.png"
            alt="NOWRO — Your Korea. Right Now."
            width="746"
            height="182"
          />
        </button>
        {role === "traveler" && (
          <nav className="desktop-nav v4-nav" aria-label="Main navigation">
            {/* Same menu as the v4 home: public sections link there, app features stay in-app. */}
            {[
              { href: "events", ko: "오늘의 행사", en: "What's on" },
              { href: "districts", ko: "동네", en: "Neighborhoods" },

              { id: "ROUTES" as Tab, ko: "코스", en: "Routes" },
              { href: "shops", ko: "로컬 가게", en: "Local shops" },
              { href: "partners", ko: "입점 안내", en: "For shops" },
            ].map(({ id, href, ko, en }) =>
              href ? (
                <a key={ko} href={(lang === "ko" ? "/ko/" : "/en/") + href}>
                  {visitorText(lang, ko, en)}
                </a>
              ) : (
                <button
                  key={ko}
                  className={tab === id ? "active" : ""}
                  onClick={() => navigate(id!)}
                  aria-current={tab === id ? "page" : undefined}
                >
                  {visitorText(lang, ko, en)}
                </button>
              ),
            )}
          </nav>
        )}
        <div className="top-actions">
          <span className="city">
            <MapPin size={15} />
            {name(catalog.cities[0])} · Korea
          </span>
          <label className="language-select">
            <span className="sr-only">{T("language")}</span>
            <select
              value={lang}
              onChange={(e) => setLang(e.target.value as Lang)}
            >
              {languages.map((l, i) => (
                <option value={l} key={l}>
                  {names[i]}
                </option>
              ))}
            </select>
            <ChevronDown size={13} />
          </label>
          <button
            className="icon-btn account-shortcut"
            aria-label={
              status?.session.authenticated ? T("account") : T("signIn")
            }
            onClick={() => {setAccountView('traveler'); setSettings(true);}}
            title={status?.session.authenticated ? T("account") : T("signIn")}
          >
            <UserRound size={20} />
          </button>
          <button
            className="icon-btn"
            aria-label={T("settings")}
            onClick={() => {setAccountView('preferences'); setSettings(true);}}
          >
            <SlidersHorizontal size={20} />
          </button>
        </div>
      </header>
      <main className="page">
        {role !== "traveler" ? (
          <section className="operator-panel">
            <div className="section-heading">
              <div>
                <span className="eyebrow">
                  NOWRO {role === "admin" ? "ADMIN" : "OPERATOR"}
                </span>
                <h1>{T(role)}</h1>
              </div>
              <a className="secondary action-link" href={lang === "ko" ? "/ko/" : "/en/"}>
                <ArrowLeft size={16} />
                {visitorText(lang, "여행자 화면으로", "Back to the site")}
              </a>
            </div>
            <p className="notice">
              {status?.session.authenticated
                ? visitorText(lang, "로그인한 운영 계정입니다. 업체 승인과 상품 게시 심사는 별도로 진행됩니다.", "Signed-in operator account. Business approval and listing publication are reviewed separately.")
                : T("operatorNote")}
            </p>
            <AdminWorkspace enabled={role==='admin'} page={adminPage} onPage={setAdminPage}>
            {role === "admin" && <AdminDashboard page={adminPage} />}
            <div hidden={role==='admin' && adminPage!=='businesses'}>
            {role === "admin" && (
              <AdminBusinesses lang={lang} areas={catalog.areas} />
            )}
            </div>
            <div hidden={role==='admin' && adminPage!=='listings'}>
            <MerchantListings
              lang={lang}
              role={role}
              areas={catalog.areas}
              business={operator?.business}
            />
            </div>
            {role === "partner" && status?.session?.shopLinked && (
              <ShopOffers ko={lang === "ko"} />
            )}
            {role === "admin" && (adminPage === "listings" || adminPage === "rewards") && <AdminShopCoupons ko={lang === "ko"} />}
            <div hidden={role==='admin' && adminPage!=='rewards'}>
            {role === "admin" && <AdminRewards lang={lang} />}
            </div>
            <div hidden={role==='admin' && adminPage!=='tools'}>
            {operator && (role === "admin" || operator.places.length > 0) && (
              <>
                <div className="operator-grid">
                  <section className="panel">
                    <h2>Coupon confirmation</h2>
                    <p className="muted">
                      Only owned-business coupons can be redeemed. No traveler
                      details are shown.
                    </p>
                    <label>
                      Voucher code
                      <input
                        value={voucherCode}
                        onChange={(e) => setVoucherCode(e.target.value.trim())}
                      />
                    </label>
                    <label>
                      Receipt amount · KRW
                      <input
                        type="number"
                        min="0"
                        value={spend}
                        onChange={(e) => setSpend(Number(e.target.value))}
                      />
                    </label>
                    <button
                      className="primary"
                      disabled={busy || !voucherCode}
                      onClick={() =>
                        action(async () => {
                          await api("coupons/redeem", {
                            voucherId: voucherCode,
                            total: spend,
                          });
                          await refresh();
                          setToast(T("success"));
                        })
                      }
                    >
                      Confirm redemption
                      <Check size={16} />
                    </button>
                    {operator.coupons.map((v: any) => (
                      <div className="operator-row" key={v.id}>
                        <span>
                          {v.id}
                          <small>
                            Issued {v.issued}/{v.cap} · Used {v.used}
                          </small>
                        </span>
                        <button
                          className="secondary"
                          disabled={busy}
                          onClick={() =>
                            action(async () => {
                              await api("coupons/pause", {
                                couponId: v.id,
                                paused: !v.paused,
                              });
                              await refresh();
                            })
                          }
                        >
                          {v.paused ? "Resume" : "Pause"}
                        </button>
                      </div>
                    ))}
                  </section>
                  <section className="panel">
                    <h2>On-site stamp code</h2>
                    <p className="muted">
                      {visitorText(lang, "결제 확인 → 현장 QR 발급 → 고객 스캔 → 서버 스탬프 등록. 실제 결제 연동 전에는 로컬 테스트만 가능합니다.", "Payment confirmation → on-site QR → customer scan → server stamp. Local testing only until payments are connected.")}
                    </p>
                    {status?.operatorPreview && (
                      <>
                        <label>
                          {visitorText(lang, "테스트 결제 참조번호", "Test receipt reference")}
                          <input
                            value={paymentRef}
                            maxLength={80}
                            onChange={(e) => {
                              setPaymentRef(e.target.value);
                              setPaymentId("");
                              setQr(null);
                            }}
                          />
                        </label>
                        <label>
                          {visitorText(lang, "결제 금액 (KRW)", "Payment amount (KRW)")}
                          <input
                            type="number"
                            min={1}
                            max={10000000}
                            value={paymentAmount}
                            onChange={(e) => {
                              setPaymentAmount(Number(e.target.value));
                              setPaymentId("");
                              setQr(null);
                            }}
                          />
                        </label>
                        <button
                          className="secondary"
                          disabled={
                            busy || !!paymentId || paymentRef.length < 3
                          }
                          onClick={() =>
                            action(async () => {
                              const p = await api("payments/test", {
                                placeId: operator.places[0].id,
                                reference: paymentRef,
                                amount: paymentAmount,
                              });
                              setPaymentId(p.id);
                            })
                          }
                        >
                          {paymentId
                            ? visitorText(lang, "테스트 결제 확인됨", "Test payment confirmed")
                            : visitorText(lang, "테스트 결제 확인", "Confirm test payment")}
                        </button>
                      </>
                    )}
                    <p className="muted">
                      One visitor per code · expires in 2 minutes · GPS is not
                      proof of a visit.
                    </p>
                    <button
                      className="primary"
                      disabled={busy || !paymentId}
                      onClick={() =>
                        action(async () => {
                          const code = await api("stamps/challenge", {
                            placeId: operator.places[0].id,
                            paymentId,
                          });
                          const image = await QRCode.toDataURL(
                            location.origin +
                              "/?stamp=" +
                              encodeURIComponent(code.token),
                            { width: 230, margin: 2 },
                          );
                          setQr({ ...code, image });
                        })
                      }
                    >
                      Generate signed QR
                      <Plus size={16} />
                    </button>
                    {qr && (
                      <div className="qr-box">
                        <img
                          src={qr.image}
                          alt="Signed on-site verification QR"
                        />
                        <small>
                          Expires {clock(new Date(qr.expires).toISOString())}
                        </small>
                        <textarea
                          aria-label="Alternative on-site code"
                          readOnly
                          value={qr.token}
                        />
                        <button
                          className="secondary"
                          onClick={() =>
                            navigator.clipboard
                              .writeText(qr.token)
                              .then(() => setToast(T("success")))
                              .catch(() => setToast(T("error")))
                          }
                        >
                          <Copy size={15} />
                          Copy alternative code
                        </button>
                      </div>
                    )}
                  </section>
                  <section className="panel">
                    <h2>Place edit request</h2>
                    <p className="muted">
                      Changes remain pending until an administrator approves
                      them.
                    </p>
                    <label>
                      Maximum price · KRW
                      <input
                        type="number"
                        min="0"
                        value={proposalCost}
                        onChange={(e) =>
                          setProposalCost(Number(e.target.value))
                        }
                      />
                    </label>
                    <label>
                      Stay · minutes
                      <input
                        type="number"
                        min="10"
                        max="240"
                        value={proposalStay}
                        onChange={(e) =>
                          setProposalStay(Number(e.target.value))
                        }
                      />
                    </label>
                    <button
                      className="primary"
                      disabled={busy}
                      onClick={() =>
                        action(async () => {
                          await api("operator/proposal", {
                            placeId: operator.places[0].id,
                            patch: {
                              costMax: proposalCost,
                              stay: proposalStay,
                            },
                          });
                          await refresh();
                          setToast(T("success"));
                        })
                      }
                    >
                      Submit for review
                      <ArrowRight size={16} />
                    </button>
                  </section>
                </div>
                <section className="panel">
                  <h2>Review queue</h2>
                  {operator.proposals.length === 0 ? (
                    <p className="muted">No edit requests.</p>
                  ) : (
                    operator.proposals.map((p: any) => (
                      <div className="operator-row" key={p.id}>
                        <span>
                          {p.place_id}
                          <small>
                            {krw(p.data.costMax)} · {p.data.stay} min ·{" "}
                            {p.status}
                          </small>
                        </span>
                        {role === "admin" && p.status === "pending" && (
                          <div className="inline">
                            <button
                              className="secondary"
                              disabled={busy}
                              onClick={() =>
                                action(async () => {
                                  await api("operator/approve", {
                                    id: p.id,
                                    approved: false,
                                  });
                                  await refresh();
                                })
                              }
                            >
                              Reject
                            </button>
                            <button
                              className="primary"
                              disabled={busy}
                              onClick={() =>
                                action(async () => {
                                  await api("operator/approve", {
                                    id: p.id,
                                    approved: true,
                                  });
                                  await refresh();
                                })
                              }
                            >
                              Approve
                            </button>
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </section>
                {role === "admin" && (
                  <section className="panel">
                    <h2>Audit log</h2>
                    {operator.audit.map((a: any, i: number) => (
                      <div className="audit-row" key={i}>
                        <b>{a.event}</b>
                        <time>{a.created}</time>
                        <code>{a.detail}</code>
                      </div>
                    ))}
                  </section>
                )}
              </>
            )}
            </div>
            </AdminWorkspace>
          </section>
        ) : (
          <>
            {
              <div
                className="home-sections"
                style={tab === "NOW" ? undefined : { display: "none" }}
              >
                <section className="hero hero-photo-intro">
                  <div className="hero-copy">
                    <span className="eyebrow">
                      <span className="status-dot" />
                      YOUR KOREA. RIGHT NOW.
                    </span>
                    <h1>
                      {siteContent?.[
                        lang === "ko" ? "hero_title_ko" : "hero_title_en"
                      ] || T("hero")}
                    </h1>
                    <p>
                      {siteContent?.[
                        lang === "ko" ? "hero_intro_ko" : "hero_intro_en"
                      ] || T("intro")}
                    </p>
                    <div className="hero-tags">
                      <span>
                        <Users size={15} />
                        {T("everyone")}
                      </span>
                      <span>
                        <Footprints size={15} />
                        {T("walk")}
                      </span>
                    </div>
                    <div className="hero-foot">
                      <span>01 — BUSAN, KOREA</span>
                      <ArrowUpRight size={28} />
                    </div>
                  </div>
                  <div className="hero-image">
                    <img
                      src="/images/busan-fireworks.webp"
                      alt={festivalCover?.title || "NOWRO"}
                      onError={(e) => { e.currentTarget.style.visibility = "hidden"; }}
                      fetchPriority="high"
                    />
                    <div className="image-label">
                      <span>
                        <MapPin size={14} />
                        {festivalCover?.title ||
                          (visitorText(lang, "부산 축제 이미지 준비 중", "Busan festival cover"))}
                      </span>
                      <small>
                        <a
                          href={
                            festivalCover?.source ||
                            "https://www.visitbusan.net/"
                          }
                          target="_blank"
                          rel="noreferrer"
                        >
                          {visitorText(lang, "사진: 부산광역시 축제 API · 자료 이미지", "Photo: Busan festival API · archive image")}
                        </a>{" "}
                        ·{" "}
                        <a
                          href="https://www.data.go.kr/data/15063500/openapi.do"
                          target="_blank"
                          rel="noreferrer"
                        >
                          {visitorText(lang, "공식 출처", "Official source")}
                        </a>
                      </small>
                    </div>
                    <div className="image-note">
                      GO LOCAL.
                      <br />
                      FEEL MORE.<span>↗</span>
                    </div>
                  </div>
                </section>
                <form className="home-search" role="search" onSubmit={e=>{e.preventDefault();setHomeSearchQuery(homeSearch.trim());document.getElementById('home-discovery')?.scrollIntoView({behavior:'smooth',block:'start'});}}>
                  <label><Search size={20} aria-hidden="true"/><span className="sr-only">{visitorText(lang,'행사·동네 검색','Find an event or neighborhood')}</span><input type="search" value={homeSearch} onChange={e=>{setHomeSearch(e.target.value);if(!e.target.value)setHomeSearchQuery('');}} placeholder={visitorText(lang,'어디를 찾아볼까요? 행사·동네 검색','What would you like to discover?')} /></label>
                  <button className="primary" type="submit">{visitorText(lang,'찾아보기','Explore')}<ArrowRight size={18}/></button>
                </form>
                <p className="home-search-hint">{visitorText(lang,'부산의 행사·동네를 찾아보고 나만의 코스로 연결하세요.','Find Busan events and neighborhoods, then make the time yours.')}</p>
                <div id="home-discovery" />
                <OfficialPlaces
                  lang={lang}
                  onPlan={openPlanner}
                  onPlanMany={planSaved}
                  searchQuery={homeSearchQuery}
                />
                <section className="route-choices">
                  <h2>{visitorText(lang, "여행코스 만들기", "Plan your route")}</h2>
                  <div className="route-choice-grid">
                    <article className="route-choice-recommended">
                      <div className="route-choice-label"><Sparkles size={20} aria-hidden="true" /><span>{visitorText(lang,'나우로가 장소 추천','NOWRO chooses the places')}</span></div>
                      <h3>{visitorText(lang, "내 조건으로 추천받기", "Recommend for my time and budget")}</h3>
                      <p>{visitorText(lang, "어디로 갈지 고민될 때, 내 상황에 맞는 장소부터 추천받아요.", "Not sure where to go? Get places that fit your plans.")}</p>
                      <dl className="route-choice-facts"><dt>{visitorText(lang,'내가 정할 것','You choose')}</dt><dd>{visitorText(lang,'출발 위치 · 남은 시간 · 예산','Starting point · time available · budget')}</dd><dt>{visitorText(lang,'나우로가 할 일','NOWRO does')}</dt><dd>{visitorText(lang,'조건에 맞는 장소 찾기 + 방문 순서 추천','Find suitable places and suggest a visit order')}</dd></dl>
                      <button className="primary" onClick={startRecommendedRoute}>{visitorText(lang, "내 조건 입력하고 추천받기", "Set my preferences")}</button>
                    </article>
                    <article className="route-choice-selected">
                      <div className="route-choice-label"><MapPin size={20} aria-hidden="true" /><span>{visitorText(lang,'내가 장소 선택','You choose the places')}</span></div>
                      <h3>{visitorText(lang, "내가 고른 장소로 동선 만들기", "Plan around my chosen places")}</h3>
                      <p>{visitorText(lang, "가고 싶은 곳이 정해졌다면, 이번에 담은 장소만 연결해요.", "Already know where to go? Connect only the places you picked this visit.")}</p>
                      <dl className="route-choice-facts"><dt>{visitorText(lang,'내가 정할 것','You choose')}</dt><dd>{visitorText(lang,'방문할 장소 최대 4곳 · 이동수단','Up to 4 stops · transport mode')}</dd><dt>{visitorText(lang,'나우로가 할 일','NOWRO does')}</dt><dd>{visitorText(lang,'지금부터 장소 사이 예상 이동시간이 짧은 순서 계산','Compare visit orders for the shortest estimated travel, starting now')}</dd></dl>
                      <small className="route-choice-note">{visitorText(lang,'내 위치·시간·예산 제한 없이 계산 · 첫 장소까지 이동 제외 · 행사 일정 확인','No current-location, time-limit or budget filters · travel to first stop excluded · event dates checked')}</small>
                      <button className="secondary" onClick={openRouteLibrary}>{visitorText(lang, "이번에 담은 장소로 동선 만들기", "Plan with my picked places")}</button>
                    </article>
                  </div>
                </section>
                {siteContent?.news_title && (
                  <section className="section news-board">
                    <h2>{visitorText(lang, "새로운 소식", "News")}</h2>
                    <article className="source-card">
                      {siteContent.news_image?.startsWith("https://") && (
                        <img
                          src={siteContent.news_image}
                          alt=""
                          style={{
                            width: "100%",
                            maxHeight: 320,
                            objectFit: "cover",
                          }}
                        />
                      )}
                      <h3>{siteContent.news_title}</h3>
                      <p style={{ whiteSpace: "pre-line" }}>
                        {siteContent.news_body}
                      </p>
                    </article>
                  </section>
                )}
                <section className="home-neighborhoods">
                  <div className="section-heading"><div><h2>{visitorText(lang,'동네마다 다른 부산','A neighborhood, a new perspective')}</h2><p>{visitorText(lang,'익숙한 여행지에서 한 걸음 더.','Go a little beyond the familiar.')}</p></div><button className="text-btn" onClick={()=>navigate('MAP')}>{visitorText(lang,'지역별 가이드','Local guides')} <ArrowRight size={16}/></button></div>
                  <div className="neighborhood-photo-grid">{[['gwangalli','SUYEONG-GU · 수영구','광안리에서 천천히','Slow down in Gwangalli'],['yeongdo','YEONGDO-GU · 영도구','바다를 따라, 영도','Follow the coastal lanes']].map(([id,area,ko,en])=><button key={id} className="neighborhood-photo" onClick={()=>{setGuideDistrict(id);navigate('MAP');}}><img src={scenery[id].src} alt={scenery[id].alt} loading="lazy"/><span><small>{area}</small><strong>{visitorText(lang,ko,en)}</strong></span></button>)}</div>
                  <p className="neighborhood-credits">Photo: <a href={scenery.gwangalli.source} target="_blank" rel="noreferrer">Masterhatch · CC BY-SA 4.0</a> / <a href={scenery.yeongdo.source} target="_blank" rel="noreferrer">Choi2451 · CC0</a></p>
                </section>
                <AffiliateOffers lang={lang} placement="preparation" page="home"/>
                <Boards lang={lang} />
                <section
                  className="quick-discovery"
                  aria-label={T("quickFind")}
                >
                  <div className="quick-heading">
                    <h1>{T("quickFind")}</h1>
                    <button
                      className="text-btn"
                      onClick={() =>
                        document.getElementById("planner")?.scrollIntoView({
                          block: "start",
                          behavior: "smooth",
                        })
                      }
                    >
                      {T("planTime")}
                      <ArrowRight size={16} />
                    </button>
                  </div>
                  <form
                    className="quick-search"
                    onSubmit={(e) => {
                      e.preventDefault();
                      explore();
                    }}
                  >
                    <Search size={20} aria-hidden="true" />
                    <input
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder={T("search")}
                      aria-label={T("search")}
                      type="search"
                    />
                    <button className="primary" type="submit">
                      {T("findPlaces")}
                    </button>
                  </form>
                  <div className="quick-categories">
                    {["cafe", "food", "experience", "culture", "event"].map(
                      (category) => {
                        const Icon = icons[category]!;
                        return (
                          <button
                            key={category}
                            onClick={() => {
                              setQuery("");
                              explore(category);
                            }}
                          >
                            <Icon size={19} />
                            {T(category)}
                          </button>
                        );
                      },
                    )}
                  </div>
                </section>

                <section
                  hidden
                  className="data-sources"
                  aria-label={
                    visitorText(lang, "공식 데이터 출처", "Official data sources")
                  }
                >
                  <div className="section-heading">
                    <div>
                      <span className="eyebrow">OFFICIAL DATA</span>
                      <h2>
                        {visitorText(lang, "공식 관광 데이터", "Official tourism data")}
                      </h2>
                    </div>
                    <span className="muted">
                      {visitorText(lang, "부산에서 전국으로", "Busan to all of Korea")}
                    </span>
                  </div>
                  <div className="source-grid">
                    {openApiSources.slice(0, 6).map((source) => (
                      <a
                        className="source-card"
                        key={source.id}
                        href={source.website || "https://www.data.go.kr/"}
                        target="_blank"
                        rel="noreferrer"
                      >
                        <strong>{source.name}</strong>
                        <span>
                          {visitorText(lang, "공식 데이터 출처", "Official data source")}
                        </span>
                      </a>
                    ))}
                  </div>
                </section>

                <PublicListings
                  lang={lang}
                  home
                  onSelect={openListing}
                  regions={catalog.areas}
                />

                <section className="section">
                  <div className="section-heading">
                    <div>
                      <span className="eyebrow">A LITTLE CLOSER TO LOCAL</span>
                      <h2>{T("discover")}</h2>
                      <p>{T("nearby")}</p>
                    </div>
                    <button
                      className="text-btn"
                      onClick={() => {
                        setQuery("");
                        explore("all", c.areaId);
                      }}
                    >
                      {T("browse")}
                      <ArrowRight size={16} />
                    </button>
                  </div>
                  <DistrictDirectory
                    areas={catalog.areas}
                    lang={lang}
                    onSelect={(id) => {
                      setQuery("");
                      explore("all", id);
                    }}
                  />
                  <div className="places-grid">
                    {catalog.places
                      .filter((p) => p.areaId === c.areaId && !p.sample)
                      .slice(0, 4)
                      .map(placeCard)}
                  </div>
                  {!catalog.places.some(
                    (p) => p.areaId === c.areaId && !p.sample,
                  ) && <p className="notice">{T("districtPreparing")}</p>}
                </section>
                <section className="passport-strip coming-soon-strip">
                  <div className="strip-icon">
                    <BookOpen size={34} />
                  </div>
                  <div>
                    <span className="eyebrow">COMING SOON</span>
                    <h2>
                      {visitorText(lang, "스탬프·굿즈는 준비 중이에요", "Stamps & goods are coming soon")}
                    </h2>
                    <p className="muted">
                      {visitorText(lang, "지금은 부산의 장소와 로컬 콘텐츠를 먼저 만나보세요.", "For now, discover Busan places and local stories first.")}
                    </p>
                  </div>
                </section>
              </div>
            }
            {tab === "ROUTES" && (
              <section className="section routes-page">
                <div className="section-heading route-v4-heading">
                  <div>
                    <span className="eyebrow">PLAN YOUR BUSAN</span>
                    <h1>
                      {visitorText(lang, "부산, 나만의 코스로", "Your Busan, your route")}
                    </h1>
                    <p className="muted">
                      {c.mode === "selected" ? visitorText(lang,"담아둔 장소 중 함께 방문할 곳을 골라 이동 순서를 확인하세요.","Choose the stops you want to visit and compare their travel order.") : visitorText(lang, "출발 동네와 관심사를 확인하고, 시간과 예산을 정해 코스를 추천받으세요.", "Check your neighborhood and interests, then set your time and budget to find a route.")}
                    </p>
                  </div>
                  <button
                    className="action-link"
                    onClick={openRouteLibrary}
                  >
                    <Bookmark size={16} />
                    {visitorText(lang, "저장한 장소에서 선택", "Choose saved places")}
                  </button>
                </div>
                <div className="route-mode-tabs"><button className="secondary" aria-pressed={c.mode!=='selected'} onClick={startRecommendedRoute}>{visitorText(lang,'내 조건으로 추천받기','Recommendations for me')}</button><button className="secondary" aria-pressed={c.mode==='selected'} onClick={openRouteLibrary}>{visitorText(lang,'내 장소 동선 만들기','My chosen stops')}</button></div>
                <ol className="journey-steps">
                  <li>{c.mode==='selected'?visitorText(lang,"이번 장소 선택","Choose stops for this visit"):visitorText(lang,"내 위치·시간·예산","My location, time and budget")}</li>
                  <li>{c.mode==='selected'?visitorText(lang,"이동수단 선택","Choose transport"):visitorText(lang,"맞춤 장소 추천","Suggested places")}</li>
                  <li>
                    {visitorText(lang, "코스 확인·저장", "Review and save")}
                  </li>
                </ol>
                {c.mode==='selected'&&<section id="route-library"><label>{visitorText(lang,'장소 사이 이동수단','Transport between stops')}<select value={c.transport} onChange={e=>setC(old=>({...old,transport:e.target.value as Conditions['transport']}))}><option value="walk">{T('walk')}</option><option value="transit">{T('transit')}</option><option value="car">{T('car')}</option></select></label><SavedPlaces syncing={catalogSyncing} lang={lang} onPlan={planSaved} places={catalog.places} onRefresh={async items => { await recheckSaved(items); }} /></section>}
                {c.mode!=="selected"&&new URLSearchParams(location.search).get("when")==="later"&&<p className="notice">{visitorText(lang,"다른 날짜의 여행을 계획하고 있어요. 아래 출발 날짜와 시간을 변경해주세요.","Planning another day? Set your departure date and time below.")}</p>}
                {c.mode!=="selected"&&<details className="route-conditions" open={routeSettingsOpen} onToggle={e=>setRouteSettingsOpen(e.currentTarget.open)}><summary>{visitorText(lang,'시간·예산·이동수단 설정','Set time, budget and transport')}</summary>{plannerView}</details>}
                {routes !== null && (
                  <section id="results" className="section">
                    <div className="section-heading">
                      <div>
                        <span className="eyebrow">MADE FOR YOUR NOW</span>
                        <h2>{c.mode==='selected'?visitorText(lang,'내 장소 이동 순서','Your stops in travel order'):T('routes')}</h2>
                      </div>
                      <span className="muted">{T("estimated")}</span>
                    </div>
                    {routes.length ? (
                      <div className="route-grid">{routes.map(routeCard)}</div>
                    ) : (
                      <div className="empty">
                        <Compass size={30} />
                        <p>
                          {recommendationMessage(emptyReason, lang)}
                        </p>
                      </div>
                    )}
                  </section>
                )}
                <RouteBenefits lang={lang} hasRoutes={!!routes?.length} />
                <PartnerStops lang={lang} areaIds={[...new Set((routes || []).flatMap((r: any) => r.stops.map((st: any) => catalog?.places.find((p) => p.id === st.placeId)?.areaId)).filter(Boolean))] as string[]} />
                <p className="muted">
                  {visitorText(lang, "코스는 이동과 방문을 위한 계획안입니다. 실제 운영시간·요금과 예약 필요 여부는 공식 안내에서 확인해주세요.", "Routes are travel plans. Confirm opening hours, prices and reservations with the official venue.")}
                </p>
              </section>
            )}
            {tab === "ABOUT" && <Boards lang={lang} page onApply={() => {setAccountView('partner'); setSettings(true);}} />}
            {
              <section
                className="section official-explore"
                style={tab === "MAP" ? undefined : { display: "none" }}
              >
                <h1 className="subpage-banner district-banner">{visitorText(lang, "지역별 가이드", "Local guides")}</h1>
                <DistrictDirectory
                  areas={catalog.areas}
                  lang={lang}
                  selected={guideDistrict}
                  onSelect={(id) =>
                    setGuideDistrict(id === guideDistrict ? "" : id)
                  }
                />
                <OfficialPlaces
                  lang={lang}
                  onPlan={openPlanner}
                  onPlanMany={planSaved}
                  districtNames={
                    guideDistrict
                      ? [
                          catalog.areas.find((a) => a.id === guideDistrict)
                            ?.name.ko || "",
                          catalog.areas.find((a) => a.id === guideDistrict)
                            ?.name.en || "",
                        ]
                      : []
                  }
                  onClearDistrict={() => setGuideDistrict("")}
                  regional
                />
              </section>
            }
            {tab === "ROUTES" && (
              <section className="section" id="saved-routes"><details className="saved-routes-disclosure"><summary>{visitorText(lang,'보관한 코스','Previously saved routes')} · {wallet.trips.length}</summary>
                <div className="section-heading">
                  <div>
                    <span className="eyebrow">YOUR PLANS, IN ONE PLACE</span>
                    <h2>{visitorText(lang, "저장한 코스", "Saved routes")}</h2>
                  </div>
                  <Bookmark size={30} />
                </div>
                <p className="notice">
                  {T(
                    status?.session.authenticated
                      ? "savedAccount"
                      : "savedGuest",
                  )}
                </p>
                {!!wallet.trips.length&&<div className="inline">
                  <button className="secondary" disabled={busy||!selectedTrips.length} onClick={()=>deleteSavedTrips(selectedTrips)}>{visitorText(lang,'선택 코스 삭제','Delete selected routes')} ({selectedTrips.filter(id=>wallet.trips.some((t:any)=>t.id===id)).length})</button>
                  <button className="text-btn danger" disabled={busy} onClick={()=>deleteSavedTrips(wallet.trips.map((t:any)=>t.id))}>{visitorText(lang,'코스 전체 삭제','Delete all routes')}</button>
                </div>}
                {wallet.trips.length ? (
                  <div className="route-grid">
                    {wallet.trips.map((v: any, i: number) => (
                      <div key={v.id}>
                        <label className="checkbox"><input type="checkbox" checked={selectedTrips.includes(v.id)} disabled={busy} onChange={e=>setSelectedTrips(old=>e.target.checked?[...old,v.id]:old.filter(id=>id!==v.id))}/>{visitorText(lang,`코스 ${i+1} 선택`,`Select route ${i+1}`)}</label>
                        {routeCard(v.data, i)}
                        <button
                          className="text-btn danger"
                          disabled={busy}
                          onClick={() =>
                            action(async () => {
                              await api("trips/delete", { id: v.id });
                              await refresh();
                            })
                          }
                        >
                          <Trash2 size={15} />
                          {T("remove")}
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="empty">
                    <RouteIcon size={32} />
                    <p>{T("noSaved")}</p>
                    <button className="primary" onClick={() => openPlanner()}>
                      {T("go")}
                      <ArrowRight size={18} />
                    </button>
                  </div>
                )}
              </details></section>
            )}
            {tab === "PASS" && (
              <section className="section">
                <span className="eyebrow">NOWRO PASS</span>
                <h1>{visitorText(lang, "혜택·샵", "Offers & shop")}</h1>
                <div className="panel coming-soon-panel">
                  <span className="eyebrow">COMING SOON</span>
                  <h2>
                    {visitorText(lang, "할인권과 굿즈 쇼핑몰을 준비하고 있어요", "Discounts and NOWRO goods are coming soon")}
                  </h2>
                  <p>
                    {visitorText(lang, "초기에는 검증된 부산 여행 정보와 상점 콘텐츠를 무료로 제공합니다.", "We are starting with free, carefully checked Busan travel and local business information.")}
                  </p>
                </div>
                {/* Coupon and shop flows stay below in the source for the next release. */}
                <div hidden>
                  <Shop lang={lang} />
                </div>
                <div hidden>
                  <Shop lang={lang} />
                  <div className="coupon-grid">
                    {catalog.coupons.map((v) => {
                      const held = wallet.vouchers.find(
                        (x: any) => x.coupon_id === v.id,
                      );
                      const p = catalog.places.find((p) => p.id === v.placeId)!;
                      return (
                        <article className="coupon" key={v.id}>
                          <div className="coupon-head">
                            <Ticket size={29} />
                            <span>
                              NOWRO PASS <small>{T("sample")}</small>
                            </span>
                          </div>
                          <h2>{v.benefit[lang]}</h2>
                          <p>
                            {name(p)} / {p.name.ko}
                          </p>
                          <div className="coupon-line" />
                          <dl>
                            <div>
                              <dt>{T("minimum")}</dt>
                              <dd>{krw(v.minimum)}</dd>
                            </div>
                            <div>
                              <dt>{T("valid")}</dt>
                              <dd>
                                {v.from} – {v.until}
                              </dd>
                            </div>
                          </dl>
                          <p className="muted">{v.excluded[lang]}</p>
                          {held ? (
                            <div className="voucher-code">
                              <span className="pill">{T(held.status)}</span>
                              {held.status === "held" && (
                                <>
                                  <small>{T("show")}</small>
                                  <code>{held.id}</code>
                                </>
                              )}
                            </div>
                          ) : (
                            <button
                              className="primary full"
                              disabled={busy || v.paused}
                              onClick={() =>
                                action(async () => {
                                  await api("coupons/issue", {
                                    couponId: v.id,
                                  });
                                  await refresh();
                                })
                              }
                            >
                              {v.paused ? T("paused") : T("claim")}
                              <Plus size={18} />
                            </button>
                          )}
                        </article>
                      );
                    })}
                  </div>
                </div>
              </section>
            )}
            {tab === "PASSPORT" && (
              <section className="section">
                <span className="eyebrow">NOWRO PASSPORT</span>
                <h1>{visitorText(lang, "스탬프·보상", "Stamps & rewards")}</h1>
                <div className="panel coming-soon-panel">
                  <span className="eyebrow">COMING SOON</span>
                  <h2>
                    {visitorText(lang, "스탬프 투어와 완주 보상을 준비하고 있어요", "Stamp tours and completion rewards are coming soon")}
                  </h2>
                  <p>
                    {visitorText(lang, "현재는 정보 제공과 장소 탐색에 집중하고 있습니다. 실제 운영이 시작되면 이곳에서 안내해드릴게요.", "We are focusing on discovery first. This page will be updated when the real program launches.")}
                  </p>
                </div>
                <div hidden>
                  <p className="section-intro">{T("stampIntro")}</p>
                  <div className="passport-layout">
                    <div className="passport-book">
                      <div className="book-title">
                        NOWRO <BookOpen size={26} />
                        <span>LOCAL PASSPORT</span>
                      </div>
                      <div className="stamp-grid">
                        {catalog.areas
                          .filter((a) => starterStampAreaIds.includes(a.id))
                          .map((a) => {
                            const count = wallet.stamps.filter(
                              (s: any) =>
                                catalog.places.find((p) => p.id === s.place_id)
                                  ?.areaId === a.id,
                            ).length;
                            return (
                              <div
                                key={a.id}
                                className={`stamp ${count ? "collected" : ""}`}
                              >
                                <Waves size={27} />
                                <strong>{name(a)}</strong>
                                <span>{count ? `${count} ✓` : "○"}</span>
                              </div>
                            );
                          })}
                      </div>
                      <p>YOUR KOREA. RIGHT NOW.</p>
                    </div>
                    <section className="panel">
                      <h2>{T("verify")}</h2>
                      <label>
                        {T("code")}
                        <textarea
                          value={token}
                          maxLength={2000}
                          onChange={(e) => setToken(e.target.value.trim())}
                        />
                      </label>
                      <button
                        className="primary full"
                        disabled={busy || !token}
                        onClick={() =>
                          action(async () => {
                            await api("stamps/claim", { token });
                            setToken("");
                            history.replaceState({}, "", location.pathname);
                            await refresh();
                            setToast(T("success"));
                          })
                        }
                      >
                        {T("verify")}
                        <ShieldCheck size={18} />
                      </button>
                      <p className="muted">{T("sample")}</p>
                      {wallet.stamps.map((s: any) => (
                        <div className="operator-row" key={s.id}>
                          <span>
                            {name(
                              catalog.places.find((p) => p.id === s.place_id)!,
                            )}
                            <small>{s.created.slice(0, 10)}</small>
                          </span>
                          <Check size={18} />
                        </div>
                      ))}
                    </section>
                  </div>
                  <CompletionRewards
                    key={status?.session.email || "guest"}
                    lang={lang}
                    authenticated={!!status?.session.authenticated}
                    version={wallet.stamps.length}
                  />
                </div>
              </section>
            )}
          </>
        )}
        <footer className="footer">
          <p className="footer-notice">{T("banner")}</p>
          <span className="brand small brand-logo">
            <img
              src="/brand/logo.webp"
              alt="NOWRO — Your Korea. Right Now."
              width="746"
              height="182"
              loading="lazy"
            />
          </span>
          <span>
            Your Korea. Right Now.<small>지금, 진짜 한국으로.</small>
          </span>
          <button className="text-btn" onClick={() => {setAccountView('preferences'); setSettings(true);}}>
            {T("privacy")}
            <ArrowUpRight size={14} />
          </button>
          {role === "traveler" && (
            <button
              className="text-btn"
              onClick={() => {
                if (status?.operatorPreview) changeRole("partner");
                else {
                  setAccountView('partner');
                  setSettings(true);
                }
              }}
            >
              {visitorText(lang, "상점·전문가 모드", "Shop & creator mode")}
              <ArrowUpRight size={14} />
            </button>
          )}
        </footer>
      </main>
      {role === "traveler" && (
        <nav className="bottom-nav" aria-label="Main navigation">
          {tabs.map(({ id, icon: Icon }) => (
            <button
              key={id}
              className={tab === id ? "active" : ""}
              onClick={() => navigate(id)}
              aria-current={tab === id ? "page" : undefined}
            >
              <Icon size={21} />
              <span>{T(`nav${id}`)}</span>
            </button>
          ))}
        </nav>
      )}
      {listing && (
        <Modal
          title={lang === "ko" ? listing.data.titleKo : listing.data.titleEn}
          close={closeListing}
          historyQuery={{ key: "listing", value: listing.id }}
        >
          <ListingDetail
            data={listing.data}
            lang={lang}
            related={allListings
              .filter(
                (item) =>
                  item.id !== listing.id &&
                  item.data.areaId === listing.data.areaId &&
                  item.status === "published",
              )
              .slice(0, 8)}
            onSelectRelated={setListing}
          />
          <button
            className="text-btn"
            onClick={() =>
              navigator.clipboard
                .writeText(location.href)
                .then(() => setToast(T("success")))
                .catch(() => setToast(T("error")))
            }
          >
            <Copy size={16} />
            {visitorText(lang, "상세페이지 링크 복사", "Copy detail link")}
          </button>
        </Modal>
      )}
      {selected && (
        <Modal title={T("view")} close={() => setSelected(null)}>
          <p className="notice">
            {routeHoursLabel(selected)}{" "}
            · {T("estimated")}
          </p>
          <div className="detail-metrics">
            <b>{selected.minutes} min</b>
            <RouteCost route={selected} lang={lang} detail/>
            <span>
              {clock(selected.startAt)} → {clock(selected.endAt)}
            </span>
          </div>
          <p className="muted">{T("costNote")}</p>
          <p className="muted">{visitorText(lang, '금액은 계획용 추정치이며 실제 총액의 상한을 보장하지 않습니다.', 'Costs are planning estimates, not a guaranteed maximum total.')}</p>
          <div className="timeline">
            {selected.stops.map((s, i) => {
              const current = catalog.places.find((p) => p.id === s.placeId);
              const p = current || selected.placeSnapshots?.find(p => p.id === s.placeId);
              if (!p) return <p key={s.placeId} className="muted">{lang === 'ko' ? '장소 정보 재확인이 필요합니다. 코스를 다시 만들어주세요.' : 'This place needs rechecking. Please rebuild your route.'}</p>;
              return (
                <div className="timeline-stop" key={s.placeId}>
                  <span className="stop-number">{i + 1}</span>
                  <div className="timeline-body">
                    {!current && <p role="status">{visitorText(lang, '저장 당시 정보입니다. 방문 전에 공식 정보를 다시 확인해주세요.', 'Saved information. Check current official details before visiting.')}</p>}
                    <small>
                      {T("travel")} {s.travel} min · {clock(s.arrival)}–
                      {clock(s.departure)}
                    </small>
                    <button className="title-link" onClick={() => openPlace(p)}>
                      {itineraryPlaceTitle(p.name,lang)}
                      <ArrowUpRight size={15} />
                    </button>
                    <p>
                      {T("stay")} {s.stay} min + {s.wait} min ·{" "}
                      {selected.unknownPriceCount===undefined?visitorText(lang,'이전 계산 요금','Previous estimate'):feeLabel({...s,sample:s.sample??p.sample},lang)}
                    </p>
                    {stopHours(selected,s)==='unknown'&&<p className="muted">{visitorText(lang,'운영시간 미확인 · 방문 가능 여부 확인 필요','Hours unverified · confirm before visiting')}</p>}
                    {s.priceText&&!placePricing(s).unknown&&<p className="muted">{visitorText(lang,'공식 요금 안내','Official fee information')}: {s.priceText}</p>}
                    <AffiliateOffers lang={lang} placeIds={[p.id]} page="route"/>
                    <div className="stop-actions">
                      <select
                        aria-label={T("replace")}
                        disabled={busy}
                        value={p.id}
                        onChange={(e) => {
                          const ids = selected.stops.map((s) => s.placeId);
                          ids[i] = e.target.value;
                          changeRoute(ids);
                        }}
                      >
                        {catalog.places
                          .filter(
                            (x) =>
                              x.published && distance(selected.conditions.origin, x.point) < (selected.conditions.transport === "walk" ? 3 : 8) &&
                              (!selected.stops.some(
                                (s) => s.placeId === x.id,
                              ) ||
                                x.id === p.id),
                          )
                          .map((x) => (
                            <option value={x.id} key={x.id}>
                              {itineraryPlaceTitle(x.name,lang)}
                            </option>
                          ))}
                      </select>
                      <button
                        aria-label={T("remove")}
                        className="icon-btn"
                        disabled={busy || selected.stops.length === 1}
                        onClick={() =>
                          changeRoute(
                            selected.stops
                              .filter((x) => x.placeId !== p.id)
                              .map((x) => x.placeId),
                          )
                        }
                      >
                        <Trash2 size={16} />
                      </button>
                      <button
                        aria-label={T("move")}
                        className="icon-btn"
                        disabled={busy || i === 0}
                        onClick={() => {
                          const ids = selected.stops.map((s) => s.placeId);
                          [ids[i - 1], ids[i]] = [ids[i], ids[i - 1]];
                          changeRoute(ids);
                        }}
                      >
                        <ArrowUp size={16} />
                      </button>
                      <a
                        className="icon-btn"
                        aria-label={T("directions")}
                        // Google directions do not cover walking/transit in Korea; Kakao Map does.
                        href={`https://map.kakao.com/link/to/${encodeURIComponent(p.name?.ko || p.name?.en || "")},${p.point.lat},${p.point.lng}`}
                        target="_blank"
                        rel="noreferrer"
                      >
                        <Navigation size={16} />
                      </a>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
          <p className="notice">
            {T("back")} {selected.returnMinutes} min · {T("buffer")}{" "}
            {selected.buffer} min
          </p>
          <AffiliateOffers lang={lang} placeIds={selected.stops.map(stop=>stop.placeId)} placement="stay" page="route"/>
          <RouteShare route={selected} places={catalog.places} lang={lang}/>
          <div className="modal-actions">
            <button
              className="secondary"
              disabled={busy}
              onClick={() => {
                const next = shortenTrip(selected.conditions);
                setC(next);
                setSelected(null);
                generate(next);
              }}
            >
              <RefreshCw size={16} />
              {T("shorten")}
            </button>
            <button
              className="primary"
              disabled={busy}
              onClick={() =>
                action(async () => {
                  await api("trips", {
                    placeIds: selected.stops.map((s) => s.placeId),
                    conditions: selected.conditions,
                  });
                  track('save_route');
                  await refresh();
                  setToast(T("saved"));
                })
              }
            >
              {T("save")}
              <Bookmark size={17} />
            </button>
          </div>
        </Modal>
      )}
      {place && (
        <Modal title={itineraryPlaceTitle(place.name,lang)} close={() => setPlace(null)}>
          {art(place)}
          <p className="media-caption">
            {placeMedia(place).generated ? (
              T("representativeImage")
            ) : (
              <>
                {placeMedia(place).alt} ·{" "}
                <a
                  href={placeMedia(place).source}
                  target="_blank"
                  rel="noreferrer"
                >
                  {placeMedia(place).credit}
                </a>{" "}
                ·{" "}
                <a
                  href={placeMedia(place).licenseUrl}
                  target="_blank"
                  rel="noreferrer"
                >
                  {placeMedia(place).license}
                </a>
                <br />
                {T("photoChanges")}
              </>
            )}
          </p>
          {place.sample && <span className="sample-label">{T("sample")}</span>}
          <PlaceMaps item={place} lang={lang} />
          <LocalizedDescription text={place.description[lang]} lang={lang}/>
          <AffiliateOffers lang={lang} placeIds={[place.id]}/>
          <dl className="place-details">
            <div>
              <dt>{T("address")}</dt>
              <dd>
                {place.address}
                <button
                  className="text-btn"
                  onClick={() =>
                    navigator.clipboard
                      .writeText(place.address)
                      .then(() => setToast(T("success")))
                      .catch(() => setToast(T("error")))
                  }
                >
                  <Copy size={13} />
                  {T("copy")}
                </button>
              </dd>
            </div>
            <div>
              <dt>{T("budget")}</dt>
              <dd>
                {feeLabel(place,lang)}
              </dd>
            </div>
            <div>
              <dt>{T("stay")}</dt>
              <dd>{place.stay} min</dd>
            </div>
            <div>
              <dt>{T("hours")}</dt>
              <dd>
                {itineraryHoursText(place,lang)}
              </dd>
            </div>
            <div>
              <dt>
                {T("accessible")} / {T("diet")}
              </dt>
              <dd>{T("unknown")}</dd>
            </div>
            <div>
              <dt>{T("source")}</dt>
              <dd>
                {place.source}
                <br />
                {place.checkedAt || T("unknown")}
              </dd>
            </div>
          </dl>
          {place.reservation && <p className="notice">{T("reservation")}</p>}
          <div className="modal-actions">
            <button className="secondary" onClick={() => setReport(!report)}>
              {T("report")}
            </button>
            <a
              className="primary"
              href={`https://map.kakao.com/link/to/${encodeURIComponent(place.name?.ko || place.name?.en || "")},${place.point.lat},${place.point.lng}`}
              target="_blank"
              rel="noreferrer"
            >
              {T("directions")}
              <Navigation size={17} />
            </a>
          </div>
          {report && (
            <div className="report">
              <textarea
                aria-label={T("report")}
                value={reportText}
                maxLength={500}
                onChange={(e) => setReportText(e.target.value)}
              />
              <button
                className="secondary"
                disabled={busy || reportText.length < 3}
                onClick={() =>
                  action(async () => {
                    await api("report", {
                      placeId: place.id,
                      reason: reportText,
                    });
                    setReportText("");
                    setReport(false);
                    setToast(T("success"));
                  })
                }
              >
                {T("report")}
              </button>
            </div>
          )}
        </Modal>
      )}
      {locationAsk && (
        <Modal title={visitorText(lang, "내 위치 사용", "Use my location")} close={() => setLocationAsk(false)}>
          <p>{visitorText(lang, "지금 있는 곳 근처의 코스를 추천하려고 위치를 한 번 사용합니다. 동의하면 출발 위치를 코스 계산과 저장에 쓰고, 설정에서 언제든 철회할 수 있어요.", "We use your location once to suggest a route near you. If you agree, your start point is used to calculate and save routes; you can withdraw any time in settings.")}</p>
          <div className="modal-actions">
            <button className="primary" disabled={!consentReady || consentUpdateInFlight.current} onClick={async () => {
              if (!await saveConsent("location", true)) return;
              setLocationAsk(false);
              gps(true);
            }}>{visitorText(lang, "동의하고 내 위치 사용", "Agree and use my location")}</button>
            <button className="secondary" onClick={() => { setConsentFeedback(""); setLocationAsk(false); }}>{visitorText(lang, "동네 직접 고르기", "Pick a neighborhood instead")}</button>
          </div>
          <p role="status">{consentFeedback}</p>
        </Modal>
      )}
      {settings && (
        <Modal className="account-dialog signin-v2" title={visitorText(lang, '나우로 계정 · 설정', 'NOWRO account & settings')} close={closeAccount}>
          <div className="signin-split">
          <aside className="signin-art" aria-hidden="true">
            <img src={accountView==='partner' ? "/web/v4/images/cafe.webp" : "/web/v4/images/hero.webp"} alt="" />
            <div className="signin-art-copy">
              <small>{accountView==='partner' ? visitorText(lang, '나우로 파트너', 'NOWRO partners') : visitorText(lang, '부산 · 대한민국', 'Busan · Korea')}</small>
              <strong>{accountView==='partner' ? visitorText(lang, '코스 사이에 우리 가게를.', 'Put your shop between the stops.') : visitorText(lang, '한 동네씩, 한국을 만나요.', 'Korea, one local stop at a time.')}</strong>
              <span>{accountView==='partner' ? visitorText(lang, '메뉴와 쿠폰은 사장님이 직접 정합니다.', 'You set your own menu and coupons.') : visitorText(lang, '부산에서 시작해 마음 가는 곳으로.', 'Start in Busan, then follow your curiosity.')}</span>
            </div>
          </aside>
          <div className="signin-body">
          <div className="account-sections" role="group" aria-label={visitorText(lang,'이용 목적','Choose a section')}>
            {(['traveler','partner','preferences'] as const).map(view=><button key={view} type="button" aria-pressed={accountView===view} onClick={()=>setAccountView(view)}>{view==='traveler'?visitorText(lang,'여행객','Traveler'):view==='partner'?visitorText(lang,'업체·전문가','Partner'):visitorText(lang,'이용 설정','Settings')}</button>)}
          </div>
          <div hidden={accountView==='preferences'}>
          {accountView==='partner' && <div className="partner-intro"><h3>{visitorText(lang,'내 공간과 경험을 여행객에게 소개하세요','Introduce your business to travelers')}</h3><p>{visitorText(lang,'로그인 → 업체 신청 → 관리자 승인 후 파트너 기능을 이용할 수 있습니다.','Sign in, submit your application, and access partner tools after approval.')}</p></div>}
          <Account lang={lang} status={status} onChange={refresh} partner={accountView==='partner'} />
          {status?.session.authenticated && (status.session.role === "admin" || (status.session.role === "partner" && status.session.shopLinked)) && (
            <p className="workspace-links">
              {status.session.role === "admin" && <a className="secondary action-link" href="/admin">{visitorText(lang, "관리자 페이지", "Admin")}</a>}
              {status.session.role === "partner" && <a className="secondary action-link" href="/partner">{visitorText(lang, "내 가게 관리", "Manage my shop")}</a>}
            </p>
          )}
          {accountView==='traveler' && !status?.session.authenticated && <button className="account-guest primary" onClick={closeAccount}>{visitorText(lang,'로그인 없이 둘러보기','Explore as a guest')}</button>}
          </div>
          <div hidden={accountView!=='partner'}>
          {status?.session.role !== "admin" && (
            <BusinessApplicationPanel
              key={status?.session.email || "guest"}
              lang={lang}
              status={status}
              areas={catalog.areas}
              onOpenStudio={async () => {
                const current = await refresh();
                if (current.session.role !== "partner")
                  throw new Error("BUSINESS_NOT_APPROVED");
                window.location.assign("/partner");
              }}
            />
          )}
          </div>
          <div hidden={accountView!=='preferences'} className="account-preferences">
          <label>
            {T("language")}
            <select
              value={lang}
              onChange={(e) => setLang(e.target.value as Lang)}
            >
              {languages.map((l, i) => (
                <option key={l} value={l}>
                  {names[i]}
                </option>
              ))}
            </select>
          </label>
          <h3>{T("privacy")}</h3>
          <p className="muted">{T("privacyText")}</p>
          <label className="checkbox">
            <input
              type="checkbox"
              checked={consent.location}
              disabled={!consentReady || consentUpdateInFlight.current}
              onChange={async (e) => {
                const granted = e.target.checked;
                if (await saveConsent("location", granted) && !granted)
                  setC((old) => ({
                    ...old,
                    origin: area?.point ?? old.origin,
                    returnPoint: null,
                    deadline: null,
                  }));
              }}
            />
            {T("locationConsent")}
          </label>
          <label className="checkbox">
            <input
              type="checkbox"
              checked={consent.analytics}
              disabled={!consentReady || consentUpdateInFlight.current}
              onChange={(e) => { void saveConsent("analytics", e.target.checked); }}
            />
            {T("analytics")}
          </label>
          <p role="status">{consentFeedback}</p>
          {status?.operatorPreview && (
            <>
              <h3>{T("operators")}</h3>
              <p className="muted">{T("operatorNote")}</p>
              <div className="inline">
                {["traveler", "partner", "admin"].map((r) => (
                  <button
                    className="secondary"
                    disabled={busy}
                    key={r}
                    onClick={() => changeRole(r)}
                  >
                    {T(r)}
                  </button>
                ))}
              </div>
            </>
          )}
          </div>
          </div>
          </div>
        </Modal>
      )}
      {toast && (
        <div className="toast" role="status">
          <span>{toast}</span>
          <button
            className="icon-btn"
            aria-label={T("close")}
            onClick={() => setToast("")}
          >
            <X size={17} />
          </button>
        </div>
      )}
    </div>
  );
}
