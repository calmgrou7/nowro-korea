import test from 'node:test';import assert from 'node:assert/strict';
import {homepageRequest,v3Api} from '../server/v3-home.mjs';
import {createApp} from '../server/index.mjs';import {Store} from '../server/store.mjs';
test('v3 home preserves legacy tab and authentication deep links',()=>{
 for(const path of ['/','/ko/','/en/?utm_source=hotel'])assert.ok(homepageRequest(new URL(path,'https://site')));
 for(const path of ['/?tab=ROUTES','/ko/?login=1','/en/?code=auth','/api/status'])assert.equal(homepageRequest(new URL(path,'https://site')),false);
});
test('v3 relay rejects unknown feeds and non-read requests',async()=>{
 let code;const send=(status)=>code=status;
 await v3Api({method:'GET'},new URL('https://site/api/v3/listings?source=https://evil'),send);assert.equal(code,400);
 await v3Api({method:'POST'},new URL('https://site/api/stay-nearby?area=lct'),send);assert.equal(code,405);
});
test('HOME_ROLLBACK_V3=1 serves v3 while old routes and module MIME remain functional',async()=>{
 const rb=process.env.HOME_ROLLBACK_V3;process.env.HOME_ROLLBACK_V3='1';
 const server=createApp(new Store());await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const origin='http://127.0.0.1:'+server.address().port;
 try{
 const home=await fetch(origin+'/');assert.match(await home.text(),/base href="\/web\/v3\/"/);
 const old=await fetch(origin+'/ko/?tab=ROUTES');assert.match(await old.text(),/id="root"/);
 const mod=await fetch(origin+'/web/v3/v3.mjs');assert.match(mod.headers.get('content-type'),/javascript/);
 assert.match(await mod.text(),/Open travel routes/);
 assert.equal((await fetch(origin+'/api/health')).status,200);
 }finally{server.closeAllConnections();await new Promise(r=>server.close(r));if(rb===undefined)delete process.env.HOME_ROLLBACK_V3;else process.env.HOME_ROLLBACK_V3=rb;}
});

test('v4 is the default homepage; a stale HOMEPAGE_VERSION=v3 cannot hide it; HOME_ROLLBACK_V3=1 rolls back',async()=>{
 const {homepageFile}=await import('../server/v3-home.mjs');
 assert.equal(homepageFile({}),'web/v4/index.html');
 assert.equal(homepageFile({HOMEPAGE_VERSION:'v3'}),'web/v4/index.html');
 for(const v of ['1','true',' YES '])assert.equal(homepageFile({HOME_ROLLBACK_V3:v}),'web/v3/index.html');
 for(const v of ['','0','no'])assert.equal(homepageFile({HOME_ROLLBACK_V3:v}),'web/v4/index.html');
 const before=process.env.HOMEPAGE_VERSION,rb=process.env.HOME_ROLLBACK_V3;process.env.HOMEPAGE_VERSION='v3';delete process.env.HOME_ROLLBACK_V3;
 const server=createApp(new Store());await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const origin='http://127.0.0.1:'+server.address().port;
 try{
  const home=await (await fetch(origin+'/en/')).text();
  assert.match(home,/base href="\/web\/v4\/"/);
  assert.match(home,/script-src 'self'/);
  const mod=await fetch(origin+'/web/v4/v4.mjs');assert.match(mod.headers.get('content-type'),/javascript/);
  const js=await mod.text();
  assert.match(js,/\/api\/v3\/listings\?source=/);
  assert.ok(js.includes('access_token|refresh_token')&&js.includes('?tab=TODAY&login=1" + location.hash'),'v4 forwards sign-in fragments to the app');
  assert.ok(home.includes("v4.mjs?v="),"v4 assets are versioned so a reload picks up changes");
  assert.ok(!js.includes('/web/v3/'),'v4 links never point at the old v3 pages');
  const pg=await (await fetch(origin+'/web/v4/page.html?view=privacy&lang=ko')).text();assert.ok(pg.includes("page.mjs?v="));
  const pjs=await (await fetch(origin+'/web/v4/page.mjs')).text();assert.ok(pjs.includes('policyHtml(view, en)')&&!pjs.includes('/web/v3/'));
  const v3=await (await fetch(origin+'/web/v3/v3.mjs')).text();assert.ok(v3.includes("location.pathname.startsWith('/web/v3/')"),'direct v3 visits forward to the current site');
  assert.ok(!/style="/.test(js),'no inline style attributes (blocked by CSP)');
  assert.equal((await fetch(origin+'/web/policies.mjs')).status,200);
  assert.equal((await fetch(origin+'/web/v4/images/hero.webp')).status,200);
  assert.match(await (await fetch(origin+'/ko/?tab=ROUTES')).text(),/id="root"/);
 }finally{server.closeAllConnections();await new Promise(r=>server.close(r));if(before===undefined)delete process.env.HOMEPAGE_VERSION;else process.env.HOMEPAGE_VERSION=before;if(rb!==undefined)process.env.HOME_ROLLBACK_V3=rb;}
});

test('TourAPI lists are paged past the first 100 records',async()=>{
 const {fetchOpenApi}=await import('../server/busan-openapi.mjs');
 const realFetch=globalThis.fetch,key=process.env.KTO_ENGLISH_API_KEY;process.env.KTO_ENGLISH_API_KEY='test-key';
 const pages=[];
 globalThis.fetch=async url=>{const u=new URL(url);const n=Number(u.searchParams.get('pageNo'));pages.push(n);
  const count=n<3?100:37;const item=Array.from({length:count},(_,i)=>({contentid:String(n*1000+i),title:'p'+n+'-'+i,sigungucode:'16'}));
  return new Response(JSON.stringify({response:{header:{resultCode:'0000'},body:{totalCount:237,items:{item}}}}),{status:200});};
 try{const r=await fetchOpenApi('eng');assert.equal(r.status,'ok');assert.equal(r.items.length,237);assert.deepEqual(pages,[1,2,3]);assert.equal(r.total,237);}
 finally{globalThis.fetch=realFetch;if(key===undefined)delete process.env.KTO_ENGLISH_API_KEY;else process.env.KTO_ENGLISH_API_KEY=key;}
});
