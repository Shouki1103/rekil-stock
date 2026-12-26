/**
 * ReKiL セカスト店舗別：ヤフオクの「セカンドストリート ヤフオク!店」の一覧を、アプリに渡す中継
 * アプリで押したときだけ読む。同じ条件は10分は読み直さない（サイトに負担をかけないため）。ログインはしない。読むだけ。
 * 入れ方：1. script.google.com で新しいプロジェクト → 全部貼り付けて保存
 *         2. test を1回実行して「外部サービスへの接続」を許可する
 *         3. デプロイ → 新しいデプロイ → ウェブアプリ（次のユーザーとして実行：自分／アクセスできるユーザー：全員）
 *         4. 出てきたURLを sekast/index.html の FEED に入れる
 */
const SITE = "https://auctions.yahoo.co.jp", SELLER = "/seller/D4E9yv6YsXTS9oCTzTgUa8hc8Dosu";
function doGet(e){ let r; try{ r = main_(e.parameter || {}); }catch(err){ r = {ok:false, error:String(err.message || err).slice(0, 100)}; }
  return ContentService.createTextOutput(JSON.stringify(r)).setMimeType(ContentService.MimeType.JSON); }
function main_(q){
  const c = CacheService.getScriptCache();
  if(q.id){ if(!/^[a-z]?\d{8,12}$/.test(q.id)) throw new Error("bad_id"); const k = "i" + q.id, h = c.get(k); if(h) return JSON.parse(h); const r = item_(q.id); c.put(k, JSON.stringify(r), 600); return r; }
  const p = String(q.p || ""), ok = p.length > 2 && p.length < 80 && /^\d{4,12}$/.test(q.auccat) && /^(22|23|14)$/.test(q.loc_cd) && /^\d{1,5}$/.test(q.b || "1") && /^(new|cbids)$/.test(q.s1 || "new") && /^[ad]$/.test(q.o1 || "d");
  if(!ok) throw new Error("bad_query");
  const qs = `p=${encodeURIComponent(p)}&f=0x4&auccat=${q.auccat}&loc_cd=${q.loc_cd}&s1=${q.s1 || "new"}&o1=${q.o1 || "d"}&n=50&b=${q.b || 1}`;
  const k = "l" + Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, qs)), h = c.get(k); if(h) return JSON.parse(h);
  const pg = page_(SITE + SELLER + "?" + qs), l = pg ? pg.search.items.listing : {};
  const r = {ok:true, n:l.totalResultsAvailable || 0, items:(l.items || []).map(a => ({id:a.auctionId, t:a.title, p:a.buyNowPrice || a.price, i:((a.imageUrl || "").match(/image\/(dr\d+\/.*?\.(?:jpg|jpeg|png))/i) || [])[1] || a.imageUrl}))};
  c.put(k, JSON.stringify(r), 600); return r;
}
function item_(id){
  const r = get_(SITE + "/jp/auction/" + id), code = r.getResponseCode();
  if(code === 404) return {ok:true, end:"ページなし"}; if(code !== 200) throw new Error("http_" + code);
  const a = data_(r.getContentText()).item.detail.item, end = a.status && a.status !== "open" || new Date(a.endTime) < new Date();
  const s = String(a.descriptionHtml || "").replace(/<[^>]*>/g, " ").replace(/&nbsp;|\s+/g, " ").match(/商品は\s*(\S+店)\s*の店頭/);
  return {ok:true, p:a.taxinBidorbuy || a.taxinPrice || a.price, end: end ? "終了・売り切れ" : "", s: s ? s[1].replace(/^セカンドストリート/, "") : ""};
}
/* ヤフオク側の一時的な不調（500番台）だけ、少し待って1回だけ読み直す */
function get_(url){ const o = {muteHttpExceptions:true}; let r = UrlFetchApp.fetch(url, o); if(r.getResponseCode() >= 500){ Utilities.sleep(1500); r = UrlFetchApp.fetch(url, o); } return r; }
/* 0件のとき、ヤフオクは 404 を返す */
function page_(url){ const r = get_(url); if(r.getResponseCode() === 404) return null; if(r.getResponseCode() !== 200) throw new Error("http_" + r.getResponseCode()); return data_(r.getContentText()); }
function data_(html){ const m = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/); if(!m) throw new Error("no_data"); return JSON.parse(m[1]).props.pageProps.initialState; }
/* 見るだけの確認 */
function test(){ const r = main_({p:'"セカンドストリート藤枝店"', auccat:"23176", loc_cd:"22"}); Logger.log(r.n + "件 " + JSON.stringify(r.items[0])); Logger.log(JSON.stringify(main_({id:r.items[0].id}))); }
