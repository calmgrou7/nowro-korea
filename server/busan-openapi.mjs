import { loadExhibitionsWithFallback } from './exhibition-origin.mjs';
import {combinedFestivals} from './festival-feed.mjs';
const SOURCES = {
  foodie: { name: "Busan Foodie Tour", endpoint: "https://apis.data.go.kr/6260000/FoodieService", key: "BUSAN_FOODIE_API_KEY" },
  exhibitions: { name: "Busan Culture Exhibitions", endpoint: "https://apis.data.go.kr/6260000/BusanCultureExhibitService", key: "BUSAN_EXHIBIT_API_KEY" },
  ocean: { name: "Busan Marine Experiences", endpoint: "https://apis.data.go.kr/6260000/MarintimeService", key: "BUSAN_MARITIME_API_KEY" },
  theatre: { name: "Busan Culture Theatre", endpoint: "https://apis.data.go.kr/6260000/BusanCulturePlayDetailService", key: "BUSAN_THEATRE_API_KEY" },
  festivals: { name: "Busan Festivals", endpoint: "https://apis.data.go.kr/6260000/FestivalService", key: "BUSAN_FESTIVAL_API_KEY" },
  kor: { name: "Korea Tourism (Korean)", endpoint: "https://apis.data.go.kr/B551011/KorService2", key: "KTO_KOREAN_API_KEY" },
  eng: { name: "Korea Tourism (English)", endpoint: "https://apis.data.go.kr/B551011/EngService2", key: "KTO_ENGLISH_API_KEY" },
};

export function openApiSources() {
  return Object.entries(SOURCES).map(([id, source]) => ({ id, name: source.name, endpoint: source.endpoint, website: ({foodie:'https://www.data.go.kr/data/15063507/openapi.do',exhibitions:'https://www.data.go.kr/data/15063737/openapi.do',ocean:'https://www.data.go.kr/data/15063564/openapi.do',festivals:'https://www.data.go.kr/data/15063500/openapi.do',theatre:'https://busandabom.net/',kor:'https://korean.visitkorea.or.kr/',eng:'https://english.visitkorea.or.kr/'}[id]), configured: Boolean(process.env[source.key]) }));
}

export const MAX_TOURISM_PAGES = 10;
const cache = new Map();
const pending = new Map();
export async function festivalHero() {
 return {image:'/images/busan-fireworks.webp',title:'Busan Fireworks Festival',source:'https://www.data.go.kr/data/15063500/openapi.do',archival:true,checkedAt:'2026-11-08T00:00:00.000Z'};
}
export async function fetchOpenApi(type, params = {}) {
  if (type === 'theatre') {
    if (!/^\d{1,20}$/.test(params.res_no || '')) return { items: [], status: 'performance_id_required', configured: Boolean(process.env.BUSAN_THEATRE_API_KEY) };
    return loadOpenApi(type, { res_no: params.res_no }).catch(() => ({ items: [], status: 'temporarily_unavailable' }));
  }
  const cached = cache.get(type);
  if (cached && Date.now() - cached.at < (cached.value.status === 'ok' ? 3600000 : 60000)) return cached.value;
  if (pending.has(type)) return pending.get(type);
  const request = loadOpenApi(type).then(value => {
    if (value.status === 'ok') cache.set(type, { at: Date.now(), value });
    return value;
  }).catch(error => {
    const reason = error.reason || (error.name === 'TimeoutError' ? 'upstream_timeout' : error.message === 'OPEN_API_REQUEST_REJECTED' ? 'upstream_rejected' : 'upstream_unavailable');
    if (cached?.value.status === 'ok') return { ...cached.value, stale: true };
    const value = { items: [], status: 'temporarily_unavailable', reason, ...(error.providerCode?{providerCode:error.providerCode}:{}),...(error.httpStatus?{upstreamHttpStatus:error.httpStatus}:{}), configured: Boolean(process.env[SOURCES[type]?.key]) };
    cache.set(type, { at: Date.now(), value });
    return value;
  }).finally(() => pending.delete(type));
  pending.set(type, request);
  return request;
}
async function loadOpenApi(type, params = {}) {
  if(type==='festivals')return combinedFestivals(()=>loadOpenApi('busan-festivals'),process.env.KTO_KOREAN_API_KEY);
  if(type==='busan-festivals')type='festivals';
  const source = SOURCES[type];
  if (!source) throw new Error("UNKNOWN_OPEN_API");
  const serviceKey = process.env[source.key];
  if (!serviceKey) return { source: { id: type, name: source.name, endpoint: source.endpoint, configured: false }, items: [], configured: false };
  if(type==='exhibitions')return loadExhibitionsWithFallback(serviceKey);
  const operations = { theatre: 'getBusanCulturePlayDetail', foodie: 'getFoodieKr', ocean: 'getMaritimeKr', festivals: 'getFestivalKr', exhibitions: 'getBusanCultureExhibit', kor: 'areaBasedList2', eng: 'areaBasedList2' };
  if (!operations[type]) return { source: { id: type, name: source.name }, items: [], configured: true, status: 'verification_pending' };
  const tourism = type === 'kor' || type === 'eng';
  const query = new URLSearchParams({ [tourism ? 'serviceKey' : 'ServiceKey']: serviceKey, numOfRows: tourism || type === 'festivals' ? "100" : "30", pageNo: "1", ...(tourism ? { MobileOS: 'ETC', MobileApp: 'NOWRO', _type: 'json', areaCode: '6' } : { resultType: 'json' }) });
  if (params.res_no) query.set('res_no', params.res_no);
  const page = async (pageNo) => {
    query.set('pageNo', String(pageNo));
    const response = await fetch(`${source.endpoint}/${operations[type]}?${query}`, { signal: AbortSignal.timeout(15000) });
    if (!response.ok) throw new Error(`OPEN_API_${response.status}`);
    const payload = await response.json();
    const code = payload.resultCode || payload.response?.header?.resultCode;
    if (code && !['00', '0000'].includes(String(code))) throw new Error('OPEN_API_REQUEST_REJECTED');
    const body = payload?.response?.body || Object.values(payload)[0] || payload;
    const items = body?.items?.item || body?.items || body?.item || [];
    return { items: Array.isArray(items) ? items : items ? [items] : [], total: Number(body?.totalCount) || 0 };
  };
  const first = await page(1);
  let items = first.items;
  // TourAPI returns 100 records per page; Busan has several hundred, so keep
  // paging (bounded) until every record is in, instead of stopping at 100.
  if (tourism && first.total > items.length) {
    const pages = Math.min(Math.ceil(first.total / 100), MAX_TOURISM_PAGES);
    for (let n = 2; n <= pages; n++) {
      const next = await page(n);
      if (!next.items.length) break;
      items = items.concat(next.items);
    }
  }
  return { source: { id: type, name: source.name, endpoint: source.endpoint, configured: true }, items, total: first.total || items.length, configured: true, status: 'ok', updatedAt: new Date().toISOString() };
}

// ---- Per-district tourism places (TourAPI KorService2 / EngService2) ----
// Busan-wide area queries return only a small slice, so each gu/gun is asked
// separately. KorService2 uses legal-dong codes (lDongRegnCd 26 = Busan); the
// legacy areaCode/sigunguCode pair is tried when that returns nothing.
export const BUSAN_DISTRICTS = [
  { id: 'jung', ldong: '110', sigungu: '15', ko: '중구', en: 'Jung-gu' },
  { id: 'seo', ldong: '140', sigungu: '11', ko: '서구', en: 'Seo-gu' },
  { id: 'dong', ldong: '170', sigungu: '5', ko: '동구', en: 'Dong-gu' },
  { id: 'yeongdo', ldong: '200', sigungu: '14', ko: '영도구', en: 'Yeongdo-gu' },
  { id: 'busanjin', ldong: '230', sigungu: '7', ko: '부산진구', en: 'Busanjin-gu' },
  { id: 'dongnae', ldong: '260', sigungu: '6', ko: '동래구', en: 'Dongnae-gu' },
  { id: 'nam', ldong: '290', sigungu: '4', ko: '남구', en: 'Nam-gu' },
  { id: 'buk', ldong: '320', sigungu: '8', ko: '북구', en: 'Buk-gu' },
  { id: 'haeundae', ldong: '350', sigungu: '16', ko: '해운대구', en: 'Haeundae-gu' },
  { id: 'saha', ldong: '380', sigungu: '10', ko: '사하구', en: 'Saha-gu' },
  { id: 'geumjeong', ldong: '410', sigungu: '2', ko: '금정구', en: 'Geumjeong-gu' },
  { id: 'gangseo', ldong: '440', sigungu: '1', ko: '강서구', en: 'Gangseo-gu' },
  { id: 'yeonje', ldong: '470', sigungu: '13', ko: '연제구', en: 'Yeonje-gu' },
  { id: 'suyeong', ldong: '500', sigungu: '12', ko: '수영구', en: 'Suyeong-gu' },
  { id: 'sasang', ldong: '530', sigungu: '9', ko: '사상구', en: 'Sasang-gu' },
  { id: 'gijang', ldong: '710', sigungu: '3', ko: '기장군', en: 'Gijang-gun' },
];
const districtCache = new Map();
const districtPending = new Map();
const districtFailedAt = new Map();
export async function fetchDistrictPlaces(lang, districtId, { fetchImpl = fetch, env = process.env } = {}) {
  const d = BUSAN_DISTRICTS.find((x) => x.id === districtId);
  if (!d) return { status: 'invalid_district', items: [] };
  const type = lang === 'en' ? 'eng' : 'kor';
  const source = SOURCES[type];
  const serviceKey = env[source.key];
  if (!serviceKey) return { status: 'not_configured', items: [], configured: false };
  const key = type + ':' + d.id;
  const hit = districtCache.get(key);
  if (hit && Date.now() - hit.at < 3600000) return hit.value;
  // One provider request per district at a time, and a short back-off after a failure.
  if (districtPending.has(key)) return districtPending.get(key);
  if (!hit && Date.now() - (districtFailedAt.get(key) || 0) < 60000) return { status: 'temporarily_unavailable', items: [], district: d.id };
  const work = loadDistrict(d, type, source, serviceKey, fetchImpl, key, hit).finally(() => districtPending.delete(key));
  districtPending.set(key, work);
  return work;
}
async function loadDistrict(d, type, source, serviceKey, fetchImpl, key, hit) {
  const run = async (filters) => {
    let items = [], total = 0;
    for (let pageNo = 1; pageNo <= 5; pageNo++) {
      const q = new URLSearchParams({ serviceKey, numOfRows: '100', pageNo: String(pageNo), MobileOS: 'ETC', MobileApp: 'NOWRO', _type: 'json', arrange: 'Q', ...filters });
      const r = await fetchImpl(`${source.endpoint}/areaBasedList2?${q}`, { signal: AbortSignal.timeout(15000) });
      if (!r.ok) throw new Error('OPEN_API_' + r.status);
      const p = await r.json();
      const code = p.response?.header?.resultCode;
      if (code && !['00', '0000'].includes(String(code))) throw new Error('OPEN_API_REQUEST_REJECTED');
      const body = p.response?.body || {};
      const page = body.items?.item || [];
      const list = Array.isArray(page) ? page : page ? [page] : [];
      total = Number(body.totalCount) || total;
      items = items.concat(list);
      if (!list.length || items.length >= total) break;
    }
    return { items, total };
  };
  let result;
  try {
    result = await run({ lDongRegnCd: '26', lDongSignguCd: d.ldong });
    if (!result.items.length) result = await run({ areaCode: '6', sigunguCode: d.sigungu });
  } catch (error) {
    districtFailedAt.set(key, Date.now());
    if (hit) return { ...hit.value, stale: true };
    return { status: 'temporarily_unavailable', items: [], district: d.id };
  }
  const value = { status: 'ok', district: d.id, lang: type === 'eng' ? 'en' : 'ko', total: result.total || result.items.length, items: result.items, updatedAt: new Date().toISOString(), source: { name: source.name, url: 'https://api.visitkorea.or.kr/' } };
  districtCache.set(key, { at: Date.now(), value });
  return value;
}

// ---- Place / festival details (TourAPI detailCommon2 + detailIntro2) ----
const detailCache = new Map();
const INTRO_FIELDS = ['usetime', 'usetimeculture', 'usetimeleports', 'opentime', 'opentimefood', 'restdate', 'restdateculture', 'restdateleports', 'restdatefood', 'restdateshopping', 'usefee', 'usetimefestival', 'eventstartdate', 'eventenddate', 'eventplace', 'playtime', 'program', 'agelimit', 'parking', 'parkingculture', 'parkingfood', 'parkingshopping', 'firstmenu', 'treatmenu', 'infocenter', 'infocenterculture', 'infocenterfood', 'infocentershopping', 'infocenterleports', 'sponsor1', 'sponsor1tel', 'chkbabycarriage', 'chkpet'];
const clean = (v) => String(v ?? '').replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').trim();
export async function fetchPlaceDetail(lang, contentId, contentTypeId, { fetchImpl = fetch, env = process.env } = {}) {
  if (!/^\d{1,12}$/.test(contentId || '') || (contentTypeId && !/^\d{1,3}$/.test(contentTypeId))) return { status: 'invalid_id' };
  const type = lang === 'en' ? 'eng' : 'kor';
  const source = SOURCES[type];
  const serviceKey = env[source.key];
  if (!serviceKey) return { status: 'not_configured' };
  const key = `${type}:${contentId}:${contentTypeId || ''}`;
  const hit = detailCache.get(key);
  if (hit && Date.now() - hit.at < 6 * 3600000) return hit.value;
  const call = async (op, extra) => {
    const q = new URLSearchParams({ serviceKey, MobileOS: 'ETC', MobileApp: 'NOWRO', _type: 'json', contentId, ...extra });
    const r = await fetchImpl(`${source.endpoint}/${op}?${q}`, { signal: AbortSignal.timeout(12000) });
    if (!r.ok) throw new Error('OPEN_API_' + r.status);
    const p = await r.json();
    const item = p.response?.body?.items?.item;
    return (Array.isArray(item) ? item[0] : item) || {};
  };
  try {
    const common = await call('detailCommon2', {});
    const typeId = contentTypeId || common.contenttypeid || '';
    const intro = typeId ? await call('detailIntro2', { contentTypeId: typeId }).catch(() => ({})) : {};
    const info = {};
    for (const f of INTRO_FIELDS) if (clean(intro[f])) info[f] = clean(intro[f]);
    const value = {
      status: 'ok', contentId, contentTypeId: typeId, lang: type === 'eng' ? 'en' : 'ko',
      title: clean(common.title), overview: clean(common.overview).slice(0, 4000), address: [clean(common.addr1), clean(common.addr2)].filter(Boolean).join(' '),
      tel: clean(common.tel), homepage: (String(common.homepage || '').match(/https?:\/\/[^"'\s<>]+/) || [''])[0],
      image: String(common.firstimage || '').replace(/^http:/, 'https:'), lat: Number(common.mapy) || null, lng: Number(common.mapx) || null,
      info, source: { name: source.name, url: 'https://api.visitkorea.or.kr/' }, checkedAt: new Date().toISOString(),
    };
    detailCache.set(key, { at: Date.now(), value });
    if (detailCache.size > 2000) detailCache.delete(detailCache.keys().next().value);
    return value;
  } catch {
    return hit ? { ...hit.value, stale: true } : { status: 'temporarily_unavailable' };
  }
}
