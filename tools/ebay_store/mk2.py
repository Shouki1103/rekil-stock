src=open('mk.py').read().split('with sync_playwright')[0]; exec(src)
bg='#120f0d'; c='#d9b46c'
BAG['backpack']='<path d="M30 60 Q30 26 80 26 Q130 26 130 60 V130 Q130 142 118 142 H42 Q30 142 30 130 Z"/><path d="M62 27 Q62 6 80 6 Q98 6 98 27"/><path d="M30 62 Q80 84 130 62"/><rect x="48" y="92" width="64" height="38" rx="6"/><path d="M73 73 H87 V92 L80 99 L73 92 Z" fill="BG"/>'
BAG['clutch']='<rect x="6" y="66" width="148" height="76" rx="6"/><path d="M6 70 L80 112 L154 70"/><circle cx="80" cy="110" r="6" fill="BG"/><path d="M24 66 Q40 22 80 22 Q120 22 136 66" stroke-dasharray="5 5"/>'
base=GOLD+f'<radialGradient id="r" cx="640" cy="140" r="640" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#352b20"/><stop offset="1" stop-color="{bg}"/></radialGradient>'
txt=t(640,122,112,'Japan','CG',700,'url(#g)',1)+t(643,184,25,'AUTHENTIC MARKET','JO',500,'#fff',5.5)+f'<path d="M560 208 H720" stroke="{c}" stroke-width="1.5"/>'+t(641,240,17.5,'Pre-owned designer bags, shipped from Japan','JO',400,'#cfc3ad',.6)
R='<rect width="1280" height="290" fill="url(#r)"/>'
V={}
# B1 大きいバッグ4つ
V['B1']=svg(bg,base,R+bag('boston',22,46,1.28,c,bg,2.8)+bag('flap',236,58,1.18,c,bg,2.8)+bag('hobo',856,54,1.2,c,bg,2.8)+bag('tote',1054,46,1.28,c,bg,2.8)+txt)
# B2 種類を増やして6つ
L=[('tote',18),('boston',156),('flap',296)]; Q=[('hobo',856),('backpack',994),('clutch',1130)]
V['B2']=svg(bg,base,R+''.join(bag(k,x,84,.84,c,bg,2.3) for k,x in L+Q)+txt)
# B3 大きいバッグ＋金の桜
random.seed(3)
def fl(x,y,r,o=1):
    a0=random.randint(0,71); return f'<g transform="translate({x} {y}) rotate({a0})" opacity="{o}" fill="none" stroke="{c}" stroke-width="1.7" stroke-linejoin="round">'+''.join(f'<path transform="rotate({a})" d="M0 {-r*.18} C{-r*.66} {-r*.4} {-r*.5} {-r*1.02} {-r*.13} {-r} L0 {-r*.82} L{r*.13} {-r} C{r*.5} {-r*1.02} {r*.66} {-r*.4} 0 {-r*.18}Z"/><path transform="rotate({a+36})" d="M0 {-r*.12} V{-r*.4}"/>' for a in range(0,360,72))+'</g>'
br='<path d="M-6 30 C60 20 130 34 196 24 C240 18 280 26 318 16 M70 26 C86 44 96 50 104 66 M196 24 C212 40 220 44 236 52" fill="none" stroke="#a98648" stroke-width="2.6" stroke-linecap="round"/>'
fs=''.join(fl(*p) for p in [(28,30,19),(66,52,14),(108,74,16),(138,26,20),(182,46,13),(240,58,15),(262,20,17),(322,16,12)])
pt=''.join(f'<ellipse cx="{x}" cy="{y}" rx="5" ry="2.6" transform="rotate({a} {x} {y})" fill="{c}" opacity=".6"/>' for x,y,a in [(206,92,30),(300,70,-20),(24,110,50),(420,46,15),(400,250,-30)])
half=br+fs+pt
V['B3']=svg(bg,base,R+f'<g>{half}</g><g transform="translate(1280 0) scale(-1 1)">{half}</g>'+bag('boston',40,112,1.1,c,bg,2.7)+bag('flap',244,122,1.02,c,bg,2.7)+bag('hobo',866,118,1.04,c,bg,2.7)+bag('tote',1062,112,1.1,c,bg,2.7)+txt)
with sync_playwright() as p:
    b=p.chromium.launch(); g=b.new_page(viewport={'width':1280,'height':290})
    for n,s in V.items():
        open(n+'.raw.svg','w').write(s); g.set_content(f'<style>{CSS}body{{margin:0}}svg{{display:block}}</style>{s}'); g.evaluate('document.fonts.ready'); g.wait_for_timeout(300); g.screenshot(path=n+'.png')
    g.set_viewport_size({'width':1488,'height':1200}); u=lambda n:'data:image/png;base64,'+base64.b64encode(open(n+'.png','rb').read()).decode()
    h=''.join(f'<div style="font:600 24px sans-serif;padding:12px 0 8px">{T}</div><div style="width:1488px;height:290px;background:url({u(n)}) center/cover"><div style="width:100%;height:100%;backdrop-filter:blur(10px);background:url({u(n)}) center/contain no-repeat"></div></div><div style="display:flex;align-items:center;gap:14px;margin:10px 0 18px;font:16px sans-serif;color:#666">スマホ<img src="{u(n)}" width=371></div>' for n,T in (('B1','B1 バッグを大きく'),('B2','B2 種類を増やして6つ'),('B3','B3 大きいバッグ＋金の桜')))
    g.set_content(f'<body style="margin:0;background:#fff">{h}'); g.wait_for_timeout(500); g.screenshot(path='トップバナー見本2.png',full_page=True); b.close()
