// Display helpers only: original names, coordinates and map URLs remain unchanged.
const initials=['g','kk','n','d','tt','r','m','b','pp','s','ss','','j','jj','ch','k','t','p','h'];
const vowels=['a','ae','ya','yae','eo','e','yeo','ye','o','wa','wae','oe','yo','u','wo','we','wi','yu','eu','ui','i'];
const finals=['','k','k','k','n','n','n','t','l','k','m','l','l','l','p','l','m','p','p','t','t','ng','t','t','k','t','p','t'];
export function romanize(text){
 return String(text||'').normalize('NFC').replace(/[가-힣]+/g,word=>{
  const chars=[...word];return chars.map((c,i)=>{const n=c.charCodeAt(0)-44032,tail=n%28;
   const next=chars[i+1]?.charCodeAt(0)-44032;
   const vowelNext=Number.isFinite(next)&&Math.floor(next/588)===11;
   const liaison={1:'g',2:'kk',4:'n',7:'d',8:'r',16:'m',17:'b',19:'s',20:'ss',22:'j',23:'ch',24:'k',25:'t',26:'p',27:'h'};
   return initials[Math.floor(n/588)]+vowels[Math.floor(n%588/28)]+(vowelNext&&liaison[tail]?liaison[tail]:finals[tail]);
  }).join('');
 });
}
const roads={'광안해변로':'Gwanganhaebyeon-ro','광안해변로277번길':'Gwanganhaebyeon-ro 277beon-gil','민락수변로':'Millaksu-byeon-ro','달맞이길':'Dalmaji-gil','달맞이길62번길':'Dalmaji-gil 62beon-gil','수영강변대로':'Suyeonggangbyeon-daero','해운대해변로':'Haeundaehaebyeon-ro','해운대해변로298번길':'Haeundaehaebyeon-ro 298beon-gil','구남로':'Gunam-ro','좌동순환로':'Jwadongsunhwan-ro','부산':'Busan','부산광역시':'Busan','수영구':'Suyeong-gu','해운대구':'Haeundae-gu','광안동':'Gwangan-dong','민락동':'Millak-dong','중동':'Jung-dong','우동':'U-dong'};
function road(token){if(roads[token])return roads[token];return romanize(token.replace(/(대로|로|길|동|구|군|층)$/,'-$1')).replace(/-daero$/,'-daero').replace(/-gil$/,'-gil');}
export function englishAddress(value){
 const raw=String(value||'').trim();if(!/[가-힣]/.test(raw))return raw;
 const tokens=raw.split(/\s+/),city=/^부산(?:광역시)?$/.test(tokens[0])?tokens.shift():null;
 const district=/[구군]$/.test(tokens[0]||'')?tokens.shift():null;
 const street=tokens.shift(),number=/^\d+(?:-\d+)?$/.test(tokens[0]||'')?tokens.shift():null;
 return [[number,street?road(street):''].filter(Boolean).join(' '),...tokens.map(road),district?road(district):'',city?'Busan':''].filter(Boolean).join(', ');
}
const terms=[['거리공연장',' Street Stage'],['해수욕장',' Beach'],['해변공원',' Beach Park'],['근린공원',' Neighborhood Park'],['어린이공원',' Children’s Park'],['수변공원',' Waterfront Park'],['문화원',' Cultural Center'],['미술관',' Art Museum'],['박물관',' Museum'],['도서관',' Library'],['전통시장',' Traditional Market'],['시장',' Market'],['아트센터',' Art Center'],['갤러리',' Gallery'],['베이커리',' Bakery'],['커피',' Coffee'],['카페',' Café'],['공원',' Park']];
export function englishName(value){
 let raw=String(value||'').trim().replace(/\(한,영[^)]*\)/g,'');
 const known={'패들보드':'Paddleboarding','크루즈 유람선':'Cruise Boat','온천 힐링':'Hot Spring Experience','부산엑스더스카이 전망대':'BUSAN X the SKY Observatory'};if(known[raw])return known[raw];
 const clean=raw.replace(/\s*\([^)]*[가-힣][^)]*\)/g,'').trim();if(clean&&!/[가-힣]/.test(clean))return clean;
 for(const [ko,en] of [['스타벅스','Starbucks '],['컴포즈커피','Compose Coffee '],['노모어피자','No More Pizza '],['광안리','Gwangalli '],['해운대','Haeundae '],['부산','Busan '],['엘시티','LCT '],['민락','Millak ']])raw=raw.replaceAll(ko,en);
 for(const [ko,en] of terms)raw=raw.replaceAll(ko,en);
 return romanize(raw).replace(/\s+/g,' ').trim().replace(/(^|\s)([a-z])/g,(_,space,c)=>space+c.toUpperCase());
}
export function displayPlace(row,ko=false){
 if(ko)return {title:row.title,address:row.address,approximate:false};
 const title=row.titleEn||englishName(row.title),address=row.addressEn||englishAddress(row.address);
 return {title,address,approximate:!row.titleEn&&/[가-힣]/.test(row.title)&&!(!/[가-힣]/.test(String(row.title).replace(/\([^)]*\)/g,'')))};
}
