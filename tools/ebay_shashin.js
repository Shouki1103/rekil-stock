/* eBayの下書きの写真を「取り込む・外す・並べ替える・確かめる・保存する」道具（2026-12-25 代表「今後このようなことがないように再発防止して」）。
   並び順のまちがい・別ブランド・メーカーの国もれのまま保存できないようにする。12/25 に26件をこの方法で直して確認済み。
   使い方（下書きの編集画面で。1商品ずつ、ページを開いて5秒ほど待ってから）：
     1) tools/ebay_irai.js・tools/ebay_brand.js と、このファイルの中身を実行する（どちらも https://shouki1103.github.io/rekil-stock/tools/ から fetch して (0,eval)(文字) で動く）
     2) RekilPhoto.run({id:"下書きのdraft_id", irai:RekilIrai.row("管理番号"),      … 依頼の1行。写真を入れるとeBayが項目を変えることがあるので、入れた後に素材・色まで全部照らす（依頼シートに無い商品だけ irai:"依頼なし", brand:, mpn:）
          rep:{6:"ドライブのファイルID"},                                                … 今の6枚目を差し替える（無ければ {}）
          tsuika:["ファイルID",…],                                                      … 新しく足す写真（order では "A1","A2",… と書く。無ければ省く）
          hazusu:[1],                                                                  … 外す写真の番号（区別用の1枚目など。無ければ省く）
          order:[[4,"斜め前","本体が下"],[3,"正面","本体が下"],[5,"背面","本体が下"],[6,"側面","本体が下"],[7,"底"],[8,"角"],[10,"内側"],[9,"持ち手","本体が下"],…]})   … [今の番号, 何の写真か] を入れたい順に全部
        斜め前・正面・背面・側面・持ち手・ストラップの写真は（ストラップだけで本体が無ければ "本体なし"）、今の下書き（または加工後）の写真を大きく見て、本体が下・持ち手の輪が上なら3つ目に "本体が下" と書く。横向き・逆さまなら書かずに、加工し直して rep で差し替える（2026-12-29 代表）
        バッグ以外は item:"靴" のように書く（順番は NARABI.md を目で確かめる）。アプリの番号で代表が順番を決めた商品だけ shitei:true（順番の確認を省く）
     3) RekilPhoto.st が「作業中」でなくなるまで待ち、画面を撮って目で見る（1枚目が斜め前か、側面の高さ、持ち手の向き）
     4) RekilPhoto.save() … st が「保存可」のときだけ「保存して後で使用」を押す（「出品」は押さない）
     5) 8秒ほど待ち、一覧の画面で このファイルを読み直して await RekilPhoto.verify("draft_id")。same が true、country が入っていればOK
   写真の種類（この順で並べる）：サムネ（アップ付き。依頼に samune があるときだけ・必ず1枚目。["A1","サムネ","本体が下"]） → 斜め前・正面 → 背面 → 側面 → 上から（真上から撮った写真。あれば必ず底の前。2026-12-26 代表） → 底 → ふた開け → 角 → 内側ポケット → 内側メイン（1枚にまとまっていれば「内側」）→ 外ポケット → 持ち手 → ストラップ → 着画 → 付属ポーチ → 金具・ロゴ・シリアル → 傷 → 付属品 */
window.RekilPhoto = (() => {
  const W = ms => new Promise(r => setTimeout(r, ms));
  const NARABI = [["サムネ"], ["斜め前", "正面"], ["背面"], ["側面"], ["上から"], ["底"], ["ふた開け"], ["角"], ["内側ポケット", "内側"], ["内側メイン"], ["外ポケット"], ["持ち手"], ["ストラップ"], ["着画"], ["付属ポーチ"], ["金具", "ロゴ", "シリアル"], ["傷"], ["付属品"]];
  const boxes = () => [...document.querySelectorAll(".uploader-thumbnails-ux__image")];
  const idOf = b => ((b.style.backgroundImage + " " + (b.querySelector("img") || {}).src).match(/\/z\/([^\/]+)/) || [])[1];
  const ids = () => boxes().map(idOf).filter(Boolean);
  const btn = t => [...document.querySelectorAll("button")].find(b => b.innerText.trim() === t && b.getClientRects().length);
  const price = () => (document.querySelector("input[name=price]") || {}).value;
  /* 順番の確認。まちがいの一覧を返す（空ならOK） */
  const checkOrder = (kinds, item) => {
    const ng = [], rank = k => NARABI.findIndex(g => g.includes(k));
    if(kinds.some(k => !k)) return ["何の写真か書かれていない写真があります"];
    const sm = kinds.filter(k => k === "サムネ").length;   /* アップ付きのサムネ（代表がアプリで作った物）は必ず1枚目に1つだけ */
    if(sm > 1 || sm && kinds[0] !== "サムネ") ng.push("サムネが1枚目に入っていません");
    if(!sm && kinds.includes("斜め前") && kinds[0] !== "斜め前") ng.push("1枚目（サムネイル）が正面の斜めの写真ではありません");
    if(item && item !== "バッグ") return ng;
    const un = kinds.filter(k => rank(k) < 0);
    if(un.length) return ng.concat("知らない種類：" + un.join("・"));
    if(!["サムネ", "斜め前", "正面"].includes(kinds[0])) ng.push("1枚目が全体の写真ではありません");
    for(let i = 1; i < kinds.length; i++) if(rank(kinds[i]) < rank(kinds[i-1])) ng.push(`${i}枚目「${kinds[i-1]}」の後に「${kinds[i]}」は順番が違います`);
    return ng;
  };
  const fill = async a => {
    const d = () => document.querySelector(".url-import"), inp = () => [...d().querySelectorAll("input[type=text]")];
    for(let i = 0; i < a.length; i++){
      if(!inp()[i]){ d().querySelector("[name=addAdditional]").click(); await W(600); }
      const q = inp()[i]; q.focus();
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(q, "https://lh3.googleusercontent.com/d/" + a[i] + "=s0");
      for(const n of ["input", "change"]) q.dispatchEvent(new Event(n, {bubbles: true}));
      q.blur(); await W(500);
    }
    [...d().querySelectorAll("button")].find(b => b.innerText.trim() === "完了").click();
  };
  /* ドライブの写真（リンクを知っている人は閲覧可）を元の大きさで取り込み、入った順の写真番号を返す */
  const add = async a => {
    const n = ids().length; btn("追加").click(); await W(900);
    [...document.querySelectorAll("button,[role=menuitem],li,a,span")].filter(b => b.getClientRects().length && b.innerText.trim() === "ウェブからアップロード").pop().click();
    await W(1500); await fill(a);
    for(let i = 0; i < 60 && ids().length < n + a.length; i++) await W(1000);
    await W(1500); return ids().slice(n);
  };
  const del = async x => {
    const n = ids().indexOf(x) + 1; if(!n) return false;
    const b = [...document.querySelectorAll("button")].find(e => e.getAttribute("aria-label") === `写真${n}を削除`); if(!b) return false;
    b.click(); await W(1200); return !ids().includes(x);
  };
  const drag = async (i, j) => {
    const c = boxes().map(b => b.getBoundingClientRect()), mid = r => [r.x + r.width/2, r.y + r.height/2], p = mid(c[i]), q = mid(c[j]);
    const f = (T, x, y, k) => { const e = document.elementFromPoint(x, y) || document.body; for(const [C, n] of [[PointerEvent, "pointer"], [MouseEvent, "mouse"]]) e.dispatchEvent(new C(n + T, {bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0, buttons: k, pointerId: 1, isPrimary: true, pointerType: "mouse", view: window})); };
    f("down", ...p, 1); await W(300);
    for(let k = 1; k <= 12; k++){ f("move", p[0] + (q[0]-p[0])*k/12, p[1] + (q[1]-p[1])*k/12, 1); await W(40); }
    await W(300); f("up", ...q, 0); await W(700);
  };
  const arrange = async t => {
    /* 画面が低いと、画面の外の写真を動かせず並べ替えが止まる（2027-01-02）。並べる間だけ画面を縮小し、全部が見える状態にしてから動かす */
    const de = document.documentElement, z0 = de.style.zoom;
    const fit = async z => { de.style.zoom = z; await W(700); boxes()[0].scrollIntoView({block: "start"}); scrollBy(0, -60); await W(400); const r = boxes().at(-1).getBoundingClientRect(); return r.bottom < innerHeight; };
    try{
      for(const z of [z0 || "1", "0.7", "0.5", "0.35"]) if(await fit(z)) break;
      for(let r = 0; r < 3; r++) for(let i = 0; i < t.length; i++){ const c = ids().indexOf(t[i]); if(c >= 0 && c !== i) await drag(c, i); }
      return ids().join() === t.join();
    }finally{ de.style.zoom = z0; }
  };
  /* 保存されている下書きを読む（読むだけ） */
  const read = async id => {
    const h = await (await fetch("https://www.ebay.com/sl/list?mode=SellLikeItem&draft_id=" + id)).text();
    const at = k => (((h.match(new RegExp(`"attributes.${k}","value":\\[([^\\]]*)`)) || [])[1] || "").match(/"([^"]*)"/) || [])[1] || "";
    return {p: [...new Set([...h.matchAll(/\/00\/s\/[^\/"]*\/z\/([^\/"]*)\/\$_26\./g)].map(m => m[1]))], brand: at("Brand"), mpn: at("MPN"),
      country: ((h.match(/"productManufacturer":\{.{0,900}/) || [""])[0].match(/"country":\{[^}]*"value":"(\w+)"/) || [])[1] || ""};
  };
  const want = () => JSON.parse(localStorage.__rekilWant || "{}");
  const me = {st: "", ids, add, del, arrange, checkOrder, read};
  me.run = async o => {
    me.st = "作業中"; me.t = null;    // 前の商品・前回の確認結果で保存できないようにする
    try{
      const rep = o.rep || {}, tsuika = o.tsuika || [], hazusu = (o.hazusu || []).map(String), key = o.order.map(x => String(x[0])), kinds = o.order.map(x => x[1]);
      if(!window.RekilBrand || !window.RekilBrand.all) throw Error("先に最新の tools/ebay_brand.js を実行してください");
      if(o.irai !== "依頼なし" && !(o.irai && o.irai.extMat !== undefined)) throw Error("irai に依頼の1行（RekilIrai.row(管理番号)）をそのまま渡してください");
      const yoko = o.item && o.item !== "バッグ" ? [] : o.order.filter(x => /サムネ|斜め前|正面|背面|側面|持ち手|もち手|取っ手|ハンドル|上部|ストラップ/.test(x[1] || "") && x[2] !== "本体が下" && !(x[1] === "ストラップ" && x[2] === "本体なし")).map(x => x[0]);
      if(yoko.length) throw Error("全体・側面・持ち手・ストラップの写真（" + yoko.join("・") + "）が、本体が下・持ち手の輪が上になっているか大きく見て確かめ、order の3つ目に \"本体が下\" と書いてください。違う向きなら直した写真に差し替えます");
      const ng = o.shitei ? [] : checkOrder(kinds, o.item); if(ng.length) throw Error("順番：" + ng.join("／"));
      for(let i = 0; i < 20 && !ids().length; i++) await W(1000);
      await W(1500);
      const now = ids(), p0 = price(), all = now.map((_, i) => String(i+1)).filter(x => !hazusu.includes(x)).concat(tsuika.map((_, i) => "A" + (i+1)));
      if((await read(o.id)).p.join() !== now.join()) throw Error("開いている下書きと、保存されている下書きの写真が違います（別の商品か、保存していない変更がある）");
      if([...key].sort().join() !== [...all].sort().join()) throw Error("order に全部の写真が1回ずつ入っていません（写真を勝手に外さない）");
      if(key.length > 24) throw Error("写真は24枚までです");
      const fue = now.length + Object.keys(rep).length + tsuika.length;
      if(fue > 24) throw Error(`いったん${fue}枚になり24枚を超えます。差し替えを分けてください（今回は${24 - now.length}枚まで。残りは保存してから、もう一度）`);
      const ks = Object.keys(rep), nw = ks.length + tsuika.length ? await add(ks.map(k => rep[k]).concat(tsuika)) : [];
      if(nw.length !== ks.length + tsuika.length) throw Error("写真を取り込めていません " + nw.length + "枚");
      for(const k of ks.concat(hazusu)) if(!await del(now[k-1])) throw Error(k + "枚目を外せません");
      const t = key.map(k => k[0] === "A" ? nw[ks.length + (+k.slice(1)) - 1] : ks.includes(k) ? nw[ks.indexOf(k)] : now[k-1]);
      if(!await arrange(t)) throw Error("並べ替えできませんでした");
      const w = want(); w[o.id] = t; localStorage.__rekilWant = JSON.stringify(w); me.o = o; me.t = t; me.p0 = p0;
      await W(3500);   /* 写真を入れた直後は、eBayが項目を読み込み直す */
      const a = await window.RekilBrand.all(o.irai, o.brand, o.mpn || ""); if(!a.startsWith("OK")) throw Error(a);
      me.st = me.check();
    }catch(e){ me.st = "止める：" + e.message; }
    return me.st;
  };
  me.check = () => {
    if(!me.t) return "止める：run をしていません";
    const q = me.o.irai === "依頼なし" ? me.o : me.o.irai, c = window.RekilBrand.check(q.brand, q.mpn || "");
    if(!c.startsWith("OK")) return "止める：" + c;
    if(!window.RekilBrand.passed()) return "止める：確認の後に項目が変わりました。await RekilBrand.all(依頼の1行) をもう一度通す";
    if(price() !== me.p0) return `止める：価格が変わっています（${me.p0 || "空欄"} → ${price() || "空欄"}）元に戻す`;
    if(ids().join() !== me.t.join()) return "止める：写真の順番が変わっています";
    return `保存可 ${c} ${me.t.length}枚`;
  };
  /* 押す直前にもう一度全部確かめる。「保存可」でなければ押さない */
  me.save = () => { me.st = me.check(); if(!me.st.startsWith("保存可")) return "保存しませんでした " + me.st; btn("保存して後で使用").click(); return "保存を押しました " + me.st; };
  me.verify = async id => { const r = await read(id), w = want()[id]; return {枚数: r.p.length, same: !!w && w.join() === r.p.join(), brand: r.brand, mpn: r.mpn, country: r.country}; };
  return me;
})();
