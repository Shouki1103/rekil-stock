/* ReKiL 共通：日本語の改行をきれいにする（2026-12-29 代表「改行がおかしい所も全部直して」）
   ・「入／っていません」「ブロ／ーチ」のように、小さい文字・伸ばし棒で行が始まらないようにする（line-break:strict）
   ・言葉の途中で折れないようにする。PC・Android は auto-phrase。iPhone は auto-phrase が無いので、言葉の切れ目（lib/bunsetsu.js）に折ってよい印 <wbr> を入れる
   ・文字の中身は変えない（<wbr> は文字に数えない）。入力欄・ボタン・短い文字・折れない文字には触らない。アプリ側には何も書かない（lib/tabs.js が読み込む） */
(function(){
  if(window.__rekilKaigyo) return; window.__rekilKaigyo = 1;
  const me = document.currentScript && document.currentScript.src || location.href, AUTO = !window.__kaigyoTest && window.CSS && CSS.supports("word-break", "auto-phrase");
  const st = document.createElement("style"); st.textContent = `:where(body){line-break:strict;text-wrap:pretty}${AUTO ? ":where(body){word-break:auto-phrase}" : ".rekil-kg{word-break:keep-all!important;overflow-wrap:anywhere!important}td.rekil-kg,th.rekil-kg,td .rekil-kg{overflow-wrap:break-word!important}rekil-w{white-space:nowrap}"}`; (document.head || document.documentElement).append(st);
  if(AUTO) return;
  const SKIP = "script,style,noscript,textarea,input,select,option,pre,code,svg,canvas,button,[contenteditable],.toast", done = new WeakSet(), C = new Map(); let P = null, Q = new Set(), on = 0;
  const cut = t => { let r = C.get(t); if(!r){ if(C.size > 4000) C.clear(); C.set(t, r = P(t)); } return r; };
  function one(n){
    if(done.has(n) || !n.isConnected) return; done.add(n); const t = n.data; if(t.trim().length < 9 || !/[ぁ-んァ-ヶ一-龠]/.test(t)) return;
    const e = n.parentElement; if(!e || e.closest(SKIP) || e.isContentEditable) return; const s = getComputedStyle(e); if(/nowrap|pre/.test(s.whiteSpace) || s.wordBreak === "break-all" || /flex|grid/.test(s.display)) return;   // flex の直下の文字は、分けると並びが崩れるので触らない
    const L = cut(t); if(L.length < 2){ e.classList.add("rekil-kg"); return; } const f = document.createDocumentFragment(); L.forEach((x, i) => { if(i) f.append(document.createElement("wbr")); const k = document.createTextNode(x); done.add(k); if(x.trim().length <= 10 && /[」）』】・〜／、。]./.test(x.trim())){ const w = document.createElement("rekil-w"); w.append(k); f.append(w); }else f.append(k); }); n.replaceWith(f); e.classList.add("rekil-kg");
  }
  function add(r){ if(r.nodeType === 3){ Q.add(r); }else if(r.nodeType === 1 || r.nodeType === 11){ const w = document.createTreeWalker(r, NodeFilter.SHOW_TEXT); let n; while(n = w.nextNode()) if(!done.has(n)) Q.add(n); } if(Q.size && !on && P){ on = 1; requestAnimationFrame(run); } }
  function run(){ const t = performance.now(); for(const n of Q){ Q.delete(n); one(n); if(performance.now() - t > 8) break; } on = 0; if(Q.size){ on = 1; requestAnimationFrame(run); } }
  window.RekilKaigyo = r => { const s = document.createElement("style"); s.textContent = ".rekil-kg{word-break:keep-all;overflow-wrap:anywhere}rekil-w{white-space:nowrap}"; r.append(s); add(r); };
  const x = document.createElement("script"); x.src = new URL("bunsetsu.js?v=1", me).href; x.onload = () => { P = window.RekilBunsetsu; const go = () => { add(document.body); new MutationObserver(M => M.forEach(m => m.addedNodes.forEach(add))).observe(document.body, {childList:true, subtree:true}); }; document.body ? go() : document.addEventListener("DOMContentLoaded", go); }; document.head.append(x);
})();
