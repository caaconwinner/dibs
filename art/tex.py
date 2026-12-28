from playwright.sync_api import sync_playwright
import base64
F=base64.b64encode(open('/home/claude/terminal/node_modules/@fontsource-variable/overpass/files/overpass-latin-wght-normal.woff2','rb').read()).decode()
S=["M31 20C27 58 27 100 31 140","M15 27C70 10 116 40 113 80C110 124 64 146 18 136","M154 22C150 60 151 100 156 139","M203 20C198 60 199 100 203 141","M188 27C230 8 264 25 259 52C255 74 228 79 203 79","M203 79C250 70 278 90 273 114C268 141 224 148 187 137","M378 41C360 12 313 15 313 47C313 77 378 74 380 108C381 147 322 151 303 117"]
def lets(col,w=21):
    o=''
    for p in S: o+=f'<path d="{p}" stroke="{col}" stroke-width="{w}" opacity=".9"/><path d="{p}" stroke="{col}" stroke-width="{w-9}" opacity=".75" transform="translate(3 -4) rotate(.8 190 80)"/>'
    return f'<g fill="none" stroke-linecap="round" stroke-linejoin="round" filter="url(#r)">{o}</g>'
flt='<filter id="r" x="-10%" y="-10%" width="120%" height="120%"><feTurbulence type="fractalNoise" baseFrequency=".09" numOctaves="3" seed="4"/><feDisplacementMap in="SourceGraphic" scale="3.4"/></filter>'
css=f"@font-face{{font-family:O;src:url(data:font/woff2;base64,{F});font-weight:100 900}}*{{margin:0;box-sizing:border-box}}body{{font-family:O;background:transparent}}"
card=f'''<div style="width:1000px;height:560px;background:#B68A58;position:relative"><svg width="1000" height="560" style="position:absolute"><defs>{flt}<filter id="n"><feTurbulence type="fractalNoise" baseFrequency=".9 .02" numOctaves="3"/><feColorMatrix values="0 0 0 0 .25  0 0 0 0 .15  0 0 0 0 .05  0 0 0 .5 0"/></filter></defs><rect width="1000" height="560" filter="url(#n)" opacity=".55"/><g transform="translate(62 92) scale(2.24)">{lets('#14110F',23)}</g></svg></div>'''
sign='''<div style="width:600px;height:760px;background:#F4F5F2;border-radius:34px;padding:16px"><div style="border:9px solid #0B6B43;border-radius:24px;height:100%;color:#0B6B43;text-align:center;font-weight:800;line-height:.86;padding-top:44px"><div style="font-size:300px;letter-spacing:-.03em;height:250px">2</div><div style="font-size:112px">HOUR</div><div style="font-size:92px;margin-top:22px">BONDING</div><div style="font-size:74px;margin-top:40px;background:#0B6B43;color:#F4F5F2;padding:26px 0 8px">85 SOL</div></div></div>'''
red='''<div style="width:600px;height:400px;background:#F4F5F2;border-radius:30px;padding:14px"><div style="border:9px solid #B3141C;border-radius:20px;height:100%;color:#B3141C;text-align:center;font-weight:850;line-height:1;padding-top:52px;font-size:118px"><div>NO BOND</div><div style="margin-top:18px">NO PAY</div></div></div>'''
with sync_playwright() as p:
    b=p.chromium.launch()
    for n,h,w,H in (('card',card,1000,560),('sign',sign,600,760),('red',red,600,400)):
        g=b.new_page(viewport={'width':w,'height':H},device_scale_factor=2); g.set_content(f'<style>{css}</style>{h}'); g.evaluate('document.fonts.ready'); g.wait_for_timeout(300); g.screenshot(path=f'tex/{n}.png',omit_background=True)
