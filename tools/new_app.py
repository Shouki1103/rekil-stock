"""新しいアプリのひな形を作る（最初からサクサク動く形）
使い方（例）：python3 tools/new_app.py フォルダ名 "アプリ名" "短い名前" 漢字1文字
 ・共通の見た目・ホームへ戻るボタン・電波がなくても開く仕組み・更新チェック（checkUpdate）入り
 ・保存は lib/fastsave.js（押した瞬間に反映→裏で送信）を読み込み済み
 ・外部フォントやCDNを head に置かない
作ったあと：home/apps.json と manual/manuals.json に追加し、manual/build.py で説明書PDFを作る"""
import re, sys, json, os
import pathlib
R=str(pathlib.Path(__file__).resolve().parent.parent)
src=open(R+"/yushi/index.html").read()
head=src[:src.index("</style>")]
# strip yushi-specific css (after the shared input[type=date] line)
head=head[:head.index(".lsum{")] if ".lsum{" in head else head
helpers=src[src.index("const $ = s =>"):src.index("let L = ls.get")]
tail=src[src.index('<script>/* 共通：電波がなくても開ける'):]
def build(folder,title,short,css,body,script,ver="2026-12-07-1"):
    h=head.replace('content="融資・補助金"',f'content="{short}"').replace("<title>融資・補助金メモ</title>",f"<title>{title}</title>")
    html=h+css+"\n</style>\n</head>\n<body>\n<script>/* rekil-common */</script>\n"+body+"\n<script>\nconst APP_VERSION = \""+ver+"\";\n\n"+helpers+"\n"+script+"\n</script>\n"+tail
    os.makedirs(R+"/"+folder,exist_ok=True)
    open(R+"/"+folder+"/index.html","w").write(html)
    m=json.load(open(R+"/yushi/manifest.webmanifest")); m["name"]=title; m["short_name"]=short
    json.dump(m,open(R+"/"+folder+"/manifest.webmanifest","w"),ensure_ascii=False,indent=1)
def icon(folder,ch,color="#f2a541"):
    from PIL import Image, ImageDraw, ImageFont
    import glob
    fonts=glob.glob("/usr/share/fonts/**/NotoSansCJK*Bold*",recursive=True)+glob.glob("/usr/share/fonts/**/NotoSansCJK*",recursive=True)
    for size,name in [(512,"icon-512.png"),(192,"icon-192.png"),(180,"icon-180.png")]:
        im=Image.new("RGB",(size,size),"#1d232a"); d=ImageDraw.Draw(im)
        st=size//10
        for x in range(-size,size*2,st*2): d.polygon([(x,0),(x+st,0),(x+st-st,st),(x-st,st)],fill=color)
        d.rectangle([0,st,size,st+max(2,size//100)],fill="#1d232a")
        f=ImageFont.truetype(fonts[0],int(size*0.55)) if fonts else ImageFont.load_default()
        bb=d.textbbox((0,0),ch,font=f); w=bb[2]-bb[0]; hh=bb[3]-bb[1]
        d.text(((size-w)/2-bb[0],(size-hh)/2-bb[1]+st/2),ch,font=f,fill=color)
        im.save(R+"/"+folder+"/"+name)


if __name__=="__main__":
    import sys
    folder,title,short,ch=sys.argv[1:5]
    body=f'''<header><div class="brand"><i></i>{title}</div><div></div></header>
<main><div class="card" id="list"><div class="empty">ここに中身を作る</div></div></main>
<script src="../lib/fastsave.js"></script>
<script src="../lib/live.js?v=1" defer></script>'''
    script='''/* データは ls.get / ls.set（この端末）か、Apps Script の api() で。保存は RekilFastSave を使う（lib/fastsave.js の説明を参照） */
let X = ls.get("%s-items", []);
function render(){ $("#list").innerHTML = X.length ? X.map(x=>`<div class="row"><b>${esc(x.name||"")}</b></div>`).join("") : \'<div class="empty">まだありません</div>\'; }
render();''' % folder
    build(folder,title,short,"",body,script,ver=__import__("datetime").date.today().isoformat()+"-1")
    icon(folder,ch)
    print("作成しました:",folder)
