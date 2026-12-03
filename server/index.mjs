import {homepageRequest,homepageFile,v3Api,sectionRequest,renderSectionHtml} from './v3-home.mjs';
import {accessLevel,checkAccess} from './access.mjs';
import {shopOffers,saveMenu,saveShopCoupon,setShopCouponStatus,publicShopOffers,issueShopCoupon,redeemShopCoupon,myShopVouchers,adminShopCoupons,adminSetShopCouponStatus} from './shop-offers.mjs';
import {distinctEvents} from '../shared/event-identity.ts';
import http from "node:http";
import { readFileSync, mkdirSync, existsSync, statSync } from "node:fs";
import { resolve, extname, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { Store, ServiceError, coupons, areas, cities } from "./store.mjs";
import { recommend, calculate } from "../shared/engine.ts";
import { recommendationResponse } from './recommendation.mjs';
import { extract } from "./ai.mjs";
import { AuthService } from "./auth.mjs";
import { androidAssociation } from "../shared/android-app.mjs";
import { fetchOpenApi, openApiSources, festivalHero } from "./busan-openapi.mjs";
import { syncTourismCatalog, syncLiveEvents, loadInitialCatalog, ingestPublicContent } from './tourism-catalog.mjs';
import { boardPosts, saveBoardPost } from './boards.mjs';
import { nearbyShops } from './nearby.mjs';
import { exhibitionLocation } from './exhibition-location.mjs';
import { locationCandidates } from './location-candidates.mjs';
import { kopisPerformances, kopisDetail } from './kopis.mjs';
import { renderPageMetadata, pageMetadata } from '../shared/page-metadata.ts';
import {publicSearchContent,searchSitemap,searchRss} from '../shared/search-content.ts';
import {growthConfig,saveGrowthConfig} from './growth.mjs';
import {affiliateConfig,saveAffiliate,suggestAffiliateMatches,reviewAffiliate,publicAffiliateOffers} from './affiliates.mjs';
import {operationsStatus,contentBackup} from './operations.mjs';
import {
  ownBusiness,
  submitBusiness,
  listBusinesses,
  reviewBusiness,
} from "./businesses.mjs";
import {
  testPayment,
  rewardProgress,
  claimReward,
  adminRewards,
  updateReward,
} from "./rewards.mjs";
import {
  operatorListings,
  publicListings,
  saveListing,
  reviewListing,
  archiveListing,
  ListingError,
} from "./listings.mjs";
function workspaceDenied(area) {
  const ko = area === "admin"
    ? ["관리자만 볼 수 있는 페이지예요", "관리자 계정으로 로그인한 뒤 다시 열어 주세요."]
    : ["승인된 가게만 이용할 수 있어요", "입점 신청이 승인되면 이 페이지에서 메뉴와 쿠폰을 관리할 수 있습니다."];
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>NOWRO Korea</title></head><body style="font-family:system-ui,sans-serif;max-width:560px;margin:15vh auto;padding:0 20px;color:#0e2236"><h1 style="font-size:22px">${ko[0]}</h1><p>${ko[1]}</p><p><a href="/ko/?tab=TODAY&amp;login=1${area === "partner" ? "&amp;account=partner" : ""}">로그인 / Sign in</a> · <a href="/ko/">홈 / Home</a></p></body></html>`;
}
export function createApp(store, options = {}) {
  const auth = options.auth || new AuthService(store);
  const limiter = new Map();
  const preview =
    options.preview ?? process.env.ENABLE_LOCAL_OPERATOR_PREVIEW === "true";
  return http.createServer(async (req, res) => {
    const url = new URL(req.url, "http://localhost");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    res.setHeader("Cache-Control", "no-store");
    const send = (status, data) => {
      res.writeHead(status, {
        "Content-Type": "application/json; charset=utf-8",
      });
      res.end(JSON.stringify(data));
    };
    try {
      if(await v3Api(req,url,send))return;
      if(req.method==='GET'&&['/sitemap.xml','/feed.xml'].includes(url.pathname)){
        res.writeHead(200,{'Content-Type':'application/xml; charset=utf-8'});
        const posts=boardPosts(store);return res.end(url.pathname==='/sitemap.xml'?searchSitemap(posts):searchRss(posts));
      }
      if (req.method === "GET" && url.pathname === "/api/health")
        return send(200, { ok: true });
      if (req.method === 'GET' && url.pathname === '/api/festival-hero') return send(200, await festivalHero());
      if (
        req.method === "GET" &&
        url.pathname === "/.well-known/assetlinks.json"
      ) {
        try {
          return send(
            200,
            androidAssociation(
              process.env.ANDROID_APP_ID,
              process.env.ANDROID_SHA256_FINGERPRINTS,
            ),
          );
        } catch {
          return send(404, { error: "ANDROID_ASSOCIATION_NOT_CONFIGURED" });
        }
      }
      if (!url.pathname.startsWith("/api/")) {
        const root = resolve("dist");
        // Workspaces: /admin only for admins, /partner only for approved shops.
        const area = /^\/admin(\/|$)/.test(url.pathname) ? "admin" : /^\/partner(\/|$)/.test(url.pathname) ? "partner" : "";
        if (area && existsSync(resolve(root, "index.html"))) {
          const cookie = req.headers.cookie?.split(";").map((v) => v.trim()).find((v) => v.startsWith("nowro="))?.slice(6);
          let viewer = cookie ? store.session(cookie) : null;
          if (viewer && viewer.id === cookie) { try { viewer = await auth.resolve(viewer); } catch { viewer = null; } } else viewer = null;
          const allowed = area === "admin" ? viewer?.role === "admin" : viewer?.role === "partner" && String(viewer.place_id || "").startsWith("business-");
          if (!allowed) {
            res.writeHead(403, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
            return res.end(workspaceDenied(area));
          }
          res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
          return res.end(readFileSync(resolve(root, "index.html")));
        }
        const section = sectionRequest(url);
        if (section && existsSync(resolve(root, "web/v4/page.html"))) {
          res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-cache" });
          return res.end(renderSectionHtml(readFileSync(resolve(root, "web/v4/page.html"), "utf8"), section));
        }
        let file = homepageRequest(url)?resolve(root,homepageFile()):resolve(root, "." + decodeURIComponent(url.pathname));
        if(existsSync(file)&&statSync(file).isDirectory()&&file.startsWith(resolve(root,"web")+sep))file=resolve(file,"index.html");
        if (file !== root && !file.startsWith(root + sep))
          throw new ServiceError("NOT_FOUND", 404);
        if (!existsSync(file) || !statSync(file).isFile())
          file = resolve(root, "index.html");
        if (!existsSync(file))
          return send(404, {
            error: "Run npm run dev or npm run build first.",
          });
        const types = {
          ".html": "text/html",
          ".js": "text/javascript",
          ".mjs": "text/javascript",
          ".css": "text/css",
          ".svg": "image/svg+xml",
          ".png": "image/png",
          ".webp": "image/webp",
          ".jpg": "image/jpeg",
          ".jpeg": "image/jpeg",
          ".txt": "text/plain; charset=utf-8",
          ".xml": "application/xml; charset=utf-8",
          ".json": "application/json; charset=utf-8",
          ".ico": "image/x-icon",
          ".webmanifest": "application/manifest+json",
        };
        res.writeHead(200, {
          "Content-Type": types[extname(file)] || "application/octet-stream",
          // The service worker and manifest must be re-checked on every visit so
          // phones pick up a new worker (and the v4 home) without clearing data.
          "Cache-Control": file.endsWith("index.html") || /[\\/](sw\.js|manifest\.webmanifest|offline\.html)$/.test(file)
            ? "no-cache"
            : "public,max-age=3600",
        });
        if(file.startsWith(resolve(root,'web')+sep))return res.end(readFileSync(file));
        if(file.endsWith('index.html')){
          const posts=boardPosts(store),raw=readFileSync(file,'utf8');
          const html=pageMetadata(url).noindex?raw:raw.replace('<div id="root"></div>','<div id="root">'+publicSearchContent(url,posts)+'</div>');
          return res.end(renderPageMetadata(html,url,{posts,growth:growthConfig(store)}));
        }
        return res.end(readFileSync(file));
      }
      const cookie = req.headers.cookie
        ?.split(";")
        .map((s) => s.trim())
        .find((s) => s.startsWith("nowro="))
        ?.slice(6);
      let s = store.session(cookie);
      const setCookie = (session) =>
        res.setHeader(
          "Set-Cookie",
          `nowro=${session.id}; HttpOnly; SameSite=Strict; Path=/; Max-Age=604800${process.env.NODE_ENV === "production" ? "; Secure" : ""}`,
        );
      if (url.pathname !== "/api/auth/logout") {
        try {
          s = await auth.resolve(s);
        } catch (e) {
          if (
            e instanceof ServiceError &&
            e.message === "AUTH_SESSION_EXPIRED"
          ) {
            store.db.prepare("DELETE FROM sessions WHERE id=?").run(s.id);
            s = store.session();
            setCookie(s);
            // An expired sign-in must not block signing in again or reading
            // status: continue as a guest instead of failing the request.
            if (url.pathname !== "/api/status" && !url.pathname.startsWith("/api/auth/")) throw e;
          } else throw e;
        }
      }
      if (s.id !== cookie)
        res.setHeader(
          "Set-Cookie",
          `nowro=${s.id}; HttpOnly; SameSite=Strict; Path=/; Max-Age=604800${process.env.NODE_ENV === "production" ? "; Secure" : ""}`,
        );
      const local = ["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(
        req.socket.remoteAddress,
      );
      let body = {};
      if (req.method !== "GET") {
        if (req.headers["x-nowro-request"] !== "1")
          throw new ServiceError("CSRF", 403);
        const origin = req.headers.origin;
        if (
          origin &&
          new URL(origin).host !== req.headers.host &&
          !(local && origin === "http://127.0.0.1:5173")
        )
          throw new ServiceError("CSRF", 403);
        const key = s.user_id + ":" + url.pathname,
          now = Date.now();
        const bucket = limiter.get(key) || { at: now, n: 0 };
        if (now - bucket.at > 60000) {
          bucket.at = now;
          bucket.n = 0;
        }
        if (++bucket.n > 60) throw new ServiceError("RATE_LIMIT", 429);
        limiter.set(key, bucket);
        let raw = "";
        for await (const chunk of req) {
          raw += chunk;
          if (
            Buffer.byteLength(raw) >
            (url.pathname === "/api/business/application" || url.pathname === "/api/operator/listings/save" || url.pathname === "/api/operator/site-content" ? 4500000 : 32000)
          )
            throw new ServiceError("TOO_LARGE", 413);
        }
        try {
          body = JSON.parse(raw || "{}");
        } catch {
          throw new ServiceError("INVALID_JSON");
        }
      }
      const route = req.method + " " + url.pathname;
      // Access table (server/access.mjs) is checked before any handler runs.
      const denied = checkAccess(accessLevel(req.method, url.pathname), s, !!auth.account(s));
      if (denied) throw new ServiceError(denied[1], denied[0]);
      let out;
      if (req.method === "GET" && url.pathname.startsWith("/api/openapi/")) {
        const type = url.pathname.slice("/api/openapi/".length);
        if (type !== "sources") {const feed=await fetchOpenApi(type,{res_no:url.searchParams.get('res_no')});return send(200,{...feed,items:ingestPublicContent(store,areas,type,['exhibitions','ocean','festivals','theatre'].includes(type)?distinctEvents(feed.items||[]):feed.items||[])});}
      }
      switch (route) {
        case "GET /api/business/application":
          out = { application: ownBusiness(store, s) };
          break;
        case "POST /api/business/application":
          out = { application: submitBusiness(store, s, body) };
          break;
        case "GET /api/operator/businesses":
          out = { applications: listBusinesses(store, s) };
          break;
        case "POST /api/operator/businesses/review":
          out = { application: reviewBusiness(store, s, body) };
          break;
        case "POST /api/auth/request":
          out = await auth.request(s, body);
          break;
        case "POST /api/auth/verify": {
          s = await auth.verify(s, body);
          setCookie(s);
          out = { authenticated: true };
          break;
        }
        case "POST /api/auth/oauth": {
          s = await auth.oauth(s, body);
          setCookie(s);
          console.info("auth_ok", "oauth", s.role);
          out = { authenticated: true };
          break;
        }
        case "POST /api/auth/link-preview":
          out = await auth.previewLink(s, body);
          break;
        case "POST /api/auth/link-confirm": {
          s = await auth.verifyLink(s, body);
          setCookie(s);
          out = { authenticated: true };
          break;
        }
        case "POST /api/auth/logout": {
          s = await auth.logout(s);
          setCookie(s);
          out = { ok: true };
          break;
        }
        case "GET /api/rewards":
          out = rewardProgress(store, s);
          break;
        case "POST /api/rewards/claim":
          out = claimReward(store, s, body);
          break;
        case "GET /api/operator/rewards":
          out = { orders: adminRewards(store, s) };
          break;
        case "POST /api/operator/rewards/update":
          out = updateReward(store, s, body);
          break;
        case "POST /api/payments/test":
          if (!preview || !local)
            throw new ServiceError("PREVIEW_DISABLED", 403);
          out = testPayment(store, s, body);
          break;
        case "GET /api/shop": {
          const link = (value) => {
            try {
              const u = new URL(value);
              return u.protocol === "https:" && !u.username && !u.password
                ? u.href
                : null;
            } catch {
              return null;
            }
          };
          out = {
            discount: link(process.env.DISCOUNT_SHOP_URL),
            goods: link(process.env.GOODS_SHOP_URL),
            register: link(process.env.TICKET_REGISTER_URL),
          };
          break;
        }
        case "GET /api/listings":
          out = { listings: publicListings(store.db) };
          break;
        case "GET /api/operator/listings":
          out = { listings: operatorListings(store.db, s) };
          break;
        case "POST /api/operator/listings/save":
          out = saveListing(store, s, body);
          break;
        case "POST /api/operator/listings/review":
          out = reviewListing(store, s, body);
          break;
        case "POST /api/operator/listings/archive":
          out = archiveListing(store, s, body);
          break;
        case "GET /api/status":
          out = {
            mode: "local-sample",
            ai: !!(process.env.OPENAI_API_KEY && process.env.OPENAI_MODEL),
            supabase: false,
            operatorPreview: preview && local && !auth.account(s),
            session: {
              role: s.role,
              authenticated: !!auth.account(s),
              email: auth.account(s)?.email || null,
              shopLinked: s.role === "partner" && String(s.place_id || "").startsWith("business-"),
            },
            canTravel:
              s.role === "traveler" ||
              (s.role === "partner" && !!auth.account(s)),
            authConfigured: auth.enabled,
            googleAuthUrl: auth.googleAuthUrl || null,
            authEmailMode: auth.redirect ? "link" : "code",
            dataBackend: "sqlite",
            retentionDays: 7,
          };
          break;
        case "GET /api/site-content":
          out = { content: store.siteContent() };
          break;
        case 'GET /api/growth-config': {
          const config=growthConfig(store);out={gaId:config.gaId,enabled:config.enabled};break;
        }
        case 'GET /api/affiliate-offers':
          out={offers:publicAffiliateOffers(store,(url.searchParams.get('places')||'').split(',').filter(Boolean),url.searchParams.get('placement')||'activity')};break;
        case 'GET /api/operator/affiliates':
          if(s.role!=='admin')throw new ServiceError('FORBIDDEN',403);
          out={...affiliateConfig(store),areas,places:store.catalog().filter(p=>p.published&&!p.sample)};break;
        case 'POST /api/operator/affiliates/save':
          out={offer:saveAffiliate(store,s,body)};break;
        case 'POST /api/operator/affiliates/suggest':
          out=suggestAffiliateMatches(store,s);break;
        case 'POST /api/operator/affiliates/review':
          out=reviewAffiliate(store,s,body);break;
        case 'GET /api/operator/growth':
          if(s.role!=='admin')throw new ServiceError('FORBIDDEN',403);
          out=growthConfig(store);break;
        case 'GET /api/operator/operations':
          out=operationsStatus(store,s,auth);break;
        case 'GET /api/operator/content-backup':
          out=contentBackup(store,s);break;
        case 'POST /api/operator/growth':
          out=saveGrowthConfig(store,s,body);break;
        case 'GET /api/boards':
          out = {posts:boardPosts(store)};
          break;
        case 'GET /api/nearby':
          out = await nearbyShops(store,areas,Number(url.searchParams.get('lat')),Number(url.searchParams.get('lng')));
          break;
        case 'GET /api/location-candidates':
          out=await locationCandidates(url.searchParams.get('title'));
          break;
        case 'GET /api/exhibition-location': {
          const id=url.searchParams.get('id');out=await exhibitionLocation(id);
          if(out.location){const base=(await fetchOpenApi('exhibitions')).items?.find(p=>String(p.res_no)===id);if(base){const [item]=ingestPublicContent(store,areas,'exhibitions',[{...base,...out.location,UC_SEQ:id,MAIN_TITLE:base.title,USAGE_DAY_WEEK_AND_TIME:[base.op_st_dt,base.op_ed_dt].filter(Boolean).join(' – ')}]);out.location={...out.location,routePlaceId:item.routePlaceId};}}
          break;
        }
        case 'GET /api/performances': {
          if(process.env.KOPIS_API_KEY) { out=await kopisPerformances(); out={...out,items:distinctEvents(out.items||[])}; break; }
          const ids = JSON.parse(store.db.prepare("SELECT value FROM config WHERE key='performance_ids'").get()?.value || '[]');
          const feeds = await Promise.all(ids.map(res_no => fetchOpenApi('theatre', {res_no})));
          const today = new Date(Date.now()+9*3600000).toISOString().slice(0,10);
          const items = feeds.flatMap(feed=>feed.items || []).filter(item=>item.title && (item.op_at === 'Y' || !item.op_ed_dt || item.op_ed_dt >= today));
          out = {items:distinctEvents(items),status:!ids.length?'setup_required':feeds.some(feed=>feed.status === 'ok')?'ok':'temporarily_unavailable'};
          break;
        }
        case 'GET /api/performance-detail':
          out=await kopisDetail(url.searchParams.get('id'));
          out={...out,items:ingestPublicContent(store,areas,'kopis',out.items||[])};
          break;
        case 'GET /api/operator/performance-ids':
          if(s.role!=='admin') throw new ServiceError('FORBIDDEN',403);
          out = {ids:JSON.parse(store.db.prepare("SELECT value FROM config WHERE key='performance_ids'").get()?.value || '[]')};
          break;
        case 'POST /api/operator/performance-ids':
          if(s.role!=='admin') throw new ServiceError('FORBIDDEN',403);
          if(!Array.isArray(body.ids) || body.ids.length>5 || body.ids.some(id=>typeof id!=='string'||!/^\d{1,20}$/.test(id))) throw new ServiceError('INVALID_PERFORMANCE_IDS',400);
          store.db.prepare('INSERT OR REPLACE INTO config(key,value) VALUES(?,?)').run('performance_ids',JSON.stringify([...new Set(body.ids)]));
          store.audit(s.user_id,'performance_ids_updated',{count:body.ids.length});
          out = {ok:true};
          break;
        case 'GET /api/operator/boards':
          if(s.role!=='admin') throw new ServiceError('FORBIDDEN',403);
          out = {posts:boardPosts(store,true)};
          break;
        case 'POST /api/operator/boards/save':
          out = {post:saveBoardPost(store,s,body)};
          break;
        case "GET /api/openapi/sources":
          out = { sources: openApiSources() };
          break;
        case "POST /api/operator/site-content":
          out = { content: store.updateSiteContent(s, body) };
          break;
        case "GET /api/catalog":
          if (process.env.KTO_KOREAN_API_KEY) await loadInitialCatalog(store, areas);
          out = {
            cities,
            areas,
            places: store.catalog().filter((p) => p.published && (preview || !p.sample)),
            coupons: coupons.map((c) => ({
              ...c,
              paused:
                store.db
                  .prepare("SELECT value FROM config WHERE key=?")
                  .get("paused:" + c.id)?.value === "true",
            })),
          };
          break;
        case "GET /api/wallet":
          out = store.wallet(s);
          break;
        case "POST /api/recommend":
          if (process.env.KTO_KOREAN_API_KEY) await Promise.all([syncTourismCatalog(store, areas), syncLiveEvents(store, areas)]);
          out = recommendationResponse(body.conditions,store.catalog().filter(p => !process.env.KTO_KOREAN_API_KEY || !p.sample));
          break;
        case "POST /api/recalculate": {
          const route = calculate(
            body.placeIds,
            body.conditions,
            store.catalog(),
          );
          if (!route) throw new ServiceError("INFEASIBLE_ROUTE");
          out = { route };
          break;
        }
        case "POST /api/trips":
          out = store.save(s, body);
          break;
        case "POST /api/trips/delete-many":
          out = store.deleteTrips(s, body.ids);
          break;
        case "POST /api/trips/delete":
          store.deleteTrip(s, body.id);
          out = { ok: true };
          break;
        case "GET /api/shop/offers":
          out = shopOffers(store, s);
          break;
        case "POST /api/shop/menu":
          out = saveMenu(store, s, body);
          break;
        case "POST /api/shop/coupons":
          out = saveShopCoupon(store, s, body);
          break;
        case "POST /api/shop/coupons/status":
          out = setShopCouponStatus(store, s, body);
          break;
        case "GET /api/shop/public-offers":
          out = publicShopOffers(store, url.searchParams.get("placeId"));
          break;
        case "GET /api/operator/shop-coupons":
          out = { coupons: adminShopCoupons(store, s) };
          break;
        case "POST /api/operator/shop-coupons/status":
          out = { coupons: adminSetShopCouponStatus(store, s, body) };
          break;
        case "GET /api/shop/my-vouchers":
          out = { vouchers: myShopVouchers(store, s) };
          break;
        case "POST /api/shop/coupons/issue":
          out = issueShopCoupon(store, s, body.couponId);
          break;
        case "POST /api/shop/coupons/redeem":
          out = redeemShopCoupon(store, s, body);
          break;
        case "POST /api/coupons/issue":
          out = store.issue(s, body.couponId);
          break;
        case "POST /api/coupons/redeem":
          out = store.redeem(s, body.voucherId, body.total);
          break;
        case "POST /api/coupons/pause":
          out = store.toggle(s, body.couponId, body.paused);
          break;
        case "POST /api/stamps/challenge":
          out = store.challenge(s, body.placeId, body.paymentId);
          break;
        case "POST /api/stamps/claim":
          out = store.stamp(s, body.token);
          break;
        case "GET /api/operator":
          out = store.operator(s);
          break;
        case "POST /api/operator/proposal":
          out = store.proposal(s, body.placeId, body.patch);
          break;
        case "POST /api/operator/approve":
          out = store.approve(s, body.id, body.approved);
          break;
        case "POST /api/preview-role":
          if (!preview || !local)
            throw new ServiceError("PREVIEW_DISABLED", 403);
          if (auth.account(s)) throw new ServiceError("PREVIEW_DISABLED", 403);
          out = { role: store.setPreviewRole(s, body.role).role };
          break;
        case "POST /api/consent":
          out = store.setConsent(s, body);
          break;
        case "GET /api/consent":
          out = store.db
            .prepare(
              "SELECT version,location_version locationVersion,analytics,location FROM consent WHERE user_id=?",
            )
            .get(s.user_id) || { analytics: 0, location: 0 };
          break;
        case "GET /api/consent/history":
          out = { history: store.consentHistory(s) };
          break;
        case "POST /api/events":
          out = store.event(s, body.name);
          break;
        case "POST /api/report":
          out = store.report(s, body.placeId, body.reason);
          break;
        case "POST /api/ai/extract":
          try {
            out = await extract(
              body.text,
              areas.map((a) => a.id),
              () => {
                const key = "ai:" + new Date().toISOString().slice(0, 10),
                  n = Number(
                    store.db
                      .prepare("SELECT value FROM config WHERE key=?")
                      .get(key)?.value || 0,
                  );
                if (n >= Number(process.env.OPENAI_DAILY_CALL_LIMIT || 50))
                  throw new ServiceError("AI_QUOTA", 429);
                store.db
                  .prepare("INSERT OR REPLACE INTO config VALUES (?,?)")
                  .run(key, String(n + 1));
              },
            );
          } catch {
            out = {
              connected: !!process.env.OPENAI_API_KEY,
              conditions: null,
              unavailable: true,
            };
          }
          break;
        default:
          throw new ServiceError("NOT_FOUND", 404);
      }
      send(200, out);
    } catch (e) {
      const known = e instanceof ServiceError || e instanceof ListingError;
      const validation = e.message === "INVALID_CONDITIONS";
      if (!known && !validation) console.error("request_failed", e.message);
      // Sign-in diagnostics for the Render log: route and error code only, never tokens or emails.
      if (url.pathname.startsWith("/api/auth/")) console.warn("auth_failed", url.pathname, e.message);
      send(known ? e.status : validation ? 400 : 500, {
        error: known || validation ? e.message : "SERVER_ERROR",
      });
    }
  });
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href
) {
  const host = process.env.HOST || "127.0.0.1";
  if (
    !["127.0.0.1", "localhost", "::1"].includes(host) &&
    !(
      process.env.DEPLOYMENT_MODE === "public-demo" &&
      host === "0.0.0.0" &&
      process.env.ENABLE_LOCAL_OPERATOR_PREVIEW !== "true"
    )
  ) {
    throw new Error(
      "Local sample server must bind to localhost. Configure and verify Supabase auth before public hosting.",
    );
  }
  const dir = resolve(process.env.DATA_DIR || ".data");
  mkdirSync(dir, { recursive: true });
  const store = new Store(resolve(dir, "nowro.sqlite"));
  store.purge();
  const interval = setInterval(() => store.purge(), 3600000);
  interval.unref();
  const server = createApp(store);
  server.listen(Number(process.env.PORT || 8787), host, () =>
    console.info(
      `NOWRO local server: http://${host}:${process.env.PORT || 8787}`,
    ),
  );
  process.on("SIGTERM", () =>
    server.close(() => {
      store.close();
      process.exit(0);
    }),
  );
}
