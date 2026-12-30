/* サムネ（アップ付きの1枚目）を決める枠。eBay出品依頼の写真（irai/photo.js）とメル下書依頼（mshashin）で共通（2026-12-30 代表
   「サムネの元で使う写真と、アップしたい写真を選択か別枠でアップロード、絶対1枚目にサムネが入るように」）。
   ここで決めるのは「どの写真を・どこに・どの大きさで」だけ。実際の合成は Claude が元の大きさの写真で行う（tools の kind "samune"）。画質を落とさないため、ここでは合成した写真を作らない。
   box({v, list, edit, change, upload})：
     2枚まとめて選ぶ・アップロードすると、どちらが元の写真かを自動で決める（judge。2026-12-30 代表）。違えば「入れ替える」で逆にする。v.a＝まだ決めていない印
     v      … null か {b:元の写真のk, u:アップの写真のk, x, y, s}（x・y＝丸の中心、s＝丸の直径。どれも正方形の写真の一辺に対する%）
     list   … 選べる写真 [{k, src}]
     change … 決まった内容を受け取る関数（null＝サムネをやめる）
     note   … 説明の下に足す1文（任意）
     upload … (側 "b"か"u"、2枚まとめてなら"2") 別の写真を選ぶ。無ければボタンを出さない */
window.RekilSamune = (() => {
  const DEF = {x:71, y:17, s:24}, MIN = 14, MAX = 46;
  let side = "", last = "", doing = "";                              /* side＝今どちらの写真を選んでいるか（"2"＝2枚まとめて） */
  const el = (t, c, x) => { const e = document.createElement(t); if(c) e.className = c; if(x != null) e.textContent = x; return e; };
  const clamp = (n, a, b) => Math.min(b, Math.max(a, n)), r1 = n => Math.round(n * 10) / 10;
  if(!document.getElementById("smnCss")){ const s = el("style"); s.id = "smnCss"; s.textContent = `
.smn{border:1px solid var(--accent);border-radius:12px;padding:10px;margin-top:10px;display:grid;gap:10px;font-size:14px}.smn *{box-sizing:border-box}
.smn .h{display:flex;align-items:center;gap:8px}.smn .h b{flex:1;white-space:nowrap}.smn .b{font:inherit;font-size:13px;min-height:36px;border-radius:9px;border:1px solid var(--line);background:none;color:var(--fg,var(--text,#e8ebee));padding:0 12px;white-space:nowrap;cursor:pointer}
.smn-open{width:100%;font:inherit;font-size:14px;font-weight:700;min-height:46px;border:1px dashed var(--accent);border-radius:10px;background:none;color:var(--accent);margin-top:10px;cursor:pointer;white-space:nowrap}
.smn .smn-open{margin-top:0}.smn-in{width:100%;font:inherit;font-size:13px;min-height:40px;border:0;background:none;color:var(--muted);text-decoration:underline;cursor:pointer;white-space:nowrap}
.smn .two{display:grid;grid-template-columns:1fr 1fr;gap:8px}.smn .sl{font:inherit;font-size:13px;display:grid;gap:6px;justify-items:center;padding:8px 4px;border:1px solid var(--line);border-radius:10px;background:none;color:inherit;cursor:pointer;white-space:nowrap}
.smn .sl.on{border-color:var(--accent);outline:1px solid var(--accent)}.smn .sl i{width:72px;height:72px;border-radius:8px;background:#0004 center/cover;display:grid;place-items:center;font-style:normal;font-size:24px;color:var(--accent)}.smn .sl.u i{border-radius:50%}
.smn .g{display:grid;grid-template-columns:repeat(auto-fill,minmax(62px,1fr));gap:6px}.smn .g button{aspect-ratio:1;border:0;padding:0;border-radius:8px;background:#0004 center/cover;cursor:pointer}.smn .g button.on{outline:3px solid var(--accent);outline-offset:-3px}
.smn .pv{position:relative;width:min(100%,320px);aspect-ratio:1;margin:0 auto;background:#fff center/contain no-repeat;border-radius:8px;overflow:hidden}
.smn .c{position:absolute;border-radius:50%;background:#ddd center/cover;transform:translate(-50%,-50%);touch-action:none;cursor:grab}.smn .c:active{box-shadow:0 0 0 2px var(--accent)}
.smn .z{display:flex;align-items:center;gap:10px;white-space:nowrap}.smn .z input{flex:1;min-width:0;min-height:32px;padding:0;accent-color:var(--accent)}.smn p{margin:0;font-size:12.5px;color:var(--muted)}`; document.head.append(s); }
  const css = s => s ? 'url("' + s + '")' : "";
  /* 商品全体の写真らしさ：写真のふちが同じ色（背景）でそろっているほど、背景が広いほど大きい。アップの写真はふちまで商品が写る */
  const score = s => new Promise(done => { const i = new Image(); i.onerror = () => done(0); i.crossOrigin = "anonymous"; i.onload = () => { try{ const N = 64, c = document.createElement("canvas"); c.width = c.height = N; const g = c.getContext("2d"); g.drawImage(i, 0, 0, N, N); const d = g.getImageData(0, 0, N, N).data, E = [], A = [];
    for(let y = 0; y < N; y++) for(let x = 0; x < N; x++){ const p = [0, 1, 2].map(k => d[(y * N + x) * 4 + k]); A.push(p); if(x < 3 || y < 3 || x >= N - 3 || y >= N - 3) E.push(p); }
    const md = [0, 1, 2].map(k => E.map(p => p[k]).sort((a, b) => a - b)[E.length >> 1]), near = a => a.filter(p => Math.abs(p[0] - md[0]) + Math.abs(p[1] - md[1]) + Math.abs(p[2] - md[2]) < 45).length / a.length;
    done(near(E) + near(A) * .5 + (Math.min(...md) > 225 ? .3 : 0)); }catch(_){ done(0); } }; i.src = s; });
  const judge = async (a, b) => { const [x, y] = await Promise.all([score(a), score(b)]); return x >= y - .03; };   /* true＝a が元の写真。差がほとんど無ければ選んだ順 */
  const ok = v => !!(v && v.b && v.u);
  function box(o){
    const v = o.v, root = el("div"), src = k => (o.list.find(p => p.k === k) || {}).src || "";
    const btn = (t, c, fn) => { const b = el("button", c, t); b.type = "button"; b.onclick = fn; return b; };
    /* 1回押す → 2枚選ぶ → できあがり（2026-12-30 代表「1回で一括アップロードできてない」）。枠を開いてからもう一度押す形に戻さない */
    if(!v){ if(!o.edit) return root; const start = () => { side = "2"; o.change({b:"", u:"", ...DEF}); };
      root.append(btn(o.upload ? "＋ サムネの写真を2枚選ぶ" : "＋ アップ付きのサムネを作る", "smn-open", () => { if(!o.upload) return start(); side = "2"; o.upload("2"); }));
      if(o.upload && o.list.length > 1) root.append(btn("入れた写真の中からサムネを作る", "smn-in", start)); return root; }
    const B = el("div", "smn"), h = el("div", "h"); root.append(B); h.append(el("b", null, "サムネ（必ず1枚目）")); if(o.edit) h.append(btn("やめる", "b", () => { side = ""; o.change(null); })); B.append(h);
    last = v.b + "|" + v.u;
    if(o.edit && v.a && ok(v) && src(v.b) && src(v.u) && doing !== last){ const me = doing = last; judge(src(v.b), src(v.u)).then(r => { if(doing === me) doing = ""; if(last !== me) return; const n = r ? {...v} : {...v, b:v.u, u:v.b}; delete n.a; o.change(n); }); }
    if(o.edit && o.upload && !ok(v)) B.append(btn(v.b || v.u ? "残りの1枚をアップロード" : "2枚まとめてアップロード", "smn-open", () => o.upload("2")));
    const two = el("div", "two"); B.append(two);
    [["b", "① 元の写真"], ["u", "② アップの写真"]].forEach(([s, t]) => { const b = btn("", "sl " + s + (o.edit && side === s ? " on" : ""), () => { if(!o.edit) return; side = side === s ? "" : s; o.change(v); }), i = el("i", null, v[s] ? "" : "＋"); i.style.backgroundImage = css(src(v[s])); b.append(i, el("span", null, t)); two.append(b); });
    if(o.edit && ok(v)) B.append(btn("⇄ ①と②を入れ替える", "b", () => { const n = {...v, b:v.u, u:v.b}; delete n.a; o.change(n); }));
    if(o.edit && side === "2"){ const g = el("div", "g"), full = ok(v);
      if(full){ side = ""; }else{
        B.append(el("p", null, "全体の写真とアップの写真を2枚選んでください。どちらが元の写真かは自動で決めます。"));
        o.list.forEach(p => { const on = p.k === v.b || p.k === v.u, b = btn("", on ? "on" : "", () => { if(on) return o.change({...v, b:"", u:""}); if(!v.b) return o.change({...v, b:p.k}); side = ""; o.change({...v, u:p.k, a:1}); }); b.style.backgroundImage = css(p.src); b.setAttribute("aria-label", "この写真を使う"); g.append(b); });
        if(o.list.length) B.append(g); } }
    else if(o.edit && side){ const g = el("div", "g"), other = side === "b" ? "u" : "b", cur = side;
      o.list.forEach(p => { const b = btn("", p.k === v[cur] ? "on" : "", () => { side = v[other] ? "" : other; o.change({...v, [cur]:p.k}); }); b.style.backgroundImage = css(p.src); b.setAttribute("aria-label", "この写真を使う"); g.append(b); });
      B.append(el("p", null, (cur === "b" ? "元にする写真" : "丸の中に出す写真") + "を選んでください"));
      if(o.list.length) B.append(g); if(o.upload && ok(v)) B.append(btn("別の写真をアップロード", "b", () => { side = v[other] ? "" : other; o.upload(cur); })); }
    if(ok(v)){ const pv = el("div", "pv"), c = el("div", "c"); let q = {...v};
      const put = () => { c.style.left = q.x + "%"; c.style.top = q.y + "%"; c.style.width = c.style.height = q.s + "%"; };
      const lim = () => { const r = q.s / 2; q.x = r1(clamp(q.x, r, 100 - r)); q.y = r1(clamp(q.y, r, 100 - r)); };
      pv.style.backgroundImage = css(src(v.b)); c.style.backgroundImage = css(src(v.u)); put(); pv.append(c); B.append(pv);
      if(o.edit){ let d = null;
        c.onpointerdown = e => { e.preventDefault(); const r = pv.getBoundingClientRect(); d = {r, dx:e.clientX - r.left - r.width * q.x / 100, dy:e.clientY - r.top - r.height * q.y / 100}; try{ c.setPointerCapture(e.pointerId); }catch(_){} };
        c.onpointermove = e => { if(!d) return; q.x = (e.clientX - d.r.left - d.dx) / d.r.width * 100; q.y = (e.clientY - d.r.top - d.dy) / d.r.height * 100; lim(); put(); };
        c.onpointerup = c.onpointercancel = () => { if(d){ d = null; o.change({...v, ...q}, true); } };
        const z = el("label", "z", "丸の大きさ"), n = el("input"); n.type = "range"; n.min = MIN; n.max = MAX; n.value = q.s; n.oninput = () => { q.s = +n.value; lim(); put(); }; n.onchange = () => o.change({...v, ...q}, true); z.append(n); B.append(z);
        B.append(el("p", null, "丸は指で動かせます。白抜きと切り抜きはClaudeが行います。①は2枚目以降にも、そのまま入ります（別でアップロードした写真はサムネだけに使います）。")); if(o.note) B.append(el("p", null, o.note)); } }
    return root;
  }
  return {box, ok, DEF, reset(){ side = ""; }};
})();
