import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

test("PWA keeps APIs and Android trust files online-only and shows offline navigation page", async () => {
  const handlers = {},
    deleted = [],
    stored = [],
    took = {};
  const offline = { offline: true };
  const cache = {
    addAll: async () => {},
    put: async (key) => stored.push(key),
    match: async () => offline,
  };
  const context = {
    URL,
    Response,
    location: { origin: "https://nowro.example" },
    self: {
      addEventListener: (name, callback) => {
        handlers[name] = callback;
      },
      skipWaiting: async () => { took.skip = true; },
      clients: { claim: async () => { took.claim = true; }, matchAll: async () => [
        { url: "https://nowro.example/ko/", navigate: async () => { took.reloaded = (took.reloaded || 0) + 1; } },
        { url: "https://nowro.example/ko/?tab=TODAY&login=1", navigate: async () => { took.signin = true; } },
      ] },
    },
    caches: {
      open: async () => cache,
      keys: async () => ["nowro-shell-v11", "nowro-shell-v13", "other-app-cache"],
      delete: async (key) => deleted.push(key),
      match: async (path) => (path === "/offline.html" ? offline : undefined),
    },
    fetch: async () => {
      throw new Error("offline");
    },
  };
  vm.runInNewContext(readFileSync("public/sw.js", "utf8"), context);
  let task;
  handlers.activate({
    waitUntil: (promise) => {
      task = promise;
    },
  });
  await task;
  assert.deepEqual(deleted, ["nowro-shell-v11", "nowro-shell-v13"]);
  assert.equal(took.claim, true, "an updated worker takes over open pages at once");
  assert.equal(took.reloaded, 1, "open pages from an older worker are reloaded once");
  assert.equal(took.signin, undefined, "a page in the middle of signing in is left alone");
  for (const path of [
    "/api/status",
    "/api/wallet",
    "/.well-known/assetlinks.json",
  ]) {
    handlers.fetch({
      request: { url: `https://nowro.example${path}`, method: "GET" },
      respondWith: () =>
        assert.fail("Private API/trust file must not use cache fallback"),
    });
  }
  handlers.fetch({
    request: {
      url: "https://nowro.example/?tab=MAP",
      method: "GET",
      mode: "navigate",
    },
    respondWith: (promise) => {
      task = promise;
    },
  });
  assert.equal(await task, offline);
  context.fetch = async () => ({ ok: true, clone: () => ({}) });
  handlers.fetch({
    request: {
      url: "https://nowro.example/?stamp=private-proof",
      method: "GET",
      mode: "navigate",
      destination: "document",
    },
    respondWith: (promise) => {
      task = promise;
    },
  });
  await task;
  assert.deepEqual(stored, []);
});

test("service worker, manifest and home are re-checked on every visit; manifest starts at the v4 home", async () => {
  const { Store } = await import("../server/store.mjs");
  const { createApp } = await import("../server/index.mjs");
  const server = createApp(new Store());
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const origin = "http://127.0.0.1:" + server.address().port;
  try {
    for (const p of ["/sw.js", "/manifest.webmanifest", "/"]) {
      const r = await fetch(origin + p);
      assert.equal(r.headers.get("cache-control"), "no-cache", p);
    }
    const m = JSON.parse(readFileSync("public/manifest.webmanifest", "utf8"));
    assert.equal(m.start_url, "/");
  } finally {
    server.closeAllConnections();
    await new Promise((r) => server.close(r));
  }
});
