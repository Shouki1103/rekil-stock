"""eBay用の商品写真の加工（写真依頼・下書き写真入れで使う。2026-12-23）
準備：pip install --break-system-packages rembg onnxruntime opencv-python-headless pillow
      ~/.u2net/isnet-general-use.onnx が無ければ https://github.com/danielgatis/rembg/releases/download/v0.0.0/isnet-general-use.onnx を入れる
一覧：python3 tools/shashin_kakou.py ichiran 出力.jpg 写真1 写真2 …      （番号つきの一覧1枚。何の写真か見分ける・加工後の確認）
加工：python3 tools/shashin_kakou.py kakou 計画.json 出力フォルダ 管理番号
計画.json は、eBayに入れる順番に並べた配列：
  {"src":"a.jpg","kind":"nuki"}     白抜き＋影＋正方形（全体・側面・底・持ち手）
     背景がごちゃごちゃで欠けるときは方式を変える："how":"u2net"、または "how":"waku","waku":[左,上,右,下]（商品を囲む枠、0〜1。枠の外は全部消える）
     それでも欠ける（白いバッグと白っぽい背景など）ときは輪郭を点で指定："how":"ten","ten":[[[x,y],…],[…]]（写真の幅・高さを1000とした座標。
     本体・持ち手など部分ごとに多角形を分けてよい。重なった所はつながる。点の近く（"haba" 既定8/1000）だけ自動で境目に合わせる）
     吊り下げ・着画など下が浮いている写真は "kage":false で影なしにする
     元の写真で上が切れているバッグは、仕上がりも上の端にそろえる
     どの方式でも欠ける・背景が残るときは入れずに「確認が必要」にする（欠けた写真を下書きに入れない）
  {"src":"a.jpg","kind":"zentai"}   **1枚目と、トルソー・マネキンの着画は必ずこれ（2026-12-31 代表「切れないように」「eBayも同様で」）**。持ち手・ストラップ・トルソーまで全体を残し、
     **影を除いた商品を真ん中に置き**、余白は約1%まで詰めた正方形にする（影は枠で切れてよい。2027-01-01 代表）。ずれるときは "hontai4":[左,上,右,下]（0〜1、商品の枠）。白抜き済み・影つきの写真は切り取るだけ、背景つきは白抜き＋影（how・waku・ten・kage も使える）。元の写真で端が切れている側は、その端にそろえる。
     1枚目（サムネの moto も）・着画は、ほかの kind を書いても自動でこれになる。全体・正面・背面・斜めを shiro・sonomama と書いたときも同じ。コラージュの中の着画も切らない。
     box は使わない（商品が切れるため）。写り込んだ物を外すためにどうしても要るときだけ "box_ok":true。白抜きがうまくできない着画は "haikei":true（背景ごと全部残す）
  {"src":"a.jpg","kind":"sode"}     白抜き済みの袖口・裾のアップは必ずこれ。傾きを直し、袖・裾が横幅の約8割になる少し引きの正方形にする（寄せすぎない）（先が下になるよう kaiten で回しておく。2027-01-01 代表）
  {"src":"a.jpg","kind":"shiro"}    白抜き済みの写真を正方形に切り取るだけ
  {"src":"a.jpg","kind":"ue"}       真上から撮ったバッグの写真は必ずこれ（2026-12-30 代表）。バッグ本体（横の金具・引き手まで）が横幅いっぱいになる正方形に寄せる。持ち手は途中で切れてよい。
     背景つきなら白抜き＋影、白抜き済み・影つきならそのまま切り取るだけ。nani に「真上」「上から」とあれば nuki・shiro と書いても自動でこれになる（全体を残したいときだけ "zentai":true）。
     本体を読み違えるときは "hontai4":[左,上,右,下]（0〜1。金具まで入れた本体の枠。持ち手は入れない）を書く
  {"src":"a.jpg","kind":"sonomama"} 背景を残して正方形に切り取る（内側・ロゴ・シリアル・傷）
  {"src":"a.jpg","kind":"tag","tag":[左,上,右,下]}  内タグ（ブランド名・made in・シリアルの付いた革や布のタグ）。tag＝タグの外枠全体（0〜1）。
     内側のシリアルシールは "tag" の代わりに "seal":[左,上,右,下]（シールの外枠）。まわりの革も見えるよう、シールが約55%の大きさになる
     タグの四辺・縫い目まで全部入る大きさで切り取る。文字に寄せない（2026-12-29 代表「アップしすぎ」）。内タグに logo は使わない
  {"src":"a.jpg","kind":"logo","moji":[左,上,右,下]}  ブランドロゴ・刻印のアップ。moji＝ロゴの文字全体を囲む枠（0〜1の割合、®や made in ○○ も含む）。
     文字が幅の約7割になるまで寄って正方形に切り取る（2026-12-23 代表の見本どおり）。背景はそのまま。小さいときだけ1200pxまで拡大する
  {"kind":"kado","srcs":[2〜4枚]}   コラージュ1枚に。4枚＝2×2、2枚＝左右、3枚＝左に大きく1枚・右に2枚（すき間なし。"sukima":true で角丸・すき間あり）
  {"kind":"sokumen","srcs":[左,右]}  左右の側面2枚は必ずこれ（kado は使わない）。バッグ本体（持ち手・下がった金具・影を除く、口のふち〜底）の高さを同じ大きさにし、
     底の高さをそろえて並べる（2026-12-25 代表「高さとか大きさ揃えて欲しい、左右おかしいから」）。白抜き済み・影つきの写真はそのまま使い、背景つきの写真は白抜きする（how・waku・ten も使える）。
     最後に出る「本体の高さ」が左右同じか確かめる。白っぽいバッグなどで本体を読み違えるときは、写真ごとに "hontai":[口のふち,底]（0〜1、写真の高さの割合。box・kaiten の後で数える）、左右の端が欠けるときは "yoko":[左,右]（0〜1、幅の割合）を書く。
     余白はぎりぎりまで詰める（外側1%・間は影の分だけ・持ち手は途中で切れてよい。2026-12-25 代表）
  {"kind":"samune","nani":"サムネ","moto":{"src":"a.jpg","kind":"zentai","motite":"下"},"up":{"src":"b.jpg"},"ichi":[71,17],"ookisa":24}
     アップ付きのサムネ（2026-12-30 代表）。**必ず計画.json の1番目**。moto＝元の写真（この形のまま、いつもの kind で加工する）、up＝丸の中に出す写真（box・moji・tag・kaiten で、見せたい所が丸の真ん中に来るように切る）。
     ichi＝丸の中心[横,縦]、ookisa＝丸の直径（どれも写真の一辺に対する%。アプリの x・y・s をそのまま書く）。moto・up の写真は、サムネとは別にいつもの写真としても入れる（サムネだけに使う写真は除く）
  向き：スマホが記録した向きは自動で直る。それでも横向き・逆さま・傾いて見える写真は "kaiten":時計回りの角度 を付ける（90・180・270 は画質がまったく落ちない。
     傾きは 3 や -2.5 など小さい角度。背景を残す写真は、回してできた角の余白が出ないよう内側を切り取る）。左右が逆に写って文字が読めない写真は "hanten":true
     コラージュの写真も {"src":"a.jpg","kaiten":90} の形で1枚ずつ直せる。box・waku・ten・moji の位置は、向きを直した後の写真で数える
  "nani":"持ち手" … 何の写真か。**全部の写真に必ず書く**（正面・背面・側面・底・角・内側・持ち手・ストラップ・ロゴ など）
  "motite":"左" … **本体が写る写真（全体・正面・背面・斜め・側面・持ち手・ストラップ）に必ず書く**。横倒しで撮った全体の写真も回る。元の写真でバッグ本体がある側（下・左・右・上。ストラップだけなら「なし」）。
              自動で「本体が下・持ち手の輪が上」に回る（kaiten は書かない。少しの傾き直しは "katamuki":3）。1枚だけの写真も、コラージュの中の1枚ずつも同じ（2026-12-29 代表）
  どの写真にも "box":[左,上,右,下]（0〜1の割合）を付けると、先にその範囲だけに切り取る
色・傷・汚れは直さない。小さい写真を引き伸ばさない。
画質は絶対に落とさない（2026-12-23 代表「元のままで」）：縮めない（切り取った大きさのまま）・JPEGは最高に近い画質で保存。コラージュだけは1枚が大きくなりすぎるので最大4096px。
eBayの1枚12MBまでに収まらないときだけ、大きさは変えずに画質を少しずつ下げる（98→96→94→92）。iPhoneの色（Display P3）は見た目が変わらないように sRGB に直す。"""
import io, json, math, os, sys
import cv2, numpy as np
from PIL import Image, ImageCms, ImageOps, ImageDraw, ImageFont
MAX, KMAX, LIMIT, FILL = 100000, 4096, 12*1000*1000, 0.90
_s = {}

def muki(im, kaiten, hanten, uchi):
    if hanten: im = ImageOps.mirror(im)
    k = float(kaiten or 0) % 360
    if k % 90 == 0:
        t = {90: Image.Transpose.ROTATE_270, 180: Image.Transpose.ROTATE_180, 270: Image.Transpose.ROTATE_90}.get(int(k))
        return im.transpose(t) if t is not None else im
    w, h = im.size; im = im.rotate(-k, Image.BICUBIC, expand=True, fillcolor="white")
    if not uchi: return im
    import math                                                   # 余白が入らない一番大きい四角（もとの縦横の割合）
    a = math.radians(min(k % 180, 180 - k % 180)); c, n = math.cos(a), math.sin(a)
    r = min(w/(w*c+h*n), h/(w*n+h*c)); W, H = int(w*r)-2, int(h*r)-2; x, y = (im.width-W)//2, (im.height-H)//2
    return im.crop((x, y, x+W, y+H))

def load(p, box=None, kaiten=0, hanten=False, uchi=True):
    im = ImageOps.exif_transpose(Image.open(p)); icc = im.info.get("icc_profile")
    if icc and im.mode in ("RGB", "RGBA"):
        try: im = ImageCms.profileToProfile(im, ImageCms.ImageCmsProfile(io.BytesIO(icc)), ImageCms.createProfile("sRGB"), renderingIntent=1)
        except ImageCms.PyCMSError: pass
    if im.mode in ("RGBA", "LA", "P"):
        im = im.convert("RGBA"); bg = Image.new("RGBA", im.size, "white"); bg.alpha_composite(im); im = bg
    im = muki(im.convert("RGB"), kaiten, hanten, uchi)
    if box:
        w, h = im.size; im = im.crop((int(box[0]*w), int(box[1]*h), int(box[2]*w), int(box[3]*h)))
    return im

def save(im, p):
    for q in (98, 96, 94, 92):
        im.save(p, quality=q, subsampling=0)
        if os.path.getsize(p) <= LIMIT: return
    print("注意：12MBを超えています", p)

def center_square(im, size=MAX):
    s = min(im.size); l, t = (im.width-s)//2, (im.height-s)//2
    im = im.crop((l, t, l+s, t+s))
    return im.resize((size, size), Image.LANCZOS) if s > size else im

def logo(im, moji):
    if not moji: raise SystemExit("moji（ロゴの文字の枠）を指定してください")
    W, H = im.size; l, t, r, b = moji[0]*W, moji[1]*H, moji[2]*W, moji[3]*H
    s = int(min(max((r-l)/0.68, (b-t)/0.62), W, H))
    x = int(min(max((l+r)/2-s/2, 0), W-s)); y = int(min(max((t+b)/2-s*0.45, 0), H-s))
    im = im.crop((x, y, x+s, y+s)); o = min(MAX, max(s, 1200))
    return im.resize((o, o), Image.LANCZOS) if o != s else im

def tag_box(size, t, wari=0.9):
    """内タグの外枠 t から、タグ全体（四辺・縫い目まで）が入る範囲を返す。タグが写真の短い辺より長いときは、切らずに長方形のまま残す"""
    w, h = size; tw, th = (t[2]-t[0])*w, (t[3]-t[1])*h; s = max(tw, th)/wari; bw, bh = min(s, w), min(s, h)
    if min(t[0], t[1], 1-t[2], 1-t[3]) <= 0.002: print("注意：内タグが写真の端で切れているかもしれません。元の写真を確かめてください")
    x = min(max((t[0]+t[2])/2*w-bw/2, 0), w-bw); y = min(max((t[1]+t[3])/2*h-bh/2, 0), h-bh)
    return [x/w, y/h, (x+bw)/w, (y+bh)/h]

def mask_ten(im, ten, haba=8):
    k = min(1, 1400/max(im.size)); q = np.array(im)[:, :, ::-1]
    q = cv2.resize(q, None, fx=k, fy=k, interpolation=cv2.INTER_AREA); h, w = q.shape[:2]
    base = np.zeros((h, w), np.uint8)
    for t in ten: cv2.fillPoly(base, [np.array([[x*w/1000, y*h/1000] for x, y in t], np.int32)], 255)
    r = max(2, int(haba*w/1000)); e = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2*r+1, 2*r+1))
    pad = cv2.copyMakeBorder(base, r, r, r, r, cv2.BORDER_REPLICATE)
    ins, out = cv2.erode(pad, e)[r:-r, r:-r], cv2.dilate(pad, e)[r:-r, r:-r]
    m = np.where(ins > 0, cv2.GC_FGD, np.where(out > 0, np.where(base > 0, cv2.GC_PR_FGD, cv2.GC_PR_BGD), cv2.GC_BGD)).astype(np.uint8)
    cv2.grabCut(q, m, None, np.zeros((1, 65)), np.zeros((1, 65)), 5, cv2.GC_INIT_WITH_MASK)
    a = np.where((m == 1) | (m == 3), 255, 0).astype(np.uint8)
    a = cv2.morphologyEx(cv2.morphologyEx(a, cv2.MORPH_OPEN, np.ones((5, 5), np.uint8)), cv2.MORPH_CLOSE, np.ones((9, 9), np.uint8))
    a = cv2.medianBlur(a, 9)
    return cv2.GaussianBlur(cv2.resize(a, im.size, interpolation=cv2.INTER_LINEAR), (0, 0), 0.8/k)

def mask_of(im, how="isnet", waku=None, ten=None, haba=8):
    if how == "ten": return mask_ten(im, ten, haba)
    if how == "waku":                                             # 枠の中から商品を切り抜く（GrabCut）
        if not waku: raise SystemExit("waku（枠）を指定してください")
        g = np.array(im)[:, :, ::-1].copy(); k = min(1, 700/max(g.shape[:2]))
        q = cv2.resize(g, None, fx=k, fy=k, interpolation=cv2.INTER_AREA); h, w = q.shape[:2]
        x, y = max(1, int(waku[0]*w)), max(1, int(waku[1]*h)); r, b = min(w-2, int(waku[2]*w)), min(h-2, int(waku[3]*h))
        m = np.zeros((h, w), np.uint8)
        cv2.grabCut(q, m, (x, y, r-x, b-y), np.zeros((1, 65)), np.zeros((1, 65)), 8, cv2.GC_INIT_WITH_RECT)
        a = np.where((m == 1) | (m == 3), 255, 0).astype(np.uint8)
        a = cv2.morphologyEx(a, cv2.MORPH_CLOSE, np.ones((7, 7), np.uint8))
        a = cv2.GaussianBlur(cv2.resize(a, im.size, interpolation=cv2.INTER_LINEAR), (0, 0), 1/k)
    else:
        from rembg import new_session, remove
        n = {"isnet": "isnet-general-use", "u2net": "u2net"}[how]
        if n not in _s: _s[n] = new_session(n)
        a = np.array(remove(im, session=_s[n], only_mask=True))
    n, lab, st, _ = cv2.connectedComponentsWithStats((a > 40).astype(np.uint8))   # 離れた小さなゴミは消す
    if n > 1:
        big = st[1:, 4].max()
        for i in range(1, n):
            if st[i, 4] < big*0.02: a[lab == i] = 0
    return a

def place(im, a, shadow, uehashi=False):
    ys, xs = np.where(a > 40)
    if len(xs) == 0: raise SystemExit("商品が見つかりません")
    l, r, t, b = xs.min(), xs.max()+1, ys.min(), ys.max()+1
    rgb, al = np.array(im)[t:b, l:r], a[t:b, l:r]
    side = int(round(max(r-l, b-t)/FILL)); out = min(side, MAX); k = out/side
    w, h = max(1, round((r-l)*k)), max(1, round((b-t)*k))
    rgb, al = cv2.resize(rgb, (w, h), interpolation=cv2.INTER_AREA), cv2.resize(al, (w, h), interpolation=cv2.INTER_AREA)
    x, y = (out-w)//2, (0 if uehashi and t <= 3 else (out-h)//2)          # 上が切れた写真は上の端にそろえる
    cv = np.full((out, out, 3), 255, np.uint8)
    if shadow:                                                    # 足元だけの薄い影
        sh = np.zeros((out, out), np.uint8); q = max(2, out//90)
        cols = np.where((al[int(h*0.9):] > 128).any(0))[0]
        if len(cols): cv2.ellipse(sh, (x+int(cols.min()+cols.max())//2, y+h-q), (max(4, int(cols.max()-cols.min())//2), q), 0, 0, 360, 120, -1)
        sh = cv2.GaussianBlur(sh, (0, 0), out/110)
        cv = (cv*(1-sh[..., None]/255*0.55)).astype(np.uint8)
    m = al[..., None].astype(np.float32)/255
    cv[y:y+h, x:x+w] = (rgb*m + cv[y:y+h, x:x+w]*(1-m)).round().astype(np.uint8)
    return Image.fromarray(cv)

def white_mask(im):
    g = np.array(im); d = (255-g.min(2)).astype(np.uint8)
    return np.where(cv2.medianBlur(d, 5) > 10, 255, 0).astype(np.uint8)

def kado(srcs, sukima):
    zen = [isinstance(s, dict) and s.get("kind") == "zentai" for s in srcs]
    ims = [zentai(s, False) if z else load(s) if isinstance(s, str) else load(s["src"], s.get("box"), s.get("kaiten"), s.get("hanten")) for s, z in zip(srcs, zen)]
    n = len(ims)
    if not 2 <= n <= 4: raise SystemExit("コラージュは2〜4枚です")
    c = min(KMAX//2, min(min(i.size) for i in ims)); g = c//40 if sukima else 0; T = c*2+g
    A, B = g, g*2+c   # 左・上／右・下の位置
    spots = {4: [(A,A,c,c),(B,A,c,c),(A,B,c,c),(B,B,c,c)], 3: [(A,A,c,T),(B,A,c,c),(B,B,c,c)], 2: [(A,A,c,T),(B,A,c,T)]}[n]
    cv = Image.new("RGB", (c*2+g*3, c*2+g*3), "white")
    for im, z, (x, y, w, h) in zip(ims, zen, spots):
        t = ImageOps.pad(im, (w, h), Image.LANCZOS, "white") if z else ImageOps.fit(im, (w, h), Image.LANCZOS); m = Image.new("L", (w, h), 255)   # 中央を残して枠いっぱいに（引き伸ばしの変形はしない）
        if sukima: m = Image.new("L", (w, h), 0); ImageDraw.Draw(m).rounded_rectangle((0, 0, w-1, h-1), c//14, fill=255)
        cv.paste(t, (x, y), m)
    return cv

def hontai(m):
    """商品の形（白黒）から、バッグ本体の [上の行, 下の行, 左, 右] を返す。細い持ち手・下がった金具は開き処理で消す"""
    k = 700/max(m.shape); q = cv2.resize(m, None, fx=k, fy=k, interpolation=cv2.INTER_AREA); q = (q > 100).astype(np.uint8)
    xs = np.where(q.any(0))[0]
    if not len(xs): return None
    n = max(5, int((xs.max()-xs.min())*0.16)); o = cv2.morphologyEx(cv2.copyMakeBorder(q, n, n, n, n, cv2.BORDER_CONSTANT), cv2.MORPH_OPEN, np.ones((n, n), np.uint8))[n:-n, n:-n]
    c, lab, st, _ = cv2.connectedComponentsWithStats(o)
    if c < 2: return None
    x, y, w, h = st[1+st[1:, 4].argmax(), :4]
    return [y/k, (y+h)/k, x/k, (x+w)/k]

def shohin(im):
    """白抜き済み・影つきの写真で、影（色のない灰色）を除いた商品だけの形"""
    g = np.array(im).astype(np.int16); mx, mn = g.max(2), g.min(2)
    m = np.where((mn < 110) | ((mx-mn > 18) & (mn < 235)), 255, 0).astype(np.uint8)
    return cv2.morphologyEx(cv2.medianBlur(m, 5), cv2.MORPH_CLOSE, np.ones((15, 15), np.uint8))

def sokumen(srcs, ookii=False):
    if len(srcs) != 2: raise SystemExit("sokumen は左右の側面2枚です")
    P = []
    for s in srcs:
        s = {"src": s} if isinstance(s, str) else s; im = load(s["src"], s.get("box"), s.get("kaiten"), s.get("hanten"), False); g = np.array(im)
        fuchi = np.concatenate([g[:, 0], g[:, -1], g[-1]]).min(1)
        if s.get("how") or (fuchi > 240).mean() < 0.85: im = place(im, mask_of(im, s.get("how", "isnet"), s.get("waku"), s.get("ten"), s.get("haba", 8)), True, True)
        m = shohin(im); b = hontai(m)
        if s.get("hontai"): b = [s["hontai"][0]*im.height, s["hontai"][1]*im.height]+(b[2:] if b else [0, im.width])
        if not b: raise SystemExit("バッグ本体が見つかりません。hontai を指定してください: "+s["src"])
        ys, xs = np.where(m > 0); l, r = [int(v*im.width) for v in s["yoko"]] if s.get("yoko") else (xs.min(), xs.max()+1)    # yoko：白い革などで左右の端が見つからないとき 0〜1 で指定
        P.append((im, b, l, r, ys.min(), ys.max()+1))
    H = (max if ookii else min)(b[1]-b[0] for _, b, *_ in P); Q = []    # eBayは小さい方に合わせる（引き伸ばさない）。メルカリ（ookii）は縮めない決まりなので大きい方
    for im, b, l, r, t, d in P:
        k = H/(b[1]-b[0]); im = im.resize((round(im.width*k), round(im.height*k)), Image.LANCZOS) if k != 1 else im
        Q.append((im, b[1]*k, l*k, r*k, t*k, d*k))
    kire = [t <= 3 for *_, t, _ in Q]                                # 持ち手が写真の上で切れているか
    ue = min(b-t for (_, b, _, _, t, _), c in zip(Q, kire) if c) if any(kire) else max(b-t for _, b, _, _, t, _ in Q)*1.02
    shita = max(d-b for _, b, _, _, _, d in Q)+H*0.05                 # 底・金具・影まで見える余白
    # 余白はぎりぎりまで詰める（2026-12-25 代表）：外側1%、間は影の分だけ。持ち手は正方形になる所まで切ってよい（本体の上に高さの2割は残す。少しだけ欠けるくらいなら切らない）
    ws = [r-l for _, _, l, r, _, _ in Q]; soto = H*0.012; naka = H*0.05; n = int(sum(ws)+soto*2+naka); h = ue+shita
    if h > n: h2 = max(n, H*1.2+shita); h = h2 if any(kire) or h2 < h*0.88 else h
    ue = h-shita; gap = naka; cv = np.full((int(h), n, 3), 255, np.uint8); y0 = ue; x = soto
    for (im, b, l, r, t, d), w in zip(Q, ws):
        M = np.float32([[1, 0, round(x-l)], [0, 1, round(y0-b)]])      # 影は掛け合わせて重ねる（白い背景は消える）
        cv = cv2.multiply(cv, cv2.warpAffine(np.array(im), M, (cv.shape[1], cv.shape[0]), borderMode=cv2.BORDER_CONSTANT, borderValue=(255, 255, 255)), scale=1/255); x += w+gap
    z = [hontai(shohin(Image.fromarray(q))) for q in (cv[:, :int(soto+gap/2+ws[0])], cv[:, int(soto+gap/2+ws[0]):])]
    if all(z): print("   側面の本体（上・下・高さ）左:", *[round(v) for v in (z[0][0], z[0][1], z[0][1]-z[0][0])], " 右:", *[round(v) for v in (z[1][0], z[1][1], z[1][1]-z[1][0])])
    im = Image.fromarray(cv)
    if max(im.size) > KMAX and not ookii: im.thumbnail((KMAX, KMAX), Image.LANCZOS)
    return im

def shironuki_zumi(im):
    g = np.array(im); return (np.concatenate([g[:, 0], g[:, -1], g[0], g[-1]]).min(1) > 240).mean() >= 0.7

def tsumeru(im):
    """白抜き済みの写真から、商品・トルソー・影が全部入る一番小さい四角と、写真の端に触れている側（左・上・右・下）を返す"""
    g = cv2.medianBlur(np.array(im).min(2), 5) < 251; n = max(2, min(im.size)//1000)      # 白い服の端・薄い影も数える
    xs, ys = np.where(g.sum(0) > n)[0], np.where(g.sum(1) > n)[0]
    if not len(xs) or not len(ys): raise SystemExit("商品が見つかりません")
    b = [int(xs[0]), int(ys[0]), int(xs[-1])+1, int(ys[-1])+1]
    return b, [b[0] <= 4, b[1] <= 4, b[2] >= im.width-4, b[3] >= im.height-4]

def kage_nuki(im, b):
    """tsumeru の四角 b（影込み）から、付けた影の分を除いた商品だけの四角を返す（2027-01-01 代表「切り取りも甘いし中心もズレてる」。影まで商品の大きさに数えていて、左上に寄り右と下が空いていた）。
    影より大きく減ったとき（無地の灰色・銀色の商品を影と間違えた恐れ）は、商品を切らないよう b のまま返す"""
    from kutsu_kakou import matte
    a = matte(np.array(im)[:, :, ::-1].copy()); ys, xs = np.where(a > 128)
    if not len(xs): return b
    c = [max(b[0], int(xs.min())-2), max(b[1], int(ys.min())-2), min(b[2], int(xs.max())+3), min(b[3], int(ys.max())+3)]
    d = [(c[0]-b[0])/(b[2]-b[0]), (c[1]-b[1])/(b[3]-b[1]), (b[2]-c[2])/(b[2]-b[0]), (b[3]-c[3])/(b[3]-b[1])]
    if max(d) > 0.13: print("   注意：影と商品の見分けが付かないので、影も入れた大きさで切り取りました。中心がずれていないか必ず見てください（直すときは \"hontai4\"）", [f"{v*100:.0f}%" for v in d]); return b
    return c

def zentai_oku(im, haikei=False, seihou=True, yohaku=0.01, kage_komi=False, hontai4=None):
    """商品を切らずに、商品を真ん中に置いて余白を約1%まで詰めた正方形にする（2026-12-31・2027-01-01 代表。eBay・メルカリ共通）。縮めない。
    影は大きさに数えない（はみ出す影は枠で切れてよい）。haikei＝背景ごと全部残す／kage_komi＝影も全部残す（トルソーなど白い物の着画）／hontai4＝商品の枠を 0〜1 で指定"""
    if haikei: b, k = [0, 0, im.width, im.height], [True]*4
    else:
        b, k = tsumeru(im)
        if hontai4: b = [int(v*n) for v, n in zip(hontai4, im.size*2)]
        elif not kage_komi: b = kage_nuki(im, b)
        k = [b[0] <= 4, b[1] <= 4, b[2] >= im.width-4, b[3] >= im.height-4]
    if not seihou: return im.crop(b)
    w, h = b[2]-b[0], b[3]-b[1]; m = 0 if haikei else max(w, h)*yohaku; s = int(np.ceil(max(w+m*(2-k[0]-k[2]), h+m*(2-k[1]-k[3]))))
    x = 0 if k[0] and not k[2] else s-w if k[2] and not k[0] else (s-w)//2      # 元の写真で端が切れている側は、その端にそろえる
    y = 0 if k[1] and not k[3] else s-h if k[3] and not k[1] else (s-h)//2
    g = np.array(im); X, Y = x-b[0], y-b[1]; H, W = g.shape[:2]; q = [max(0, v) for v in (Y, s-Y-H, X, s-X-W)]      # 元の写真の外側の分（上・下・左・右）
    for v, e, (t, d, l, r) in zip(q, (k[1], k[3], k[0], k[2]), ((1, 0, 0, 0), (0, 1, 0, 0), (0, 0, 1, 0), (0, 0, 0, 1))):
        if v: g = cv2.copyMakeBorder(g, t*v, d*v, l*v, r*v, cv2.BORDER_CONSTANT if e else cv2.BORDER_REPLICATE, value=(255, 255, 255))      # 影が写真の端で切れていても、線が出ないように続ける
    x0, y0 = q[2]-X, q[0]-Y; cv = Image.fromarray(g[y0:y0+s, x0:x0+s])      # まわりの影は、枠に入る分だけそのまま残る
    print(f"   全体を残す：商品 {w}x{h} → {s}x{s}（中心のずれ 横{(x+w/2-s/2)/s*100:+.1f}%・縦{(y+h/2-s/2)/s*100:+.1f}%）"); return cv

def sode(im, haba=0.78):
    """白抜き済みの袖口・裾のアップ（先が下）を、まっすぐに直し、少し引きの正方形にする（2027-01-01 代表「手首や裾の写真はもう少し引きで」。幅いっぱいまで寄せない）。縮めない"""
    from kutsu_kakou import comp, matte
    g = np.array(im)[:, :, ::-1].copy(); a = matte(g); P = im.width//4; tot = 0
    g = cv2.copyMakeBorder(g, P, P, P, P, cv2.BORDER_REPLICATE); a = cv2.copyMakeBorder(a, P, P, P, P, cv2.BORDER_CONSTANT, value=0); H, W = a.shape
    def mawasu(x, d, f=cv2.INTER_LINEAR, b=cv2.BORDER_CONSTANT): return cv2.warpAffine(x, cv2.getRotationMatrix2D((W/2, H/2), -d, 1), (W, H), flags=f, borderMode=b)
    for _ in range(3):                                                # 真ん中の線の傾きを測って直す
        A = mawasu(a, tot); ys, xs = np.where(A > 128); h = np.ptp(xs); q = []
        for y in range(max(0, int(ys.max()-h*0.62)), int(ys.max()-h*0.1), 20):
            x = np.where(A[y] > 128)[0]
            if len(x): q.append((y, (x[0]+x[-1])/2))
        q = np.array(q); tot += math.degrees(math.atan(np.polyfit(q[:, 0], q[:, 1], 1)[0]))
    A, G = mawasu(a, tot), mawasu(g, tot, cv2.INTER_LANCZOS4, cv2.BORDER_REPLICATE); yb = np.where(A > 128)[0].max(); n = 1500
    V = mawasu(cv2.copyMakeBorder(np.full((im.height, im.width), 255, np.uint8), P, P, P, P, cv2.BORDER_CONSTANT, value=0), tot)      # 元の写真が写っている所
    while True:
        for _ in range(8):                                            # 枠の中に写る所の左右の端を測り、袖・裾が横幅の haba になる大きさにする
            x = np.where((A[max(0, int(yb-n*0.93)):yb+1] > 128).sum(0) > n*0.02)[0]; n = int((x[-1]-x[0])/haba)
        X, Y = int((x[0]+x[-1])/2-n/2), int(yb+n*0.07-n)              # 先の下に7%の余白
        if haba >= 0.95 or (Y >= 0 and (V[Y:yb, x[0]:x[-1]] > 128).mean() > 0.9995): break
        haba += 0.02                                                  # 元の写真の端（斜めの切れ目）が入るときだけ、少し寄せる
    o = comp(G, A, max(im.size)/4284)
    t, d, l, r = max(0, -Y), max(0, Y+n-H), max(0, -X), max(0, X+n-W); o = cv2.copyMakeBorder(o, t, d, l, r, cv2.BORDER_CONSTANT, value=(255, 255, 255))
    print(f"   袖口・裾：傾き {tot:+.1f}度を直し、横幅の {haba*100:.0f}% に"); return Image.fromarray(o[Y+t:Y+t+n, X+l:X+l+n, ::-1])

def shiro_wari(im):
    """アップの写真に残っている白い余白と影の割合（%）"""
    from kutsu_kakou import matte
    im = im.copy(); im.thumbnail((1600, 1600)); a = matte(np.array(im)[:, :, ::-1].copy()); return float((a < 128).mean()*100)

def zentai(it, seihou=True):
    im = load(it["src"], it.get("box"), it.get("kaiten"), it.get("hanten"), False)
    if not it.get("haikei") and not shironuki_zumi(im): im = place(im, mask_of(im, it.get("how", "isnet"), it.get("waku"), it.get("ten"), it.get("haba", 8)), it.get("kage", True), True)
    return zentai_oku(im, it.get("haikei"), seihou, kage_komi=it.get("kage_komi"), hontai4=it.get("hontai4"))

def yori_sugi(plan):
    """寄せすぎ・ひもで小さくなった写真を、加工の前に止める（2027-01-01 代表「もう少し引きで」「再発防止して」。eBay・メルカリ共通）"""
    for n, it in enumerate(plan, 1):
        na = it.get("nani", "")
        if any(w in na for w in ("袖口", "手首", "裾")) and "ロゴ" not in na and it.get("kind") not in ("sode", "kado") and not it.get("sode_nashi"):
            raise SystemExit(f'{n}枚目（{na}）は kind「sode」にしてください（少し引きで、傾きも自動で直る。先が下になるように回しておく）。背景つきで使えないときだけ "sode_nashi":true と書き、袖・裾が横幅の約8割になる box にする')
        if any(w in na for w in ("下げ札", "紙タグ")) and it.get("kind") != "kado" and not it.get("hontai4"):
            raise SystemExit(f'{n}枚目（{na}）に "hontai4":[左,上,右,下]（0〜1。ひもを入れない、札だけの枠）を書いてください。ひもは切れてよい')

CHAKUGA = ("着画", "着用", "トルソー", "マネキン", "ボディ", "ハンガー")
def zentai_jidou(plan):
    """1枚目・着画・全体の写真を、切れない zentai にそろえる。書き間違えても切れないようにするため（eBay・メルカリ共通。mercari_kakou.py もこれを使う）"""
    UP = ("アップ", "ロゴ", "刻印", "タグ", "金具", "ポケット", "内側", "角", "傷", "上半分", "胸元", "つま先")
    def naosu(s, n, na):
        if s.get("logo") or s.get("moji") or s.get("tag") or s.get("seal"): raise SystemExit(f"{n}枚目（{na}）は全体を見せる写真です。logo・moji・tag・seal は書かないでください")
        s["kind"] = "zentai"
        if s.get("box") and not s.get("box_ok"): print(f"   {n}枚目 {na}：box は商品が切れるので使いません（写り込みを外すためなら box_ok）"); s.pop("box")
    for n, it in enumerate(plan, 1):
        na = it.get("nani", ""); ch = any(w in na for w in CHAKUGA) and not any(w in na for w in UP)
        if it.get("kind") == "samune": naosu(it["moto"], n, na); continue
        if it.get("kind") == "kado":
            it["srcs"] = [{"src": s} if isinstance(s, str) else s for s in it["srcs"]]
            for s in it["srcs"]:
                if ch or (any(w in s.get("nani", "") for w in CHAKUGA) and not any(w in s["nani"] for w in UP)): naosu(s, n, na)
            continue
        if it.get("kind") not in ("yori", "sonomama", "nuki", "shiro", "zentai"): continue
        zen = any(w in na for w in ("全体", "正面", "背面", "斜め")) and not any(w in na for w in UP)
        if ch: it.setdefault("kage_komi", True)                          # トルソーは白くて影と見分けにくいので、影ごと残す
        if n == 1 or ch or it["kind"] in ("yori", "zentai") or (zen and it["kind"] in ("sonomama", "shiro")): naosu(it, n, na)

def ue(im, hontai4=None, yohaku=0.01):
    """真上から：本体が横幅いっぱいの正方形。持ち手は切れてよい・本体と横の金具は切らない（2026-12-30 代表「バッグ本体がアップで」「正方形で」）"""
    if hontai4: l, t, r, b = [v*n for v, n in zip(hontai4, im.size*2)]
    else:
        m = shohin(im); h = hontai(m)
        if not h: raise SystemExit("バッグ本体が見つかりません。hontai4 を指定してください")
        _, lab, st, _ = cv2.connectedComponentsWithStats(m)              # 影の端や離れたゴミは数えない。離れて見える大きな金具・引き手は残す
        ok = [i for i in range(1, len(st)) if st[i, 4] >= st[1:, 4].max()*0.004]; m = np.where(np.isin(lab, ok), 255, 0).astype(np.uint8)
        t, b = h[0], h[1]; xs = np.where((m[int(t):int(b)] > 0).sum(0) > 2)[0]; l, r = xs.min(), xs.max()+1
    s = int(round(max(r-l, b-t)/(1-yohaku*2))); x, y = int(round((l+r-s)/2)), int(round((t+b-s)/2))
    cv = Image.new("RGB", (s, s), "white"); cv.paste(im, (-x, -y))       # 写真の外にはみ出す分だけ白
    print(f"   真上から：本体が横幅の{(r-l)/s*100:.0f}%"); return cv

def ue_jidou(plan):
    for it in plan:
        if it.get("kind") in ("nuki", "shiro") and any(w in it.get("nani", "") for w in ("真上", "上から")) and not it.get("zentai"): it["kind"] = "ue"

def ichiran(out, files):
    T, n = 380, len(files); col = 4 if n > 4 else max(1, n); row = -(-n//col)
    cv = Image.new("RGB", (col*T, row*T), "#777"); d = ImageDraw.Draw(cv); f = ImageFont.load_default(34)
    for i, p in enumerate(files):
        im = load(p); im.thumbnail((T-8, T-8)); x, y = (i % col)*T, (i//col)*T
        cv.paste(im, (x+(T-im.width)//2, y+(T-im.height)//2))
        d.rectangle((x+4, y+4, x+58, y+46), fill="black"); d.text((x+12, y+5), str(i+1), fill="white", font=f)
    cv.save(out, quality=85); print(out, n, "枚")

MOCHITE = ("持ち手", "もち手", "取っ手", "ハンドル", "ストラップ", "上部")
MUKI = MOCHITE+("サムネ", "全体", "正面", "背面", "斜め", "側面", "サイド")      # 本体が写る写真は全部、本体（底）が下（2026-12-29 代表「これも2枚目の向き」。Diorのバッグの全体写真が横倒しだった）
def mochite_ichiran(plan, outs, od):
    """持ち手・全体・側面の写真だけを大きく並べた _mochite.jpg を作る。motite の書き間違いを目で見つけるため（2026-12-29 代表「今後も同じことないように」）"""
    ps = [(n, p) for n, (it, p) in enumerate(zip(plan, outs), 1) if any(w in it["nani"] for w in MUKI)]
    if not ps: return
    T = 800; cv = Image.new("RGB", (T*min(2, len(ps)), T*(-(-len(ps)//2))), "#777"); d = ImageDraw.Draw(cv); f = ImageFont.load_default(60)
    for i, (n, p) in enumerate(ps):
        im = Image.open(p); im.thumbnail((T-12, T-12)); x, y = (i % 2)*T, (i//2)*T; cv.paste(im, (x+(T-im.width)//2, y+(T-im.height)//2))
        d.rectangle((x+6, y+6, x+96, y+80), fill="black"); d.text((x+18, y+8), str(n), fill="white", font=f)
    q = os.path.join(od, "_mochite.jpg"); cv.save(q, quality=88)
    print("必ず開いて見る：", q, "（全部「本体の底が下・持ち手やストラップが上」か。ロゴの文字も読める向きか。違えば motite を直してやり直す。違うまま下書きに入れない）")

MOTITE = {"下": 0, "左": 270, "右": 90, "上": 180, "なし": 0}
def samune(im, up, ichi, ookisa):
    """元の写真 im に、アップの写真 up を丸く切り抜いて重ねる。im は縮めない・動かさない"""
    if im.width != im.height:                                     # 正方形でなければ白を足す（切らない）
        n = max(im.size); cv = Image.new("RGB", (n, n), "white"); cv.paste(im, ((n-im.width)//2, (n-im.height)//2)); im = cv
    n = im.width; d = max(8, round(n*ookisa/100)); s = min(up.size); l, t = (up.width-s)//2, (up.height-s)//2
    if s < d*0.6: print(f"注意：アップの写真が小さい（{s}px → 丸{d}px）ので、ぼやけていないか見てください")
    up = up.crop((l, t, l+s, t+s)).resize((d, d), Image.LANCZOS)
    m = Image.new("L", (d*4 if d < 2000 else d,)*2, 0); ImageDraw.Draw(m).ellipse((0, 0, m.width-1, m.height-1), fill=255); m = m.resize((d, d), Image.LANCZOS)
    x, y = (min(max(round(n*v/100-d/2), 0), n-d) for v in ichi); im = im.copy(); im.paste(up, (x, y), m); return im

def moji_ire(im, brand, size):
    """靴のサムネ（メルカリだけ）：左上にブランド名、右下にサイズ。商品・丸とは重ねない。写真は縮めず、まわりの白を広げて場所を作る（2026-12-30 代表の見本 GUCCI・22.5cm）"""
    import re
    if size and not re.fullmatch(r"\d\d(\.5)?cm", size): raise SystemExit("サイズは日本のcm（例 22.5cm）で書いてください。読み取れないときは \"\"（サイズの文字なし）: "+str(size))
    if not brand or not re.fullmatch(r"[A-ZÀ-Ý0-9 .&'’-]+", brand): raise SystemExit("ブランド名は英語の大文字で書いてください: "+str(brand))
    a = np.array(im).min(2) < 235; ys, xs = np.where(a)
    l, r, t, b = max(xs.min()-2, 0), min(xs.max()+3, im.width), max(ys.min()-2, 0), min(ys.max()+3, im.height)
    F = os.path.join(os.path.dirname(os.path.abspath(__file__)), "fonts", "Aleo-Bold.ttf"); w, h = r-l, b-t
    def fit(s, bw, bh):                                            # 幅 bw・高さ bh に収まる一番大きい文字
        f = ImageFont.truetype(F, 1000); q = f.getbbox(s); k = min(bw/(q[2]-q[0]), bh/(q[3]-q[1])); f = ImageFont.truetype(F, int(1000*k)); return f, f.getbbox(s)
    ue, shita = 0.19, 0.13 if size else 0.05; n = int(max(w/0.98, h/(1-ue-shita))); cv = Image.new("RGB", (n, n), "white")
    ki = im.crop((l, t, r, b)); y = int(n*ue+(n*(1-ue-shita)-h)/2); cv.paste(ki, ((n-w)//2, y)); d = ImageDraw.Draw(cv)
    f, q = fit(brand, n*(0.60 if len(brand) <= 7 else 0.94), n*0.145); d.text((n*0.02-q[0], n*0.025-q[1]), brand, font=f, fill="black")
    if not size: return cv                                         # 読み取れない靴は、サイズなしで入れる（2026-12-30 代表）
    f, q = fit(size, n*0.42, n*0.09); d.text((n*0.975-q[2], n*0.975-q[3]), size, font=f, fill="black"); return cv

def samune_kakunin(plan):
    for n, it in enumerate(plan, 1):
        if it.get("kind") != "samune": continue
        if n != 1: raise SystemExit("サムネ（samune）は必ず計画.json の1番目に書いてください")
        if not (it.get("moto") and it.get("up") and it.get("ichi") and it.get("ookisa")): raise SystemExit("samune には moto・up・ichi・ookisa を書いてください")
        if it["moto"].get("kind") == "samune": raise SystemExit("moto に samune は使えません")

def motite(plan, key):
    """持ち手の写真の向きを必ずそろえる（2026-12-29 代表）。本体のある側（motite）から回す角度を決める。書き忘れは止める"""
    for n, it in enumerate(plan, 1):
        if not it.get("nani"): raise SystemExit(f'{n}枚目に "nani"（何の写真か。正面・側面・底・角・内側・持ち手・ストラップ など）を書いてください')
        te = any(w in it["nani"] for w in MUKI)
        if it.get("srcs"): it["srcs"] = [{"src": s} if isinstance(s, str) else s for s in it["srcs"]]
        for s in it.get("srcs") or [it["moto"] if it.get("kind") == "samune" else it]:
            m = s.get("motite")
            if m is None and not te: continue
            if m not in MOTITE: raise SystemExit(f'{n}枚目（{it["nani"]}）に "motite" を書いてください：元の写真でバッグ本体・底がある側（下・左・右・上。そのままで正しければ「下」）。ストラップだけ・靴なら「なし」')
            if m == "なし" and not any(w in it["nani"] for w in ("ストラップ", "靴")): raise SystemExit(f'{n}枚目（{it["nani"]}）の motite は 下・左・右・上 のどれかです')
            if m != "なし": s[key] = MOTITE[m]+(s.get("katamuki") or 0); print(f'   {n}枚目 {it["nani"]}：本体が{m} → 時計回りに{MOTITE[m]}度（本体が下・持ち手が上）')

def main():
    if len(sys.argv) < 4: raise SystemExit(__doc__)
    if sys.argv[1] == "ichiran": return ichiran(sys.argv[2], sys.argv[3:])
    plan, od, code = json.load(open(sys.argv[2])), sys.argv[3], sys.argv[4]
    if not 1 <= len(plan) <= 24: raise SystemExit("eBayに入る写真は24枚までです。加工後が1〜24枚になるようにまとめてください")
    if any(it.get("moji_ire") for it in plan): raise SystemExit("eBayの写真に文字は入れません（eBayの写真の決まりで禁止）。moji_ire はメルカリだけです")
    yori_sugi(plan)
    samune_kakunin(plan); ue_jidou(plan); zentai_jidou(plan); motite(plan, "kaiten"); os.makedirs(od, exist_ok=True); outs = []
    def kakou1(it):
        k = it["kind"]
        if k == "samune":
            u = it["up"]; im = load(u["src"], u.get("box"), u.get("kaiten"), u.get("hanten"))
            if u.get("moji"): im = logo(im, u["moji"])
            elif u.get("tag") or u.get("seal"): a = tag_box(im.size, u.get("tag") or u["seal"], 0.9 if u.get("tag") else 0.55); im = im.crop((int(a[0]*im.width), int(a[1]*im.height), round(a[2]*im.width), round(a[3]*im.height)))
            return samune(kakou1(it["moto"]), im, it["ichi"], it["ookisa"])
        if k == "kado": im = kado(it["srcs"], it.get("sukima"))
        elif k == "sokumen": im = sokumen(it["srcs"])
        elif k == "sode": im = sode(load(it["src"], None, it.get("kaiten"), None, False), it.get("haba", 0.78))
        elif k == "zentai": im = zentai(it)
        else:
            im = load(it["src"], it.get("box"), it.get("kaiten"), it.get("hanten"), k not in ("nuki", "shiro", "ue"))
            if k == "ue":
                if not shironuki_zumi(im) and it.get("hontai4"): raise SystemExit("hontai4 は白抜き済みの写真に書いてください（先に nuki で白抜きする）")
                im = ue(im if shironuki_zumi(im) else place(im, mask_of(im, it.get("how", "isnet"), it.get("waku"), it.get("ten"), it.get("haba", 8)), it.get("kage", True), True), it.get("hontai4"))
            elif k == "nuki": im = place(im, mask_of(im, it.get("how", "isnet"), it.get("waku"), it.get("ten"), it.get("haba", 8)), it.get("kage", True), True)
            elif k == "shiro": im = place(im, white_mask(im), False)
            elif k == "logo": im = logo(im, it.get("moji"))
            elif k == "tag":
                if not (it.get("tag") or it.get("seal")): raise SystemExit("tag（内タグの外枠）か seal（内側シールの外枠）を指定してください")
                a = (tag_box(im.size, it["seal"], 0.55) if it.get("seal") else tag_box(im.size, it["tag"])); im = im.crop((int(a[0]*im.width), int(a[1]*im.height), round(a[2]*im.width), round(a[3]*im.height)))
            elif k == "sonomama": im = center_square(im)
            else: raise SystemExit("kind が違います: "+k)
        return im
    for i, it in enumerate(plan, 1):
        k = it["kind"]; im = kakou1(it)
        p = os.path.join(os.path.abspath(od), f"{code}_{i:02d}.jpg"); save(im, p); outs.append(p); print(p, im.size, k)
    ichiran(os.path.join(od, "_kakunin.jpg"), outs); mochite_ichiran(plan, outs, od)
if __name__ == "__main__": main()
