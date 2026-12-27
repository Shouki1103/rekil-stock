"""靴の写真の加工（影つきの白抜き写真が届いたとき用。2026-12-27 代表がOKした CHANELサンダルの作り方）
決まり（順番・向き・切り取り）は tools/NARABI.md の「靴」。準備：opencv-python-headless pillow（rembg は不要）
使い方：python3 -I tools/kutsu_kakou.py 計画.json 出力フォルダ   → 01.jpg… と _kakunin.jpg（青い線＝真ん中。実物には入らない）
計画.json（入れる順の配列）：{"src":"a.jpg","rot":90,"tilt":2.4,"box":[左,上,一辺]}
  rot  … 時計回り 90・180・270（影は外して右下に付け直す）
  tilt … さらに時計回りに何度回すか（左右のつま先・かかとの高さをそろえる。左が下がっていればプラス）
  box  … 回した後の写真での 左・上・一辺（写真の一辺を1とした割合。はみ出しは白）。書かなければ商品全体が入る大きさ（余白1%）
  sonomama:true … 影の付け直しをせず、回して切り取るだけ（ロゴ・刻印・飾りのアップ、向きを変えない写真）
縮小・色の変更はしない。背景つき（白抜き前）の写真は tools/mercari_kakou.py を使う。"""
import cv2, io, json, os, sys
import numpy as np
from PIL import Image, ImageCms, ImageOps
ROT = {90: cv2.ROTATE_90_CLOCKWISE, 180: cv2.ROTATE_180, 270: cv2.ROTATE_90_COUNTERCLOCKWISE}
BASE = 4284                                                    # 大きさの基準（この一辺の写真で合わせた値）

def load(p):
    im = Image.open(p); icc = im.info.get("icc_profile"); im = ImageOps.exif_transpose(im)
    if im.mode != "RGB":
        a = im.convert("RGBA"); im = Image.new("RGBA", a.size, "white"); im.alpha_composite(a); im = im.convert("RGB")
    elif icc:
        try: im = ImageCms.profileToProfile(im, ImageCms.ImageCmsProfile(io.BytesIO(icc)), ImageCms.createProfile("sRGB"))
        except ImageCms.PyCMSError: pass
    return np.array(im)[:, :, ::-1].copy()

def matte(g):
    """白い背景と、なめらかな灰色の影だけを外す（革・縫い目は細かい模様があるので残る）"""
    k = max(g.shape[:2])/BASE; ch = g.max(2).astype(np.float32)-g.min(2); y = cv2.cvtColor(g, cv2.COLOR_BGR2GRAY).astype(np.float32)
    m = cv2.blur(y, (7, 7)); sd = np.sqrt(np.maximum(cv2.blur(y*y, (7, 7))-m*m, 0))
    bg = ((cv2.blur(ch, (5, 5)) < 5) & (sd < 2.6) & (y > 90)).astype(np.uint8)
    def big(b, s, c):
        n, l, st, _ = cv2.connectedComponentsWithStats(b, connectivity=c); q = np.zeros(n, bool); q[1:] = st[1:, 4] > s; return q[l].astype(np.uint8)
    bg = cv2.dilate(big(bg, 1500*k*k, 4), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (13, 13)))
    return cv2.GaussianBlur(big(1-bg, 40000*k*k, 8)*255, (0, 0), 1.3)

def comp(g, a, k):
    """影を右下に付け直す（元の写真の影と同じ濃さ・ずれ・ぼかし）"""
    P, f, d = int(300*k), 8, 160*k/8; s = cv2.copyMakeBorder(a, P, P, P, P, cv2.BORDER_REPLICATE); h, w = s.shape
    s = cv2.resize(s, None, fx=1/f, fy=1/f, interpolation=cv2.INTER_AREA).astype(np.float32)/255
    s = cv2.GaussianBlur(cv2.warpAffine(s, np.float32([[1, 0, d], [0, 1, d]]), s.shape[::-1]), (0, 0), 40*k/f)*.4
    s = cv2.resize(s, (w, h), interpolation=cv2.INTER_LINEAR)[P:h-P, P:w-P]; A = (a.astype(np.float32)/255)[..., None]
    return (g*A+(255*(1-s))[..., None]*(1-A)).clip(0, 255).astype(np.uint8)

def kakou(it):
    g = load(it["src"]); k = max(g.shape[:2])/BASE; keep = it.get("sonomama"); a = matte(g); r = it.get("rot", 0) % 360
    if r: g, a = cv2.rotate(g, ROT[r]), cv2.rotate(a, ROT[r])
    n = max(g.shape[:2]); P = int(400*k); g = cv2.copyMakeBorder(g, P, P, P, P, cv2.BORDER_CONSTANT, value=(255,)*3); a = cv2.copyMakeBorder(a, P, P, P, P, cv2.BORDER_CONSTANT, value=0)
    if it.get("tilt"):
        H, W = a.shape; M = cv2.getRotationMatrix2D((W/2, H/2), -it["tilt"], 1)
        g = cv2.warpAffine(g, M, (W, H), flags=cv2.INTER_LANCZOS4, borderValue=(255,)*3); a = cv2.warpAffine(a, M, (W, H))
    im = g if keep else comp(g, a, k)
    if it.get("box"): x, y, s = it["box"][0]*n+P, it["box"][1]*n+P, it["box"][2]*n
    else:
        ys, xs = np.where(a > 128); s = max(np.ptp(xs), np.ptp(ys))*1.02; x, y = (xs.min()+xs.max()-s)/2, (ys.min()+ys.max()-s)/2
    x, y, s = int(x), int(y), int(s); H, W = im.shape[:2]; p = [max(0, -y), max(0, y+s-H), max(0, -x), max(0, x+s-W)]
    if any(p): im = cv2.copyMakeBorder(im, *p, cv2.BORDER_CONSTANT, value=(255,)*3); x += p[2]; y += p[0]
    return im[y:y+s, x:x+s]

if __name__ == "__main__":
    out = sys.argv[2]; os.makedirs(out, exist_ok=True); T = []
    for i, it in enumerate(json.load(open(sys.argv[1])), 1):
        r = kakou(it); q = 98
        while True:
            b = io.BytesIO(); Image.fromarray(r[:, :, ::-1]).save(b, "JPEG", quality=q, subsampling=0)
            if b.tell() < 7e6 or q <= 94: break
            q -= 1
        open(f"{out}/{i:02d}.jpg", "wb").write(b.getvalue()); print(i, r.shape[1], q, b.tell())
        t = cv2.resize(r, (400, 400), interpolation=cv2.INTER_AREA); t[:, 199:201] = (255, 160, 0); T.append(cv2.copyMakeBorder(t, 2, 2, 2, 2, cv2.BORDER_CONSTANT, value=(0, 0, 255)))
    while len(T) % 4: T.append(np.full_like(T[0], 200))
    cv2.imwrite(f"{out}/_kakunin.jpg", np.vstack([np.hstack(T[j:j+4]) for j in range(0, len(T), 4)]))
