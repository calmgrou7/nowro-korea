export const starts={gwangalli:{lat:35.15318,lon:129.11867,ko:'광안리',en:'Gwangalli'},lct:{lat:35.1603056,lon:129.169,ko:'해운대 LCT',en:'Haeundae LCT'}};
export const registry={'gw-demo':{area:'gwangalli'},'lct-demo':{area:'lct'}};
export function resolveStay(code){return Object.hasOwn(registry,code)?registry[code]:null;}
export const validPoint=p=>Number.isFinite(p?.lat)&&Number.isFinite(p?.lon)&&Math.abs(p.lat)<=90&&Math.abs(p.lon)<=180;
export function distance(a,b){const r=Math.PI/180;return Math.round(6371000*2*Math.asin(Math.min(1,Math.sqrt(Math.sin((b.lat-a.lat)*r/2)**2+Math.cos(a.lat*r)*Math.cos(b.lat*r)*Math.sin((b.lon-a.lon)*r/2)**2))));}
export function nearby(rows,origin){return rows.filter(x=>validPoint(x)&&x.title&&distance(origin,x)<=2500).map(x=>({...x,distance:distance(origin,x)})).sort((a,b)=>a.distance-b.distance);}
export function roundTrip(rows,origin,{preserveOrder=false}={}){if(!validPoint(origin)||!rows.length||rows.length>4||!rows.every(validPoint))return [];if(preserveOrder)return [origin,...rows,origin];const left=[...rows],out=[origin];while(left.length){left.sort((a,b)=>distance(out.at(-1),a)-distance(out.at(-1),b));out.push(left.shift());}return [...out,origin];}
export function directions(points){if(points.length<2||!points.every(validPoint))return null;return 'https://map.kakao.com/link/by/walk/'+points.map(p=>encodeURIComponent(p.title)+','+p.lat+','+p.lon).join('/');}
export function toggle(rows,row){const key=x=>x.lat+','+x.lon;return rows.some(x=>key(x)===key(row))?rows.filter(x=>key(x)!==key(row)):rows.length<4?[...rows,row]:rows;}
