/* ReKiL ブランドガード：画面の表示だけ。判定と止める仕組みは ebay_brand.js（tools/ebay_brand.js と同じもの） */
(() => {
  const B = window.RekilBrand;
  /* 編集画面：今のブランドをいつも下に出す */
  const edit = () => {
    if(Date.now() - B.blocked() < 6000) return;
    const j = B.now();
    if(!j) return B.show("");
    if(j.st === "ok") B.show("✓ " + j.msg, "#2e7d32");
    else if(j.st === "ng") B.show(`⚠ ${j.msg}\n直すまで保存・出品できません。${B.HOW}`, "#c62828");
    else B.show("？ " + j.msg, "#b26a00");
  };
  /* 下書き一覧：全部のブランドを確かめるボタン */
  const list = () => {
    let box = document.getElementById("rekil-brand-list"); if(box) return;
    box = document.createElement("div"); box.id = "rekil-brand-list";
    box.style.cssText = "position:fixed;right:16px;bottom:16px;z-index:2147483647;width:min(420px,92vw);font:14px/1.5 sans-serif;color:#1d232a";
    const b = document.createElement("button"), out = document.createElement("div");
    b.textContent = "下書きのブランドを全部確かめる";
    b.style.cssText = "display:block;margin-left:auto;padding:12px 16px;border:0;border-radius:10px;background:#1d232a;color:#fff;font:700 14px sans-serif;cursor:pointer";
    out.style.cssText = "display:none;margin-bottom:8px;max-height:60vh;overflow:auto;padding:12px 14px;border-radius:10px;background:#fff;box-shadow:0 4px 18px rgba(0,0,0,.3)";
    const line = (t, bold) => { const d = document.createElement("div"); d.textContent = t; if(bold) d.style.fontWeight = "700"; out.append(d); };
    const group = (name, a) => { if(!a.length) return; line(`${name}：${a.length}件`, true);
      for(const x of a){ const d = document.createElement("div"), l = document.createElement("a"); l.href = x.href; l.target = "_blank"; l.rel = "noopener"; l.textContent = x.t || "下書きを開く"; l.style.color = "#0654ba"; d.append(l, document.createElement("br"), x.msg); d.style.margin = "4px 0 10px"; out.append(d); } };
    b.onclick = async () => {
      b.disabled = true; out.style.display = "block";
      const tm = setInterval(() => { b.textContent = `確認中 ${B.au.n} / ${B.au.all} 件（この画面を開いたままにする）`; }, 500);
      const r = await B.audit(); clearInterval(tm); out.textContent = "";
      if(r.st !== "完了") line(r.st, true);
      else line(r.ng.length ? `${r.all}件のうち、ブランドが違うもの ${r.ng.length}件` : r.unknown.length || r.fail.length ? `${r.all}件：はっきり違うものはありません。下の商品は見てください` : `${r.all}件すべて正しいブランドです`, true);
      group("ブランドが違う（押すと開きます）", r.ng); group("目で確かめる", r.unknown); group("読めなかった", r.fail);
      b.disabled = false; b.textContent = "もう一度確かめる";
    };
    box.append(out, b); document.body.append(box);
  };
  const tick = () => {
    if(/^\/(sl|lstng)/.test(location.pathname)) edit();
    const l = document.getElementById("rekil-brand-list");
    if(/^\/sh\/lst\/drafts/.test(location.pathname)) list(); else if(l) l.remove();
  };
  tick(); setInterval(tick, 1000);
})();
