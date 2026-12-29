/**
 * ReKiL 管理番号（kanri）のデータ側（2026-12-28）
 * 1. https://script.google.com で「新しいプロジェクト」→ このコードを全部貼り付けて保存（名前は「ReKiL 管理番号」）
 * 2. 左の歯車「プロジェクトの設定」→「スクリプト プロパティ」に PASSCODE = 社内の暗証番号（ほかのアプリと同じ）を追加
 * 3. 関数の選択で setup を選んで「実行」→ Googleの許可（スプレッドシート・ドライブ・Gmailを読む）。ここから【練習】が始まる
 * 4. 「デプロイ」→「新しいデプロイ」→ ウェブアプリ／実行：自分／アクセス：全員 → URLを kanri/index.html の API_URL に入れる
 * 5. 本番は GO の日（2026-12-29 代表「1月1日仕入から本番で」）。その日の0時を過ぎた最初の見張り（tick）が自動で切り替える。
 *    練習の記録を切り離して R10001 から。番号を自動で付けるのは、仕入日が GO 以降の商品だけ
 *
 * 【練習】（LIVE が "1" でない間は必ず練習。2026-12-28 代表「開始というまではスプレッドシートに管理番号付与されないように」）
 *   商品リストとGmailは本物を読むが、商品リスト・私物シートには1文字も書かない。番号は T10001〜。
 *   書くはずだった内容は「練習」シートにためて、読むたびに本物の行へ重ねて見せる（rows_ の overlay_）。
 *   商品リスト・私物シートへ書く所は必ず real_() を通す。練習中に通ると、書く前にエラーで止まる。
 *
 * 【絶対に守ること】番号を新しく出すのは issue_() の1か所だけ。必ずスクリプトのロックの中で呼ぶ。
 *   台帳（データ用スプレッドシートの「番号」）に書いてから、商品リストのF列に書く。一度出した番号は、欠番でも二度と出さない。
 *   F列は空のマスにしか書かない。行は番号か「内容（sig）」で探し直してから書く（ほかの人が行を足すと行の位置が動くため）。
 */
const SS_ID = "1Q7bbCB5SuTXzHFlastxGbBy0nHyGYcdyMAm2hmxRIyY";
const GO = "2027-01-01";                                   // 本番を始める日。仕入日もこの日から
const LIST = "商品リスト", PRIV = "私物", FIRST = 10001, MAXN = 100;
const ONLINE = /(オンライン|EC)$/;
const T = {
  no:   ["番号","状態","発行日時","発行者","経路","op","印刷日時","印刷者","印刷した内容","シールだけの直し","仮の内容","変更なし確認"],
  arr:  ["id","仕入先","注文番号","商品名（メール）","価格","仕入値","注文日","発送日時","商品コード","伝票番号","状態","管理番号","記帳名","op"],
  hist: ["日時","人","番号","操作","内容"],
  base: ["使い始める前からある行の印"],
  mail: ["読んだメール","日時"],
  photo:["写真ID","番号","n","小さい写真","日時"],
  ren:  ["種類","番号","内容","日時"],
  tana: ["回","キー","内容","更新","受付"]
};
const TN = {no:"番号", arr:"届く予定", hist:"履歴", base:"基準", mail:"メール", photo:"写真", ren:"練習", tana:"棚卸し"};

/* ---- 準備 ---- */
/* 1回の実行の中では1度だけ読む（1行ごとに読むと、4,000行で何分もかかる） */
let LV = null;
function live_(){ if(LV === null) LV = props_().getProperty("LIVE") === "1"; return LV; }
function head_(){ return live_() ? "R" : "T"; }
/* 本物の商品リスト・私物シートに書く直前に必ず通す */
function real_(){ if(!live_()) throw new Error("practice_no_write"); }
/* 練習を始める（もう始まっていれば何もしない）。直近3日の記帳は、試せるように「まだ出していない商品」に出す */
function setup(){
  data_(); folder_(); if(live_() || (props_().getProperty("START") && /^h/.test(String((tabRows_("base")[0] || [""])[0])))){ Logger.log("もう準備できています"); return; }
  begin_(ymd_(new Date(Date.now() - 3 * 864e5))); resume(); mail_(); Logger.log("練習を始めました。スプレッドシートには書きません。データ：" + data_().getUrl());
}
/* 本番開始：練習の記録とは別の新しいデータにして、R10001 から始める。GO より前の仕入の行は「前からある」として覚える。
   GO の日を過ぎたら tick が自動で呼ぶ。途中で止まっても、次の tick が続きから行う */
function due_(){ return live_() ? !props_().getProperty("START") : ymd_(new Date()) >= GO; }
function go_(){
  const P = props_(); if(!due_()) throw new Error(live_() ? "もう始まっています" : GO + " より前なので始めません");
  if(!live_()){
    if(P.getProperty("DATA_ID")) data_().rename("ReKiL 管理番号 データ（練習・使わない）");
    ["DATA_ID","LAST","START"].forEach(k => P.deleteProperty(k)); DS = null; CacheService.getScriptCache().remove("seen"); P.setProperty("LIVE", "1"); LV = null; RC = null;
  }
  begin_(GO); bump_();
}
function start(){ const lock = LockService.getScriptLock(); lock.waitLock(30000); try{ go_(); }finally{ lock.releaseLock(); } resume(); }
/* 今ある番号なしの行を覚える（from 以降の仕入日の行は除く） */
function begin_(from){
  const L = rows_().filter(r => !r.no && !(from && r.date >= from)).map(r => [hash_(r.sig)]), s = tab_("base"); s.getRange(2, 1, Math.max(1, s.getMaxRows() - 1), 1).clearContent(); if(L.length) s.getRange(2, 1, L.length, 1).setValues(L);
  props_().setProperty("START", ymd_(new Date()));
}
/* 見張りを止める（番号の記録は消さない。もう一度動かすときは resume） */
function stop(){ ScriptApp.getProjectTriggers().forEach(t => { if(["tick","edited"].indexOf(t.getHandlerFunction()) >= 0) ScriptApp.deleteTrigger(t); }); }
function resume(){ stop(); ScriptApp.newTrigger("edited").forSpreadsheet(SS_ID).onEdit().create(); ScriptApp.newTrigger("tick").timeBased().everyMinutes(5).create(); Logger.log("見張りを入れました（記帳した瞬間＋5分ごと）"); }
/* 記帳した瞬間に番号を付ける。商品名・仕入値・仕入先・仕入日がそろった行だけ。
   すでに書いてあった文字の訂正（1マスで前の値がある）では付けない＝前からある在庫を直しても番号は付かない */
function edited(e){
  const g = e && e.range; if(!g || g.getSheet().getName() !== LIST) return; const c1 = g.getColumn(), c2 = c1 + g.getNumColumns() - 1, r1 = Math.max(4, g.getRow()), n = Math.min(300, g.getRow() + g.getNumRows() - r1);
  if(n < 1 || c1 > 8 || c2 < 2) return; bump_(); if(!props_().getProperty("START")) return;
  if(c2 < 2 || c1 > 5 && c1 !== 8 || (g.getNumRows() === 1 && c1 === c2 && e.oldValue !== undefined && e.oldValue !== "")) return;
  const read = () => g.getSheet().getRange(r1, 1, n, 8).getValues().map((v, i) => row_(v, r1 + i)).filter(r => !r.no && full_row_(r) && !ONLINE.test(r.shop) && !(live_() && r.date < GO)); if(!read().length) return;
  const lock = LockService.getScriptLock(); if(!lock.tryLock(20000)) return;                  // 取れなくても5分ごとの見張りが付ける
  try{
    const old = {}; tabRows_("base").forEach(v => old[v[0]] = 1); const R = live_() ? null : rows_();
    let L = read().filter(r => !old[hash_(r.sig)]); if(R) L = L.map(r => R.filter(x => x.row === r.row)[0]).filter(r => r && !r.no);       // 練習：もう練習の番号が付いた行は除く
    if(L.length) L = L.filter(r => !(R || rows_()).some(x => x.cost === -r.cost && x.name === r.name));                                     // 返品で戻した行かもしれない
    for(let i = 0; i < L.length; i += MAXN) give_(L.slice(i, i + MAXN), "edit-" + Utilities.getUuid(), "自動", "記帳から自動"); if(L.length) bump_();
  }finally{ lock.releaseLock(); }
}
/* 「何か変わった」の印。アプリはこれだけを数秒ごとに見て、変わった時だけ一覧を読む */
function bump_(){ props_().setProperty("REV", String(Date.now())); }
function rev_(){ return props_().getProperty("REV") || ""; }
function tick(){
  const lock = LockService.getScriptLock(); if(!lock.tryLock(5000)) return;
  const t = Date.now(); let n = 0, m = 0, k = 0, g = 0;
  try{ if(due_()){ go_(); g = 1; } n = auto_(false); m = Date.now(); if(g || new Date().getMinutes() % 15 < 5) k = mail_(); }finally{ lock.releaseLock(); }
  if(n || k) bump_();
  Logger.log("番号 " + n + "件 " + (m - t) + "ms／メール " + (Date.now() - m) + "ms");
}

/* ---- 入口 ---- */
const READ = {
  rev: () => ({rev:rev_()}),
  stock: () => stock_(),
  tana: p => tana_(p),
  tanaCount: () => tanaCount_(),
  list: () => list_(),
  count: () => count_(),
  get: p => get_(p.no),
  find: p => ({rows:find_(p.q)}),
  thumbs: p => ({thumbs:thumbs_(p.fids || [])}),
  full: p => ({data:full_(p.fid)})
};
const WRITE = {
  refresh: p => { auto_(true, p.by); mail_(); return list_(); },
  issue: p => with_(p, blank_(p)),
  assign: p => with_(p, assign_(p)),
  print: p => print_(p),
  unprint: p => unprint_(p),
  same: p => same_(p),
  receive: p => with_(p, receive_(p).nos),
  link: p => link_(p),
  edit: p => edit_(p),
  voidNo: p => void_(p),
  toPrivate: p => toPrivate_(p),
  tanaPut: p => tanaPut_(p),
  photo: p => ({fid:photo_(p)}),
  photoDel: p => { photoDel_([String(p.fid || "")]); return {}; }
};
function doPost(e){
  let p = {}; try{ p = JSON.parse(e.postData.contents || "{}"); }catch(_){}
  const pass = props_().getProperty("PASSCODE");
  if(!pass) return out_({ok:false, error:"passcode_not_set"});
  if(String(p.pass || "") !== String(pass)) return out_({ok:false, error:"passcode"});
  p.by = String(p.by || "").slice(0, 20);
  try{
    if(own_(READ, p.action)) return out_(Object.assign({ok:true}, READ[p.action](p)));
    if(!own_(WRITE, p.action)) return out_({ok:false, error:"unknown_action"});
    const lock = LockService.getScriptLock(); lock.waitLock(25000);
    try{ const r = WRITE[p.action](p); SpreadsheetApp.flush(); if(p.action !== "tanaPut") bump_(); return out_(Object.assign({ok:true}, r)); }
    finally{ lock.releaseLock(); }
  }catch(err){ return out_({ok:false, error:String(err && err.message || err)}); }
}
/* 番号を出したら、その場で印刷用の内容も返す（通信を1回で済ませる） */
function with_(p, nos){ const r = {nos:nos}; if(p.print){ const L = (p.also || []).concat(nos).filter(Boolean); if(L.length) r.items = print_({nos:L, by:p.by}).items; } return r; }
function own_(o, k){ return Object.prototype.hasOwnProperty.call(o, String(k)); }
function out_(o){ return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function props_(){ return PropertiesService.getScriptProperties(); }

/* ---- 置き場所 ---- */
function data_(){
  const P = props_(); let id = P.getProperty("DATA_ID"), s;
  if(id) s = SpreadsheetApp.openById(id);
  else{ s = SpreadsheetApp.create("ReKiL 管理番号 データ"); P.setProperty("DATA_ID", s.getId()); }
  Object.keys(T).forEach(k => { if(!s.getSheetByName(TN[k])){ const h = s.insertSheet(TN[k]); h.getRange(1, 1, 1, T[k].length).setValues([T[k]]); h.setFrozenRows(1); } });
  return s;
}
let DS = null;
function tab_(k){ DS = DS || data_(); return DS.getSheetByName(TN[k]); }
function tabRows_(k){ const s = tab_(k), n = s.getLastRow() - 1; return n > 0 ? s.getRange(2, 1, n, T[k].length).getValues() : []; }
function add_(k, rows){ if(!rows.length) return; const s = tab_(k); s.getRange(s.getLastRow() + 1, 1, rows.length, T[k].length).setValues(rows.map(r => r.map(text_))); }
/* 文字が式や日付に化けないように、必ず文字として入れる */
function text_(v){ return typeof v === "string" && v !== "" ? "'" + v : v; }
function jst_(d){ return new Date(d.getTime() + 324e5).toISOString().slice(0, 19).replace("T", " "); }   // Utilities.formatDate は1回ごとに遅いので使わない
function now_(){ return jst_(new Date()); }
function ymd_(d){ return jst_(d).slice(0, 10); }
function hist_(by, L){ const t = now_(); add_("hist", L.map(x => [t, by || "", x[0], x[1], String(x[2] || "").slice(0, 1000)])); }
/* 行の見分け用の印（53ビット）。頭を h にして、シートで式や数に化けないようにする */
function hash_(s){ let a = 0xdeadbeef, b = 0x41c6ce57; for(let i = 0; i < s.length; i++){ const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909); return "h" + (4294967296 * (2097151 & b) + (a >>> 0)).toString(36); }
function js_(s){ try{ return s ? JSON.parse(s) : null; }catch(_){ return null; } }

/* ---- 商品リスト ---- */
let SH = null;
function sh_(){
  if(SH) return SH;
  const s = SpreadsheetApp.openById(SS_ID).getSheetByName(LIST); if(!s) throw new Error("no_sheet");
  const h = s.getRange(2, 1, 1, 8).getValues()[0].map(String);
  if(h[1] !== "商品名" || h[2] !== "仕入値" || h[3] !== "仕入先" || h[4] !== "仕入日" || h[5] !== "ID" || h[7] !== "ｽﾃｰﾀｽ") throw new Error("columns_moved");
  return SH = s;
}
function date_(v){ if(v instanceof Date) return ymd_(v); const m = String(v || "").match(/^(\d{4})[\/-](\d{1,2})[\/-](\d{1,2})/); return m ? m[1] + "-" + ("0" + m[2]).slice(-2) + "-" + ("0" + m[3]).slice(-2) : ""; }
function row_(v, row){
  const r = {row:row, name:String(v[1] || "").trim(), cost:typeof v[2] === "number" ? v[2] : Number(String(v[2] || "").replace(/[^\d.-]/g, "")) || 0, shop:String(v[3] || "").trim(), date:date_(v[4]), no:String(v[5] || "").trim(), note:String(v[6] || "").trim(), st:String(v[7] || ""), };
  return sig_(r);
}
function sig_(r){ r.sig = [r.name, r.cost, r.shop, r.date, r.note].join("|"); return r; }
/* 4行目から。3行目は式の行 */
let RC = null;                                            // 1回の実行の中では読み直さない。書いたら必ず RC = null
function rows_(){ if(RC) return RC; const s = sh_(), n = s.getLastRow() - 3, R = n > 0 ? s.getRange(4, 1, n, 8).getValues().map((v, i) => row_(v, i + 4)).filter(r => r.name || r.cost || r.shop) : []; return RC = live_() ? R : overlay_(R); }
/* 【練習】書くはずだった内容を、読んだ行に重ねる。本物の行が後から直されても同じ商品と分かるように、5項目のうち4つ以上同じ行も同じ商品とみなす */
function ren_(kind, no, o){ add_("ren", [[kind, no, JSON.stringify(o || {}), now_()]]); if(kind === "記帳" && RC) RC.push(sig_(Object.assign({row:900000 + RC.length, note:"", st:"出品中"}, o, {no:no}))); else RC = null; }
function overlay_(R){
  const O = tabRows_("ren").map(v => ({k:String(v[0]), no:String(v[1]), o:js_(v[2]) || {}})), F = O.filter(x => x.k === "番号" || x.k === "記帳");
  const free = f => R.filter(r => !r.no && f(r)), near = (L, n) => L.sort((a, b) => Math.abs(a.row - n) - Math.abs(b.row - n))[0], put = (x, r) => { r.no = x.no; x.r = r; };
  F.forEach(x => { if(x.k === "番号"){ const r = near(free(r => r.sig === x.o.sig), x.o.row); if(r) put(x, r); } });
  F.forEach(x => { if(x.k !== "番号" || x.r) return; const r = near(free(r => (r.name === x.o.name || r.cost === x.o.cost) && ["name","cost","shop","date","note"].filter(k => r[k] === x.o[k]).length >= 4), x.o.row); if(r) put(x, r); });
  F.forEach((x, i) => { if(x.k !== "記帳") return; const r = free(r => r.shop === x.o.shop && r.cost === x.o.cost && r.date && Math.abs(new Date(r.date) - new Date(x.o.date)) <= 3 * 864e5)[0]; if(r) return put(x, r);   // 練習のあと、本物にも記帳された
    const n = Object.assign({row:900000 + i, note:"", st:"出品中"}, x.o, {no:x.no}); sig_(n); R.push(n); });
  O.forEach(x => { if(x.k === "修正") R.forEach(r => { if(r.no === x.no){ Object.assign(r, x.o); sig_(r); } }); });
  const del = {}; O.forEach(x => { if(x.k === "削除") del[x.no] = 1; }); return R.filter(r => !del[r.no]);
}
/* F列に番号を書く。書く直前に読み直して、まだ同じ商品で空のマスだけに書き、書いたあとにも確かめる。書けたかどうかを返す */
function setFs_(L, nos){
  const key = (r, no) => ["番号", no, JSON.stringify({row:r.row, sig:r.sig, name:r.name, cost:r.cost, shop:r.shop, date:r.date, note:r.note}), now_()];
  if(!live_()){ add_("ren", L.map((r, i) => key(r, nos[i]))); note_(L, nos); return L.map(() => true); }
  const s = sh_(), a = Math.min(...L.map(r => r.row)), n = Math.max(...L.map(r => r.row)) - a + 1, look = () => s.getRange(a, 1, n, 8).getValues(), same = (V, r) => row_(V[r.row - a], r.row);
  real_(); const V = look(), ok = L.map((r, i) => { const c = same(V, r); if(c.sig !== r.sig || c.no) return false; s.getRange(r.row, 6).setValue(nos[i]); return true; });
  SpreadsheetApp.flush(); const W = look();
  const done = L.map((r, i) => { if(!ok[i]) return false; const c = same(W, r); if(c.no === nos[i] && c.sig.split("|")[0] !== r.name && c.sig !== r.sig){ s.getRange(r.row, 6).clearContent(); return false; } return c.no === nos[i]; });
  note_(L.filter((r, i) => done[i]), nos.filter((x, i) => done[i])); return done;
}
/* 読んである内容にも番号を入れて、読み直しを省く（同じ物が見つからなければ、次に読み直す） */
function note_(L, nos){ if(!RC) return; const m = {}; RC.forEach(r => m[r.row] = r); L.forEach((r, i) => { const x = RC && m[r.row]; if(x && x.sig === r.sig && !x.no) x.no = nos[i]; else RC = null; }); }
function setF_(r, no){ return setFs_([r], [no])[0]; }

/* ---- 番号の台帳 ---- */
function nos_(){ return tabRows_("no").map((v, i) => ({i:i + 2, no:String(v[0]), st:String(v[1]), at:String(v[2]), by:String(v[3]), via:String(v[4]), op:String(v[5]), pAt:String(v[6]), pBy:String(v[7]), snap:js_(v[8]), over:js_(v[9]), tmp:js_(v[10]), ok:js_(v[11])})); }
function num_(no){ const m = String(no).match(new RegExp("^" + head_() + "(\\d{5,})$")); return m ? Number(m[1]) : 0; }
function last_(N){ return Math.max(FIRST - 1, Number(props_().getProperty("LAST")) || 0, ...N.map(x => num_(x.no))); }
/* 番号を新しく出す唯一の場所。L＝[{st, via, tmp}]。同じ op（押した1回ごとの印）で送り直されたら、前に出した番号を返す */
function issue_(L, op, by, N){
  N = N || nos_(); op = String(op || ""); if(!op) throw new Error("no_op");
  const had = N.filter(x => x.op === op); if(had.length) return had.map(x => x.no);
  if(!L.length) return []; if(L.length > MAXN) throw new Error("too_many");
  const HEAD = head_(), used = {}; if(RC) RC.forEach(r => { if(r.no) used[r.no] = 1; }); else{ const z = sh_(), c = z.getLastRow() - 3; if(c > 0) z.getRange(4, 6, c, 1).getValues().forEach(v => { if(v[0]) used[String(v[0]).trim()] = 1; }); }
  let k = last_(N); const nos = [];
  while(nos.length < L.length){ k++; if(!used[HEAD + k]) nos.push(HEAD + k); }     // 手で先に打たれていた番号は飛ばす
  props_().setProperty("LAST", String(k));
  const t = now_(); add_("no", nos.map((no, i) => [no, L[i].st, t, by || "", L[i].via, op, "", "", "", "", L[i].tmp ? JSON.stringify(L[i].tmp) : "", ""]));
  SpreadsheetApp.flush(); return nos;
}
function setNo_(x, o){ const s = tab_("no"), C = {st:2, pAt:7, pBy:8, snap:9, over:10, tmp:11, ok:12}; Object.keys(o).forEach(k => s.getRange(x.i, C[k]).setValue(text_(o[k] && typeof o[k] === "object" ? JSON.stringify(o[k]) : o[k] || ""))); }
function one_(no, N){ const x = (N || nos_()).filter(y => y.no === String(no))[0]; if(!x) throw new Error("no_such_number"); return x; }

/* 番号だけ先に出す */
function blank_(p){
  const n = Math.floor(Number(p.n) || 0); if(n < 1 || n > MAXN) throw new Error("bad_count");
  const N = nos_(), again = N.some(x => x.op === String(p.op)), nos = issue_(Array.from({length:n}, () => ({st:"未登録", via:"先に発行"})), p.op, p.by, N);
  if(!again) hist_(p.by, nos.map(no => [no, "番号だけ発行", ""])); return nos;
}
/* 記帳済みの行に番号を付ける（自動・手動とも） */
function give_(L, op, by, via){
  if(!L.length) return [];
  const nos = issue_(L.map(r => ({st:"使用中", via:via})), op, by), H = [];
  const W = setFs_(L, nos); L.forEach((r, i) => { if(W[i]) H.push([nos[i], via, r.name]); else{ setNo_(one_(nos[i]), {st:"欠番"}); H.push([nos[i], "欠番", "書く直前に行が変わったため"]); } });
  SpreadsheetApp.flush(); hist_(by, H); return nos;
}
function assign_(p){
  const want = (p.rows || []).slice(0, MAXN), R = rows_(), L = [];
  want.forEach(w => { const c = R.filter(r => !r.no && r.sig === w.sig && L.indexOf(r) < 0); const r = c.filter(x => x.row === w.row)[0] || c[0]; if(r) L.push(r); });
  const had = nos_().filter(x => x.op === String(p.op)); if(had.length) return had.map(x => x.no);
  if(!L.length) throw new Error("not_found"); return give_(L, String(p.op), p.by, "番号を付けた");
}

function full_row_(r){ return !!(r.name && r.shop && r.date && r.cost > 0 && r.st === "出品中"); }
/* 自動で付ける相手を決める。付けないものは理由つきで「確認」に出す */
function plan_(R){
  const start = props_().getProperty("START"); if(!start) return {go:[], ask:[]};
  const old = {}; tabRows_("base").forEach(v => old[v[0]] = (old[v[0]] || 0) + 1);
  const back = ymd_(new Date(new Date(start + "T00:00:00+09:00").getTime() - 21 * 864e5)), from = live_() && back < GO ? GO : back, neg = {}; R.forEach(r => { if(r.cost < 0) neg[r.name + "|" + -r.cost] = 1; });
  const go = [], ask = [];
  R.forEach(r => {
    if(r.no) return; const h = hash_(r.sig); if(old[h] > 0){ old[h]--; return; }
    if(!full_row_(r) || r.date < from) return;
    if(neg[r.name + "|" + r.cost]) ask.push(Object.assign({why:"返品"}, r)); else if(ONLINE.test(r.shop)) ask.push(Object.assign({why:"オンライン"}, r)); else go.push(r);
  });
  return {go:go, ask:ask};
}
/* 取りこぼし用（Claudeなどプログラムが書いた行は edited が動かないため）。続けて2回見て同じ内容の行だけに付ける。now＝すぐ付ける */
function auto_(now, by){
  const L = plan_(rows_()).go, C = CacheService.getScriptCache(), seen = js_(C.get("seen")) || {}, t = Date.now(), nx = {}, ok = [];
  L.forEach(r => { const h = hash_(r.sig); if(now || (seen[h] && t - seen[h] >= 60000)) ok.push(r); else nx[h] = seen[h] || t; });
  C.put("seen", JSON.stringify(nx), 21600);
  for(let i = 0; i < ok.length; i += MAXN) give_(ok.slice(i, i + MAXN), "auto-" + Utilities.getUuid(), "自動", "記帳から自動");
  return ok.length;
}

/* ---- 一覧 ---- */
function base_(r){ return {name:r.name, cost:r.cost, shop:r.shop, date:r.date, note:r.note, st:r.st, row:r.row}; }
function raw_(r){ return [r.name, r.cost, r.shop, r.date].join("|"); }
function pick_(L){ return L.filter(r => r.cost >= 0 && r.st === "出品中")[0] || L.filter(r => r.cost >= 0).slice(-1)[0] || L[0]; }   // 返品で同じ番号が3行になったら、今ある行を見る
function by_(R){ const m = {}; R.forEach(r => { if(r.no) (m[r.no] = m[r.no] || []).push(r); }); return m; }
function item_(x, L, ph){ const r = L && pick_(L); return {no:x.no, st:x.st, at:x.at, by:x.by, via:x.via, pAt:x.pAt, pBy:x.pBy, snap:x.snap, over:x.over, tmp:x.tmp, ok:x.ok, it:r ? base_(r) : null, ph:(ph || []).map(p => ({f:p.fid, n:p.n}))}; }
function photos_(){ const m = {}; prow_().forEach(p => (m[p.no] = m[p.no] || []).push(p)); return m; }
function issues_(R, N){
  const led = {}, m = by_(R), E = []; N.forEach(x => led[x.no] = x);
  Object.keys(m).forEach(no => { if(!num_(no)) return; const pos = m[no].filter(r => r.cost >= 0).length, neg = m[no].filter(r => r.cost < 0).length;
    if(!led[no]) E.push({no:no, why:"発行していない番号がシートにあります", names:m[no].map(r => r.name)});
    else if(led[no].st === "欠番") E.push({no:no, why:"使わないことにした番号がシートにあります", names:m[no].map(r => r.name)});
    if(pos - neg > 1) E.push({no:no, why:"同じ番号が" + (pos - neg) + "つの商品に付いています", names:m[no].map(r => r.name)}); });
  N.forEach(x => { if(x.st === "使用中" && !m[x.no]) E.push({no:x.no, why:"シートからこの番号の商品がなくなりました", names:[(x.snap && x.snap.name) || ""]}); });
  return E;
}
function list_(){
  const rv = rev_();                                        // 読み始める前の印（読んでいる間の変更を取りこぼさない）
  const R = rows_(), N = nos_(), m = by_(R), ph = photos_(), P = plan_(R);
  return {next:head_() + (last_(N) + 1), started:live_(), ren:!live_(), go:GO,
    nos:N.slice(-1500).map(x => item_(x, m[x.no], ph[x.no])), wait:P.go.map(base2_), ask:P.ask.map(r => Object.assign(base2_(r), {why:r.why})), bad:issues_(R, N),
    arr:arr_().filter(a => a.st === "待ち"), at:now_(), rev:rv};
}
function base2_(r){ return Object.assign(base_(r), {sig:r.sig}); }
function count_(){
  if(!live_()) return {unprinted:0, unlinked:0, check:0, ren:true};          // 練習中は、ホームの未対応に数えない
  const R = rows_(), N = nos_(), m = by_(R), P = plan_(R);
  return {unprinted:N.filter(x => x.st === "使用中" && !x.pAt && m[x.no]).length, unlinked:N.filter(x => x.st === "未登録").length,
    check:issues_(R, N).length + P.ask.length + N.filter(x => x.st === "使用中" && m[x.no] && changed_(x, pick_(m[x.no]))).length};
}
function changed_(x, r){ return !!(x.snap && !x.over && raw_(r) !== raw_(x.snap) && !(x.ok && raw_(x.ok) === raw_(r))); }
function get_(no){
  no = String(no || "").trim(); if(!no) throw new Error("no_such_number");
  const s = sh_(), hit = rows_().filter(r => r.no === no).slice(0, 12).map(r => [r.row < 900000 ? s.getRange(r.row, 1, 1, 19).getValues()[0] : [], r]);
  const x = nos_().filter(y => y.no === no)[0], ph = photos_()[no], H = tabRows_("hist").filter(v => String(v[2]) === no).slice(-30).reverse().map(v => ({at:String(v[0]), by:String(v[1]), act:String(v[3]), t:String(v[4])}));
  if(!x && !hit.length) throw new Error("no_such_number");
  const sell = v => ({sold:date_(v[8]), sale:Number(v[9]) || 0, to:String(v[10] || ""), fee:Number(v[12]) || 0, ship:Number(v[13]) || 0, profit:Number(v[17]) || 0});
  const o = x ? item_(x, hit.map(h => h[1]), ph) : {no:no, st:"旧番号", it:hit.length ? base_(pick_(hit.map(h => h[1]))) : null, ph:[]};
  const a = arr_().filter(y => y.no === no)[0];
  return {item:Object.assign(o, {rows:hit.map(h => Object.assign(base2_(h[1]), sell(h[0]))), hist:H, order:a ? {shop:a.shop, no:a.order, name:a.name} : null})};
}
/* 番号のない在庫・商品を探す（あとから番号を付けるとき、未登録の番号と結び付けるとき） */
function norm_(s){ return String(s || "").normalize("NFKC").toLowerCase().replace(/\s+/g, ""); }
function find_(q){ const w = String(q || "").normalize("NFKC").toLowerCase().split(/\s+/).filter(Boolean).map(norm_); if(!w.length) return [];
  return rows_().filter(r => !r.no && r.cost > 0 && r.st === "出品中").filter(r => { const h = norm_([r.name, r.shop, r.note, r.cost, r.date].join(" ")); return w.every(k => h.indexOf(k) >= 0); }).reverse().slice(0, 60).map(base2_); }

/* ---- 印刷 ---- いつもシートの最新の内容を返す。印刷したことと、その時の内容を台帳に残す */
function print_(p){
  const N = nos_(), m = by_(rows_()), t = now_(), H = [], out = (p.nos || []).slice(0, MAXN).map(no => {
    const x = one_(no, N); if(x.st === "欠番") throw new Error("void_number:" + no);
    const r = m[x.no] && pick_(m[x.no]), again = !!x.pAt, snap = r ? {name:r.name, cost:r.cost, shop:r.shop, date:r.date, note:r.note} : {blank:1};
    setNo_(x, {pAt:t, pBy:p.by, snap:snap, ok:""}); H.push([x.no, again ? "同じ番号で出し直し" : "シールを印刷", ""]);
    return Object.assign(item_(x, m[x.no]), {pAt:t, pBy:p.by, snap:snap, ok:null, was:again ? x.pAt : ""}); });
  hist_(p.by, H); return {items:out};
}
function unprint_(p){ const N = nos_(); (p.items || []).slice(0, MAXN).forEach(i => { const x = one_(i.no, N); setNo_(x, {pAt:String(i.was || "")}); }); hist_(p.by, (p.items || []).slice(0, MAXN).map(i => [i.no, "印刷できなかった", ""])); return {}; }
function same_(p){ const x = one_(p.no), L = by_(rows_())[x.no]; if(L){ const r = pick_(L); setNo_(x, {ok:{name:r.name, cost:r.cost, shop:r.shop, date:r.date}}); } return {}; }

/* ---- 直す ---- sheet:true＝シートも直す。over＝シールだけに出す文字（null で元に戻す） */
function edit_(p){
  const x = one_(p.no), L = by_(rows_())[x.no], H = [];
  if(p.sheet){
    if(!L) throw new Error("not_in_sheet"); const r = pick_(L), f = p.f || {}, s = sh_(), on = live_(), ch = {};
    if(p.base !== r.sig) throw new Error("changed_elsewhere");
    const put = (k, c, v, b) => { if(v === undefined || v === b) return; if(on){ real_(); s.getRange(r.row, c).setValue(k === "仕入日" ? day_(v) : text_(v)); } else ch[["name","cost","shop","date"][c - 2]] = v; H.push(k + "：" + b + " → " + v); };
    if(f.name !== undefined && !String(f.name).trim()) throw new Error("no_name"); if(f.date !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(f.date)) throw new Error("bad_date");
    if(f.cost !== undefined && !(Number(f.cost) > 0)) throw new Error("bad_cost");
    put("商品名", 2, f.name === undefined ? f.name : String(f.name).trim(), r.name); put("仕入値", 3, f.cost === undefined ? f.cost : Math.round(Number(f.cost)), r.cost); put("仕入先", 4, f.shop === undefined ? f.shop : String(f.shop).trim(), r.shop); put("仕入日", 5, f.date, r.date);
    if(!on && H.length) ren_("修正", x.no, ch);
    SpreadsheetApp.flush(); RC = null;
  }
  if(p.over !== undefined){ const o = {}; if(p.over) ["brand","item","shop","date","cost"].forEach(k => { if(p.over[k] !== undefined) o[k] = String(p.over[k]).slice(0, 60); }); setNo_(x, {over:Object.keys(o).length ? o : ""}); H.push(Object.keys(o).length ? "シールだけ直した：" + JSON.stringify(o) : "シールをシートの内容に戻した"); }
  if(H.length) hist_(p.by, [[x.no, p.sheet ? "シートも直した" : "シールだけ直した", H.join("／")]]);
  return get_(x.no);
}
function day_(v){ return Utilities.parseDate(v, SpreadsheetApp.openById(SS_ID).getSpreadsheetTimeZone(), "yyyy-MM-dd"); }
function void_(p){ const x = one_(p.no), L = by_(rows_())[x.no]; if(L) throw new Error("in_use"); setNo_(x, {st:"欠番"}); hist_(p.by, [[x.no, "欠番", p.why || "使わない"]]); return {}; }

/* ---- 記帳 ---- 仕入日の順に入れる。後ろの日付の商品があれば、その上に行を足す */
function append_(i){
  if(!live_()){ ren_("記帳", i.no, {name:i.name, cost:i.cost, shop:i.shop, date:i.date}); return 0; }
  real_();
  const s = sh_(), R = rows_(); let at = 3; R.forEach(r => { if(r.date && r.date <= i.date) at = r.row; });
  const end = R.length ? R[R.length - 1].row : 3; if(at < end) s.insertRowAfter(at); else if(at + 1 > s.getMaxRows()) s.insertRowsAfter(s.getMaxRows(), 50);
  const w = at + 1; if(String(s.getRange(w, 2).getValue())) throw new Error("row_not_empty");
  s.getRange(w, 2, 1, 4).setValues([[text_(i.name), i.cost, text_(i.shop), day_(i.date)]]); s.getRange(w, 8).setValue("出品中"); if(i.no) s.getRange(w, 6).setValue(i.no);
  SpreadsheetApp.flush(); RC.forEach(r => { if(r.row >= w) r.row++; }); RC.push(sig_({row:w, name:i.name, cost:i.cost, shop:i.shop, date:i.date, no:i.no || "", note:"", st:"出品中"})); RC.sort((a, b) => a.row - b.row); return w;
}
function clean_(i){
  const o = {name:String(i.name || "").trim().slice(0, 200), cost:Math.round(Number(i.cost) || 0), shop:String(i.shop || "").trim().slice(0, 60), date:String(i.date || "")};
  if(!o.name) throw new Error("no_name"); if(o.cost <= 0) throw new Error("bad_cost"); if(!/^\d{4}-\d{2}-\d{2}$/.test(o.date)) throw new Error("bad_date"); return o;
}
/* 届いた：仕入＝記帳＋番号、私物＝「私物」シートへ（番号は付けない）、対象外＝一覧から消すだけ */
function receive_(p){
  const A = arr_(), op = String(p.op || ""); if(!op) throw new Error("no_op"); const W = (p.items || []).slice(0, 30), out = [];
  const L = W.map(w => { const a = A.filter(x => x.id === String(w.id))[0]; if(!a) throw new Error("not_found"); return {a:a, i:p.kind === "対象外" ? null : clean_(Object.assign({shop:a.shop}, w)), ph:w.no}; });
  L.forEach((x, k) => { if(x.a.st !== "待ち"){ if(x.a.op === op + "-" + k){ out.push(x.a.no); x.done = 1; } else throw new Error("already_received"); } });
  L.forEach((x, k) => {
    if(x.done) return; let no = "";
    if(p.kind === "仕入"){ no = issue_([{st:"使用中", via:"届いた時", tmp:null}], op + "-" + k, p.by)[0];
      if(!rows_().some(r => r.no === no)) append_(Object.assign({no:no}, x.i)); hist_(p.by, [[no, "届いた・記帳", x.i.name + "（" + x.a.shop + " " + x.a.order + "）"]]); }
    else if(p.kind === "私物") private_(x.i); else if(p.kind !== "対象外") throw new Error("bad_kind");
    setArr_(x.a, {st:p.kind, no:no, rec:x.i ? x.i.name : "", op:op + "-" + k}); out.push(no);
  });
  return {nos:out};
}
/* 番号だけ先に出したシールを、届く予定の商品か、記帳済みの行と結び付ける */
function link_(p){
  const x = one_(p.no); if(x.st !== "未登録") throw new Error("already_linked"); let name = "";
  if(p.arr){ const a = arr_().filter(y => y.id === String(p.arr.id))[0]; if(!a || a.st !== "待ち") throw new Error("already_received"); const i = clean_(Object.assign({shop:a.shop}, p.arr)); append_(Object.assign({no:x.no}, i)); setArr_(a, {st:"仕入", no:x.no, rec:i.name}); name = i.name; }
  else{ const c = rows_().filter(r => !r.no && r.sig === (p.row || {}).sig), r = c.filter(y => y.row === p.row.row)[0] || c[0]; if(!r || !setF_(r, x.no)) throw new Error("not_found"); name = r.name; }
  setNo_(x, {st:"使用中"}); hist_(p.by, [[x.no, "商品と結び付けた", name]]); return {};
}
function private_(i){
  if(!live_()){ ren_("私物", "", {name:i.name, cost:i.cost, shop:i.shop, date:i.date}); return; }
  real_();
  const s = SpreadsheetApp.openById(SS_ID).getSheetByName(PRIV); if(!s || String(s.getRange(2, 12).getValue()) !== "商品名" || String(s.getRange(2, 16).getValue()) !== "支払方法") throw new Error("columns_moved");
  const n = Math.max(1, s.getLastRow() - 2), v = s.getRange(3, 11, n, 3).getValues(); let w = 3; v.forEach((r, k) => { if(r[0] || r[1] || r[2]) w = k + 4; }); if(w > s.getMaxRows()) s.insertRowsAfter(s.getMaxRows(), 20);
  s.getRange(w, 11, 1, 4).setValues([[day_(i.date), text_(i.name), i.cost, text_(i.shop)]]);
}
/* 番号を付けたあとに私物へ：私物シートへ移し、番号は欠番 */
function toPrivate_(p){
  const x = one_(p.no), L = by_(rows_())[x.no]; if(!L) throw new Error("not_in_sheet"); if(L.length > 1 || L[0].st !== "出品中") throw new Error("not_in_stock"); const r = L[0]; if(p.base !== r.sig) throw new Error("changed_elsewhere");
  private_(r); if(live_()){ real_(); sh_().deleteRow(r.row); RC = null; } else ren_("削除", x.no); setNo_(x, {st:"欠番"}); hist_(p.by, [[x.no, "私物へ移して欠番", r.name]]); return {};
}

/* ---- 届く予定（発送メール） ---- */
function arr_(){ return tabRows_("arr").map((v, i) => ({i:i + 2, id:String(v[0]), shop:String(v[1]), order:String(v[2]), name:String(v[3]), price:Number(v[4]) || 0, cost:Number(v[5]) || 0, date:String(v[6]), sent:String(v[7]), code:String(v[8]), track:String(v[9]), st:String(v[10]), no:String(v[11]), rec:String(v[12]), op:String(v[13])})); }
function setArr_(a, o){ const C = {sent:8, track:10, st:11, no:12, rec:13, op:14}, s = tab_("arr"); Object.keys(o).forEach(k => s.getRange(a.i, C[k]).setValue(text_(o[k]))); }
const FROM = {"ssol-retail@geo-reply.com":"セカストオンライン", "tf_store@treasure-f.com":"トレファクオンライン", "e-mail@tinpanalley.co.jp":"RAGTAGオンライン", "onlinestore@okoku.jp":"買取王国オンライン"};
function mail_(){
  const seen = {}; tabRows_("mail").forEach(v => seen[v[0]] = 1);
  const T2 = GmailApp.search("from:(" + Object.keys(FROM).join(" OR ") + ") newer_than:" + (Object.keys(seen).length ? 4 : 14) + "d", 0, 100), M = [];
  T2.forEach(t => t.getMessages().forEach(m => { if(!seen[m.getId()]) M.push(m); })); if(!M.length) return 0;
  M.sort((a, b) => a.getDate() - b.getDate()); let A = arr_(), n = 0; const R = rows_(), used = {}, add = [], done = [];
  M.forEach(m => {
    const f = (String(m.getFrom()).match(/[\w.+-]+@[\w.-]+/) || [""])[0].toLowerCase(), shop = FROM[f]; done.push([m.getId(), now_()]); if(!shop) return;
    parse_(shop, String(m.getSubject()), String(m.getPlainBody()), m.getDate()).forEach(x => {
      const a = A.filter(y => y.id === x.id)[0];
      if(x.st === "欠品"){ if(a && (a.st === "注文" || a.st === "待ち")){ if(a.i) setArr_(a, {st:"欠品"}); a.st = "欠品"; } return; }
      if(a){ if(a.st === "注文" && x.st === "待ち"){ const st = early_(a) || (dup_(R, used, a) ? "記帳済み" : "待ち"); if(a.i) setArr_(a, {st:st, sent:x.sent, track:x.track}); Object.assign(a, {st:st, sent:x.sent, track:x.track}); n++; } return; }
      if(x.st === "待ち") x.st = early_(x) || (dup_(R, used, x) ? "記帳済み" : "待ち"); A.push(x); add.push(x); n++; });
  });
  add_("arr", add.map(x => [x.id, x.shop, x.order, x.name, x.price, x.cost, x.date, x.sent || "", x.code || "", x.track || "", x.st, "", "", ""])); add_("mail", done); return n;
}
/* 本番では、GO より前に買った商品は届く予定に出さない（今までどおり日曜に番号なしで記帳する） */
function early_(x){ return live_() && x.date < GO ? "開始前" : ""; }
/* もうシートに記帳してある商品（仕入先・仕入値が同じで、仕入日が3日以内の行）は、届く予定に出さない */
function dup_(R, used, x){ const r = R.filter(y => y.shop === x.shop && y.cost === x.cost && y.date && Math.abs(new Date(y.date) - new Date(x.date)) <= 3 * 864e5 && !used[y.row])[0]; if(r) used[r.row] = 1; return !!r; }
function yen_(s){ return Number(String(s || "").replace(/[^\d]/g, "")) || 0; }
/* 送料などを含む合計を、点数で割って1円の狂いもなく分ける */
function split_(L, extra){ const e = Math.floor(extra / L.length); L.forEach((x, i) => { x.cost = x.price + e + (i ? 0 : extra - e * L.length); }); }
function parse_(shop, sub, body, at){
  const day = ymd_(at), t = jst_(at).slice(0, 16), L = []; let m;
  if(shop === "セカストオンライン"){
    const st = /ご注文ありがとう/.test(sub) ? "注文" : /発送いたしました/.test(sub) ? "待ち" : /欠品/.test(sub) ? "欠品" : ""; if(!st) return [];
    const o = (body.match(/受注番号[\]　 ：:]*(\d{6,})/) || [])[1]; if(!o) return [];
    const re = /^[ 　]*(.+)\((\d{13})\)[ 　]*\r?\n[ 　]*価格 ([\d,]+)\(円\)/gm; while((m = re.exec(body))) L.push({id:"s" + o + "-" + m[2], shop:shop, order:o, name:m[1].trim(), price:yen_(m[3]), code:m[2], date:day, st:st, sent:st === "待ち" ? t : "", track:st === "待ち" ? (body.match(/お荷物伝票番号：(\d+)/g) || []).map(x => x.replace(/\D/g, "")).join(" ") : ""});
    if(L.length) split_(L, 770); return L;                                   // 送料770円は注文ごとに1回
  }
  if(shop === "トレファクオンライン"){
    if(!/発送が完了/.test(sub)) return []; const tr = (body.match(/伝票番号\s*=\s*([\d-]+)/) || [])[1] || "";
    const re = /お問い合わせID：(\d+)[\s\S]*?ご注文日時：(\d{4}-\d{2}-\d{2})[\s\S]*?商品名：(.+?)\r?\n[\s\S]*?販売価格：([\d,]+)円/g; while((m = re.exec(body))) L.push({id:"t" + m[1], shop:shop, order:m[1], name:m[3].trim(), price:yen_(m[4]), code:"", date:m[2], st:"待ち", sent:t, track:tr});
    if(L.length) split_(L, 650); return L;                                   // 送料650円（2026年12月の記帳と一致）
  }
  if(shop === "RAGTAGオンライン"){
    if(!/商品発送のお知らせ/.test(sub)) return []; const o = (body.match(/【注文番号】(\S+)/) || [])[1], tot = yen_((body.match(/【お支払総額】([\d,]+)円/) || [])[1]), tr = (body.match(/\[お荷物伝票番号\]\s*(\d+)/) || [])[1] || ""; if(!o) return [];
    const re = /【アイテムコード】(\S+)\r?\n[ 　]*(.+?)\r?\n[^\n]*?小計（税込）：([\d,]+)円/g; while((m = re.exec(body))) L.push({id:"r" + o + "-" + m[1], shop:shop, order:o, name:m[2].trim(), price:yen_(m[3]), code:m[1], date:day, st:"待ち", sent:t, track:tr});
    return share_(L, tot);
  }
  if(shop === "買取王国オンライン"){
    if(!/商品発送のお知らせ/.test(sub)) return []; const o = (body.match(/\[受注番号\]\s*#?(\d+)/) || [])[1], tot = yen_((body.match(/お支払い金額合計\s*([\d,]+)円/) || [])[1]), tr = (body.match(/\[送り状番号\]\s*(\d+)/) || [])[1] || ""; if(!o) return [];
    const re = /商品名：(.+?)\r?\n価格：([\d,]+)円（税抜）/g; while((m = re.exec(body))) L.push({id:"o" + o + "-" + (L.length + 1), shop:shop, order:o, name:m[1].trim(), price:Math.round(yen_(m[2]) * 1.1), code:"", date:day, st:"待ち", sent:t, track:tr});
    return share_(L, tot);
  }
  return [];
}
/* 支払った合計（送料・割引を含む）を価格の割合で分け、合計をぴったり合わせる */
function share_(L, tot){ const s = L.reduce((n, x) => n + x.price, 0); if(!L.length) return L; if(!tot || !s){ L.forEach(x => x.cost = x.price); return L; } let left = tot; L.forEach((x, i) => { x.cost = i === L.length - 1 ? left : Math.round(tot * x.price / s); left -= x.cost; }); return L; }

/* ---- 棚卸し（tana/） ---- 1つの記録＝1行（回＋キー）。同じキーは「更新」が新しい方を残すので、何人で同時に読んでも消えない */
/* 番号の付いた商品ぜんぶ（売却済みも）と、番号のない在庫の点数・仕入値の合計 */
function stock_(){
  const m = by_(rows_()), L = Object.keys(m).map(no => { const r = pick_(m[no]); return [no, r.name, r.cost, r.shop, r.date, r.st]; }), z = rows_().filter(r => !r.no && r.st === "出品中" && r.cost > 0);
  return {rows:L, voids:nos_().filter(x => x.st === "欠番").map(x => x.no), none:z.length, noneCost:z.reduce((n, r) => n + r.cost, 0)};
}
function tana_(p){
  const a = String(p.a || ""), s = Number(p.since) || 0, V = tabRows_("tana"); let top = s; const L = [], au = [];
  V.forEach(v => { const c = Number(v[4]) || 0; if(String(v[1]) === "m") au.push([String(v[0]), String(v[2]), Number(v[3]) || 0]); if(a && String(v[0]) === a){ if(c > top) top = c; if(c >= s) L.push([String(v[1]), String(v[2]), Number(v[3]) || 0]); } });
  return {L:L, since:top, audits:au};
}
function tanaPut_(p){
  const a = String(p.a || ""); if(!/^t[a-z0-9]{8,20}$/.test(a)) throw new Error("bad_id"); const W = (p.L || []).slice(0, 2000), V = tabRows_("tana"), at = {}, s = tab_("tana"), add = {}; let t = Date.now();
  V.forEach((v, i) => { if(Number(v[4]) >= t) t = Number(v[4]) + 1; if(String(v[0]) === a) at[v[1]] = i; });
  W.forEach(x => { const k = String(x[0]).slice(0, 120), v = String(x[1]).slice(0, 45000), u = Number(x[2]) || 0; if(at[k] !== undefined){ if(Number(V[at[k]][3]) < u){ V[at[k]][3] = u; s.getRange(at[k] + 2, 3, 1, 3).setValues([[text_(v), u, t]]); } } else if(!add[k] || add[k][3] < u) add[k] = [a, k, v, u, t]; });
  add_("tana", Object.keys(add).map(k => add[k])); SpreadsheetApp.flush(); return tana_(p);
}
/* ホームの未対応：いま行っている棚卸しで、まだ処理していない点数 */
function tanaCount_(){
  const V = tabRows_("tana"); let c = null; V.forEach(v => { if(String(v[1]) === "m"){ const o = js_(v[2]) || {}; if(!o.end && (!c || o.start > c.start)) c = {id:String(v[0]), start:o.start, name:o.name}; } }); if(!c) return {n:0};
  const z = V.filter(v => String(v[0]) === c.id && String(v[1]) === "z").map(v => js_(v[2]))[0]; return {n:z ? z.un : 0, name:c.name};
}

/* ---- 写真 ---- */
function folder_(){ const P = props_(), id = P.getProperty("FOLDER_ID"); if(id){ try{ const f = DriveApp.getFolderById(id); if(!f.isTrashed()) return f; }catch(_){} } const f = DriveApp.createFolder("ReKiL 管理番号 写真"); P.setProperty("FOLDER_ID", f.getId()); return f; }
function prow_(){ const s = tab_("photo"), n = s.getLastRow() - 1; return n > 0 ? s.getRange(2, 1, n, 3).getValues().map((r, i) => ({row:i + 2, fid:String(r[0]), no:String(r[1]), n:String(r[2])})) : []; }
function photo_(p){
  const x = one_(p.no), n = String(p.n || ""); if(!/^[a-z0-9]{8,40}$/.test(n)) throw new Error("no_id");
  const had = prow_().filter(r => r.no === x.no && r.n === n)[0]; if(had) return had.fid;
  const m = String(p.data || "").match(/^data:(image\/jpeg);base64,(.+)$/); if(!m) throw new Error("no_photo");
  const th = /^data:image\/jpeg;base64,[A-Za-z0-9+\/=]{1,45000}$/.test(String(p.thumb || "")) ? p.thumb : "";
  const f = folder_().createFile(Utilities.newBlob(Utilities.base64Decode(m[2]), m[1], x.no + "_" + n + ".jpg")); add_("photo", [[f.getId(), x.no, n, th, now_()]]); return f.getId();
}
function thumbs_(fids){ const o = {}, s = tab_("photo"), w = fids.slice(0, 40).map(String); prow_().forEach(r => { if(w.indexOf(r.fid) >= 0) o[r.fid] = String(s.getRange(r.row, 4).getValue()); }); return o; }
function full_(fid){ if(!prow_().some(r => r.fid === String(fid))) throw new Error("not_found"); return "data:image/jpeg;base64," + Utilities.base64Encode(DriveApp.getFileById(String(fid)).getBlob().getBytes()); }
function photoDel_(fids){ const s = tab_("photo"); prow_().filter(r => fids.indexOf(r.fid) >= 0).reverse().forEach(r => { try{ DriveApp.getFileById(r.fid).setTrashed(true); }catch(_){} s.deleteRow(r.row); }); }
