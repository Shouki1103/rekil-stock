# 出品データ：入力中に自動保存が重なっても商品が増えないかの確認（2026-12-26）。本番には触らない。
# 使い方: python3 tools/shuppin_dup_test.py . 8102 ［drop＝保存の返事が届かない場合］
import sys,json,time,threading,http.server,functools,copy
from playwright.sync_api import sync_playwright
root=sys.argv[1]; port=int(sys.argv[2])
class Q(http.server.SimpleHTTPRequestHandler):
  def log_message(s,*a): pass
  def do_POST(s):
    p=json.loads(s.rfile.read(int(s.headers["Content-Length"]))); time.sleep(1.0)
    with lk:
      if p.get("action")=="save":
        for l in p["lists"]: db[l["id"]]=copy.deepcopy(l)
      bd=json.dumps({"ok":True,"data":{"lists":list(db.values())}}).encode()
      lost=p.get("action")=="save" and drop[0]>0
      if lost: drop[0]-=1
    time.sleep(1.0)
    if lost: s.connection.close(); return
    s.send_response(200); s.send_header("Content-Type","application/json"); s.end_headers(); s.wfile.write(bd)
lk=threading.Lock()
H=functools.partial(Q,directory=root)
srv=http.server.ThreadingHTTPServer(("127.0.0.1",port),H); threading.Thread(target=srv.serve_forever,daemon=True).start()
def mk():
  return {"A":{"id":"A","auction":"auknet","date":"2027-01-11","status":"sashine","items":[{"brand":"ＰＲＡＤＡ","name":"legacy1","accyn":"無"},{"brand":"Ｇｕｃｃｉ","name":"legacy2","accyn":"無"}]},
  "B":{"id":"B","auction":"jds","date":"2027-01-04","status":"draft","boxes":"5","items":[]},
  "C":{"id":"C","auction":"ecooku","date":"2027-01-20","status":"draft","items":[{"name":"x","row":0}]}}
db=mk(); drop=[0]
with sync_playwright() as pw:
  b=pw.chromium.launch(executable_path=None); 
  def page():
    c=b.new_context(viewport={"width":1300,"height":900}); pg=c.new_page(); errs=[]; pg.on("pageerror",lambda e:errs.append(str(e)))
    pg.route("**/*",lambda r: r.continue_() if "127.0.0.1" in r.request.url else r.abort()); pg.add_init_script("const F=window.fetch;window.fetch=(u,o)=>F(String(u).includes('script.google.com')?'/api':u,o)")
    pg.add_init_script("localStorage.setItem('rekil-shuppin-pass','x');localStorage.setItem('rekil-pass','x')"); pg.errs=errs; return pg
  def op(pg,i): pg.goto(f"http://127.0.0.1:{port}/shuppin/?open={i}"); pg.wait_for_timeout(2500)
  names=lambda i:[(x.get("brand"),x.get("name")) for x in db[i]["items"]]
  pg=page(); op(pg,"A"); pg.click("[data-aadd]"); pg.wait_for_timeout(1500)
  sel='.ag [data-k="name"]'
  if len(sys.argv)>3: drop[0]=1
  f=pg.locator('.ag[data-ai="2"] [data-k="name"]')
  f.click()
  for w in ["FENDI"," トート","バッグ"," ファー"," ズッカ"]: pg.keyboard.type(w); pg.wait_for_timeout(1500)
  # 同時に別端末が 1件目を変更
  db["A"]["items"][0]["price"]="999"
  pg.keyboard.type("X"); pg.wait_for_timeout(2500); pg.evaluate("document.activeElement.blur()"); pg.wait_for_timeout(13000)
  print("auknet",names("A"),"price",db["A"]["items"][0].get("price")); print(" 画面",pg.evaluate("cur.items.length"))
  # 入力直後に削除
  n=len(db["A"]["items"]); pg.click("[data-aadd]"); pg.wait_for_timeout(300); f=pg.locator(f'.ag[data-ai="{n}"] [data-k="name"]'); f.click(); pg.keyboard.type("DEL"); pg.wait_for_timeout(2500); pg.evaluate("agDel([cur.items[cur.items.length-1]])"); pg.wait_for_timeout(12000)
  print("削除後",len(db["A"]["items"]),"期待",n)
  for i in "BC":
    pg=page(); op(pg,i); pg.evaluate("openTable()"); pg.wait_for_timeout(800)
    row=0 if i=="B" else 1; s=pg.locator(f'#tb [data-tr="{row}"] [data-tk="name"]'); s.click()
    for w in ["AA","BB","CC","DD"]: pg.keyboard.type(w); pg.wait_for_timeout(1500)
    pg.evaluate("closeTable()"); pg.wait_for_timeout(10000); print(i,names(i),pg.errs)
  pg=page(); op(pg,"C"); pg.evaluate("openItem(0)"); pg.click("#iDup"); pg.wait_for_timeout(10000); print("複製",[(x.get("name"),x.get("iid")) for x in db["C"]["items"]], pg.errs)
  b.close()
