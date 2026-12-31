"""メルカリ用の商品写真の加工（メルカリ写真依頼で使う。2026-12-23）
準備：pip install --break-system-packages rembg onnxruntime opencv-python-headless pillow
      ~/.u2net/ に isnet-general-use.onnx と u2net.onnx（https://github.com/danielgatis/rembg/releases/download/v0.0.0/ から）
一覧：python3 tools/mercari_kakou.py ichiran 出力.jpg 写真1 写真2 …   （番号つき。何の写真か見分ける・加工後の確認）
加工：python3 tools/mercari_kakou.py kakou 計画.json 出力フォルダ 管理番号   （最後に _kakunin.jpg ができるので必ず見る）
計画.json は、メルカリに入れる順番に並べた配列（1〜20枚）：
  {"kind":"zentai","src":"a.jpg"}    **1枚目と、トルソー・マネキンの着画は必ずこれ（2026-12-31 代表「アップしすぎて切れてるから切れないように」）**。持ち手・ストラップ・影・トルソーまで全体を残し、
                                     余白は約2%まで詰めた正方形にする。白抜き済み・影つきの写真は切り取るだけ、背景つきは白抜き＋影。元の写真で端が切れている側は、その端にそろえる。
                                     1枚目（サムネの moto も）・着画・全体・正面・背面・斜めは、yori や sonomama と書いても自動でこれになる。コラージュの中の着画も同じ（枠に合わせて切らない）。
                                     box は使わない（商品が切れるため）。写り込んだ物を外すためにどうしても要るときだけ "box_ok":true。白抜きがうまくできない着画は "haikei":true（背景ごと全部残し、正方形になるよう白を足す）
  {"kind":"yori","src":"a.jpg"}      前の1枚目用（上が切れる）。もう使わない（書いても zentai になる）
  {"kind":"nuki","src":"a.jpg"}      白抜き＋影、全体が入る大きさ（正面・背面・底・持ち手）
  {"kind":"ue","src":"a.jpg"}        真上から撮ったバッグの写真は必ずこれ（2026-12-30 代表）。バッグ本体が横幅いっぱいになる正方形に寄せる。持ち手は途中で切れてよい。
                                     nani に「真上」「上から」とあれば nuki でも自動でこれになる。白抜き済みは "how":"shiro"。読み違えるときは "hontai4":[左,上,右,下]（白抜き済みの写真だけ）
  {"kind":"narabe","srcs":[2枚]}     左右の側面を白抜きして横に並べる。バッグ本体（口のふち〜底）の高さと大きさは自動でそろう（2026-12-25 代表）。
                                     本体を読み違えるときは写真ごとに "hontai":[口のふち,底]（0〜1、写真の高さの割合。box・rot の後）を書く
  {"kind":"sonomama","src":"a.jpg"}  背景を残して正方形に切り取る（ロゴ・金具・傷などのアップだけ。はみ出す分は切れるので、着画・全体の写真には使わない）
  {"kind":"kado","srcs":[2〜4枚]}    コラージュ（白いすき間・角丸。4枚＝2×2、3枚＝上1枚＋下2枚、2枚＝左右）
  {"kind":"samune","nani":"サムネ","moto":{"src":"a.jpg","kind":"zentai","motite":"下"},"up":{"src":"b.jpg"},"ichi":[71,17],"ookisa":24}
                                     アップ付きのサムネ（2026-12-30 代表）。**必ず計画.json の1番目**。moto＝元の写真（いつもの kind で加工）、up＝丸の中に出す写真（box・logo・tag・rot で、見せたい所が丸の真ん中に来るように切る）。
                                     ichi＝丸の中心[横,縦]・ookisa＝直径（一辺に対する%。メモの〔サムネ〕の x・y・s をそのまま書く）。
                                     **靴は必ず** "moji_ire":["GUCCI","22.5cm"]（ブランド名の英語大文字, 日本のcm）を足す。左上にブランド名・右下にサイズが入る。サイズが読み取れない・決まらないときは ["GUCCI",""]（サイズの文字なし）。cmへの直し方は tools/kutsu_size.py
  srcs の中身は "a.jpg" でも {"src":"a.jpg","box":…,"how":…} でもよい
  "rot":90 … 時計回りに回して正しい向きにする（90・180・270 は画素を並べ替えるだけで劣化なし。傾きは "rot":3 や "rot":-2 のように書く）。左右反転はしない。
              box・logo・waku は、回した後の写真での位置を書く
  "nani":"持ち手" … 何の写真か。**全部の写真に必ず書く**（正面・背面・側面・底・角・内側・持ち手・ストラップ・ロゴ など）
  "motite":"左" … **本体が写る写真（全体・正面・背面・斜め・側面・持ち手・ストラップ）に必ず書く**。横倒しで撮った全体の写真も回る。元の写真でバッグ本体がある側（下・左・右・上。ストラップだけなら「なし」）。
              自動で「本体が下・持ち手の輪が上」に回る（rot は書かない。少しの傾き直しは "katamuki":3）。1枚だけの写真も、コラージュの中の1枚ずつも同じ（2026-12-29 代表）
  "box":[左,上,右,下]（0〜1）… 先にその範囲だけに切り取る
  "logo":[左,上,右,下]（0〜1）… ロゴ・刻印の文字を囲む範囲を書くと、文字が横幅の約7割になる正方形に寄せて切り取る（2026-12-23 代表）
  "tag":[左,上,右,下]（0〜1）… 内タグの外枠全体を書くと、タグの四辺・縫い目まで全部入る大きさで切り取る。文字に寄せない（2026-12-29 代表）。内タグに logo は使わない
  "seal":[左,上,右,下]（0〜1）… 内側のシリアルシールの外枠。まわりの革も見えるよう、シールが約55%の大きさになる（2026-12-29 代表）
  "how":"u2net" … 欠けるときの別の方式／"how":"waku","waku":[左,上,右,下] … 商品を囲む枠の中から切り抜く／"how":"shiro" … 白抜き済みの写真
どの方式でも欠ける・背景が残るときは、その商品は「確認が必要」にする（欠けた写真を下書きに入れない）。
色・傷・汚れは直さない。
画質（2026-12-23 代表「絶対に落とさないで元のまま」）：写真を縮小しない。切り取った範囲は元の画素のまま、保存はほぼ劣化しないJPEG（98・色の間引きなし）。
ドライブへ送れるのは1ファイル約7MBまでなので、6.5MBを超えた写真は縮小せず、横に切り分けた 番号_01a.jpg・番号_01b.jpg … も作る（TEJUN.md の7で、メルカリの画面でつなぐ）。
コラージュは一番大きい写真に合わせるので、小さい写真だけ少し拡大される。"""
import io, json, math, os, sys
import cv2, numpy as np
from PIL import Image, ImageCms, ImageOps, ImageDraw, ImageFont
Image.MAX_IMAGE_PIXELS = None
_s = {}

def logo_box(size, t):
    """文字の範囲 t から、文字が中央に大きく（幅の約7割）入る正方形を返す。写真からはみ出す分は内側へずらす"""
    w, h = size; tw, th = (t[2]-t[0])*w, (t[3]-t[1])*h; s = min(max(tw/0.68, th/0.68), w, h)
    x = min(max((t[0]+t[2])/2*w-s/2, 0), w-s); y = min(max((t[1]+t[3])/2*h-s/2, 0), h-s)
    return [x/w, y/h, (x+s)/w, (y+s)/h]

def tag_box(size, t, wari=0.9):
    """内タグの外枠 t から、タグ全体（四辺・縫い目まで）が入る範囲を返す。タグが写真の短い辺より長いときは、切らずに長方形のまま残す"""
    w, h = size; tw, th = (t[2]-t[0])*w, (t[3]-t[1])*h; s = max(tw, th)/wari; bw, bh = min(s, w), min(s, h)
    if min(t[0], t[1], 1-t[2], 1-t[3]) <= 0.002: print("注意：内タグが写真の端で切れているかもしれません。元の写真を確かめてください")
    x = min(max((t[0]+t[2])/2*w-bw/2, 0), w-bw); y = min(max((t[1]+t[3])/2*h-bh/2, 0), h-bh)
    return [x/w, y/h, (x+bw)/w, (y+bh)/h]

def kaiten(im, d, nokosu):
    """d度、時計回りに回す。傾き直し（90の倍数以外）は、背景を残す写真なら四隅の空きが出ないように内側で切り、白抜きする写真なら全体を残す"""
    d = d % 360
    if d % 90 == 0: return im.transpose({90: Image.ROTATE_270, 180: Image.ROTATE_180, 270: Image.ROTATE_90}[d]) if d else im
    q = round(d/90)*90; im = kaiten(im, q, nokosu); r = d-q; w, h = im.size; a = math.radians(abs(r)); s, c = math.sin(a), math.cos(a)
    W, H = math.ceil(w*c+h*s), math.ceil(w*s+h*c); M = cv2.getRotationMatrix2D((w/2, h/2), -r, 1); M[0, 2] += (W-w)/2; M[1, 2] += (H-h)/2
    im = Image.fromarray(cv2.warpAffine(np.array(im), M, (W, H), flags=cv2.INTER_LANCZOS4, borderMode=cv2.BORDER_CONSTANT, borderValue=(255, 255, 255)))
    if not nokosu: return im
    k = min(w/W, h/H); x, y = (w*k)/2, (h*k)/2                                          # 縦横の比はそのままで、回した写真の中に収まる大きさ
    return im.crop((math.ceil(W/2-x)+1, math.ceil(H/2-y)+1, int(W/2+x)-1, int(H/2+y)-1))

def load(it, nokosu=True):
    it = {"src": it} if isinstance(it, str) else it
    im = Image.open(it["src"]); icc = im.info.get("icc_profile"); im = ImageOps.exif_transpose(im)
    if icc and im.mode in ("RGB", "RGBA"):                                           # iPhoneの広い色（Display P3）を、どの画面でも同じ色に見える sRGB へ
        try: im = ImageCms.profileToProfile(im, ImageCms.ImageCmsProfile(io.BytesIO(icc)), ImageCms.createProfile("sRGB"))
        except ImageCms.PyCMSError: pass
    if im.mode in ("RGBA", "LA", "P"):
        im = im.convert("RGBA"); bg = Image.new("RGBA", im.size, "white"); bg.alpha_composite(im); im = bg
    im = kaiten(im.convert("RGB"), it.get("rot", 0), nokosu); b = logo_box(im.size, it["logo"]) if it.get("logo") else tag_box(im.size, it["tag"]) if it.get("tag") else tag_box(im.size, it["seal"], 0.55) if it.get("seal") else it.get("box")
    if b: w, h = im.size; im = im.crop((int(b[0]*w), int(b[1]*h), int(b[2]*w), int(b[3]*h)))
    return im

def mask_of(im, it):
    how = it.get("how", "isnet") if isinstance(it, dict) else "isnet"; g = np.array(im)
    if how == "shiro":
        a = np.where(cv2.medianBlur((255-g.min(2)).astype(np.uint8), 5) > 10, 255, 0).astype(np.uint8)
    elif how == "waku":
        k = min(1, 700/max(g.shape[:2])); q = cv2.resize(g[:, :, ::-1], None, fx=k, fy=k, interpolation=cv2.INTER_AREA); h, w = q.shape[:2]; r = it["waku"]
        x, y = max(1, int(r[0]*w)), max(1, int(r[1]*h)); m = np.zeros((h, w), np.uint8)
        cv2.grabCut(q, m, (x, y, min(w-2, int(r[2]*w))-x, min(h-2, int(r[3]*h))-y), np.zeros((1, 65)), np.zeros((1, 65)), 8, cv2.GC_INIT_WITH_RECT)
        a = cv2.morphologyEx(np.where((m == 1) | (m == 3), 255, 0).astype(np.uint8), cv2.MORPH_CLOSE, np.ones((7, 7), np.uint8))
        a = cv2.GaussianBlur(cv2.resize(a, im.size, interpolation=cv2.INTER_LINEAR), (0, 0), 1/k)
    else:
        from rembg import new_session, remove
        n = {"isnet": "isnet-general-use", "u2net": "u2net"}[how]
        if n not in _s: _s[n] = new_session(n)
        a = np.array(remove(im, session=_s[n], only_mask=True))
    n, lab, st, _ = cv2.connectedComponentsWithStats((a > 40).astype(np.uint8))      # 離れた小さなゴミは消す
    if n > 1:
        big = st[1:, 4].max()
        for i in range(1, n):
            if st[i, 4] < big*0.02: a[lab == i] = 0
    # 商品の内側が半透明だと色が薄くなるので、ふちから離れた所は必ず不透明にする（持ち手の間などの抜けた所はそのまま）
    b = (a > 40).astype(np.uint8); n, lab, st, _ = cv2.connectedComponentsWithStats(1-b)
    for i in range(1, n):                                                            # 商品に囲まれた薄い所を埋める（ほぼ0なら本当の穴）
        x, y, w, h = st[i, :4]
        if x and y and x+w < b.shape[1] and y+h < b.shape[0] and (st[i, 4] < 400 or a[lab == i].mean() > 6): b[lab == i] = 1
    d = cv2.distanceTransform(b, cv2.DIST_L2, 3); a[d > max(3, max(a.shape)/400)] = 255
    return a

def cut(it):
    im = load(it, False); a = mask_of(im, it); ys, xs = np.where(a > 40)
    if not len(xs): raise SystemExit("商品が見つかりません")
    s = np.s_[ys.min():ys.max()+1, xs.min():xs.max()+1]
    return np.array(im)[s], a[s]

def paste(cv, rgb, al, x, y, w, h):
    """影（右下にぼかした薄い灰色。今の出品と同じ形）→ 商品 の順に重ねる。枠からはみ出す分は切れる"""
    H, W = cv.shape[:2]
    if al.shape != (h, w): rgb, al = (cv2.resize(z, (w, h), interpolation=cv2.INTER_CUBIC) for z in (rgb, al))   # 大きさが同じなら元の画素のまま
    M = np.float32([[1, 0, x], [0, 1, y]])
    m = cv2.warpAffine(al, M, (W, H)); img = cv2.warpAffine(rgb, M, (W, H), borderMode=cv2.BORDER_REPLICATE)
    q = cv2.resize(m, (W//4, H//4), interpolation=cv2.INTER_AREA); d = W/4
    q = cv2.warpAffine(q, np.float32([[1, 0, d*0.035], [0, 1, d*0.02]]), (W//4, H//4))
    sh = cv2.resize(cv2.GaussianBlur(q, (0, 0), d*0.012), (W, H), interpolation=cv2.INTER_LINEAR)
    cv = cv2.multiply(cv, cv2.merge([255-cv2.convertScaleAbs(sh, alpha=0.42)]*3), scale=1/255)
    m3 = cv2.merge([m]*3)
    return cv2.add(cv2.multiply(img, m3, scale=1/255), cv2.multiply(cv, 255-m3, scale=1/255))

def white(n): return np.full((n, n, 3), 255, np.uint8)

def nuki(it):
    rgb, al = cut(it); h, w = al.shape; n = math.ceil(max(w/0.86, h/0.90)); y = (n-h)//2
    return Image.fromarray(paste(white(n), rgb, al, int((n-w)*0.35), y, w, h))

def shiroi(im):
    """白抜き済みの写真か（ふちの7割以上が白）"""
    g = np.array(im); return (np.concatenate([g[:, 0], g[:, -1], g[0], g[-1]]).min(1) > 240).mean() >= 0.7

def tsumeru(im):
    """白抜き済みの写真から、商品・トルソー・影が全部入る一番小さい四角と、写真の端に触れている側（左・上・右・下）を返す"""
    g = cv2.medianBlur(np.array(im).min(2), 5) < 251; n = max(2, min(im.size)//1000)      # 白い服の端・薄い影も数える
    xs, ys = np.where(g.sum(0) > n)[0], np.where(g.sum(1) > n)[0]
    if not len(xs) or not len(ys): raise SystemExit("商品が見つかりません")
    b = [int(xs[0]), int(ys[0]), int(xs[-1])+1, int(ys[-1])+1]
    return b, [b[0] <= 4, b[1] <= 4, b[2] >= im.width-4, b[3] >= im.height-4]

def zentai(it, seihou=True, yohaku=0.02):
    """全体を切らずに正方形へ（2026-12-31 代表「1枚目とトルソーがアップしすぎて切れてる」）。縮めない"""
    im = load(it, False)
    if it.get("haikei"): b, k = [0, 0, im.width, im.height], [True]*4
    else:
        if it.get("how") != "shiro" and not shiroi(im): im = nuki(it)
        b, k = tsumeru(im)
    if not seihou: return im.crop(b)
    w, h = b[2]-b[0], b[3]-b[1]; m = 0 if it.get("haikei") else yohaku; s = math.ceil(max(w+max(w, h)*m*(2-k[0]-k[2]), h+max(w, h)*m*(2-k[1]-k[3])))
    x = 0 if k[0] and not k[2] else s-w if k[2] and not k[0] else (s-w)//2
    y = 0 if k[1] and not k[3] else s-h if k[3] and not k[1] else (s-h)//2
    cv = Image.new("RGB", (s, s), "white"); cv.paste(im.crop(b), (x, y)); print(f"   全体を残す：商品と影 {w}x{h} → {s}x{s}"); return cv

CHAKUGA = ("着画", "着用", "トルソー", "マネキン", "ボディ", "ハンガー")
def zentai_jidou(plan):
    """1枚目・着画・全体の写真を、切れない zentai にそろえる。書き間違えても切れないようにするため"""
    UP = ("アップ", "ロゴ", "刻印", "タグ", "金具", "ポケット", "内側", "角", "傷", "上半分", "胸元", "つま先")
    def naosu(s, n, na):
        if s.get("logo") or s.get("tag") or s.get("seal"): raise SystemExit(f"{n}枚目（{na}）は全体を見せる写真です。logo・tag・seal は書かないでください")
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
        if it.get("kind") not in ("yori", "sonomama", "nuki", "zentai"): continue
        zen = any(w in na for w in ("全体", "正面", "背面", "斜め")) and not any(w in na for w in UP)
        if n == 1 or ch or it["kind"] in ("yori", "zentai") or (zen and it["kind"] == "sonomama"): naosu(it, n, na)

def narabe(srcs):
    if len(srcs) != 2: raise SystemExit("側面の写真が2枚ではありません")
    from shashin_kakou import hontai, sokumen
    D = [{"src": i} if isinstance(i, str) else i for i in srcs]
    if all(d.get("how") == "shiro" for d in D):                                      # 白抜き済み（影つきも）は、今ある影を使う（影を二重にしない）
        return sokumen([{**{k: v for k, v in d.items() if k in ("src", "box", "hontai")}, "kaiten": d.get("rot", 0)} for d in D], True)
    c = []
    for it in srcs:                                                                  # 本体の上下を調べる（持ち手・下がった金具・影は数えない）
        rgb, al = cut(it); d = it if isinstance(it, dict) else {}
        if d.get("hontai"):
            im = load(it, False); y0 = np.where(mask_of(im, it) > 40)[0].min(); b = [v*im.height-y0 for v in d["hontai"]]
        else: b = hontai(al)
        if not b: raise SystemExit("バッグ本体が見つかりません。hontai を指定してください")
        c.append((rgb, al, b[0], b[1]))
    B = max(b-t for *_, t, b in c); q = []                                           # 縮めないので、大きい方に合わせる
    for rgb, al, t, b in c: k = B/(b-t); q.append((rgb, al, round(al.shape[1]*k), round(al.shape[0]*k), b*k))
    ue = max(b for *_, b in q); H = ue+max(h-b for _, _, _, h, b in q); W = sum(w for _, _, w, _, _ in q)
    n = math.ceil(max(H/0.86, W/0.84)); gap = (n-W)/3; x, cv = gap*0.85, white(n)
    for rgb, al, w, h, b in q: cv = paste(cv, rgb, al, int(x), round((n-H)/2+ue-b), w, h); x += w+gap      # 底の高さをそろえる
    return Image.fromarray(cv)

def square(im):
    s = min(im.size); l, t = (im.width-s)//2, (im.height-s)//2; return im.crop((l, t, l+s, t+s))

def kado(srcs):
    """2枚＝左右、3枚＝上に横長1枚＋下に2枚、4枚＝2×2。白いすき間・角丸"""
    if not 2 <= len(srcs) <= 4: raise SystemExit("コラージュの写真は2〜4枚にしてください")
    zen = [isinstance(s, dict) and s.get("kind") == "zentai" for s in srcs]; ims = [zentai(s, False) if z else load(s) for s, z in zip(srcs, zen)]; c = max(min(i.size) for i in ims); g = max(4, c//33); L = c*2+g
    cells = {2: [(0, 0, c, L), (c+g, 0, c, L)], 3: [(0, 0, L, c), (0, c+g, c, c), (c+g, c+g, c, c)],
             4: [(0, 0, c, c), (c+g, 0, c, c), (0, c+g, c, c), (c+g, c+g, c, c)]}[len(ims)]
    cv = Image.new("RGB", (L+g*2,)*2, "white")
    for im, z, (x, y, w, h) in zip(ims, zen, cells):
        m = Image.new("L", (w, h), 0); ImageDraw.Draw(m).rounded_rectangle((0, 0, w-1, h-1), c//22, fill=255)
        cv.paste(ImageOps.pad(im, (w, h), Image.LANCZOS, "white") if z else ImageOps.fit(im, (w, h), Image.LANCZOS), (g+x, g+y), m)      # 着画は枠に合わせて切らず、全体を入れる
    return cv

def ichiran(out, files):
    T, n = 380, len(files); col = 4 if n > 4 else max(1, n); cv = Image.new("RGB", (col*T, -(-n//col)*T), "#777"); d = ImageDraw.Draw(cv); f = ImageFont.load_default(34)
    for i, p in enumerate(files):
        im = load(p); im.thumbnail((T-8, T-8)); x, y = (i % col)*T, (i//col)*T
        cv.paste(im, (x+(T-im.width)//2, y+(T-im.height)//2)); d.rectangle((x+4, y+4, x+58, y+46), fill="black"); d.text((x+12, y+5), str(i+1), fill="white", font=f)
    cv.save(out, quality=85); print(out, n, "枚")

def wakeru(im, p):
    """6.5MBを超えた写真を、16の倍数の高さで横に切り分けて保存し、ファイル名を返す"""
    if os.path.getsize(p) <= 6.5e6: return []
    k = math.ceil(os.path.getsize(p)/5.5e6)
    while True:
        hs = math.ceil(im.height/k/16)*16; ps = []
        for j, y in enumerate(range(0, im.height, hs)):
            q = p[:-4]+chr(97+j)+".jpg"; im.crop((0, y, im.width, min(im.height, y+hs))).save(q, quality=98, subsampling=0); ps.append(q)
        if max(map(os.path.getsize, ps)) <= 6.5e6:
            g = []                                                                    # 軽い所は隣とまとめて、ファイルの数を減らす
            for j, q in enumerate(ps):
                z = os.path.getsize(q); os.remove(q)
                if g and g[-1][2]+z <= 6.2e6: g[-1][1] = j+1; g[-1][2] += z
                else: g.append([j, j+1, z])
            ps = []
            for i, (j0, j1, _) in enumerate(g):
                q = p[:-4]+chr(97+i)+".jpg"; im.crop((0, j0*hs, im.width, min(im.height, j1*hs))).save(q, quality=98, subsampling=0); ps.append(q)
            return ps
        for q in ps: os.remove(q)
        k += 1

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
    plan, od, code = json.load(open(sys.argv[2])), os.path.abspath(sys.argv[3]), sys.argv[4]
    if not 1 <= len(plan) <= 20: raise SystemExit("メルカリの写真は1〜20枚にしてください")
    from shashin_kakou import moji_ire, samune, samune_kakunin, ue, ue_jidou
    samune_kakunin(plan); ue_jidou(plan); zentai_jidou(plan); motite(plan, "rot"); os.makedirs(od, exist_ok=True); outs = []
    F = {"zentai": zentai, "nuki": nuki, "ue": lambda i: ue(load(i, False) if i.get("how") == "shiro" else nuki(i), i.get("hontai4")), "sonomama": lambda i: square(load(i)), "narabe": lambda i: narabe(i["srcs"]), "kado": lambda i: kado(i["srcs"])}
    F["samune"] = lambda i: samune(F[i["moto"]["kind"]](i["moto"]), load(i["up"]), i["ichi"], i["ookisa"])
    if plan[0]["kind"] == "samune" and any("靴" in p["nani"] for p in plan) and not plan[0].get("moji_ire"): raise SystemExit("靴のサムネには moji_ire（ブランド名とサイズ）が必要です。サイズが読み取れないときは [\"ブランド名\",\"\"] と書いてください")
    G = F["samune"]; F["samune"] = lambda i: moji_ire(G(i), *i["moji_ire"]) if i.get("moji_ire") else G(i)
    for i, it in enumerate(plan, 1):
        if it["kind"] not in F: raise SystemExit("kind が違います: "+it["kind"])
        im = F[it["kind"]](it); p = os.path.join(od, f"{code}_{i:02d}.jpg"); im.save(p, quality=98, subsampling=0); outs.append(p); print(p, im.size, f"{os.path.getsize(p)/1e6:.1f}MB", it["kind"])
        w = wakeru(im, p)
        if w: print("   大きいので、これをドライブへ：", " ".join(map(os.path.basename, w)))
    ichiran(os.path.join(od, "_kakunin.jpg"), outs); mochite_ichiran(plan, outs, od)
if __name__ == "__main__": main()
