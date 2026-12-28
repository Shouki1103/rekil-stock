/* 在庫の商品詳細から、管理番号のシールをワンタッチで出す・出品ページへ飛ぶ（2026-12-29 代表。出品中・売却済み・すべてで同じ）
   ・番号を出すのは kanri/apps-script.gs だけ。番号が無い商品は、その場で番号を付けて（assign）すぐ印刷する。押し直しても番号は増えない（op）
   ・商品と番号は、商品名・仕入値・仕入先・仕入日が全部同じ物で結び付ける。同じ内容の商品がいくつもある時は、番号を選んでもらう
   ・出品先は lib/listing.js の1か所で集める（番号が同じ物だけ。商品名が似ているだけでは出さない） */
(() => {
  const API = window.ZAIKO_KANRI || "https://script.google.com/macros/s/AKfycbzFOlFNG6GzhCh6r3Q7SHSGjC40sjmlzISUAzzqDYIkajPfYLlCwwHne_UGqcta04wBpw/exec";
  const js = (u, ok) => ok() ? Promise.resolve() : new Promise((y, n) => { const s = document.createElement("script"); s.src = u; s.onload = y; s.onerror = () => n(new Error("load")); document.head.append(s); });
  const lg = k => { try{ return localStorage.getItem(k) || ""; }catch(_){ return ""; } }, lj = k => { try{ return JSON.parse(localStorage.getItem(k)); }catch(_){ return null; } }, rnd = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), b => "abcdefghijklmnopqrstuvwxyz0123456789"[b % 36]).join("");
  const code = () => lg("rekil-kanri-pass") || lg("rekil-pass") || pass, fail = c => Object.assign(new Error(c), {code:c});
  async function api(action, p = {}, ms = 90000){ const k = code(); if(!k) throw fail("nopass"); const ac = new AbortController(), t = setTimeout(() => ac.abort(), ms); let j; try{ j = await (await fetch(API, {method:"POST", signal:ac.signal, headers:{"Content-Type":"text/plain;charset=utf-8"}, body:JSON.stringify({action, pass:k, by:lg("rekil-who"), ...p})})).json(); }catch(_){ throw fail("network"); }finally{ clearTimeout(t); } if(!j.ok) throw fail(j.error || "error"); if(!lg("rekil-pass")) try{ localStorage.setItem("rekil-pass", k); }catch(_){} return j; }
  const EM = {network:"電波がないか、返事がありません。つながってからもう一度押してください（番号は増えません）", passcode:"暗証番号が違います", nopass:"暗証番号を入れてください", not_found:"シートのこの商品が見つかりません。右上の「更新」を押してからやり直してください"}, msg = c => EM[c] || (/^void_number/.test(c) ? "使わないことにした番号です" : /lock|timed out/i.test(c) ? "ほかの人の発行と重なりました。もう一度押してください" : "できませんでした（" + c + "）");
  const day = d => { const m = String(d || "").match(/^(\d{4})[\/-](\d{1,2})[\/-](\d{1,2})/); return m ? m[1] + "-" + m[2].padStart(2, "0") + "-" + m[3].padStart(2, "0") : ""; };
  const K = (n, c, s, d) => [String(n).trim(), Math.round(+c || 0), String(s).trim(), day(d)].join("|"), kr = r => K(r.name, r.cost, r.src, r.buy);
  /* 番号の一覧：前に読んだ分をすぐ使い、裏で最新にする */
  let NO = null, SAME = null, sameOf = null, st0 = 0, ld = null, lok = null, ng = ""; const index = L => { const m = new Map(); L.forEach(x => { const k = K(x[1], x[2], x[3], x[4]); m.has(k) ? m.get(k).push(x[0]) : m.set(k, [x[0]]); }); return m; };
  { const c = lj("tana-sheet"); if(c && c.rows && !c.part) NO = index(c.rows); }
  const nums = () => ld || (Date.now() - st0 < 60000 ? Promise.resolve() : ld = api("stock", {}, 60000).then(j => { NO = index(j.rows); st0 = Date.now(); ng = ""; }, e => { ng = e.code; }).then(() => { ld = null; fill(); const d = document.querySelector(".item.open .ex"), r = d && find(d.closest(".item").dataset.k); if(r) prep(r); }));
  const same = r => { if(sameOf !== rows){ sameOf = rows; SAME = new Map(); rows.forEach(x => { const k = kr(x); SAME.set(k, (SAME.get(k) || 0) + 1); }); } return SAME.get(kr(r)) || 1; };
  let lt = 0; const lists = () => { if(Date.now() - lt < 60000) return; lt = Date.now(); (async () => { await js("../lib/share.js?v=1", () => window.RekilShare); await js("../mercari/link.js?v=2026-12-28-ac", () => window.MLINK); await js("../lib/listing.js?v=3", () => window.RekilListing); lok = await RekilListing.load(); fill(); })().catch(() => { lok = false; lt = 0; fill(); }); };
  const OLD = no => !/^[RT]\d{5,}$/.test(no), find = k => rows.find(r => `${r.no}|${r.name}` === k), md = d => d ? `${+d.slice(5, 7)}/${+d.slice(8, 10)}` : "";
  /* 番号で結び付いた出品が無い時：商品名が似ている出品中の物を、候補として見せるだけ（結び付けない・閉じておく） */
  let near = ""; const cand = r => { const T = tokenize(r.name); if(!T.length) return []; return RekilListing.search(() => true).map(x => { const t = norm(x.t), n = T.filter(k => k.vs.some(v => t.includes(v))).length; return {x, n, ok:T[0].vs.some(v => t.includes(v))}; }).filter(o => o.ok && o.n > 1).sort((a, b) => b.n - a.n).slice(0, 8).map(o => o.x); };
  const url = x => x.s === "eb" ? "https://www.ebay.com/itm/" + x.id : "https://jp.mercari.com/item/" + x.id;
  function maybe(r){ if(r.st !== "出品中" || !lok && !window.RekilListing) return ""; const k = kr(r); if(near !== k) return '<button class="xb g" data-near type="button">🔍 似ている出品を探す</button>'; const L = cand(r);
    return L.length ? '<p class="xm">商品名が似ている出品です。番号では確かめていないので、写真で見分けてください。</p>' + L.map(x => { const im = RekilListing.thumb(x); return `<a class="xl" href="${url(x)}" target="_blank" rel="noopener noreferrer">${im ? `<img src="${esc(im)}" loading="lazy" alt="">` : ""}<span><b>${x.s === "eb" ? "eBay" : "メルカリ"}</b>　${x.s === "eb" ? "$" : "¥"}${Number(x.p).toLocaleString()}<br>${esc(x.t)}</span><i>開く ›</i></a>`; }).join("") : '<p class="xm">似ている出品は見つかりませんでした。</p>'; }
  function links(L, r){ if(lok === null) return '<p class="xm">出品先を調べています…</p>'; const h = L.map(no => { const f = RekilListing.find(no); return f.pages.filter(p => /^https:\/\//.test(p.url)).map(p => `<a class="xl" href="${esc(p.url)}" target="_blank" rel="noopener noreferrer"><b>${esc(p.site)}</b><span>${p.on === true ? "出品中" : p.on === false ? "出品は終わっています" : "出品ページ"}${p.price ? "　" + esc(p.price) : ""}</span><i>開く ›</i></a>`).join("") + f.auc.map(a => `<a class="xl" href="../shuppin/"><b>${esc(a.name)}</b><span>${md(a.date)} ${esc(a.st)}</span><i>出品データ ›</i></a>`).join(""); }).join("");
    return (h || '<p class="xm">この番号と結び付いている出品ページは、まだありません。</p>' + maybe(r)) + (lok ? "" : '<p class="xm r">出品先の一部が読めませんでした。</p>') + `<a class="xs" href="../kanri/#n=${encodeURIComponent(L[0])}">＋ 出品ページを結び付ける・番号の詳細</a>`; }
  function html(r){ const L = (NO && NO.get(kr(r))) || [], n = same(r), one = L.length === 1 && n === 1, wait = !NO && !ng;
    const bt = wait ? '<button class="xb" type="button" disabled>番号を調べています…</button>' : one ? `<button class="xb" data-seal="${esc(L[0])}" type="button">🏷 管理番号シールを出す<small>${esc(L[0])}</small></button>` : L.length ? `<p class="xm">同じ内容の商品が${n}点あります。出す番号を押してください。</p><div class="xg">${L.map(x => `<button class="xb" data-seal="${esc(x)}" type="button">🏷 ${esc(x)}</button>`).join("")}</div>${n > L.length ? '<button class="xb g" data-seal="" type="button">🏷 番号のない分に、新しく付けて出す</button>' : ""}` : '<button class="xb" data-seal="" type="button">🏷 管理番号シールを出す<small>番号を付けて印刷します</small></button>';
    return bt + (ng && !NO ? `<p class="xm r">${esc(msg(ng))}</p>` : "") + `<h4>出品ページ</h4>` + (L.length ? links(L, r) : wait ? "" : '<p class="xm">管理番号がまだ無いので、出品ページと結び付いていません。シールを出すと、結び付けられます。</p>' + maybe(r)); }
  /* 開いている商品の中だけを書く */
  function fill(){ const d = document.querySelector(".item.open .ex"); if(!d) return; const r = find(d.closest(".item").dataset.k); if(!r) return; const h = html(r); if(d._h !== h) d.innerHTML = d._h = h; }
  window.rekilEx = () => { fill(); const d = document.querySelector(".item.open .ex"); if(d){ const r = find(d.closest(".item").dataset.k); if(r) prep(r); nums(); lists(); } };

  let busy = 0, last = null; window.rekilCanReload = () => !busy && $("#xs").hidden;
  document.body.insertAdjacentHTML("beforeend", '<div id="xs" hidden><div class="xbox" role="dialog" aria-modal="true"></div></div>');
  const sheet = h => { const s = $("#xs"); s.firstChild.innerHTML = h; s.hidden = false; }, close = () => { $("#xs").hidden = true; };
  const op = p => { const k = JSON.stringify(p), o = lj("zaiko-op"), v = o && o.k === k && Date.now() - o.at < 18e5 ? o.op : rnd(); try{ localStorage.setItem("zaiko-op", JSON.stringify({k, op:v, at:Date.now()})); }catch(_){} return v; }, opEnd = () => { try{ localStorage.removeItem("zaiko-op"); }catch(_){} };
  /* 押したら待たせない（2026-12-29 代表「押したら直ぐに出力」）：部品は詳細を開いた時に先に読んでおく。番号のある商品は、その場でシールを作って印刷画面を先に出し、
     「印刷した」の記録は裏で送る（失敗しても3回まで送り直す）。番号の無い商品だけは、番号をもらうまで待つ（番号のだぶり防止。勝手に先取りしない） */
  let libs = null; const ready = () => libs || (libs = Promise.all([js("../lib/qrcode.js", () => window.qrcode), js("../shuppin/brand.js?v=2026-12-28-3", () => window.BRANDEN)]).then(() => js("../lib/label.js?v=2026-12-28-6", () => window.RekilLabel)).catch(e => { libs = null; throw e; }));
  const INFO = new Map(), info = no => { if(!INFO.has(no)) INFO.set(no, api("get", {no}).then(j => { INFO.get(no).v = j.item; }).catch(() => INFO.delete(no))); return INFO.get(no); };   // 手直しした文字（over）・前に印刷した日
  function prep(r){ ready().catch(() => {}); const L = (NO && NO.get(kr(r))) || []; L.slice(0, 5).forEach(no => { if(!OLD(no)) info(no); }); }
  const rowIt = r => ({name:r.name, cost:r.cost, shop:r.src, date:day(r.buy), note:r.memo});
  function show(x, extra){ const LB = RekilLabel, cs = [LB.draw(LB.content(x.no, x.it, x.over))]; last = {x, cs, rec:null};
    sheet(`<h3>${esc(x.no)} のシール</h3><p class="xm"><span id="xw">${x.was ? WAS : ""}</span>印刷画面で「62×29mm」「倍率100%」を選び、「プリント」を押してください。</p><div id="xp"></div><button class="xb" data-x="again" type="button">印刷画面をもう一度出す</button><button class="xb g" data-x="share" type="button">ブラザーのアプリで印刷（共有）</button><div class="xg">${x.old ? "" : '<button class="xb g" data-x="ng" type="button">印刷できなかった</button>'}<button class="xb g" data-x="close" type="button">できた・閉じる</button></div>`); $("#xp").append(cs[0]); LB.print(cs); return last; }
  const WAS = "前にも印刷した番号です。古いシールは、はがして捨ててください。<br>";
  async function record(o){ for(let i = 0; i < 3; i++) try{ const y = (await api("print", {nos:[o.x.no]})).items[0]; o.x.was = y.was; INFO.delete(o.x.no); if(last === o && y.was && !$("#xs").hidden) $("#xw").innerHTML = WAS; return true; }catch(e){ if(e.code !== "network" && !/lock|timed/i.test(e.code)){ toast(msg(e.code)); return false; } await new Promise(k => setTimeout(k, 1500 * (i + 1))); }
    toast(`${o.x.no} の「印刷した」の記録を送れませんでした。シールはそのまま使えます`); return false; }
  async function seal(b){ if(busy) return; const r = find(b.closest(".item").dataset.k), no = b.dataset.seal, t = b.innerHTML; if(!r) return;
    if(no && window.RekilLabel){ const f = INFO.get(no), v = f && f.v; const o = show({no, it:rowIt(r), over:v ? v.over : null, was:v ? v.pAt : "", old:OLD(no)}); if(!o.x.old) o.rec = record(o); return; }
    busy = 1; b.disabled = true; b.textContent = no ? "シールを作っています…" : "番号を付けています…（数秒）";
    try{ await ready(); if(no){ const o = show({no, it:rowIt(r), over:null, was:"", old:OLD(no)}); if(!o.x.old) o.rec = record(o); return; }
      let w = [{row:+r.no + 4, sig:[String(r.name).trim(), r.cost, String(r.src).trim(), day(r.buy), String(r.memo || "").trim()].join("|")}], j, x; const go = () => api("assign", {rows:w, op:op(w), print:1});
      try{ try{ j = await go(); }catch(e){ if(e.code !== "not_found") throw e;                                             // 備考の書き方だけ違う時：名前・仕入値・仕入先・仕入日が同じ1点だけなら、その行に付ける
        const f = (await api("find", {q:r.name})).rows.filter(x => K(x.name, x.cost, x.shop, x.date) === kr(r)); if(f.length !== 1) throw e; w = [{row:f[0].row, sig:f[0].sig}]; j = await go(); } }catch(e){ if(e.code !== "network" && !/lock|timed/i.test(e.code)) opEnd(); throw e; }
      opEnd(); x = j.items && j.items[0]; if(!x) throw fail("not_found"); const k = kr(r); if(!NO) NO = new Map(); if(!(NO.get(k) || []).includes(x.no)) NO.set(k, [...(NO.get(k) || []), x.no]); show(x); }
    catch(e){ toast(msg(e.code || "load")); }finally{ busy = 0; b.disabled = false; b.innerHTML = t; fill(); } }
  document.addEventListener("click", async e => { const b = e.target.closest("[data-seal]"); if(b) return seal(b); const q = e.target.closest("[data-near]"); if(q){ near = kr(find(q.closest(".item").dataset.k)); return fill(); } if(e.target.id === "xs") return close(); const a = e.target.closest("[data-x]"); if(!a || !last) return; const LB = RekilLabel;
    if(a.dataset.x === "close") close(); else if(a.dataset.x === "again") LB.print(last.cs);
    else if(a.dataset.x === "share") try{ const f = await LB.pdf(last.cs, last.x.no); if(navigator.canShare && navigator.canShare({files:[f]})) await navigator.share({files:[f]}); else{ const l = document.createElement("a"); l.href = URL.createObjectURL(f); l.download = f.name; l.click(); } }catch(e){ if(e.name !== "AbortError") toast(e.name === "NotAllowedError" ? "もう一度押してください" : "共有できませんでした"); }
    else if(a.dataset.x === "ng"){ a.disabled = true; try{ if(last.rec) await last.rec; await api("unprint", {items:[{no:last.x.no, was:last.x.was || ""}]}); close(); toast("番号はそのままです。同じボタンで出し直せます"); }catch(e){ a.disabled = false; toast(msg(e.code)); } } });
  rekilEx();
})();
