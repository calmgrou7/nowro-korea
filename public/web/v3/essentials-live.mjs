import {starts,nearby} from '../stay/engine.mjs';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function placesFor(data,area,category){
 if(!Object.hasOwn(starts,area)||!data?.groups) return [];
 const groups=category==='all'?Object.values(data.groups):[data.groups[category]||[]];
 const rows=groups.flat().filter(x=>x&&typeof x.title==='string'&&typeof x.address==='string');
 const seen=new Set();
 return nearby(rows,starts[area]).filter(x=>{const k=x.title.trim()+'|'+x.lat+'|'+x.lon;if(seen.has(k))return false;seen.add(k);return true;});
}
export function mountNearby(lang){
 const en=lang==='en',t=(a,b)=>en?b:a;
 const section=document.createElement('section');section.className='ess-live';section.id='nearby';
 section.innerHTML='<div class="section-heading"><div><p class="eyebrow">'+t('주변 장소 찾기','NEARBY PLACES')+'</p><h2>'+t('머무는 동네에서 시작하세요','Start in your neighbourhood')+'</h2><p>'+t('실제 장소 목록과 주소를 불러옵니다.','Browse places and addresses from the connected service.')+'</p></div></div><div class="ess-live-controls"><label>'+t('출발 지역','Starting area')+'<select data-area><option value="gwangalli">'+t('광안리','Gwangalli')+'</option><option value="lct">'+t('해운대 LCT','Haeundae LCT')+'</option></select></label><label>'+t('찾는 장소','Place type')+'<select data-category><option value="all">'+t('전체','All places')+'</option><option value="food">'+t('맛집·카페','Food & cafés')+'</option><option value="coast">'+t('바다·전망','Coast & views')+'</option><option value="culture">'+t('문화 공간','Culture')+'</option></select></label><button type="button" class="button outline" data-refresh>'+t('다시 불러오기','Refresh places')+'</button></div><p class="ess-live-note">'+t('광안리·LCT 대표 지점 기준 반경 2.5km입니다. 숙소 입구나 현재 위치가 아니며, 거리는 직선 기준입니다.','Within 2.5 km of a representative Gwangalli or LCT point—not your hotel entrance or live location. Distances are straight-line estimates.')+'</p><p role="status" data-status></p><div class="ess-live-grid" data-results></div><button type="button" class="button outline" data-more hidden>'+t('장소 더 보기','Show more places')+'</button><p class="ess-live-note">'+t('장소 정보: NOWRO 주변 장소 API · 사진이 없으면 로고로 표시됩니다. 영업 여부는 방문 전에 확인하세요.','Place data: NOWRO nearby API. Missing photos use the logo. Check opening hours before visiting.')+'</p><a class="button lime" data-plan>'+t('이 지역에서 코스 만들기','Build a route in this area')+'</a>';
 const anchor=document.querySelector('.ess-guides')||document.querySelector('.ess-detail');
 anchor?.insertAdjacentElement('afterend',section);
 const area=section.querySelector('[data-area]'),category=section.querySelector('[data-category]'),status=section.querySelector('[data-status]'),results=section.querySelector('[data-results]'),more=section.querySelector('[data-more]'),plan=section.querySelector('[data-plan]');
 let data=null,request=0,controller,limit=8,loadedAt='';
 function draw(){
 const rows=placesFor(data,area.value,category.value);
 status.textContent=rows.length?t(rows.length+'곳 · 조회 '+loadedAt,rows.length+' places · Retrieved '+loadedAt):t('이 조건에 맞는 장소가 없습니다. 다른 지역이나 분류를 선택해 주세요.','No places match. Try another area or category.');
 results.innerHTML=rows.slice(0,limit).map(x=>{
 const title=en?(x.titleEn||x.title):x.title,address=en?(x.addressEn||x.address):x.address;
 const image=typeof x.image==='string'&&/^https:\/\/(tong\.visitkorea\.or\.kr\/|www\.visitbusan\.net\/uploadImgs\/)/.test(x.image)?x.image:null;
 const map='https://map.kakao.com/link/map/'+encodeURIComponent(x.title)+','+x.lat+','+x.lon;
 return '<article class="ess-live-card">'+(image?'<img loading="lazy" src="'+esc(image)+'" alt="'+esc(title)+'">':'<div class="ess-live-placeholder">NOWRO</div>')+'<div><h3>'+esc(title)+'</h3><p>'+esc(address||t('주소 미제공','Address not supplied'))+'</p>'+(en&&(!x.titleEn||!x.addressEn)?'<small>Original Korean information</small>':'')+'<div class="ess-live-actions"><span>'+x.distance.toLocaleString()+' m</span><a href="'+esc(map)+'" target="_blank" rel="noopener noreferrer">'+t('지도 보기','View map')+'</a></div></div></article>';
 }).join('');
 for(const img of results.querySelectorAll('img'))img.onerror=()=>{const fallback=document.createElement('div');fallback.className='ess-live-placeholder';fallback.textContent='NOWRO';img.replaceWith(fallback);};
 more.hidden=limit>=rows.length;
 }
 async function load(){
 const id=++request;controller?.abort();controller=new AbortController();const current=controller;
 data=null;limit=8;results.replaceChildren();more.hidden=true;section.setAttribute('aria-busy','true');
 plan.href='../stay/?stay='+(area.value==='lct'?'lct-demo':'gw-demo')+'&lang='+lang;
 status.textContent=t('실제 장소 정보를 불러오는 중입니다…','Loading nearby places…');
 const timer=setTimeout(()=>current.abort(),35000);
 try{const response=await fetch('/api/stay-nearby?area='+area.value,{signal:current.signal});if(!response.ok)throw Error('http');const json=await response.json();if(!json.groups||!Object.values(json.groups).every(Array.isArray))throw Error('shape');if(id!==request)return;data=json;loadedAt=new Date().toLocaleTimeString(en?'en-GB':'ko-KR',{hour:'2-digit',minute:'2-digit',timeZone:'Asia/Seoul'})+' KST';draw();}
 catch{if(id===request)status.textContent=t('장소 정보를 불러오지 못했습니다. 잠시 후 다시 불러오기를 눌러 주세요.','Places could not be loaded. Please try Refresh places again.');}
 finally{clearTimeout(timer);if(id===request)section.setAttribute('aria-busy','false');}
 }
 area.onchange=load;category.onchange=()=>{limit=8;if(data)draw();};more.onclick=()=>{limit+=8;draw();};section.querySelector('[data-refresh]').onclick=load;load();
}
