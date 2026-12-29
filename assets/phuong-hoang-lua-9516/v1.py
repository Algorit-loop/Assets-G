import math, random, sys
R = random.Random(7)
defs, out = [], []
gid = [0]
def f(v): return f"{v:.1f}"
def lin(x1,y1,x2,y2,stops):
    gid[0]+=1; i=f"g{gid[0]}"
    s="".join(f'<stop offset="{o}" stop-color="{c}" stop-opacity="{a}"/>' for o,c,a in stops)
    defs.append(f'<linearGradient id="{i}" gradientUnits="userSpaceOnUse" x1="{f(x1)}" y1="{f(y1)}" x2="{f(x2)}" y2="{f(y2)}">{s}</linearGradient>')
    return f"url(#{i})"
def rad(i,stops,extra=""):
    s="".join(f'<stop offset="{o}" stop-color="{c}" stop-opacity="{a}"/>' for o,c,a in stops)
    defs.append(f'<radialGradient id="{i}" {extra}>{s}</radialGradient>')
def bez(p,t):
    u=1-t
    return tuple(u*u*u*p[0][k]+3*u*u*t*p[1][k]+3*u*t*t*p[2][k]+t*t*t*p[3][k] for k in (0,1))
def path(d,fill,extra=""): out.append(f'<path d="{d}" fill="{fill}" {extra}/>')

def feather(x,y,ang,L,W,cols,curl=0.12,rim=None,op=1):
    a=math.radians(ang); c,s=math.cos(a),math.sin(a)
    def P(u,v):  # u dọc lông, v ngang
        v+=curl*L*u*u
        return f"{f(x+c*u*L - s*v)} {f(y+s*u*L + c*v)}"
    d=(f"M{P(0,-W*.35)} C{P(.25,-W*.62)} {P(.72,-W*.55)} {P(1,0)} "
       f"C{P(.86,W*.18)} {P(.84,W*.22)} {P(.8,W*.46)} C{P(.55,W*.62)} {P(.2,W*.55)} {P(0,W*.35)} Z")
    tx,ty=map(float,P(1,0).split())
    path(d, lin(x,y,tx,ty,[(0,cols[0],op),(.55,cols[1],op),(1,cols[2],op)]), 'stroke="#1c0207" stroke-width="1.6" stroke-opacity=".55"')
    out.append(f'<path d="M{P(.06,0)} Q{P(.5,-W*.08)} {P(.93,0)}" fill="none" stroke="{rim or cols[2]}" stroke-width="{f(max(.8,W*.045))}" stroke-opacity=".6" stroke-linecap="round"/>')

def wing(edge,a0,a1,lens,shade):
    def layer(n,scale,width,cols,t0=0,jit=4,curl=.08,off=0):
        for i in range(n,-1,-1):
            t=t0+(1-t0)*i/n
            x,y=bez(edge,t)
            ang=a0+(a1-a0)*t**1.25+R.uniform(-jit,jit)
            L=(lens[0]+(lens[1]-lens[0])*math.sin(t*math.pi*.62))*scale*R.uniform(.9,1.08)
            feather(x,y+off,ang,L,width*R.uniform(.9,1.1)*(1-.3*t*t),cols,curl if a1>a0 else -curl)
    P=shade
    layer(19,1.0,54,P[0],jit=3,curl=.09)
    layer(19,.74,50,P[1],jit=4)
    layer(18,.50,42,P[2],jit=5)
    layer(22,.30,30,P[3],jit=7)
    layer(24,.16,22,P[4],jit=9,off=4)
    d="M%s %s C%s %s %s %s %s %s"%tuple(f(v) for p in edge for v in p)
    ribbon(edge,24,2,"url(#bone)")
    out.append(f'<path d="{d}" fill="none" stroke="#ffd98a" stroke-width="3" stroke-opacity=".8" transform="translate(0,-8)" filter="url(#soft)"/>')
    for i in range(34):
        t=i/36
        x,y=bez(edge,t)
        feather(x,y-2,a0+(a1-a0)*t**1.2+R.uniform(-12,12),R.uniform(28,50),15,P[4])

def ribbon(p,w0,w1,fill,wave=0,freq=2,phase=0,extra="",belly=0):
    A,B=[],[]; N=60
    pts=[]
    for i in range(N+1):
        t=i/N
        x,y=bez(p,t); x2,y2=bez(p,min(1,t+.01)); x1,y1=bez(p,max(0,t-.01))
        dx,dy=x2-x1,y2-y1; l=math.hypot(dx,dy) or 1; nx,ny=-dy/l,dx/l
        o=wave*t*math.sin(t*freq*2*math.pi+phase)
        w=(w0+(w1-w0)*t+belly*math.sin(math.pi*t))/2
        cx,cy=x+nx*o,y+ny*o
        A.append(f"{f(cx+nx*w)} {f(cy+ny*w)}"); B.append(f"{f(cx-nx*w)} {f(cy-ny*w)}")
    path("M"+" L".join(A+B[::-1])+"Z",fill,extra)

defs.append('<filter id="brush" filterUnits="userSpaceOnUse" x="0" y="0" width="1024" height="1024"><feTurbulence type="fractalNoise" baseFrequency=".045" numOctaves="3" seed="9"/><feDisplacementMap in="SourceGraphic" scale="9" xChannelSelector="R" yChannelSelector="G"/></filter>')
# ---------- nền ----------
rad("sky",[(0,"#5a1a16",1),(.35,"#2a0d18",1),(.75,"#0e0913",1),(1,"#040308",1)],'gradientUnits="userSpaceOnUse" cx="600" cy="420" r="720"')
rad("halo",[(0,"#ffb347",.7),(.35,"#e2491c",.32),(1,"#8a0f14",0)])
rad("ember",[(0,"#fff6c8",1),(.3,"#ffab2e",.9),(1,"#ff3d00",0)])
rad("vig",[(.55,"#000",0),(1,"#000",.75)],'cx=".5" cy=".48" r=".72"')
defs.append('<linearGradient id="bone" gradientUnits="userSpaceOnUse" x1="580" y1="480" x2="250" y2="120"><stop offset="0" stop-color="#f8871f"/><stop offset=".5" stop-color="#a8201a"/><stop offset="1" stop-color="#4a0711"/></linearGradient>')
defs.append('<filter id="soft" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="3"/></filter>')
defs.append('<filter id="glow" filterUnits="userSpaceOnUse" x="0" y="0" width="1024" height="1024"><feGaussianBlur stdDeviation="22"/></filter>')
defs.append('<filter id="flame" filterUnits="userSpaceOnUse" x="0" y="0" width="1024" height="1024"><feTurbulence type="fractalNoise" baseFrequency=".014 .022" numOctaves="3" seed="4"/><feDisplacementMap in="SourceGraphic" scale="38" xChannelSelector="R" yChannelSelector="G"/></filter>')
for n,col,seed,freq in (("smoke","0 0 0 0 .02  0 0 0 0 .01  0 0 0 0 .04",11,".004 .007"),("fire","0 0 0 0 .55  0 0 0 0 .14  0 0 0 0 .08",23,".005 .009")):
    defs.append(f'<filter id="{n}" filterUnits="userSpaceOnUse" x="0" y="0" width="1024" height="1024"><feTurbulence type="fractalNoise" baseFrequency="{freq}" numOctaves="5" seed="{seed}"/><feColorMatrix values="{col}  2.6 0 0 0 -1.05"/></filter>')
out.append('<rect width="1024" height="1024" fill="url(#sky)"/>')
out.append('<rect width="1024" height="1024" filter="url(#fire)" opacity=".55"/><rect width="1024" height="1024" filter="url(#smoke)" opacity=".85"/>')
out.append('<ellipse cx="590" cy="440" rx="470" ry="390" fill="url(#halo)"/>')
# vách đá xa
for base,col,amp,y0 in ((1,"#1b0b14",70,900),(2,"#0a050b",90,955)):
    pts=[(0,1024),(0,y0-40)]
    x=0
    while x<1024:
        x+=R.uniform(22,60); edge_=abs(x-520)/520
        pts.append((min(x,1024), y0 - R.uniform(0,amp)*(.3+edge_*1.8)))
    pts.append((1024,1024))
    path("M"+" L".join(f"{f(a)} {f(b)}" for a,b in pts)+"Z",col)

# ---------- đuôi lửa ----------
tails=[((520,575),(400,720),(230,640),(60,800)),((530,590),(470,760),(300,760),(230,965)),
       ((540,595),(560,760),(430,860),(470,990)),((505,565),(360,650),(230,560),(45,610)),
       ((525,585),(420,800),(180,760),(95,930))]
out.append('<g filter="url(#glow)" opacity=".85">')
for i,p in enumerate(tails): ribbon(p,80,30,"#e8430f",30,1.3,i)
out.append('</g><g filter="url(#flame)">')
for i,p in enumerate(tails):
    (x0,y0),(x3,y3)=p[0],p[3]
    ribbon(p,70,2,lin(x0,y0,x3,y3,[(0,"#c8261a",1),(.6,"#8d0f1e",.95),(1,"#ff6a14",.5)]),38,1.2,i,belly=40)
    ribbon(p,42,1,lin(x0,y0,x3,y3,[(0,"#ff9d1f",1),(.6,"#ef4a12",.95),(1,"#ffb02e",.4)]),38,1.2,i+.25,belly=18)
    ribbon(p,16,.5,lin(x0,y0,x3,y3,[(0,"#fff2b0",1),(.7,"#ffc23a",.8),(1,"#ffd86a",0)]),38,1.2,i+.45)
out.append('</g>')
for i in range(5):
    x,y=bez(tails[i],.72); x3,y3=tails[i][3]
    for sg in (-1,1):
        q=((x,y),((x+x3)/2,(y+y3)/2),(x3+sg*55,y3+sg*10),(x3+sg*30-25,y3+sg*55))
        out.append('<g filter="url(#flame)">'); ribbon(q,24,.3,lin(x,y,q[3][0],q[3][1],[(0,"#ff8a1a",.9),(.6,"#d8290f",.8),(1,"#ffb02e",0)]),16,1,i+sg,belly=14); out.append('</g>')
for i in range(22):
    t=tails[i%5]; x,y=bez(t,R.uniform(.02,.35)); x2,y2=bez(t,.55)
    feather(x+R.uniform(-22,22),y+R.uniform(-22,22),math.degrees(math.atan2(y2-y,x2-x))+R.uniform(-12,12),R.uniform(80,150),24,("#c8261a","#e8430f","#ffb02e"),R.uniform(-.14,.14))

# ---------- cánh ----------
far=(("#1a020a","#3a040f","#80140f"),("#22030b","#560814","#9c2410"),("#330510","#720e14","#b83a10"),("#44070f","#8c1a12","#cc540f"),("#560a10","#a22c10","#dc6c14"))
near=(("#8c1a10","#5c0612","#d63a0c"),("#c0300f","#860c18","#ea5a0e"),("#e85c10","#a81816","#f88a18"),("#ffa91e","#d0380f","#ffb72e"),("#ffd04a","#ee6410","#ffd870"))
FE=((615,460),(640,300),(735,215),(815,175))
NE=((555,470),(490,270),(385,265),(285,150))
out.append('<g filter="url(#glow)" opacity=".55">')
path("M555 470C490 270 385 265 285 150C130 130 40 90 40 90C80 290 260 520 540 600Z","#e2491c")
path("M615 460C640 300 735 215 815 175C930 120 985 80 985 80C970 280 830 450 640 540Z","#a81f14")
out.append('</g>')
out.append('<g filter="url(#brush)">')
wing(FE,78,-32,(150,235),far)
wing(NE,102,206,(175,305),near)

# ---------- thân, cổ ----------
body=((470,610),(540,590),(660,560),(668,470))
neck=((655,500),(690,420),(650,350),(745,335))
out.append('<g filter="url(#glow)" opacity=".8">'); ribbon(body,60,90,"#ff8a1f",belly=90); ribbon(neck,95,60,"#ff8a1f"); out.append('</g>')
ribbon(body,50,108,lin(470,610,660,450,[(0,"#8d0f1e",1),(.5,"#d8341a",1),(1,"#ff9d1f",1)]),belly=82)
ribbon(neck,112,62,lin(650,510,750,320,[(0,"#ff8a1c",1),(.6,"#e8481a",1),(1,"#a81a1a",1)]))
def plumes(p,n,spread,L,W,cols,direction=None):
    for i in range(n):
        t=i/max(1,n-1)
        x,y=bez(p,t); x2,y2=bez(p,max(0,t-.04)) if t>.04 else bez(p,0); x3,y3=bez(p,min(1,t+.04))
        a=math.degrees(math.atan2(y2-y3,x2-x3))
        for off in (-1,-.4,.2,.8):
            nx,ny=-math.sin(math.radians(a)),math.cos(math.radians(a))
            feather(x+nx*spread*off+R.uniform(-5,5),y+ny*spread*off+R.uniform(-5,5),a+R.uniform(-14,14),L*R.uniform(.8,1.2),W,cols,R.uniform(-.1,.1))
plumes(body[::-1],10,40,54,22,("#ffb52a","#e8481a","#8d0f1e"))
plumes(neck[::-1],11,30,44,17,("#ffc23a","#f0601a","#a81a1a"))
rad("shade",[(0,"#12010a",.85),(1,"#12010a",0)])
out.append('<ellipse cx="545" cy="615" rx="100" ry="38" fill="url(#shade)" transform="rotate(-22 545 615)"/>')
for i in range(46):
    feather(R.uniform(545,645),R.uniform(455,525),R.uniform(140,185),R.uniform(40,72),18,R.choice([("#ffa91e","#d0380f","#8c1a12"),("#ffc23a","#e8550f","#a81816"),("#e85c10","#a81816","#5c0612")]),R.uniform(-.1,.1))
# ức sáng
rad("chest",[(0,"#fff3b8",.95),(.45,"#ffb52a",.6),(1,"#ff6a14",0)])
out.append('<ellipse cx="648" cy="505" rx="38" ry="82" fill="url(#chest)" transform="rotate(32 648 505)"/>')
for i in range(16):
    feather(668-i*5+R.uniform(-9,9),452+i*8+R.uniform(-6,6),125+R.uniform(-10,10),46,16,("#ffe27a","#ffa624","#d03a16"),.08)

# móng vuốt co
for ox,oy in ((575,610),(618,590)):
    path(f"M{ox} {oy}q14 30 -6 52l-22 10q14 2 26 -2q-6 14 -20 22q22 -2 34 -20q4 14 -2 30q18 -16 14 -40q-2 -30 -4 -50Z",lin(ox,oy,ox,oy+85,[(0,"#c8581a",1),(1,"#2a0a08",1)]),'stroke="#1c0207" stroke-width="2"')

# ---------- mào ----------
crest=[((752,305),(700,250),(640,270),(560,215)),((742,312),(690,285),(630,330),(545,300)),((764,302),(740,230),(690,215),(655,150)),((738,325),(690,325),(650,370),(590,365))]
out.append('<g filter="url(#glow)" opacity=".7">')
for i,p in enumerate(crest): ribbon(p,30,8,"#ff7a18",14,1,i)
out.append('</g>')
for i,p in enumerate(crest):
    (x0,y0),(x3,y3)=p[0],p[3]
    ribbon(p,30,.5,lin(x0,y0,x3,y3,[(0,"#ffc23a",1),(.55,"#ef4a12",1),(1,"#9d1220",.8)]),15,1,i,belly=8)
    ribbon(p,9,.3,lin(x0,y0,x3,y3,[(0,"#fff2b0",1),(1,"#ffb02e",0)]),15,1,i+.2)

# ---------- đầu, mỏ, mắt ----------
path("M722 335C718 296 750 278 786 285C812 291 828 308 832 326C822 348 800 366 772 370C748 372 726 360 722 335Z",lin(740,285,800,375,[(0,"#ff8a1c",1),(.55,"#d8341a",1),(1,"#7a0c18",1)]),'stroke="#1c0207" stroke-width="1.5"')
# mỏ dưới (há) rồi mỏ trên
path("M806 342C834 346 858 356 880 374C850 378 818 372 794 360Z",lin(800,345,880,375,[(0,"#b86a18",1),(1,"#2b0c08",1)]),'stroke="#1c0207" stroke-width="2"')
path("M806 301C846 298 888 318 901 352C903 366 897 377 889 383C888 364 876 352 858 348C838 345 818 343 804 340C812 328 812 312 806 301Z",lin(805,300,900,375,[(0,"#ffe38a",1),(.45,"#e8961f",1),(1,"#35100a",1)]),'stroke="#1c0207" stroke-width="2"')
out.append('<path d="M814 306C846 305 874 319 889 343" fill="none" stroke="#fff6cc" stroke-width="3" stroke-linecap="round" opacity=".85"/><ellipse cx="825" cy="316" rx="6" ry="3" fill="#4a1a08" transform="rotate(24 825 316)"/>')
path("M756 309Q780 296 810 312Q786 310 772 316Z","#4a0711")
path("M756 314Q780 300 816 327Q800 340 778 334Z","#22030a",'opacity=".9"')
out.append('<circle cx="790" cy="322" r="30" fill="url(#ember)" opacity=".8"/><path d="M773 317Q791 315 807 327Q788 334 773 317Z" fill="#fff6a8"/><ellipse cx="792" cy="323" rx="2.2" ry="6" fill="#2a0408"/><circle cx="788" cy="320" r="1.6" fill="#fff"/>')
path("M748 298Q782 298 818 330Q786 312 752 312Z","#2a040c")
out.append('<path d="M772 327Q750 338 718 330" fill="none" stroke="#2a0408" stroke-width="4" stroke-linecap="round" opacity=".8"/>')
for i in range(12):
    feather(768-i*4+R.uniform(-4,4),332+R.uniform(-22,26),168+R.uniform(-16,16),R.uniform(34,58),13,("#d8341a","#ff8a1c","#ffd456"),-.08)
out.append('<path d="M735 296C760 278 800 282 826 312" fill="none" stroke="#ffe9a0" stroke-width="3" opacity=".8" filter="url(#soft)"/>')

out.append('</g>')
# ---------- tàn lửa, khói ----------
for i in range(260):
    if i<190:
        x,y=bez(tails[i%5],R.random()**.7); x+=R.gauss(0,55); y+=R.gauss(0,55)
    else:
        x,y=R.uniform(20,1004),R.uniform(20,940)
    r=R.uniform(1,3.2) if R.random()<.92 else R.uniform(5,9)
    out.append(f'<ellipse cx="{f(x)}" cy="{f(y)}" rx="{f(r*2)}" ry="{f(r)}" fill="url(#ember)" opacity="{R.uniform(.45,1):.2f}" transform="rotate({R.randint(-60,-15)} {f(x)} {f(y)})"/>')
out.append('<rect width="1024" height="1024" fill="url(#vig)"/>')

svg=('<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">'
     f'<title>Phượng hoàng lửa đang bay</title><defs>{"".join(defs)}</defs>'+"\n".join(out)+'</svg>\n')
open(sys.argv[1],'w',encoding='utf-8').write(svg)
