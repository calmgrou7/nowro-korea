import {fetchOpenApi} from './busan-openapi.mjs';
import {kopisPerformances} from './kopis.mjs';
const sources={kor:'kor',eng:'eng',festival:'festivals',performance:'performance',exhibition:'exhibitions',experience:'ocean'};
// The v4 homepage is the default. The old HOMEPAGE_VERSION setting is ignored
// on purpose (a stale dashboard value of v3 must not hide v4). To roll back to
// the v3 homepage without a code change, set HOME_ROLLBACK_V3=1.
export function homepageFile(env=process.env){return ['1','true','yes'].includes(String(env.HOME_ROLLBACK_V3||'').trim().toLowerCase())?'web/v3/index.html':'web/v4/index.html';}
export function homepageRequest(url){
 return ['/', '/ko/', '/en/'].includes(url.pathname)&&![...url.searchParams.keys()].some(k=>!['lang','utm_source','utm_medium','utm_campaign','utm_content','utm_term','gclid','fbclid'].includes(k));
}
export async function v3Api(req,url,send){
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
