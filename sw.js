/* ReKiL アプリ共通（v4：すぐ反映。CDNの保存分も通らない）
   2026-12-08 代表の希望「アプリの更新がすぐ反映されるように」
   ・画面（HTML）とスクリプト・CSS・JSON は「ネット優先」：開いたら必ず最新を取りにいく（取れたら保存しなおす）
     ネットが遅い（2.5秒以上）・電波なしのときだけ、前に保存したものを表示する（電波がなくても開ける）
   ・アイコン・画像・PDF だけは保存分をすぐ表示し、裏で最新に入れ替える
   ・Apps Script などほかのサイトへの通信（データの送受信）は対象外 */
const C = "rekil-shell-v4";
self.addEventListener("install", e => self.skipWaiting());
self.addEventListener("activate", e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k !== C).map(k => caches.delete(k)))).then(() => self.clients.claim())
));
const plain = u => { const x = new URL(u); x.search = ""; x.hash = ""; return x.href; };
async function fromNet(r, key, bust){
  // ブラウザ・CDNの古い保存を使わず、必ず公開中の最新を取る
  // v4（2026-12-11 代表「反映が遅い、直ぐに反映されるように。全てにおいて」）：GitHub Pages の配信サーバー（CDN）は最大10分前の分を返すことがあるので、
  // 画面・スクリプト・データは毎回URLの末尾に一度きりの印（?__t=時刻）を付けて、CDNの保存分も通らずに取りにいく
  let url = r.url;
  if(bust){ const x = new URL(r.url); x.searchParams.set("__t", Date.now().toString(36)); url = x.href; }
  const res = await fetch(r.mode === "navigate" ? new Request(url, {cache:"no-store", credentials:"same-origin"}) : (bust ? new Request(url, {cache:"no-store", credentials:r.credentials, headers:r.headers}) : new Request(r, {cache:"no-store"})));
  if(res.ok && res.type === "basic"){ const cp = res.clone(); caches.open(C).then(c => c.put(key, cp)); }
  return res;
}
/* 送った瞬間に反映（2026-12-29 代表「変更後、瞬時に反映」）：公開（GitHub Pages）が終わるまで1分近くかかるので、
   lib/live.js から新しい番号を知らされたら、公開が追いつくまでの間だけ、同じリポジトリの元の置き場所（raw）から出す。
   だめなら公開側から出す。追いついたら（公開の ver.json が同じ番号以上）やめる。長くても20分でやめる */
const ROOT = new URL("./", self.location.href).href, RAW = "https://raw.githubusercontent.com/Shouki1103/rekil-stock/", FK = ROOT + "__fast";
const TYPE = {html:"text/html", js:"text/javascript", css:"text/css", json:"application/json", webmanifest:"application/manifest+json"};
let fast, seen = 0;
const setFast = async v => { fast = v; const c = await caches.open(C); return v ? c.put(FK, new Response(JSON.stringify(v))) : c.delete(FK); };
async function getFast(){
  if(fast === undefined){ const m = await caches.match(FK); fast = m ? await m.json() : null; }
  if(!fast) return null; const now = Date.now();
  if(now - fast.at > 12e5){ await setFast(null); return null; }
  if(now - fast.at > 2e4 && now - seen > 4000){ seen = now; fetch(ROOT + "ver.json?__t=" + now, {cache:"no-store"}).then(r => r.json()).then(j => { if(fast && +j.v >= +fast.v) return setFast(null); }).catch(()=>{}); }
  return fast;
}
self.addEventListener("message", e => { const v = e.data && e.data.rekilFast; if(!v || !/^[0-9a-f]{40}$/.test(v.sha)) return; e.waitUntil(setFast({v:String(v.v), sha:v.sha, at:Date.now()}).then(() => e.ports[0] && e.ports[0].postMessage(1))); });
async function fromRaw(key, f){
  let p = key.slice(ROOT.length); if(!p || p.endsWith("/")) p += "index.html"; const t = TYPE[(p.match(/\.(\w+)$/) || [])[1]]; if(!t) throw 0;
  const res = await fetch(RAW + f.sha + "/" + p, {credentials:"omit"}); if(!res.ok) throw 0;
  const out = new Response(await res.blob(), {status:200, headers:{"Content-Type":t + "; charset=utf-8"}}), cp = out.clone(); caches.open(C).then(c => c.put(key, cp)); return out;
}
const cached = (r, key) => caches.match(key).then(m => m || caches.match(r, {ignoreSearch:true}));
self.addEventListener("fetch", e => {
  const r = e.request, u = new URL(r.url);
  if(r.method !== "GET" || u.origin !== location.origin) return;
  const key = plain(r.url);
  const media = /\.(png|jpe?g|gif|webp|svg|ico|pdf|woff2?)$/i.test(u.pathname);
  if(!media){   // 画面・スクリプト・データ：ネット優先（遅いときだけ保存分）
    e.respondWith(new Promise(resolve => {
      let done = false;
      const isVer = key === ROOT + "ver.json", live = isVer || !key.startsWith(ROOT) ? Promise.resolve(null) : getFast().catch(() => null);
      const net = live.then(f => f ? fromRaw(key, f).catch(() => fromNet(r, key, true)) : fromNet(r, key, true));
      const t = setTimeout(() => cached(r, key).then(m => { if(m && !done){ done = true; resolve(m); } }), 2500);
      net.then(res => { if(!done){ done = true; clearTimeout(t); resolve(res); } })
         .catch(() => cached(r, key).then(m => { if(!done){ done = true; clearTimeout(t); resolve(m || caches.match(new URL("./", r.url).href).then(x => x || Response.error())); } }));
    }));
    return;
  }
  // アイコン・画像・PDF：保存分をすぐ返し、裏で最新に入れ替える
  e.respondWith(caches.match(key).then(m => {
    const net = fromNet(r, key).catch(() => m);
    if(m){ e.waitUntil(net.catch(()=>{})); return m; }
    return net;
  }));
});
