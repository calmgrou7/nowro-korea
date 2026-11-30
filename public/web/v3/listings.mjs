const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const plain=x=>String(x??'').replace(/<[^>]*>/g,' ').trim();
const day=x=>/^\d{4}-\d{2}-\d{2}$/.test(x||'')&&x>'1900-01-01'?x:'';
export function normalize(x,source){
 const type=String(x.contenttypeid||'');const kind=source==='kor'?({'12':'sights','14':'sights','39':'food','38':'shopping','28':'experience'}[type]||'other'):source;
 const schedule=plain(x.USAGE_DAY_WEEK_AND_TIME);const dates=schedule.match(/\d{4}-\d{2}-\d{2}/g)||[];
 const address=plain([x.addr1||x.ADDR1||'',x.addr2||''].filter(Boolean).join(' '));
 let image=String(x.firstimage||x.MAIN_IMG_NORMAL||'').replace(/^http:/,'https:');
 try{const u=new URL(image);if(u.protocol!=='https:')image='';}catch{image='';}
 return {id:String(x.contentid||x.UC_SEQ||x.res_no||''),title:plain(x.title||x.MAIN_TITLE||x.TITLE),address,venue:plain(x.MAIN_PLACE||x.PLACE||(x.place_nm==='--선택해주세요--'?'':x.place_nm)),image,kind,start:day(x.eventStart||x.op_st_dt||dates[0]),end:day(x.eventEnd||x.op_ed_dt||dates[1]||dates[0]),schedule,description:plain(x.ITEMCNTNTS),source:source==='kor'?'한국관광공사 TourAPI':source==='performance'?'KOPIS':source==='exhibition'?'부산문화포털':'부산광역시 · 한국관광공사'};
}
export async function mountListings(root,kind,lang){
 const en=lang==='en',t=(a,b)=>en?b:a;let rows=[],failed=[],limit=24;
 const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 const labels={kor:t('관광 장소','Places'),festival:t('축제','Festivals'),performance:t('공연','Shows'),exhibition:t('전시','Exhibitions'),experience:t('체험','Experiences')};
 root.innerHTML='<p class="live-status">'+t('공식 API 정보를 불러오는 중입니다.','Loading official API listings…')+'</p>';
 const sources=kind==='all'?Object.keys(labels):['sights','food','shopping'].includes(kind)?['kor']:kind==='experience'?['experience','kor']:[kind];
 await Promise.all(sources.map(async source=>{try{const r=await fetch('/api/v3/listings?source='+encodeURIComponent(source));const j=await r.json();if(!r.ok||j.status!=='ok')throw Error();rows.push(...j.items.map(x=>normalize(x,source)).filter(x=>x.title&&x.kind!=='other'&&(kind==='all'||x.kind===kind)));}catch{failed.push(labels[source]||source);}}));
 const seen=new Set();rows=rows.filter(x=>{const key=[x.title.replace(/\s/g,''),x.address,x.start].join('|');if(seen.has(key))return false;seen.add(key);return true;});
 root.innerHTML='<div class="live-tools"><label>'+t('일정 ','Dates ')+'<select id="event-period"><option value="current">'+t('진행 중·예정·상시','Current, upcoming & undated')+'</option><option value="today">'+t('오늘 진행','On today')+'</option><option value="upcoming">'+t('앞으로 열리는 행사','Upcoming events')+'</option><option value="all">'+t('종료 포함','Include past events')+'</option></select></label><button id="reload-list" type="button">'+t('다시 불러오기','Reload')+'</button></div><p class="live-status" id="list-status"></p><div class="photo-grid" id="place-grid"></div><button class="button outline" id="more-list" type="button">'+t('더 보기','Show more')+'</button><p class="live-source">'+t('출처: 기존 NOWRO 서버를 통해 조회한 한국관광공사·부산광역시·부산문화포털·KOPIS API. 주소·일정 미제공 항목은 별도 표시합니다.','Sources: KTO, Busan, Busan Culture and KOPIS APIs via the existing NOWRO server. Missing addresses and dates are marked.')+'</p>';
 const period=root.querySelector('#event-period');
 function render(){
 const selected=rows.filter(x=>period.value==='all'||period.value==='today'?(period.value==='all'||(x.start&&x.end&&x.start<=today&&x.end>=today)):period.value==='upcoming'?(x.start>today):(!x.end||x.end>=today));
 root.querySelector('#list-status').textContent=t(selected.length+'건 · API 원문 기준',selected.length+' results · API original text')+(failed.length?' · '+t('현재 불러오지 못함: ','Unavailable: ')+failed.join(', '):'')+(!selected.length?' · '+t('이 조건에 맞는 정보가 없습니다.','No listings match these dates.'):'');
 root.querySelector('#place-grid').innerHTML=selected.slice(0,limit).map(x=>{
 const realAddress=/부산|Busan/i.test(x.address)&&/\d/.test(x.address);
 const status=x.end&&x.end<today?t('종료','Ended'):x.start>today?t('예정','Upcoming'):x.start&&x.end?t('진행 기간','In date range'):t('일정 확인 필요','Dates not provided');
 return '<article class="place-card"><div class="place-media"><img '+(!x.image?'class="fallback" ':'')+'src="'+esc(x.image||'../assets/nowro-logo-transparent.png')+'" alt="'+esc(x.title)+'" loading="lazy"></div><h3>'+esc(x.title)+'</h3><p>'+esc(x.address||x.venue||t('주소 미제공','Address not provided'))+'</p>'+(!realAddress?'<p>'+t('주소 확인 필요 · 시설명만 제공될 수 있습니다.','Address unverified · may be a venue name only.')+'</p>':'')+'<p>'+esc(x.start?(x.start+(x.end?' – '+x.end:'')):x.schedule||t('운영 일정 미제공','Opening dates not provided'))+'</p><span class="pill">'+status+'</span><details><summary>'+t('상세 정보','Details')+'</summary><p>'+esc(x.description||t('추가 설명이 제공되지 않았습니다.','No further description provided.'))+'</p>'+(realAddress?'<a target="_blank" rel="noopener noreferrer" href="https://map.kakao.com/link/search/'+encodeURIComponent(x.address+' '+x.title)+'">'+t('주소로 지도 검색','Search this address on Kakao Maps')+'</a>':'')+'<p>'+esc(x.source)+'</p></details></article>';
 }).join('');
 for(const img of root.querySelectorAll('.place-media img'))img.addEventListener('error',()=>{img.className='fallback';img.src='../assets/nowro-logo-transparent.png';},{once:true});
 root.querySelector('#more-list').hidden=selected.length<=limit;
 }
 period.onchange=()=>{limit=24;render();};root.querySelector('#more-list').onclick=()=>{limit+=24;render();};root.querySelector('#reload-list').onclick=()=>mountListings(root,kind,lang);render();
}
