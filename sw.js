/* ReKiL アプリ共通（v2：サクサク起動）
   ・画面（HTML・JS・アイコン）は、前に保存したものをすぐ表示し、裏で最新を取ってきて保存しなおす（次に開いたときは最新）
   ・アプリ側の更新チェック（?v=… や cache:no-store の読み込み）は必ずネットから取り、保存も更新する
   ・Apps Script などほかのサイトへの通信（データの送受信）は対象外 */
const C = "rekil-shell-v2";
self.addEventListener("install", e => self.skipWaiting());
self.addEventListener("activate", e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k !== C).map(k => caches.delete(k)))).then(() => self.clients.claim())
));
const plain = u => { const x = new URL(u); x.search = ""; x.hash = ""; return x.href; };
async function fromNet(r, key){
  const res = await fetch(r);
  if(res.ok && res.type === "basic"){ const cp = res.clone(); caches.open(C).then(c => c.put(key, cp)); }
  return res;
}
self.addEventListener("fetch", e => {
  const r = e.request, u = new URL(r.url);
  if(r.method !== "GET" || u.origin !== location.origin) return;
  const key = plain(r.url);
  // データのJSON（夜の自動更新などで変わる）は常にネット優先
  const fresh = u.search || r.cache === "no-store" || r.cache === "reload" || u.pathname.endsWith("/sw.js") || u.pathname.endsWith(".json");
  if(fresh){   // 更新チェック・バージョン付きの読み込み：ネット優先（取れなければ保存分）
    e.respondWith(fromNet(r, key).catch(() => caches.match(key).then(m => m || caches.match(r, {ignoreSearch:true}))));
    return;
  }
  // ふだんの表示：保存分をすぐ返し、裏で最新に入れ替える
  e.respondWith(caches.match(key).then(m => {
    const net = fromNet(r, key).catch(() => m || caches.match(new URL("./", r.url).href));
    if(m){ e.waitUntil(net.catch(()=>{})); return m; }
    return net;
  }));
});
