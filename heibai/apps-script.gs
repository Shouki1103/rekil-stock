/**
 * ReKiL 併売の見張り（1分ごと）＋ 売れた商品をピックアップ待ちへ（picks_。2026-12-29）
 * 売れたメールを見つけたら、併売管理アプリ（__heibai）に「売れた」を付け、もう片方を止めるお願いをメールする。
 * 対象はアプリで「両方（併売）」にした商品だけ。サイトの出品には触らない（止めるのは人か、PCのClaude）。
 *
 * 入れ方：1. script.google.com で新しいプロジェクト → 全部貼り付けて保存
 *         2. プロジェクトの設定 → スクリプト プロパティ：PASSCODE（出品データと同じ）
 *         3. setup を1回実行して許可する（1分ごとのトリガーができる）
 * eBayの売れたメールには商品番号が無い（途中で切れた商品名と金額だけ）ので、登録した eBay の商品名の先頭と金額で照合する。
 * 1つに決まらないときは自動で決めず「要確認」のメールを送る。
 */
const API = "https://script.google.com/macros/s/AKfycbzzmGd5tUgSpmr-glVqyCmjSr-657mbbVy6HH7GS6jDQ5cHLWtHS0_qLxG9r3d6KjBXHg/exec";
const ROW_ID = "__heibai", APP = "https://shouki1103.github.io/rekil-stock/heibai/", MAIL_TO = "rekil.usedclothing@gmail.com";
const EBAY_QUERY = 'from:ebay@ebay.com subject:"You made the sale" newer_than:1d';
/* メルカリ：売れるとすぐ「【メルカリ】「商品名」の発送をお願いします」が届く（2026-12-25 1:53 の実物で確認。本文に「○○さんが購入しました」と m番号）。ゴミ箱に入っていても見つける */
const MERCARI_QUERY = 'in:anywhere from:no-reply@mercari.jp newer_than:1d {subject:"発送をお願いします" "さんが購入しました"}';
/* 取引完了・キャンセル・支払い未確認などのメールで「売れた」にしない */
const mSold_ = (subject, body) => /の発送をお願いします|さんが購入しました/.test(subject + body) && !/キャンセル|取引が完了|支払いが確認できない|評価/.test(subject);

function setup(){
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === "watch").forEach(t => ScriptApp.deleteTrigger(t));
  const p = PropertiesService.getScriptProperties();
  if(!p.getProperty("PASSCODE")) throw new Error("スクリプト プロパティに PASSCODE を入れてください");
  box_().forEach(n => seen_(n.id, true));                                            // 入れる前のメールでは動かさない
  ScriptApp.newTrigger("watch").timeBased().everyMinutes(1).create();
}
/* 見るだけの確認（何も書き換えない・メールも送らない） */
function check(){
  const its = items_(api_({action:"get"})).filter(t => !t.del);
  Logger.log("共有データ：読めました（登録 " + its.length + "件・見張る商品 " + its.filter(t => t.kind === "both" && !t.sold && !t.stopAt).length + "件）");
  Logger.log("eBayの売れたメール（1日以内）：" + GmailApp.search(EBAY_QUERY, 0, 20).length + "件 ／ メルカリ：" + GmailApp.search(MERCARI_QUERY, 0, 20).length + "件");
  Logger.log("1分ごとの見張り：" + ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === "watch").length + "個 ／ メールの残り送信数 " + MailApp.getRemainingDailyQuota());
}
/* Gmailを読む回数は1日に限りがある（2026-12-28〜29、毎分3時間分を全部開き直していて上限を超え、見張りが止まっていた）。
   だから ①検索は1分に1回だけ ②開くのは「前にうまくいった時刻」より後（10分重ねる）に届いた物だけ ③失敗したら間をあける。この形を崩さない */
const FROM = 1798448400;                                                             // これより前（2026-12-28 18:00）のメールは見ない
function box_(){
  const p = PropertiesService.getScriptProperties(), now = Math.floor(Date.now() / 1000), a = Math.max(FROM, now - 86400, (Number(p.getProperty("LASTOK")) || 0) - 600);
  const T = GmailApp.search('in:anywhere {from:ebay@ebay.com from:no-reply@mercari.jp} {subject:"You made the sale" subject:"発送をお願いします" "さんが購入しました"} after:' + a, 0, 100);
  return T.reduce((o, t) => o.concat(t.getMessages()), []).map(m => ({m, id:m.getId(), at:m.getDate().getTime(), site:/ebay\.com/i.test(m.getFrom()) ? "e" : "m"})).filter(n => n.at >= a * 1000).sort((x, y) => x.at - y.at);
}
function watch(){
  const lock = LockService.getScriptLock(); if(!lock.tryLock(1000)) return;   // 前の回がまだ動いていたら飛ばす
  const p = PropertiesService.getScriptProperties(), t0 = Math.floor(Date.now() / 1000); let f = {}; try{ f = JSON.parse(p.getProperty("FAIL") || "{}"); }catch(_){}
  try{
    if(f.next && t0 < f.next) return;
    const d = new Date(t0 * 1000 + 324e5); if(d.getUTCHours() < 7 && d.getUTCMinutes() % 5) return;        // 夜中（0〜7時）は5分ごと（1日の実行時間にも限りがある）
    const B = box_(); let bad = null;
    try{ picks_(B); }catch(e){ bad = e; }                                      // 失敗しても併売の見張りは続ける（次の回でやり直す）
    B.filter(n => !seen_(n.id)).forEach(n => { try{ handle_(n.m, n.site); seen_(n.id, true); }catch(e){ bad = e; } });   // 保存と連絡ができてから「見た」にする（失敗したら次の回でやり直す）
    stops_();                                                                   // 停止待ちが無ければ通信しない（軽く保つ）
    if(bad) throw bad;
    p.setProperty("LASTOK", String(t0)); if(f.n) p.deleteProperty("FAIL");
    if(!B.length) try{ ebPages_(); }catch(e){ console.error("番号：" + e.message); }                // 新しいメールが無い時に、eBayの出品ページの番号を少しずつ読む（毎日）
  }catch(e){ fail_(p, f, t0, e); throw e; }finally{ lock.releaseLock(); }
}
/* 失敗が続く時は 1分・2分…最大10分あける。30分うまくいかなければ、1日1回だけメールで知らせる（黙って止まらないように） */
function fail_(p, f, t0, e){
  f = {n:(f.n || 0) + 1, from:f.from || t0, warn:f.warn || 0, next:t0 + Math.min(600, 60 * ((f.n || 0) + 1)) - 20}; const w = t0 - f.from > 1800 && t0 - f.warn > 86400; if(w) f.warn = t0; p.setProperty("FAIL", JSON.stringify(f));
  if(w) MailApp.sendEmail(MAIL_TO, "【併売・見張り停止】売れたメールを読めていません", "売れたメールの見張り（併売の停止のお知らせ・ピックアップ待ちへの追加）が30分以上うまく動いていません。直るまでは、メルカリ・eBayのアプリで売れた商品を確かめてください。直るとその間の分も自動で入ります（1日以内の分）。\n\n理由：" + e.message);
}
function seen_(id, set){
  const p = PropertiesService.getScriptProperties(); let s = {}; try{ s = JSON.parse(p.getProperty("SEEN") || "{}"); }catch(_){}
  if(!set) return !!s[id];
  s[id] = Math.floor(Date.now() / 1000); Object.keys(s).forEach(k => { if(s[k] < Date.now() / 1000 - 3 * 86400) delete s[k]; });
  p.setProperty("SEEN", JSON.stringify(s)); return true;
}
function api_(body){
  body.pass = PropertiesService.getScriptProperties().getProperty("PASSCODE");
  const r = JSON.parse(UrlFetchApp.fetch(API, {method:"post", contentType:"text/plain", payload:JSON.stringify(body)}).getContentText());
  if(!r.ok) throw new Error("共有データ：" + r.error); return r;
}
const items_ = r => (((r.data || {}).lists || []).find(l => l.id === ROW_ID) || {}).items2 || [];
const norm_ = s => String(s || "").toLowerCase().replace(/\s+/g, " ").trim();

/* 出品中一覧（毎日更新）の今の商品名・価格に合わせる（登録のあとで商品名を変えたとき・一覧に無いうちに登録したとき用） */
function titles_(items){
  let L = [];
  try{ const d = JSON.parse(UrlFetchApp.fetch("https://shouki1103.github.io/rekil-stock/ebaylist/data.json?t=" + Date.now()).getContentText());
    items.forEach(t => { const x = d.items.find(i => String(i[0]) === t.e); if(x){ t.et = x[1]; t.ep = x[2]; } });
    L = d.items.filter(i => !items.some(t => t.e === String(i[0]))).map(i => ({et:i[1], ep:i[2]})); }catch(_){}
  return L;                                                                      // 併売していない出品中の商品（取り違え防止に使う）
}
/* 照合。others＝併売していない出品中の商品。戻り値 {hit:当てはまる登録, sure:1つに決まったか} */
function matchEbay_(items, others, subject, body){
  const head = norm_(String(subject).replace(/^.*?You made the sale for\s*/i, "").replace(/(\.\.\.|…)\s*$/, ""));
  const pr = String(body).match(/Sold:[\s|*]*\$\s*([\d,]+(?:\.\d+)?)/i), price = pr ? +pr[1].replace(/,/g, "") : 0;
  if(head.length < 12) return {hit:[], sure:false};
  const same = t => t.et && norm_(t.et).indexOf(head) === 0, c = items.filter(same), o = others.filter(same);
  if(!c.length && !o.length && !/Sold:[\s|*]*(US )?\$/i.test(String(body))){            // ほかの国の出品（ドイツは商品名がドイツ語）で売れた。単語が3つ以上同じ物を「要確認」にする
    const w = s => norm_(s).split(/[^a-z0-9]+/).filter(x => x.length > 2), hw = w(head);
    return {hit: items.filter(t => { const tw = w(t.et); return hw.filter(x => tw.indexOf(x) >= 0).length >= 3; }), sure:false};
  }
  if(!c.length) return {hit:[], sure:false};
  if(c.length + o.length === 1) return {hit:c, sure:true};
  const cp = c.filter(t => price && +t.ep === price), op = o.filter(t => price && +t.ep === price);
  if(cp.length === 1 && !op.length) return {hit:cp, sure:true};                   // 金額で1つに絞れた
  return {hit:c, sure:false};                                                    // 値下げ・オファーで金額が違うことがあるので、決めずに確認へ
}
function matchMercari_(items, subject, body){
  const ids = String(subject + "\n" + body).match(/m\d{9,13}/g) || [];
  return items.filter(t => t.m && ids.indexOf(t.m) >= 0);
}
function handle_(msg, site){
  const all = items_(api_({action:"get"})), 
    /* 併売ガード（PC）が先に「売れた」を付けた商品も、まだメールしていなければ対象に入れる（2026-12-26 代表「メールでも、止める商品のURLが届くように」） */
    byGuard = t => t.sold === site && t.soldBy === "自動停止" && Date.now() - (+t.upd || 0) < 6 * 36e5 && !seen_("mail:" + t.id),
    live = all.filter(t => t.kind === "both" && !t.del && ((!t.sold && !t.stopAt) || byGuard(t)));
  const others = site === "e" ? titles_(live) : [];
  const body = msg.getPlainBody() + "\n" + msg.getBody().replace(/<[^>]+>/g, " "), subject = msg.getSubject();
  if(site === "m" && !mSold_(subject, body)) return;
  const mm = site === "m" ? matchMercari_(live, subject, msg.getPlainBody() + "\n" + msg.getBody()) : null;
  const res = mm ? {hit:mm, sure:mm.length === 1} : matchEbay_(live, others, subject, body), g = res.hit.filter(byGuard);
  if(g.length === 1){ res.hit = g; res.sure = true; }                             // 併売ガードが注文の商品番号で確かめた物があれば、それに決める
  const hit = res.hit;
  if(!hit.length) return;                                                        // 併売していない商品
  const from = site === "e" ? "eBay" : "メルカリ", to = site === "e" ? "メルカリ" : "eBay";
  const at = Utilities.formatDate(msg.getDate(), "Asia/Tokyo", "yyyy-MM-dd HH:mm"), ot = t => other_(t, site), url = t => url_(t, site), nm = name_;
  if(res.sure){
    if(!hit[0].sold) save_(hit[0].id, {sold:site, soldAt:at, soldBy:"見張り", chk:""});
    mail_(hit[0], site, at, "");
    if(!hit[0].stopAt) pend_(p => { p[hit[0].id] = Date.now(); });               // 止まったら「止めました」を送る（もう止まっていれば上のメールで知らせ済み）
    seen_("mail:" + hit[0].id, true);
  }else{
    hit.forEach(t => save_(t.id, {chk: at + " " + from + "で売れた商品の候補です"}));
    pend_(p => hit.forEach(t => { p[t.id] = Date.now(); }));                      // アプリで「売れた」を押したあと止まったら知らせる
    MailApp.sendEmail(MAIL_TO, "【併売・要確認】" + from + "で売れた商品が1つに決められません（候補" + hit.length + "件）",
      from + "で売れました（" + at + "）。似た名前の商品があり、どれか決められませんでした。\n\n元のメール：" + subject + "\n\n" +
      hit.map(t => "・" + nm(t) + (t.code ? "（管理番号 " + t.code + "）" : "") + "\n  " + to + "：" + url(t)).join("\n") +
      "\n\nアプリで、売れた商品の「" + from + "で売れた」を押してください。併売していない商品が売れただけのときは、そのままで大丈夫です。\n" + APP);
  }
}
const name_ = t => t.name || t.et || t.mt || "", other_ = (t, site) => site === "e" ? t.m : t.e;      // もう片方の番号（無い＝まだ出していない）
const url_ = (t, site) => !other_(t, site) ? (site === "e" ? "メルカリ" : "eBay") + "にはまだ出していません。下書きがあれば消してください。" : site === "e" ? "https://jp.mercari.com/item/" + t.m : "https://www.ebay.com/itm/" + t.e;
/* 「売れたので止めて」のメール。止める商品のURLを必ず入れる */
function mail_(t, site, at, head){
  const from = site === "e" ? "eBay" : "メルカリ", to = site === "e" ? "メルカリ" : "eBay", has = other_(t, site);
  MailApp.sendEmail(MAIL_TO, head + "【併売】" + from + "で売れました。" + to + (t.stopAt ? "は自動で止めました：" : has ? "をすぐ止めてください：" : "には出さないでください：") + name_(t),
    from + "で売れました（" + at + "）。\n\n商品：" + name_(t) + (t.code ? "（管理番号 " + t.code + "）" : "") +
    "\n\n■ " + (!has ? to : t.stopAt ? "止めた" + to + "の商品（念のため確かめてください）" : "止める" + to + "の商品") + "\n" + url_(t, site) +
    (t.stopAt ? "\n\n■ アプリ\n" : "\n\n■ 止めたらアプリで「止めた」を押す（併売ガードを本番で動かしているPCがあれば、数分で自動で止まります。アプリの「停止済み」を確かめてください）\n") + APP);
}
/* 停止待ちの控え（スクリプト プロパティ PEND。{登録のid: 売れたと分かった時刻}） */
function pend_(f){ const p = PropertiesService.getScriptProperties(); let o = {}; try{ o = JSON.parse(p.getProperty("PEND") || "{}"); }catch(_){}
  if(f){ f(o); p.setProperty("PEND", JSON.stringify(o)); } return o; }
/* 止め終わった商品を知らせる（2026-12-26 代表「止めた商品も都度メールで送って」）。
   停止待ちがある間だけ共有データを読む。最初の30分は毎分、そのあとは10分ごと、1日たったらやめる */
function stops_(){
  const o = pend_(), ids = Object.keys(o), now = Date.now(); if(!ids.length) return;
  if(!ids.some(id => now - o[id] < 30 * 6e4) && new Date().getMinutes() % 10) return;
  const its = items_(api_({action:"get"}));
  ids.forEach(id => { const t = its.find(x => x.id === id);
    if(t && !t.del && t.sold && t.stopAt){ stopMail_(t, ""); pend_(p => { delete p[id]; }); }
    else if(!t || t.del || now - o[id] > 864e5) pend_(p => { delete p[id]; });
    else if(now - o[id] > 10 * 6e4 && (t.sold || t.chk) && !seen_("warn:" + id + o[id])){ warnMail_(t, Math.round((now - o[id]) / 6e4)); seen_("warn:" + id + o[id], true); } });
}
/* 10分たっても止まっていないとき、1回だけ知らせる（PCが切れている・ログインが切れたなど） */
function warnMail_(t, min){ const s = t.sold || (/eBayで売れた/.test(t.chk || "") ? "e" : "m"), to = s === "e" ? "メルカリ" : "eBay";
  MailApp.sendEmail(MAIL_TO, "【併売・まだ止まっていません】" + to + "を手で止めてください：" + name_(t), "売れてから約" + min + "分たちましたが、" + to + "が止まったことを確かめられていません" + (t.sold ? "。" : "（要確認のままです）。") +
    "\n\n商品：" + name_(t) + (t.code ? "（管理番号 " + t.code + "）" : "") + "\n\n■ 止める" + to + "の商品" + (t.sold ? "" : "（売れたのがこの商品のとき）") + "\n" + url_(t, s) + "\n\n■ PCの電源・Chrome・メルカリとeBayのログインも確かめてください\n■ アプリ\n" + APP); }
function stopMail_(t, head){
  const from = t.sold === "e" ? "eBay" : "メルカリ", to = t.sold === "e" ? "メルカリ" : "eBay", auto = t.stopBy === "自動停止";
  MailApp.sendEmail(MAIL_TO, head + "【併売・停止済み】" + from + "で売れた → " + to + "を" + (auto ? "自動で" : "") + "止めました：" + name_(t),
    from + "で売れたので、" + to + "の出品を止めました" + (auto ? "（自動）" : "（アプリで「止めた」が押されました）") + "。\n\n商品：" + name_(t) + (t.code ? "（管理番号 " + t.code + "）" : "") +
    "\n売れた：" + from + "　" + (t.soldAt || "") + "\n止めた：" + to + "　" + t.stopAt + "\n\n■ 止めた" + to + "の商品\n" + url_(t, t.sold) + "\n\n■ アプリ\n" + APP);
}
/* メールの見本を送る（登録や出品には何もしない） */
function testMail(){ const at = Utilities.formatDate(new Date(), "Asia/Tokyo", "yyyy-MM-dd HH:mm");
  stopMail_({name:"見本の商品（実際には売れていません）", code:"0000", m:"m67520245897", e:"000000000000", sold:"e", soldAt:at, stopAt:at, stopBy:"自動停止"}, "【テスト】"); }
/* ---- 売れた商品（支払い済み）をピックアップ待ちに入れる（2026-12-29 代表） ----
   共有の行 __sold に足すだけ。棚・商品リスト・出品には触らない。アプリで「取り出した」を押した印は別の行（__soldx）で、ここでは読むだけ。
   決まりは tools/sold_pick.py と同じ（片方を直したら両方直す）。同じ商品・同じ注文は何度来ても1件 */
const PICK_M = /の発送をお願いします/;                                              // 「購入しました」だけ（コンビニ・ATM払い）はまだ支払い前なので入れない
function picks_(B){
  const p = PropertiesService.getScriptProperties(); let s = {}; try{ s = JSON.parse(p.getProperty("PSEEN") || "{}"); }catch(_){}
  const N = B.filter(n => !s[n.id]).map(n => ({m:n.m, id:n.id, at:n.at, s:n.site === "e" ? "eb" : "mc"})); if(!N.length) return;
  let L = []; if(N.some(n => n.s === "eb")) L = JSON.parse(UrlFetchApp.fetch("https://shouki1103.github.io/rekil-stock/ebaylist/data.json?t=" + Date.now()).getContentText()).items;
  const A = N.map(n => (n.s === "mc" ? pickM_ : pickE_)(n.m.getSubject(), n.m.getBody(), n.at, L)).filter(Boolean);
  if(A.length){
    const get = r => id => (((r.data || {}).lists || []).find(l => l.id === id) || {}).recs || []; let g = get(api_({action:"get"}));
    const have = {}; g("__sold").forEach(r => have[r.id] = 1); const add = A.filter(r => !have[r.id] && (have[r.id] = 1));
    add.forEach(r => { if(r.s === "eb" && r.l) r.no = ebNo_(r.l); });
    if(add.length){ g = get(api_({action:"get"})); const done = {}; g("__soldx").forEach(x => { if(x.done) done[x.id] = 1; });
      const recs = g("__sold").filter(r => !add.some(a => a.id === r.id)).concat(add).filter(r => !(done[r.id] && r.at < Date.now() - 14 * 864e5)).sort((a, b) => a.at - b.at).slice(-160);
      const b = get(api_({action:"save", list:{id:"__sold", auction:"cfg", status:"cfg", recs, items:[]}}))("__sold"); if(!add.every(a => b.some(r => r.id === a.id))) throw new Error("保存できませんでした"); }
  }
  const t = Math.floor(Date.now() / 1000); N.forEach(n => s[n.id] = t); Object.keys(s).forEach(k => { if(s[k] < t - 26 * 3600) delete s[k]; }); p.setProperty("PSEEN", JSON.stringify(s));   // box_ は最大1日分
}
const txt_ = h => String(h).replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, " ");
function pickM_(subject, body, at){
  if(!PICK_M.test(subject) || /キャンセル/.test(subject)) return null; const b = txt_(body), i = b.match(/m\d{9,13}/); if(!i) return null;
  const t = subject.match(/「(.+)」の発送/), p = b.match(/商品価格\s*[:：]\s*([\d,]+)\s*円/), d = b.match(/発送期限\s*[:：]\s*(\d+)月(\d+)日/);
  return {id:"mc" + i[0], s:"mc", l:i[0], t:t ? t[1] : "", p:p ? "¥" + (+p[1].replace(/,/g, "")).toLocaleString("en-US") : "", due:d ? d[1] + "/" + d[2] : "", at, upd:Date.now()};
}
/* eBay：メールの写真の番号（…/z/〇〇/…）が出品一覧の写真と同じ物を、その出品とする（商品名は途中で切れているため、写真のほうが確か） */
function pickE_(subject, body, at, L){
  if(subject.indexOf("You made the sale for") < 0) return null; const dec = s => s.replace(/%([0-9A-Fa-f]{2})/g, (m, h) => +("0x" + h) < 128 ? String.fromCharCode(+("0x" + h)) : m), u = dec(dec(String(body).replace(/&amp;/g, "&"))), o = u.match(/orderid=([\d-]{10,})/); if(!o) return null;
  const im = (u.match(/\/z\/[^\/"'?&]{12,}\//g) || []).map(x => x.slice(3, -1)), h = subject.split("You made the sale for")[1].replace(/(\.\.\.|…)\s*$/, "").replace(/\s+/g, " ").trim(), head = h.toLowerCase();
  let c = L.filter(x => x[6] && im.indexOf(x[6]) >= 0 && String(x[1]).toLowerCase().indexOf(head.slice(0, 20)) === 0); if(c.length !== 1) c = head.length >= 25 ? L.filter(x => String(x[1]).replace(/\s+/g, " ").toLowerCase().indexOf(head) === 0) : [];
  const x = c.length === 1 ? c[0] : null, d = txt_(body).match(/\bby:? ([A-Z][a-z]{2}) (\d{2}), \d{4}/i), M = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" "), k = d ? M.indexOf(d[1]) : -1;
  return {id:"eb" + o[1], s:"eb", l:x ? String(x[0]) : "", t:x ? x[1] : h, p:x ? "$" + (+x[2]).toLocaleString("en-US") : "", o:o[1], im:x ? x[6] : "", due:k >= 0 ? (k + 1) + "/" + (+d[2]) : "", at, upd:Date.now()};
}
/* eBayの出品ページ（自分の出品・公開）の Item No. に書いてある管理番号。読めなければ空（あとでアプリから番号を入れられる） */
function ebNo_(id, strict){ const no = strict ? null : ""; try{ const r = UrlFetchApp.fetch("https://itm.ebaydesc.com/itmdesc/" + id, {muteHttpExceptions:true}); if(r.getResponseCode() !== 200) return no; const m = txt_(r.getContentText()).match(/(?:Item No\.?|ITEM NO\.?|Art\.-Nr\.?)\s*[:：]?\s*([A-Za-z0-9][A-Za-z0-9\-]{2,23})/); return m && /\d{3,}/.test(m[1]) ? m[1] : ""; }catch(_){ return no; } }
/* 出品中のeBay全部の番号を読んで、共有の行 __pageseb（{id:"auto-eb", m:{商品番号:番号}}。lib/listing.js が使う）に入れる。まだ読んでいない物だけ、1回30件ずつ。
   ・番号の無いページは "" を入れて読み直さない。読めなかった物は次の日にもう一度。終わった出品の番号も残す（tools/page_numbers.py と同じ形）
   ・メルカリの商品ページは、この方法では説明文が入っていないので読めない（2026-12-29 確認）。メルカリはPCのChromeで読む */
function ebPages_(){
  const p = PropertiesService.getScriptProperties(), day = Utilities.formatDate(new Date(), "Asia/Tokyo", "yyyy-MM-dd"), st = (p.getProperty("EBDAY") || "").split("|"); if(st[0] === day && st[1] === "済") return 0;
  const ng = st[0] === day && st[2] ? st[2].split(",") : [], ids = JSON.parse(UrlFetchApp.fetch("https://shouki1103.github.io/rekil-stock/ebaylist/data.json?t=" + Date.now()).getContentText()).items.map(i => String(i[0]));
  const row = () => { const l = ((api_({action:"get"}).data || {}).lists || []).find(l => l.id === "__pageseb") || {}, r = l.recs || []; return {r, m:(r.find(x => x.id === "auto-eb") || {}).m || {}}; };
  const m0 = row().m, T = ids.filter(i => !(i in m0) && ng.indexOf(i) < 0).slice(0, 30), got = {}; let bad = 0;
  for(let k = 0; k < T.length && bad < 3; k++){ const v = ebNo_(T[k], true); if(v === null){ ng.push(T[k]); bad++; }else{ got[T[k]] = v; bad = 0; } Utilities.sleep(400 + Math.random() * 500); }   // 続けて3件読めなければ、その日はやめる
  if(Object.keys(got).length){ const o = row(), a = o.r.find(x => x.id === "auto-eb") || {id:"auto-eb"}; a.m = Object.assign({}, o.m, got); a.upd = Date.now(); api_({action:"save", list:{id:"__pageseb", auction:"cfg", status:"cfg", recs:o.r.filter(x => x.id !== "auto-eb").concat(a), items:[]}}); }
  p.setProperty("EBDAY", [day, bad >= 3 || T.length < 30 ? "済" : "途中", ng.slice(-60).join(",")].join("|")); return Object.keys(got).length;
}
/* 番号の読み取りだけを今すぐ進める（Gmailは使わない） */
function ebNow(){ PropertiesService.getScriptProperties().deleteProperty("EBDAY"); let n = 0; for(let i = 0; i < 6; i++){ const k = ebPages_(); n += k; if(/済/.test(PropertiesService.getScriptProperties().getProperty("EBDAY"))) break; } Logger.log("eBayの番号を" + n + "件読みました：" + PropertiesService.getScriptProperties().getProperty("EBDAY")); }
/* 見るだけ：今読むメールから何が入るか（書き込まない） */
function pickCheck(){ const L = JSON.parse(UrlFetchApp.fetch("https://shouki1103.github.io/rekil-stock/ebaylist/data.json?t=" + Date.now()).getContentText()).items, B = box_(); Logger.log("メール " + B.length + "件");
  B.map(n => n.site === "e" ? pickE_(n.m.getSubject(), n.m.getBody(), n.at, L) : pickM_(n.m.getSubject(), n.m.getBody(), n.at)).filter(Boolean).forEach(r => Logger.log([r.s, r.l || "出品が決まらない", r.p, r.due, r.s === "eb" && r.l ? "番号 " + (ebNo_(r.l) || "なし") : "", r.t].join(" ｜ "))); }
/* 最新を読み直してから1件だけ変えて保存し、保存できたか確かめる */
function save_(id, o){
  for(let i = 0; i < 3; i++){
    const its = items_(api_({action:"get"})), t = its.find(x => x.id === id); if(!t) return;
    Object.assign(t, o, {upd: Date.now()});
    const b = items_(api_({action:"save", list:{id:ROW_ID, auction:"cfg", status:"cfg", items2:its, items:[]}})).find(x => x.id === id);
    if(b && +b.upd >= +t.upd) return;
    Utilities.sleep(700);
  }
  throw new Error("保存できませんでした：" + id);
}
