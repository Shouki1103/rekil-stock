/* ReKiL 共通：データの読み書き（2026-12-28）
   ・RekilZaiko.load(cb)  … 在庫/売上管理シートの商品リスト。端末の前回分をすぐ渡し、最新が読めたらもう一度渡す。保存できなくても最新を必ず使う
   ・RekilShare("__名前", {onChange, onState}) … 全端末・Claude で共有する小さなデータ。「ReKiL 出品データ」シートの1行に入れる（__nittou と同じ仕組み・同じ暗証番号）
       all() 全部／get(id)／put(id, 内容)／del(id)／pull()。1件ごとに upd（更新時刻）を持ち、新しい方を残す。削除は del 印
   ・裏でまとめて書き直す処理は入れない（CLAUDE.md「保存エラーを起こさないために」） */
(function(){
  const G = id => `https://script.google.com/macros/s/${id}/exec`, SHU = G("AKfycbzzmGd5tUgSpmr-glVqyCmjSr-657mbbVy6HH7GS6jDQ5cHLWtHS0_qLxG9r3d6KjBXHg"), ZK = G("AKfycbzOhUEYHb8aw2YofUdx1o9v19HzFqHBSP0cN4nfcHpvaBJX51z36H4HavxHMD37NZVcLQ");
  const lg = (k, d) => { try{ const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); }catch(_){ return d; } }, lset = (k, v) => { try{ localStorage.setItem(k, JSON.stringify(v)); return true; }catch(_){ return false; } };
  const pass = k => { try{ return localStorage.getItem(k) || localStorage.getItem("rekil-pass") || ""; }catch(_){ return ""; } }, fail = c => Object.assign(new Error(c), {code:c});
  async function post(url, body, passKey, ms = 40000){ const p = pass(passKey); if(!p) throw fail("nopass"); const ac = new AbortController(), t = setTimeout(() => ac.abort(), ms); let j;
    try{ j = await (await fetch(url, {method:"POST", signal:ac.signal, headers:{"Content-Type":"text/plain;charset=utf-8"}, body:JSON.stringify({...body, pass:p})})).json(); }catch(_){ throw fail("network"); }finally{ clearTimeout(t); }
    if(!j.ok) throw fail(j.error || "error"); return j; }
  const MSG = {nopass:"暗証番号がまだ入っていません。", passcode:"暗証番号が違います。", network:"電波がないか、返事がありません。前回の内容を表示しています。"}, say = c => MSG[c] || "読み込めませんでした（" + c + "）";
  const num = v => { if(typeof v === "number") return v; const s = String(v ?? "").normalize("NFKC").replace(/[,¥円\s]/g, ""); if(!s) return NaN; const m = s.match(/^\((.+)\)$/); return m ? -Number(m[1]) : Number(s); };
  const day = v => { const s = String(v || ""); if(/T\d/.test(s)){ const d = new Date(s); return isNaN(d) ? "" : new Date(+d + 324e5).toISOString().slice(0, 10); } const m = s.match(/^(\d{4})[\/-](\d{1,2})[\/-](\d{1,2})/); return m ? `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}` : ""; };
  const row = r => ({no:String(r[0] ?? ""), name:String(r[1] ?? ""), cost:num(r[2]), src:String(r[3] ?? "").trim(), buy:day(r[4]), buyRaw:String(r[4] ?? ""), memo:String(r[5] ?? ""), st:String(r[6] ?? ""), sold:day(r[7]), sale:num(r[8]), ch:String(r[9] ?? ""), total:num(r[10]), profit:num(r[11])});
  window.RekilZaiko = {row, num, day, say, async load(cb){ const c = lg("rekil-zaiko-cache", null); if(c && c.result) cb(c.result.map(row), {at:c.at, old:true});
    const j = await post(ZK, {action:"list"}, "rekil-zaiko-pass", 60000); cb(j.result.map(row), {at:j.at || Date.now(), old:false}); lset("rekil-zaiko-cache", {at:j.at || Date.now(), result:j.result}); }};
  /* seisan/apps-script.gs をデプロイしたURL（売上の書き込み・湿度）。空の間は、アプリに「準備待ち」と出る */
  window.RekilKicho = "https://script.google.com/macros/s/AKfycby5FM8yBX3NxydrqryGJuBUuhVia7BDDhBDFn4-d9BT8GeKWkTFZczQYdSJQbc0hNxs/exec";
  window.RekilPost = post; window.RekilSay = say; window.RekilShuppin = SHU;
  window.RekilShare = function(id, o = {}){
    const K = "share" + id, kq = K + "-q"; let m = new Map(lg(K, []).map(r => [r.id, r])), Q = new Set(lg(kq, [])), on = 0, wait = 0, lists = null;
    const keep = () => { const a = lset(K, [...m.values()]), b = lset(kq, [...Q]); if(!(a && b) && Q.size) state("この端末の空きがなく、控えを残せません。送り終わるまで画面を閉じないでください。"); };
    const state = t => o.onState && o.onState(t, Q.size), live = () => [...m.values()].filter(r => !r.del);
    const take = j => { lists = ((j.data || {}).lists || []); const r = lists.find(l => l.id === id); let ch = 0; ((r && r.recs) || []).forEach(x => { const y = m.get(x.id); if(!y || (+x.upd || 0) > (+y.upd || 0)){ m.set(x.id, x); Q.delete(x.id); ch = 1; } }); return ch; };
    async function send(){ if(on || !Q.size) return; on = 1; const S = [...Q].map(k => [k, m.get(k) && m.get(k).upd]);
      try{ take(await post(SHU, {action:"get"}, "rekil-shuppin-pass")); const old = Date.now() - 200 * 864e5; const recs = [...m.values()].filter(r => !(r.del && r.upd < old));
        take(await post(SHU, {action:"save", list:{id, auction:"cfg", status:"cfg", recs, items:[]}}, "rekil-shuppin-pass")); S.forEach(([k, u]) => { if(m.get(k) && m.get(k).upd === u) Q.delete(k); }); wait = 0; keep(); state(""); o.onChange && o.onChange(live()); }
      catch(e){ wait++; keep(); state(say(e.code)); if(wait < 4 && !/pass/.test(e.code)) setTimeout(send, 1500 * wait); }
      finally{ on = 0; if(Q.size && !wait) send(); } }
    async function pull(){ if(on) return; try{ const ch = take(await post(SHU, {action:"get"}, "rekil-shuppin-pass")); keep(); state(""); if(ch !== null) o.onChange && o.onChange(live()); if(Q.size) send(); }catch(e){ state(say(e.code)); } }
    const put = (k, v) => { m.set(k, {...v, id:k, upd:Date.now()}); Q.add(k); keep(); o.onChange && o.onChange(live()); wait = 0; clearTimeout(put.t); put.t = setTimeout(send, 250); };
    addEventListener("online", () => { wait = 0; send(); }); document.addEventListener("visibilitychange", () => { if(document.visibilityState === "visible"){ wait = 0; pull(); } }); setTimeout(pull, 0);
    return {all:live, get:k => { const r = m.get(k); return r && !r.del ? r : null; }, put, del:k => put(k, {...(m.get(k) || {}), del:true}), pull, lists:() => lists, busy:() => Q.size > 0}; };
})();
