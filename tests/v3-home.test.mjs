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
test('built homepage serves v3 while old routes and module MIME remain functional',async()=>{
 const server=createApp(new Store());await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const origin='http://127.0.0.1:'+server.address().port;
 try{
 const home=await fetch(origin+'/');assert.match(await home.text(),/base href="\/web\/v3\/"/);
 const old=await fetch(origin+'/ko/?tab=ROUTES');assert.match(await old.text(),/id="root"/);
 const mod=await fetch(origin+'/web/v3/v3.mjs');assert.match(mod.headers.get('content-type'),/javascript/);
 assert.match(await mod.text(),/Open travel routes/);
 assert.equal((await fetch(origin+'/api/health')).status,200);
 }finally{server.closeAllConnections();await new Promise(r=>server.close(r));}
});
