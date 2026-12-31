/* 出品データ（shuppin）に貼ったメルカリのリンクを、メルカリ再出品の一覧に重ねる（2026-12-25 代表）。
   ・表示のたびに計算するだけで、どちらのデータも書き換えない（裏の一括保存はしない）
   ・メルカリ再出品アプリとReKiLホームの両方で使う。直したら両方の ?v= を上げる
   ・eBayにも出している商品は _e にeBayの商品番号を入れる。eBayだけの商品は mid を「e＋12桁」にする（2026-12-29 代表）
   重ね方：同じメルカリ番号で、出品データの新しい開催を1つ選ぶ
   ・その開催の分を利用者がメルカリ再出品側で操作済み（戻り・再出品済・完了・落札）なら、そちらを優先
   ・業者未登録・前の開催のままの控えには、出品データのオークション・開催日・結果を重ねて表示 */
(function(root){
const S = v => String(v ?? "").trim();
const mid = u => { const m = /(?:^|\/)(m\d{8,})(?:\D|$)/i.exec(S(u).normalize("NFKC")); return m ? m[1].toLowerCase() : ""; };
const AC = {jds:"JDS【新宿】", jds_osaka:"JDS【大阪】", jwa:"JWA", apre:"アプレ", prime:"プライム", ecooku:"エコオク【ブランド】", ecotre:"エコトレ【道具】", auknet:"オークネット", monobank:"モノバンク", penguin:"ペンギン", komehyo:"コメ兵", starbuyers:"スターバイヤーズ", jba:"JBA【バッグ】", jba_tokei:"JBA【時計】", jba_houseki:"JBA【宝石】", revauc:"リバオク【バッグ】", revauc_tokei:"リバオク【時計】", revauc_jewelry:"リバオク【ジュエリー】", trefac:"トレファク", yahoo:"ヤフオク"};
function lotOf(L, i){ const it = L.items[i]; if(L.auction === "auknet") return S(it.uke) ? "受付番号 " + S(it.uke) : "No." + (i + 1);
  const A = root.AUCS, a = A && A.AUC.find(x => x.id === L.auction);
  if(a && A.canFix(a)){ const s = A.assign(L, L.items)[i]; if(s && s.box !== "") return "箱番 " + (a.seqBox ? "B" + String(s.box).replace(/^[A-Za-z]+/, "") : s.box) + "-" + s.eda; }
  return "No." + (A && A.noOf ? A.noOf(L, i) : i + 1); }
/* 出品データのリスト → リンクのある商品だけの小さい控え */
function pick(lists){ const out = [], bad = [];
  (lists || []).forEach(L => { if(String(L.id).startsWith("__") || L.status === "deleted" || L.status === "cfg") return;
    const yg = L.auction === "yahoo" && root.AUCS && root.AUCS.yahooGroups ? root.AUCS.yahooGroups(L.items || []) : null;
    (L.items || []).forEach((it, i) => { const e = (/\d{12}/.exec(S(it.elink)) || [""])[0]; if(!S(it.mlink) && !e) return; const m = S(it.mlink) ? mid(it.mlink) : "e" + e, nm = [it.brand, it.name || it.material].map(S).filter(Boolean).join(" ");
      if(!m){ bad.push({lid: L.id, auction: L.aucName || AC[L.auction] || L.auction, date: L.date || "", name: nm}); return; }
      const re = (L.relist || []).slice().sort(), rd = S(it.rd) || L.date || "", fin = L.status === "done" && L.endAt && (it.res === "sold" || it.res === "back");
      out.push({mid: m, e, lid: L.id, auction: L.aucName || AC[L.auction] || L.auction, date: L.date || "", relist: re.concat(L.relistOld || []), name: nm, lot: L.auction === "yahoo" ? (yg ? yg[i].id : "") : lotOf(L, i), yn: yg ? yg[i].name : S(it.yname), ph: S(it.photoId), kan: S(it.kanri), reg: L.status === "done",
        res: L.status === "done" && L.endAt ? S(it.res) : "", next: fin ? rd : re.find(d => d > rd) || re[re.length - 1] || "", upd: +L.updated || 0}); }); });
  return {rows: out, bad}; }
const FIN = ["return", "sold", "relisted", "closed"];
function merge(items, rows){ const by = {}, d9 = r => r.date || "9999";
  (rows || []).forEach(r => { const o = by[r.mid]; if(!o || d9(r) > d9(o) || (d9(r) === d9(o) && r.upd > o.upd)) by[r.mid] = r; });
  const out = (items || []).slice();
  Object.values(by).forEach(r => {
    const date = r.res && r.next ? r.next : r.date, status = {sold: "sold", back: "return"}[r.res] || "shuppin";
    const info = {_l: r.lid, _reg: r.reg, _ph: r.ph, _kan: r.kan, _yn: r.yn, _e: r.e, _re: !!r.res && date !== r.date};
    const mine = out.map((x, k) => ({x, k})).filter(o => o.x.mid === r.mid);
    const bound = mine.find(o => FIN.includes(o.x.status) && (r.date ? o.x.date === r.date || (o.x.date && r.relist.includes(o.x.date)) : !o.x.date && o.x.auction === r.auction));
    if(bound){ out[bound.k] = {...bound.x, _l: r.lid, _reg: r.reg, _ph: r.ph, _kan: r.kan, _yn: r.yn, _e: r.e}; return; }
    const act = mine.find(o => ["hikae", "shuppin", "return"].includes(o.x.status));
    if(act && act.x.date && act.x.date > d9(r) && !r.relist.includes(act.x.date)) return;   // メルカリ再出品側のほうが新しい開催
    const v = {...(act ? act.x : {id: "sx-" + r.mid, mid: r.mid, memo: "", createdAt: r.upd, updatedAt: r.upd}), auction: r.auction, date, status, ...info};
    v.name = (act && act.x.name) || r.name; v.lot = r.lot;
    if(act) out[act.k] = v; else out.push(v); });
  return out; }
root.MLINK = {mid, pick, merge, AC};
if(typeof module !== "undefined") module.exports = root.MLINK;
})(typeof window !== "undefined" ? window : globalThis);
