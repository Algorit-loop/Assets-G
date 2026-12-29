import sys
K='#1f1826'; o=[]
def P(d,fill,sw=3,extra=''):
    o.append(f'<path d="{d}" fill="{fill}"'+(f' stroke="{K}" stroke-width="{sw}"' if sw else '')+f' {extra}/>')
def crystal(x,y,w,h,lean=0):
    t=(x+lean,y-h); l=(x-w+lean*.7,y-h*.68); r=(x+w+lean*.7,y-h*.68); m=(x-w*.15+lean*.65,y-h*.58)
    bl=(x-w*.75,y); br=(x+w*.75,y); bm=(x-w*.1,y+3)
    j=lambda *p:'M'+'L'.join(f'{a:.1f} {b:.1f}' for a,b in p)+'Z'
    P(j(t,r,br,bm,bl,l),'#a14be8')
    P(j(l,m,bm,bl),'#c98bff',0); P(j(m,r,br,bm),'#6a22b8',0)
    P(j(t,l,m),'#f3e0ff',0); P(j(t,m,r),'#b465f5',0)
    P(j(t,r,br,bm,bl,l),'none')
def archer(x,y,rot,flip,tunic,shade):
    o.append(f'<g transform="translate({x} {y}) scale({-1 if flip else 1} 1)">')
    P('M-9 -8L-19 -15L-23 -9L-10 8Z','#8a4a1c',2.5)                       # ống tên
    P('M-19 -15L-25 -21M-21 -12L-28 -16','none',0,f'stroke="{K}" stroke-width="2.5"')
    P('M-9 -9Q0 -13 9 -9L11 12L14 36H-14L-11 12Z',tunic)                  # áo
    P('M-9 -9L-2 -11L-4 36H-12.5L-9.5 12Z',shade,0)
    P('M-10.5 9H10.5L11 15H-11Z','#6b3413',2)
    P('M-3 8H4V16H-3Z','#ffe04a',1.5)
    P('M-10 -13Q-17 -36 3 -36Q13 -34 12 -19Q8 -9 -10 -13Z',tunic)         # mũ trùm
    P('M-10 -13Q-16 -34 0 -35Q-9 -26 -4 -12Z',shade,0)
    P('M0 -26Q7 -30 11 -25L12 -19Q9 -11 1 -13Q-3 -19 0 -26Z','#ffd2a0',2)
    P('M7 -23V-18','none',0,f'stroke="{K}" stroke-width="2.6"')
    o.append(f'<g transform="rotate({rot} 0 -4)">')
    P('M15 -26L-6 -4L15 18','none',0,'stroke="#fff6dc" stroke-width="1.5"')
    P('M-8 -4H33','none',0,f'stroke="{K}" stroke-width="3"')
    P('M31 -9L41 -4L31 1Z','#ffe562',2)
    b='M14 -27Q20 -23 23 -15Q29 -4 23 7Q20 15 14 19'
    P(b,'none',0,f'stroke="{K}" stroke-width="7"'); P(b,'none',0,'stroke="#c4691f" stroke-width="3"')
    P('M2 -8L22 -7V-1L2 1Z',tunic,2.5)
    o.append(f'<circle cx="24" cy="-4" r="4" fill="#ffd2a0" stroke="{K}" stroke-width="2"/>')
    P('M-3 -9L-17 -7L-16 0L-5 -1L-3 -5Z',shade,2.5)
    o.append(f'<circle cx="-6" cy="-4" r="3.6" fill="#ffd2a0" stroke="{K}" stroke-width="2"/></g></g>')

# bóng + nền đá
o.append('<ellipse cx="128" cy="229" rx="108" ry="20" fill="#2e1808" opacity=".28"/>')
P('M34 222L48 204L82 196H174L208 204L222 222L204 238L160 245H96L52 238Z','#5d6170')
P('M34 222L48 204L82 196H174L208 204L222 222L200 226L160 231H96L56 226Z','#8b90a0',0)
P('M34 222L48 204L82 196H174L208 204L222 222L204 238L160 245H96L52 238Z','none')
crystal(62,210,9,44,-9); crystal(194,210,9,44,9)

# thân tháp
body='M88 124H168L178 218Q128 236 78 218Z'
o.append(f'<clipPath id="b"><path d="{body}"/></clipPath>')
P(body,'#a3a8b6'); o.append('<g clip-path="url(#b)">')
P('M70 120H104L98 236H70Z','#cdd1dc',0); P('M148 120H190V240H156Z','#767b8c',0)
P('M80 122H176V141Q128 155 80 141Z','#4f5363',0)                          # bóng lan can
for i,y in enumerate((158,176,194,212)):                                   # mạch gạch
    P(f'M70 {y-6}Q128 {y+10} 186 {y-6}','none',0,'stroke="#4f5363" stroke-width="2"')
for x,y in ((97,143),(158,143),(88,161),(166,160),(99,179),(158,180),(90,197),(170,195)):
    P(f'M{x} {y}v13','none',0,'stroke="#4f5363" stroke-width="2"')
o.append('</g>'); P(body,'none',3.5)
# trụ tường hai bên
for s in (0,1):
    o.append('<g transform="translate(256 0) scale(-1 1)">' if s else '<g>')
    P('M88 158L74 172L66 220L84 226L92 200Z','#767b8c' if s else '#cdd1dc')
    P('M88 158L80 172L77 224L84 226L92 200Z','#5d6170' if s else '#a3a8b6',0)
    P('M88 158L74 172L66 220L84 226L92 200Z','none'); o.append('</g>')
# cửa + cờ hiệu
P('M112 229V203Q112 187 128 187Q144 187 144 203V229Q128 232 112 229Z','#5d6170')
P('M117 229V204Q117 192 128 192Q139 192 139 204V229Q128 231 117 229Z','#4a2410',2)
P('M128 193V230M118 211H138','none',0,'stroke="#8a4a1c" stroke-width="2.5"')
P('M116 134H140V172L128 181L116 172Z','#6a2bb0'); P('M131 135.5H138.5V171L131 177Z','#4a1a85',0)
P('M128 138L138 152L128 171L118 152Z','#ffc21f',0)
P('M128 138L118 152H128Z','#fff6b0',0); P('M128 138L138 152H128Z','#ffe04a',0); P('M138 152L128 171V152Z','#e8920c',0)
P('M128 138L138 152L128 171L118 152Z','none',2.5)

# sàn + tường sau
P('M66 92V76H78V82H90V72H104V79H116V70H140V79H152V72H166V82H178V76H190V92Z','#6b7080')
P('M66 92A62 15 0 0 1 190 92A62 15 0 0 1 66 92Z','#484c5a')
P('M103 83V104H151V83Z','#767b8c')
P('M103 83Q104 76 127 76Q150 76 151 83Q150 90 127 90Q104 90 103 83Z','#cdd1dc')
archer(126,46,-12,False,'#ffcf33','#d98a14')
archer(86,78,0,True,'#ffcf33','#d98a14')
archer(170,78,0,False,'#ffcf33','#d98a14')
# tường trước
w='M62 90L74 93V103L86 106V96L102 99V108H114V100H142V108H154V99L170 96V106L182 103V93L194 90V122Q178 136 128 138Q78 136 62 122Z'
o.append(f'<clipPath id="w"><path d="{w}"/></clipPath>')
P(w,'#aeb3c0'); o.append('<g clip-path="url(#w)">')
P('M60 88H92V140H60Z','#d3d7e0',0); P('M158 88H196V140H164Z','#7f8495',0)
P('M60 111Q128 129 196 111','none',0,'stroke="#4f5363" stroke-width="2"')
for x,y in ((80,117),(104,121),(128,122),(152,121),(176,117)): P(f'M{x} {y}v18','none',0,'stroke="#4f5363" stroke-width="2"')
P('M60 119Q78 133 128 135Q178 133 196 119V142H60Z','#5d6170',0,'opacity=".55"')
P('M62 91L74 94M86 97.5L102 100.5M114 102H142M154 100.5L170 97.5M182 94L194 91','none',0,'stroke="#f4f6fa" stroke-width="3"')
o.append('</g>'); P(w,'none',3.5)

# pha lê trước
for a in ((40,226,10,40,-7),(216,226,10,40,7),(59,236,11,33,-3),(197,236,11,33,3),(82,241,8,22,-3),(174,241,8,22,3),(98,243,6,14,0),(158,243,6,14,0)): crystal(*a)
for x,y,r in ((25,176,6),(231,176,6),(47,150,4),(209,150,4)):
    P(f'M{x} {y-r}Q{x} {y} {x+r} {y}Q{x} {y} {x} {y+r}Q{x} {y} {x-r} {y}Q{x} {y} {x} {y-r}Z','#f3e0ff',0,'stroke="#b465f5" stroke-width="1"')
open(sys.argv[1],'w').write('<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256" stroke-linejoin="round" stroke-linecap="round">\n<title>Tháp bắn cung</title>\n'+'\n'.join(o)+'\n</svg>\n')
