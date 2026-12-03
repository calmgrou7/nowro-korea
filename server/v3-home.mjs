import {fetchOpenApi,fetchDistrictPlaces,BUSAN_DISTRICTS,fetchPlaceDetail} from './busan-openapi.mjs';
import {kopisPerformances} from './kopis.mjs';
const sources={kor:'kor',eng:'eng',festival:'festivals',performance:'performance',exhibition:'exhibitions',experience:'ocean'};
// The v4 homepage is the default. The old HOMEPAGE_VERSION setting is ignored
// on purpose (a stale dashboard value of v3 must not hide v4). To roll back to
// the v3 homepage without a code change, set HOME_ROLLBACK_V3=1.
export function homepageFile(env=process.env){return ['1','true','yes'].includes(String(env.HOME_ROLLBACK_V3||'').trim().toLowerCase())?'web/v3/index.html':'web/v4/index.html';}
// Separate pages for the top menu, with their own address, title and description.
export const SECTION_PAGES={
 events:{ko:['오늘의 부산 행사 · 축제·공연·전시','오늘 부산에서 열리는 축제, 공연, 전시, 체험을 지역과 날짜별로 찾아보세요. 공공데이터 실시간 연동.'],en:["What's on in Busan · festivals, shows, exhibitions",'Festivals, performances, exhibitions and experiences in Busan today, by district and date. Live public data.']},
 districts:{ko:['부산 동네 가이드 · 16개 구·군','해운대, 광안리, 남포, 영도, 감천, 기장 등 부산 16개 구·군의 관광지와 즐길 거리.'],en:['Busan neighborhoods · all 16 districts','Sights and things to do in every Busan district, from Haeundae and Gwangalli to Nampo, Yeongdo and Gijang.']},
 courses:{ko:['부산 여행 코스 만들기 · 내 위치 추천 · 직접 고르기','내 위치에서 지금 갈 수 있는 코스를 추천받거나, 원하는 곳을 골라 최적 동선을 만드세요.'],en:['Plan a Busan route · near me or pick your stops','Get a route from where you are now, or pick up to four places and get the best order and timing.']},
 shops:{ko:['부산 로컬 가게 · 코스 사이 제휴 가게와 쿠폰','코스 근처의 심사된 식당·카페·소품 가게와 쿠폰.'],en:['Busan local shops · partner stops and coupons','Reviewed restaurants, cafés and goods shops near your route, with coupons.']},
 partners:{ko:['나우로 입점 안내 · 코스 사이에 우리 가게를','부산 식당·카페·가게 사장님을 위한 무료 등록, 쿠폰 설정, 방문 통계.'],en:['Partner with NOWRO · put your shop between the stops','Free listing, your own coupons and visit insights for Busan restaurants, cafés and shops.']},
};
export function sectionRequest(url){const m=url.pathname.match(/^\/(ko|en)\/(events|districts|courses|shops|partners)\/?$/);return m?{lang:m[1],view:m[2]}:null;}
export function renderSectionHtml(html,{lang,view}){const [title,desc]=SECTION_PAGES[view][lang];const esc=s=>s.replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[c]);
 return html.replace('<html lang="ko">','<html lang="'+lang+'">').replace(/<title>[^<]*<\/title>/,'<title>'+esc(title)+' | NOWRO Korea</title>').replace(/<meta name="description" content="[^"]*">/,'<meta name="description" content="'+esc(desc)+'"><meta property="og:title" content="'+esc(title)+'"><meta property="og:description" content="'+esc(desc)+'"><link rel="alternate" hreflang="ko" href="https://nowrokorea.com/ko/'+view+'"><link rel="alternate" hreflang="en" href="https://nowrokorea.com/en/'+view+'"><meta name="nowro:view" content="'+view+'">');}
export function homepageRequest(url){
 return ['/', '/ko/', '/en/'].includes(url.pathname)&&![...url.searchParams.keys()].some(k=>!['lang','utm_source','utm_medium','utm_campaign','utm_content','utm_term','gclid','fbclid'].includes(k));
}
export async function v3Api(req,url,send){
 if(url.pathname==='/api/v4/detail'){
  if(req.method!=='GET'){send(405,{error:'method'});return true;}
  if([...url.searchParams.keys()].some(k=>!['lang','id','type'].includes(k))){send(400,{error:'invalid'});return true;}
  const data=await fetchPlaceDetail(url.searchParams.get('lang')==='en'?'en':'ko',url.searchParams.get('id')||'',url.searchParams.get('type')||'');
  send(data.status==='ok'?200:data.status==='invalid_id'?400:503,data);return true;
 }
 if(url.pathname==='/api/v4/districts'){send(200,{districts:BUSAN_DISTRICTS});return true;}
 if(url.pathname==='/api/v4/places'){
  if(req.method!=='GET'){send(405,{error:'method'});return true;}
  const lang=url.searchParams.get('lang')==='en'?'en':'ko',district=url.searchParams.get('district')||'';
  if(!BUSAN_DISTRICTS.some(d=>d.id===district)||[...url.searchParams.keys()].some(k=>!['lang','district'].includes(k))){send(400,{error:'invalid_district'});return true;}
  try{const data=await fetchDistrictPlaces(lang,district);send(data.status==='ok'?200:503,{...data,checkedAt:new Date().toISOString()});}catch{send(503,{status:'unavailable',items:[]});}
  return true;
 }
 if(!['/api/v3/listings','/api/stay-nearby'].includes(url.pathname))return false;
 if(req.method!=='GET'){send(405,{error:'method'});return true;}
 if(url.pathname==='/api/v3/listings'){
 const source=url.searchParams.get('source');
 if(!Object.hasOwn(sources,source)||[...url.searchParams.keys()].some(k=>k!=='source')){send(400,{error:'invalid_source'});return true;}
 try{const data=source==='performance'?await kopisPerformances():await fetchOpenApi(sources[source]);send(data.status==='ok'?200:503,{...data,source,checkedAt:new Date().toISOString()});}
 catch{send(503,{status:'unavailable',items:[],source});}
 return true;
 }
 const area=url.searchParams.get('area');
 if(!['gwangalli','lct'].includes(area)||[...url.searchParams.keys()].some(k=>k!=='area')){send(400,{error:'invalid_area'});return true;}
 try{
 const response=await fetch('https://nowro-hostel-guest-demo.calmgrou.chatgpt.site/api/nearby?area='+area,{signal:AbortSignal.timeout(15000),redirect:'error'});
 if(!response.ok)throw Error('upstream');const data=await response.json();if(!data.groups)throw Error('shape');
 const groups={};
 for(const k of ['photoPlaces','food','coast','culture'])groups[k]=(Array.isArray(data.groups[k])?data.groups[k]:[]).filter(x=>typeof x.title==='string'&&Number.isFinite(x.lat)&&Number.isFinite(x.lon)).slice(0,100).map(x=>({id:String(x.id),title:x.title.slice(0,180),titleEn:typeof x.titleEn==='string'?x.titleEn.slice(0,180):undefined,address:typeof x.address==='string'?x.address.slice(0,240):'',addressEn:typeof x.addressEn==='string'?x.addressEn.slice(0,240):undefined,lat:x.lat,lon:x.lon,image:typeof x.image==='string'&&/^https:\/\/(tong\.visitkorea\.or\.kr\/|www\.visitbusan\.net\/uploadImgs\/)/.test(x.image)?x.image:null}));
 send(200,{groups});
 }catch{send(503,{error:'nearby_unavailable'});}
 return true;
}
