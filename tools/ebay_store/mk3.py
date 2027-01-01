src=open('mk2.py').read().split("# B1 大きい")[0]; exec(src)
W0=1488
def svgw(b): return f'<svg xmlns="http://www.w3.org/2000/svg" width="{W0}" height="290" viewBox="0 0 {W0} 290"><defs>{GOLD}<radialGradient id="r" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#382d21"/><stop offset=".55" stop-color="#211b15"/><stop offset="1" stop-color="{bg}"/></radialGradient></defs><rect width="{W0}" height="290" fill="{bg}"/><ellipse cx="744" cy="145" rx="744" ry="125" fill="url(#r)"/>{b}</svg>'
tx=f'<g transform="translate(104 2)">{txt}</g>'
def row(ks,x0,x1,y,s,w=2.5):
    n=len(ks); bw=160*s; gap=(x1-x0-bw*n)/(n-1); return ''.join(bag(k,round(x0+i*(bw+gap),1),y,s,c,bg,w) for i,k in enumerate(ks))
V={}
V['N1']=svgw(row(['tote','boston','flap'],34,536,70,.98)+row(['hobo','backpack','clutch'],952,1454,70,.98)+tx)
V['N2']=svgw(row(['boston','flap'],60,520,52,1.28,2.8)+row(['hobo','tote'],968,1428,52,1.28,2.8)+tx)
random.seed(3)
exec(open('mk2.py').read().split("random.seed(3)")[1].split("V['B3']")[0])
# 桜は上下の端に触れない位置（上32px〜）
half=f'<g transform="translate(0 22) scale(1.08)">{br+fs}</g>'
V['N3']=svgw(half+f'<g transform="translate({W0} 0) scale(-1 1)">{half}</g>'+row(['boston','flap'],74,500,118,.92)+row(['hobo','tote'],988,1414,118,.92)+tx)
def sim(u,w,h): return f'<div style="width:{w}px;height:{h}px;background:url({u}) center/cover;overflow:hidden"><div style="width:100%;height:100%;backdrop-filter:blur(10px);background:url({u}) center/contain no-repeat"></div></div>'
if __name__=='__main__':
  with sync_playwright() as p:
    b=p.chromium.launch(); g=b.new_page(viewport={'width':W0,'height':290},device_scale_factor=2)
    for n,s in V.items():
        g.set_content(f'<style>{CSS}body{{margin:0}}svg{{display:block}}</style>{s}'); g.evaluate('document.fonts.ready'); g.wait_for_timeout(300); g.screenshot(path=n+'.png')
    g=b.new_page(viewport={'width':1528,'height':1000}); u=lambda n:'data:image/png;base64,'+base64.b64encode(open(n+'.png','rb').read()).decode()
    lab=lambda s:f'<div style="font:15px sans-serif;color:#666;margin:8px 0 4px">{s}</div>'
    h=''.join(f'<div style="font:600 26px sans-serif;margin:14px 0 0">{T}</div>'+lab('広いPC')+sim(u(n),1488,290)+'<div style="display:flex;gap:24px"><div>'+lab('ふつうのPC')+f'<div style="zoom:.6">{sim(u(n),1318,290)}</div></div><div>'+lab('スマホ')+sim(u(n),371,84)+'</div></div>' for n,T in (('N1','1　バッグ6つ'),('N2','2　大きいバッグ4つ'),('N3','3　バッグ4つ＋金の桜')))
    g.set_content(f'<body style="margin:20px;background:#fff">{h}'); g.wait_for_timeout(600); g.screenshot(path='トップバナー見本2.png',full_page=True); b.close()
