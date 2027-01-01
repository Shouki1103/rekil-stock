import math,random,base64,glob
from playwright.sync_api import sync_playwright
def ff(n,w,fam):
    p=glob.glob(f'f/*/package/files/{n}-latin-{w}-normal.woff2')[0]; return f"@font-face{{font-family:'{fam}';font-weight:{w};src:url(data:font/woff2;base64,{base64.b64encode(open(p,'rb').read()).decode()})}}"
CSS=''.join([ff('cormorant-garamond',600,'CG'),ff('cormorant-garamond',700,'CG'),ff('playfair-display',500,'PF'),ff('playfair-display',600,'PF'),ff('jost',400,'JO'),ff('jost',500,'JO')])
# 線画のバッグ（高さ約150の枠、左上0,0、幅約150）
BAG={
'boston':('<path d="M8 62 Q8 48 24 48 H136 Q152 48 152 62 V132 Q152 142 142 142 H18 Q8 142 8 132 Z"/><path d="M50 74 V40 Q50 8 80 8 Q110 8 110 40 V74"/><path d="M42 48 H58 V68 L50 78 L42 68 Z M102 48 H118 V68 L110 78 L102 68 Z" fill="BG"/><path d="M20 58 H140"/>'),
'tote':('<path d="M6 50 H154 L138 142 H22 Z"/><path d="M8 62 H152"/><path d="M50 76 V36 Q50 6 80 6 Q110 6 110 36 V76"/>'),
'flap':('<rect x="10" y="58" width="140" height="84" rx="8"/><path d="M10 58 V84 Q10 106 32 106 H128 Q150 106 150 84 V58"/><circle cx="80" cy="106" r="8" fill="BG"/><path d="M22 58 Q26 6 80 6 Q134 6 138 58"/>'),
'hobo':('<path d="M14 66 Q80 104 146 66 Q160 142 118 142 H42 Q0 142 14 66 Z"/><path d="M14 66 Q22 4 80 4 Q138 4 146 66"/><path d="M28 62 Q36 18 80 18 Q124 18 132 62"/>'),
'bucket':('<rect x="26" y="50" width="108" height="16" rx="2"/><path d="M32 66 L20 126 Q18 142 34 142 H126 Q142 142 140 126 L128 66"/><path d="M46 50 C46 -6 114 -6 114 50"/><rect x="69" y="66" width="22" height="26" rx="4" fill="BG"/>')}
BODY={'boston':'M8 62 Q8 48 24 48 H136 Q152 48 152 62 V132 Q152 142 142 142 H18 Q8 142 8 132 Z','tote':'M6 50 H154 L138 142 H22 Z','flap':'M10 58 H150 V134 Q150 142 142 142 H18 Q10 142 10 134 Z'}
def bag(k,x,y,s,col,bg,w=2.4,fl=None): return (f'<path transform="translate({x} {y}) scale({s})" d="{BODY[k]}" fill="{fl}"/>' if fl else '')+f'<g transform="translate({x} {y}) scale({s})" fill="none" stroke="{col}" stroke-width="{w/s}" stroke-linejoin="round" stroke-linecap="round">{BAG[k].replace("BG",bg)}</g>'
GOLD='<linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f7e3ae"/><stop offset=".5" stop-color="#dcb56a"/><stop offset="1" stop-color="#b98a3e"/></linearGradient>'
def svg(bg,defs,body): return f'<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="290" viewBox="0 0 1280 290"><defs>{defs}</defs><rect width="1280" height="290" fill="{bg}"/>{body}</svg>'
def t(x,y,s,txt,fam,w,fill,ls=0,anc='middle'): return f'<text x="{x}" y="{y}" font-family="{fam}" font-weight="{w}" font-size="{s}" fill="{fill}" letter-spacing="{ls}" text-anchor="{anc}">{txt}</text>'
# B 黒×金 線画
bg='#120f0d'; c='#d9b46c'
B=svg(bg,GOLD+f'<radialGradient id="r" cx="640" cy="140" r="520" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#332a20"/><stop offset="1" stop-color="{bg}"/></radialGradient>',
 '<rect x="110" width="1060" height="290" fill="url(#r)"/>'+bag('boston',118,76,1.0,c,bg)+bag('flap',292,92,.88,c,bg)+bag('hobo',850,88,.9,c,bg)+bag('tote',1010,76,1.0,c,bg)
 +t(640,122,112,'Japan','CG',700,'url(#g)',1)+t(643,184,25,'AUTHENTIC MARKET','JO',500,'#fff',5.5)+f'<path d="M560 208 H720" stroke="{c}" stroke-width="1.5"/>'+t(641,240,17.5,'Pre-owned designer bags, shipped from Japan','JO',400,'#cfc3ad',.6))
# C 夜の富士
bg='#0d1524'; random.seed(7)
def flower(x,y,r,o=1):
    return f'<g transform="translate({x} {y}) rotate({random.randint(0,71)})" opacity="{o}">'+''.join(f'<path transform="rotate({a})" d="M0 0 C{-r*.62} {-r*.45} {-r*.45} {-r*1.05} {-r*.12} {-r} L0 {-r*.84} L{r*.12} {-r} C{r*.45} {-r*1.05} {r*.62} {-r*.45} 0 0Z" fill="#f2b9c4"/>' for a in range(0,360,72))+f'<circle r="{r*.16}" fill="#c96f86"/></g>'
fl=''.join(flower(*p) for p in [(1078,40,15),(1108,58,18),(1052,62,12),(1142,36,14),(1128,86,13),(1086,90,11),(1020,44,10),(990,58,8)])
pet=''.join(f'<ellipse cx="{random.randint(560,1120)}" cy="{random.randint(60,250)}" rx="4.2" ry="2.3" transform="rotate({random.randint(0,90)} 800 150)" fill="#f2b9c4" opacity=".55"/>' for _ in range(0))
C=svg(bg,GOLD+f'<linearGradient id="m" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a4d74"/><stop offset="1" stop-color="{bg}"/></linearGradient><radialGradient id="n"><stop offset="0" stop-color="#33456b" /><stop offset="1" stop-color="{bg}"/></radialGradient>',
 '<ellipse cx="800" cy="150" rx="400" ry="230" fill="url(#n)"/><circle cx="800" cy="104" r="66" fill="#f3dfae"/>'
 +f'<path d="M500 290 C620 240 690 150 744 84 Q752 76 764 80 L782 88 L800 80 L818 89 L838 79 Q850 77 858 86 C912 152 985 240 1110 290 Z" fill="url(#m)" stroke="#d9b46c" stroke-width="2"/><path d="M744 84 Q752 76 764 80 L782 88 L800 80 L818 89 L838 79 Q850 77 858 86 C872 104 886 121 900 137 L878 128 L860 148 L838 126 L816 156 L796 130 L774 152 L752 128 L728 142 L702 137 C718 119 732 100 744 84Z" fill="#f6f3ec"/>'
 +'<path d="M1180 18 C1130 30 1090 52 1040 54 C1012 55 1000 50 978 60 M1118 38 C1122 58 1124 70 1130 90 M1076 50 C1080 66 1082 76 1088 92" fill="none" stroke="#6b4a3a" stroke-width="4" stroke-linecap="round"/>'+fl
 +bag('boston',920,146,.86,'#e6c27a','#141d30',2.6,'#141d30')+bag('tote',1052,162,.74,'#e6c27a','#141d30',2.6,'#141d30')
 +t(112,132,118,'Japan','CG',700,'url(#g)',1,'start')+t(118,196,27,'AUTHENTIC MARKET','JO',500,'#fff',5,'start')+t(118,236,18,'Pre-owned designer bags, shipped from Japan','JO',400,'#b9c3d8',.5,'start'))
# D 生成り×日の丸
bg='#f3ede2'; k='#1d1916'
D=svg(bg,'','<circle cx="900" cy="145" r="116" fill="#c2402f"/>'
 +bag('tote',700,92,1.02,k,bg,2.8,bg)+bag('boston',994,100,1.0,k,bg,2.8,bg)+bag('flap',822,66,1.16,'#e9cf97',k,2.8,k)
 +t(112,132,112,'Japan','PF',600,k,-1,'start')+t(118,196,27,'AUTHENTIC MARKET','JO',500,k,5,'start')+'<path d="M118 217 H182" stroke="#c2402f" stroke-width="3"/>'+t(118,248,18,'Pre-owned designer bags, shipped from Japan','JO',400,'#6b6157',.5,'start'))
with sync_playwright() as p:
    b=p.chromium.launch(); g=b.new_page(viewport={'width':1280,'height':290})
    for n,s in (('B',B),('C',C),('D',D)):
        g.set_content(f'<style>{CSS}body{{margin:0}}svg{{display:block}}</style>{s}'); g.evaluate('document.fonts.ready'); g.wait_for_timeout(300); g.screenshot(path=f'{n}.png')
    # eBayと同じ出し方で（広いPC1488・スマホ371）
    g.set_viewport_size({'width':1488,'height':1200}); u=lambda n:'data:image/png;base64,'+base64.b64encode(open(n+'.png','rb').read()).decode()
    h=''.join(f'<div style="width:1488px;height:290px;background:url({u(n)}) center/cover"><div style="width:100%;height:100%;backdrop-filter:blur(10px);background:url({u(n)}) center/contain no-repeat"></div></div><div style="height:16px"></div><img src="{u(n)}" width=371 style="margin-bottom:16px;display:block">' for n in 'BCD')
    g.set_content(f'<body style="margin:0;background:#fff">{h}'); g.wait_for_timeout(500); g.screenshot(path='sim.png',full_page=True); b.close()
