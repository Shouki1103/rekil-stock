"""eBay用の商品写真の加工（写真依頼・下書き写真入れで使う。2026-12-23）
準備：pip install --break-system-packages rembg onnxruntime opencv-python-headless pillow
      ~/.u2net/isnet-general-use.onnx が無ければ https://github.com/danielgatis/rembg/releases/download/v0.0.0/isnet-general-use.onnx を入れる
一覧：python3 tools/shashin_kakou.py ichiran 出力.jpg 写真1 写真2 …      （番号つきの一覧1枚。何の写真か見分ける・加工後の確認）
加工：python3 tools/shashin_kakou.py kakou 計画.json 出力フォルダ 管理番号
計画.json は、eBayに入れる順番に並べた配列：
  {"src":"a.jpg","kind":"nuki"}     白抜き＋影＋正方形（全体・側面・底・持ち手・着画）
     背景がごちゃごちゃで欠けるときは方式を変える："how":"u2net"、または "how":"waku","waku":[左,上,右,下]（商品を囲む枠、0〜1。枠の外は全部消える）
     それでも欠ける（白いバッグと白っぽい背景など）ときは輪郭を点で指定："how":"ten","ten":[[[x,y],…],[…]]（写真の幅・高さを1000とした座標。
     本体・持ち手など部分ごとに多角形を分けてよい。重なった所はつながる。点の近く（"haba" 既定8/1000）だけ自動で境目に合わせる）
     吊り下げ・着画など下が浮いている写真は "kage":false で影なしにする
     元の写真で上が切れているバッグは、仕上がりも上の端にそろえる
     どの方式でも欠ける・背景が残るときは入れずに「確認が必要」にする（欠けた写真を下書きに入れない）
  {"src":"a.jpg","kind":"shiro"}    白抜き済みの写真を正方形に切り取るだけ
  {"src":"a.jpg","kind":"sonomama"} 背景を残して正方形に切り取る（内側・ロゴ・シリアル・傷）
  {"src":"a.jpg","kind":"logo","moji":[左,上,右,下]}  ブランドロゴ・刻印のアップ。moji＝ロゴの文字全体を囲む枠（0〜1の割合、®や made in ○○ も含む）。
     文字が幅の約7割になるまで寄って正方形に切り取る（2026-12-23 代表の見本どおり）。背景はそのまま。小さいときだけ1200pxまで拡大する
  {"kind":"kado","srcs":[2〜4枚]}   コラージュ1枚に。4枚＝2×2、2枚＝左右、3枚＝左に大きく1枚・右に2枚（すき間なし。"sukima":true で角丸・すき間あり）
  向き：スマホが記録した向きは自動で直る。それでも横向き・逆さま・傾いて見える写真は "kaiten":時計回りの角度 を付ける（90・180・270 は画質がまったく落ちない。
     傾きは 3 や -2.5 など小さい角度。背景を残す写真は、回してできた角の余白が出ないよう内側を切り取る）。左右が逆に写って文字が読めない写真は "hanten":true
     コラージュの写真も {"src":"a.jpg","kaiten":90} の形で1枚ずつ直せる。box・waku・ten・moji の位置は、向きを直した後の写真で数える
  どの写真にも "box":[左,上,右,下]（0〜1の割合）を付けると、先にその範囲だけに切り取る
色・傷・汚れは直さない。小さい写真を引き伸ばさない。
画質は絶対に落とさない（2026-12-23 代表「元のままで」）：縮めない（切り取った大きさのまま）・JPEGは最高に近い画質で保存。コラージュだけは1枚が大きくなりすぎるので最大4096px。
eBayの1枚12MBまでに収まらないときだけ、大きさは変えずに画質を少しずつ下げる（98→96→94→92）。iPhoneの色（Display P3）は見た目が変わらないように sRGB に直す。"""
import io, json, os, sys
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
    ims = [load(s) if isinstance(s, str) else load(s["src"], s.get("box"), s.get("kaiten"), s.get("hanten")) for s in srcs]
    n = len(ims)
    if not 2 <= n <= 4: raise SystemExit("コラージュは2〜4枚です")
    c = min(KMAX//2, min(min(i.size) for i in ims)); g = c//40 if sukima else 0; T = c*2+g
    A, B = g, g*2+c   # 左・上／右・下の位置
    spots = {4: [(A,A,c,c),(B,A,c,c),(A,B,c,c),(B,B,c,c)], 3: [(A,A,c,T),(B,A,c,c),(B,B,c,c)], 2: [(A,A,c,T),(B,A,c,T)]}[n]
    cv = Image.new("RGB", (c*2+g*3, c*2+g*3), "white")
    for im, (x, y, w, h) in zip(ims, spots):
        t = ImageOps.fit(im, (w, h), Image.LANCZOS); m = Image.new("L", (w, h), 255)   # 中央を残して枠いっぱいに（引き伸ばしの変形はしない）
        if sukima: m = Image.new("L", (w, h), 0); ImageDraw.Draw(m).rounded_rectangle((0, 0, w-1, h-1), c//14, fill=255)
        cv.paste(t, (x, y), m)
    return cv

def ichiran(out, files):
    T, n = 380, len(files); col = 4 if n > 4 else max(1, n); row = -(-n//col)
    cv = Image.new("RGB", (col*T, row*T), "#777"); d = ImageDraw.Draw(cv); f = ImageFont.load_default(34)
    for i, p in enumerate(files):
        im = load(p); im.thumbnail((T-8, T-8)); x, y = (i % col)*T, (i//col)*T
        cv.paste(im, (x+(T-im.width)//2, y+(T-im.height)//2))
        d.rectangle((x+4, y+4, x+58, y+46), fill="black"); d.text((x+12, y+5), str(i+1), fill="white", font=f)
    cv.save(out, quality=85); print(out, n, "枚")

def main():
    if len(sys.argv) < 4: raise SystemExit(__doc__)
    if sys.argv[1] == "ichiran": return ichiran(sys.argv[2], sys.argv[3:])
    plan, od, code = json.load(open(sys.argv[2])), sys.argv[3], sys.argv[4]
    if not 1 <= len(plan) <= 24: raise SystemExit("eBayに入る写真は24枚までです。加工後が1〜24枚になるようにまとめてください")
    os.makedirs(od, exist_ok=True); outs = []
    for i, it in enumerate(plan, 1):
        k = it["kind"]
        if k == "kado": im = kado(it["srcs"], it.get("sukima"))
        else:
            im = load(it["src"], it.get("box"), it.get("kaiten"), it.get("hanten"), k not in ("nuki", "shiro"))
            if k == "nuki": im = place(im, mask_of(im, it.get("how", "isnet"), it.get("waku"), it.get("ten"), it.get("haba", 8)), it.get("kage", True), True)
            elif k == "shiro": im = place(im, white_mask(im), False)
            elif k == "logo": im = logo(im, it.get("moji"))
            elif k == "sonomama": im = center_square(im)
            else: raise SystemExit("kind が違います: "+k)
        p = os.path.join(os.path.abspath(od), f"{code}_{i:02d}.jpg"); save(im, p); outs.append(p); print(p, im.size, k)
    ichiran(os.path.join(od, "_kakunin.jpg"), outs)
if __name__ == "__main__": main()
