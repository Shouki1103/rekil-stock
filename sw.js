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
const cached = (r, key) => caches.match(key).then(m => m || caches.match(r, {ignoreSearch:true}));
self.addEventListener("fetch", e => {
  const r = e.request, u = new URL(r.url);
  if(r.method !== "GET" || u.origin !== location.origin) return;
  const key = plain(r.url);
  const media = /\.(png|jpe?g|gif|webp|svg|ico|pdf|woff2?)$/i.test(u.pathname);
  if(!media){   // 画面・スクリプト・データ：ネット優先（遅いときだけ保存分）
    e.respondWith(new Promise(resolve => {
      let done = false;
      const net = fromNet(r, key, true);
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
