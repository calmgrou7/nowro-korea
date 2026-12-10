import test from "node:test";
import assert from "node:assert/strict";
import { Store } from "../server/store.mjs";
import { createApp } from "../server/index.mjs";

test("a confirmed single-purpose save leaves the other setting and its data untouched", async () => {
  const store = new Store();
  const server = createApp(store);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    const a = store.session();
    const base = `http://127.0.0.1:${server.address().port}/api/consent`;
    const cookie = "nowro=" + a.id;
    const post = (body) => fetch(base, { method: "POST", headers: {
      Cookie: cookie, Origin: new URL(base).origin, "Content-Type":"application/json", "X-NOWRO-Request":"1",
    }, body: JSON.stringify(body) });
    const account = a.user_id;
    const conditions = { areaId:"gwangalli", originSource:"device", origin:{ lat:35.1512,lng:129.1193 }, returnPoint:{lat:35.1589,lng:129.1289} };
    const route = { conditions, stops: ["g-beach"] };
    const read = async () => await (await fetch(base, {headers:{Cookie:cookie}})).json();
    const value = async (body) => { const r = await post(body); assert.equal(r.status, 200); return r.json(); };
    const savedRoute = () => JSON.parse(store.db.prepare("SELECT data FROM trips WHERE id=?").get("consent-fixture").data);
    const events = () => store.db.prepare("SELECT count(*) n FROM events WHERE user_id=?").get(account).n;
    const first = await value({ location:true });
    assert.equal(first.analytics, false);
    assert.deepEqual(store.consentHistory(a).map(x => x.kind), ["location"]);
    store.db.prepare("INSERT INTO trips VALUES(?,?,?,?)").run("consent-fixture",account,JSON.stringify(route),new Date().toISOString());
    assert.equal((await value({analytics:true})).location, true);
    store.event(a,"recommend");
    assert.equal((await value({analytics:false})).location, true);
    assert.deepEqual(savedRoute(),route);
    assert.equal(events(),0);
    assert.equal((await read()).location,1);
    assert.equal((await post({location:"false"})).status,400);
    assert.equal((await read()).location,1);
    await value({analytics:true,location:true});
    store.event(a,"recommend");
    const revoked = await value({location:false});
    assert.equal(revoked.analytics,true);
    assert.equal(events(),1);
    assert.deepEqual(savedRoute().stops,route.stops);
    assert.notDeepEqual(savedRoute().conditions.origin,conditions.origin);
    assert.equal(savedRoute().conditions.returnPoint,null);
    assert.equal((await read()).location,0);
  } finally {
    await new Promise((resolve)=>server.close(resolve));
    store.close();
  }
});
