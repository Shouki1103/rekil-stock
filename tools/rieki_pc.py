"""PC版の利益計算（claude.ai のアーティファクト）を、アプリ版から作る。
使い方: python3 tools/rieki_pc.py 出力.html [rekil-rieki のフォルダ（既定 ../rekil-rieki）]
アプリ版との違い：明るい配色・トレカの入口なし・手数料表を中に埋め込む・為替は共有データ fx/latest から読む（外のサイトを読めないため）。
作ったら、アーティファクト 75511258-f7db-4701-929d-5f73845caf3b に index.html として公開する。アプリ版・lib/tesuryo.js を直したら必ず作り直す。PC版だけを直接直さない。"""
import json, os, re, sys
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
def rep(s, a, b, n=1):
    if s.count(a) != n: sys.exit(f"止めました：アプリ版の形が変わっています（{s.count(a)}か所）：{a[:70]}")
    return s.replace(a, b)
FX = """<script>
/* 為替：この画面からは外部のサイトを読めないので、共有データ fx/latest（{USD, EUR, date}）に入れたレートを読む */
window.rekilFx=(function(){ var p=null; return function(){ if(p) return p;
  p=new Promise(function(ok,ng){ setTimeout(ng,10000);
    Promise.resolve(window.claude&&claude.use?claude.use('db'):null).then(function(db){ if(!db) throw 0; return db.doc('fx/latest').get(); })
      .then(function(r){ if(!r.exists) throw 0; ok(r.data()); }).catch(ng); });
  p.catch(function(){ p=null; }); return p; }; })();
</script>
"""
FN = """  /* 全販路の4面（iframe）からは、親の画面の rekilFx を使う */
  function dbRate(){ var f=window.rekilFx; if(!f){ try{ f=window.parent.rekilFx; }catch(e){} } return f?f():Promise.reject(0); }
  function dbParse(c){ return function(d){ var r=d&&Number(d[c]); return r>50&&r<500?{r:r,note:String(d.date||'').slice(5).replace('-','/')+' 自動取得'}:null; }; }

  var FX_SOURCES = {"""
TAG = '<script src="https://shouki1103.github.io/rekil-stock/lib/tesuryo.js"></script>\n'
def build(src, table):
    def one(s, top):
        s = rep(s, TAG, (FX if top else "") + "<script>\n" + table + "</script>\n")
        s = re.sub(r"\n  /\* ===== 暗めの黒系配色.*?(?=</style>)", "\n", s, flags=re.S)
        s = rep(s, "  var FX_SOURCES = {", FN)
        for c in ("USD", "EUR"): s = rep(s, f"    {c}:[\n", f"    {c}:[\n      {{get:dbRate,parse:dbParse('{c}')}},\n")
        return rep(s, "fetch(s.url,{cache:'no-store'}).then(function(res){if(!res.ok)throw 0;return res.json();})", "(s.get?s.get():fetch(s.url,{cache:'no-store'}).then(function(res){if(!res.ok)throw 0;return res.json();}))")
    m = re.search(r'var SELF_SRC = ("(?:[^"\\]|\\.)*")', src)
    inner = one(json.loads(m[1]), False); s = one(src[:m.start(1)] + "@@SELF@@" + src[m.end(1):], True)
    s = re.sub(r'<link rel="manifest".*?<link rel="icon" href="icon192.png">\n', '<meta name="theme-color" content="#20242A">\n<meta name="mobile-web-app-capable" content="yes">\n', s, flags=re.S)
    s = rep(s, '      <a class="mbtn-all mbtn-card" id="cardBtn" href="psa.html">トレカ</a>\n', "")
    s = re.sub(r"<script>if\('serviceWorker'.*?</script>\n<script src=\"[^\"]*tabs\.js[^\"]*\" defer></script>\n", "", s)
    s = rep(s, "<title>利益計算ツール</title>\n", '<title>利益計算ツール</title>\n<meta name="claude:search" content="仕入先・入札額・販売価格を入れると、上限入札額と利益、仕入判断を出す計算ツール。eBay、Catawiki、小売、業販、全販路の比較に対応。利益計算機。">\n')
    if "serviceWorker" in s or "tabs.js" in s: sys.exit("止めました：アプリ専用の部品が残っています")
    return s.replace("@@SELF@@", json.dumps(inner).replace("</", "<\\/"))
if __name__ == "__main__":
    app = sys.argv[2] if len(sys.argv) > 2 else os.path.join(os.path.dirname(root), "rekil-rieki")
    html = build(open(os.path.join(app, "index.html"), encoding="utf-8").read(), open(os.path.join(root, "lib", "tesuryo.js"), encoding="utf-8").read())
    open(sys.argv[1], "w", encoding="utf-8").write(html); print("作りました", len(html))
