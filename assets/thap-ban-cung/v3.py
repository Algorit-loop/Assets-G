import math
import sys

K = '#1f1826'
out = []


def add(s):
    out.append(s)


def path(d, fill, sw=2.8, extra=''):
    stroke = f' stroke="{K}" stroke-width="{sw}"' if sw else ''
    add(f'<path d="{d}" fill="{fill}"{stroke} {extra}/>'.replace(' />', '/>'))


def poly(pts, fill, sw=2.5, extra=''):
    d = 'M' + 'L'.join(f'{x:.1f} {y:.1f}' for x, y in pts) + 'Z'
    path(d, fill, sw, extra)


def ellipse_pts(cx, cy, rx, ry, a0, a1, n=12):
    """Return points along ellipse arc from a0 to a1 degrees (0=right, 90=bottom)."""
    pts = []
    for i in range(n + 1):
        a = math.radians(a0 + (a1 - a0) * i / n)
        pts.append((cx + rx * math.cos(a), cy + ry * math.sin(a)))
    return pts


def crystal(x, y, w, h, lean=0.0):
    """Cel-shaded purple crystal anchored at (x, y)."""
    t = (x + lean, y - h)
    l = (x - w + lean * 0.7, y - h * 0.66)
    r = (x + w + lean * 0.7, y - h * 0.66)
    m = (x - w * 0.16 + lean * 0.62, y - h * 0.56)
    bl = (x - w * 0.78, y)
    br = (x + w * 0.78, y)
    bm = (x - w * 0.1, y + 3.2)
    poly([t, r, br, bm, bl, l], '#a14be8', 0)
    poly([l, m, bm, bl], '#c98bff', 0)
    poly([m, r, br, bm], '#6a22b8', 0)
    poly([t, l, m], '#f3e0ff', 0)
    poly([t, m, r], '#b465f5', 0)
    poly([t, r, br, bm, bl, l], 'none', 2.4)


def sparkle(x, y, r):
    d = (
        f'M{x} {y-r}Q{x} {y} {x+r} {y}'
        f'Q{x} {y} {x} {y+r}'
        f'Q{x} {y} {x-r} {y}'
        f'Q{x} {y} {x} {y-r}Z'
    )
    path(d, '#f3e0ff', 0, 'stroke="#b465f5" stroke-width="1"')


def merlon_3d(cx, cy, rx_out, ry_out, rx_in, ry_in, a0, a1, h_top, is_back=False):
    """Draw a thick 3D stone merlon along an elliptical ring viewed at ~60 deg."""
    # Top face polygon (raised by -h_top)
    outer_t = ellipse_pts(cx, cy - h_top, rx_out, ry_out, a0, a1, 5)
    inner_t = ellipse_pts(cx, cy - h_top, rx_in, ry_in, a1, a0, 5)
    outer_b = ellipse_pts(cx, cy, rx_out, ry_out, a0, a1, 5)
    inner_b = ellipse_pts(cx, cy, rx_in, ry_in, a1, a0, 5)

    am = (a0 + a1) * 0.5
    # Shade based on light from top-left
    if is_back:
        top_col = '#dfe3ec' if am < 275 else '#c4c9d6'
        inner_col = '#63687a' if am < 270 else '#4e5363'
        # Visible inner face (facing viewer)
        poly(inner_t + inner_b[::-1], inner_col, 2.2)
        # Side caps facing center
        if am < 255:
            poly([outer_t[-1], inner_t[0], inner_b[0], outer_b[-1]], '#7c8294', 2.0)
        elif am > 285:
            poly([outer_t[0], inner_t[-1], inner_b[-1], outer_b[0]], '#b4b9c7', 2.0)
        poly(outer_t + inner_t, top_col, 2.2)
        # Rim highlight along front inner top edge
        pts_hi = ellipse_pts(cx, cy - h_top + 1.2, (rx_in + rx_out) * 0.5, (ry_in + ry_out) * 0.5, a0 + 2, a1 - 2, 4)
        d_hi = 'M' + 'L'.join(f'{x:.1f} {y:.1f}' for x, y in pts_hi)
        path(d_hi, 'none', 0, 'stroke="#f7f8fc" stroke-width="1.8" opacity="0.7"')
    else:
        top_col = '#e7eaf2' if am > 100 else '#cfd4e0'
        front_col = '#b9beca' if am > 110 else ('#9ea4b4' if am > 70 else '#7a8092')
        # Outer front vertical face
        poly(outer_t + outer_b[::-1], front_col, 2.3)
        # Side bevel face visible from center camera
        if am > 105:
            poly([outer_t[0], inner_t[-1], inner_b[-1], outer_b[0]], '#7a8092', 2.0)
        elif am < 75:
            poly([outer_t[-1], inner_t[0], inner_b[0], outer_b[-1]], '#d3d7e2', 2.0)
        # Top cap
        poly(outer_t + inner_t, top_col, 2.3)
        # Crisp top edge highlight
        pts_hi = ellipse_pts(cx, cy - h_top + 1.0, rx_out - 2.0, ry_out - 1.5, a0 + 2, a1 - 2, 4)
        d_hi = 'M' + 'L'.join(f'{x:.1f} {y:.1f}' for x, y in pts_hi)
        path(d_hi, 'none', 0, 'stroke="#f8f9fc" stroke-width="2.0" opacity="0.85"')


def archer(x, y, rot, flip, scale=0.80, tunic='#ffcf33', shade='#d98a14'):
    """High-angle (~60 deg) cel-shaded yellow archer with contact shadow."""
    # Contact shadow on the stone deck
    add(f'<ellipse cx="{x:.1f}" cy="{y + 22*scale:.1f}" rx="{13*scale:.1f}" ry="{7*scale:.1f}" fill="#1f1826" opacity="0.30"/>')
    sx = -scale if flip else scale
    add(f'<g transform="translate({x:.1f} {y:.1f}) scale({sx:.3f} {scale:.3f})">')
    # Quiver behind back
    path('M-8 -8L-19 -14L-22 -7L-10 8Z', '#8a4a1c', 2.4)
    path('M-19 -14L-25 -20M-21 -11L-27 -15', 'none', 0, f'stroke="{K}" stroke-width="2.4"')
    # Short foreshortened boots
    path('M-10 20L-11 27Q-6 29 -2 26L-2 20Z', '#5c3418', 2.2)
    path('M2 20L2 26Q7 29 11 26L10 20Z', '#42230f', 2.2)
    # Yellow cloak/tunic (slightly wider shoulders for 60° top-down readability)
    path('M-12 -8Q0 -13 12 -8L13 11L15 24H-15L-13 11Z', tunic, 2.8)
    path('M-12 -8L-3 -10L-5 24H-14L-11.5 11Z', shade, 0)
    # Belt + gold buckle
    path('M-12 7H12L12.5 13H-12.5Z', '#6b3413', 2.0)
    path('M-3.5 6.5H3.5V13.5H-3.5Z', '#ffe04a', 1.6)
    # Hood (larger proportion from high 60° camera)
    path('M-12 -10Q-18 -34 2 -36Q15 -34 14 -16Q9 -7 -12 -10Z', tunic, 2.8)
    path('M-12 -10Q-17 -32 0 -35Q-10 -24 -5 -9Z', shade, 0)
    # Highlight on top of hood
    path('M-4 -31Q4 -34 10 -28', 'none', 0, 'stroke="#fff09a" stroke-width="2.8" opacity="0.85"')
    # Face peeking out
    path('M0 -21Q8 -25 12 -20L12.5 -14Q9 -8 1 -10Q-3 -16 0 -21Z', '#ffd2a0', 2.0)
    path('M7 -18V-14', 'none', 0, f'stroke="{K}" stroke-width="2.5"')
    # Bow & arms rotated toward aim angle
    add(f'<g transform="rotate({rot} 0 -2)">')
    path('M14 -24L-6 -2L14 19', 'none', 0, 'stroke="#fff6dc" stroke-width="1.6"')
    path('M-8 -2H31', 'none', 0, f'stroke="{K}" stroke-width="2.8"')
    path('M29 -7L39 -2L29 3Z', '#ffe562', 2.0)
    b = 'M13 -25Q20 -20 22 -12Q28 -2 22 8Q20 16 13 20'
    path(b, 'none', 0, f'stroke="{K}" stroke-width="6.5"')
    path(b, 'none', 0, 'stroke="#c4691f" stroke-width="3.0"')
    path('M2 -6L21 -5V1L2 3Z', tunic, 2.3)
    add(f'<circle cx="23" cy="-2" r="3.8" fill="#ffd2a0" stroke="{K}" stroke-width="2"/>')
    path('M-3 -7L-15 -5L-14 2L-5 1L-3 -3Z', shade, 2.3)
    add(f'<circle cx="-5" cy="-2" r="3.4" fill="#ffd2a0" stroke="{K}" stroke-width="2"/>')
    add('</g></g>')


# ==================== SCENE PARAMETERS (~60° TILT) ====================
CX = 128
# Base plinth centered lower with steep ellipse (ry/rx ≈ 0.58)
BASE_CY = 166
BASE_RX, BASE_RY = 94, 54
BASE_H = 15

# Tower shaft top & bottom ellipses (shortened vertical height for 60° tilt)
TOP_CY = 96
BOT_CY = 162
BOT_RX, BOT_RY = 68, 41
TOP_RX, TOP_RY = 62, 37
IN_RX, IN_RY = 51, 30
MERLON_H = 14

# ==================== 1. GROUND SHADOW ====================
add(f'<ellipse cx="{CX + 3}" cy="{BASE_CY + BASE_H + 5}" rx="108" ry="56" fill="#2e1808" opacity="0.28"/>')

# ==================== 2. STONE BASE (OCTAGONAL-ROUND PLINTH) ====================
# Side wall of plinth
base_top = ellipse_pts(CX, BASE_CY, BASE_RX, BASE_RY, 0, 180, 18)
base_bot = ellipse_pts(CX, BASE_CY + BASE_H, BASE_RX, BASE_RY, 180, 0, 18)
poly(base_top + base_bot, '#5c6070', 3.2)

# Top surface of plinth
add(f'<ellipse cx="{CX}" cy="{BASE_CY}" rx="{BASE_RX}" ry="{BASE_RY}" fill="#8b90a0" stroke="{K}" stroke-width="3.2"/>')
# Subtle sunlit left-top arc on plinth
add(f'<path d="M{CX - BASE_RX + 6:.1f} {BASE_CY:.1f} A{BASE_RX - 6} {BASE_RY - 4} 0 0 1 {CX + 20:.1f} {BASE_CY - BASE_RY + 5:.1f}" fill="none" stroke="#aeb4c4" stroke-width="4" opacity="0.7"/>')
# Plinth stone joints
for ang in (28, 68, 112, 152):
    r = math.radians(ang)
    x1 = CX + BASE_RX * math.cos(r)
    y1 = BASE_CY + BASE_RY * math.sin(r)
    path(f'M{x1:.1f} {y1:.1f}V{y1 + BASE_H:.1f}', 'none', 0, 'stroke="#3e4250" stroke-width="2"')

# ==================== 3. BACK PURPLE CRYSTALS ====================
crystal(56, 134, 9, 36, -9)
crystal(82, 118, 7, 28, -5)
crystal(174, 118, 7, 28, 5)
crystal(200, 134, 9, 36, 9)

# ==================== 4. TOWER CYLINDRICAL BODY (FORESHORTENED) ====================
shaft_top = ellipse_pts(CX, TOP_CY, TOP_RX, TOP_RY, 180, 0, 18)
shaft_bot = ellipse_pts(CX, BOT_CY, BOT_RX, BOT_RY, 0, 180, 20)
shaft_d = 'M' + 'L'.join(f'{x:.1f} {y:.1f}' for x, y in (shaft_top + shaft_bot)) + 'Z'

add(f'<clipPath id="shaftClip"><path d="{shaft_d}"/></clipPath>')
path(shaft_d, '#a3a8b6', 0)
add('<g clip-path="url(#shaftClip)">')
# Two-tone cel shading (light left, shadow right)
poly([(50, 90), (104, 90), (96, 220), (50, 220)], '#cdd1dc', 0)
poly([(154, 90), (210, 90), (210, 220), (160, 220)], '#73788a', 0)
# Cast shadow right under the overhanging parapet rim
add(f'<ellipse cx="{CX}" cy="{TOP_CY + 14}" rx="{TOP_RX + 4}" ry="{TOP_RY + 2}" fill="#484d5e" opacity="0.65"/>')
# Curved masonry courses matching ~60° ellipse curvature
for frac in (0.34, 0.62, 0.85):
    cy_row = TOP_CY + (BOT_CY - TOP_CY) * frac
    rx_row = TOP_RX + (BOT_RX - TOP_RX) * frac + 2
    ry_row = TOP_RY + (BOT_RY - TOP_RY) * frac
    pts_row = ellipse_pts(CX, cy_row, rx_row, ry_row, 8, 172, 16)
    d_row = 'M' + 'L'.join(f'{x:.1f} {y:.1f}' for x, y in pts_row)
    path(d_row, 'none', 0, 'stroke="#4f5363" stroke-width="2"')

# Vertical brick joints staggered per row
for row_idx, (frac, angles) in enumerate([
    (0.34, (45, 75, 105, 135)),
    (0.62, (32, 62, 118, 148)),
    (0.85, (50, 82, 98, 130)),
]):
    cy_row = TOP_CY + (BOT_CY - TOP_CY) * frac
    rx_row = TOP_RX + (BOT_RX - TOP_RX) * frac
    ry_row = TOP_RY + (BOT_RY - TOP_RY) * frac
    for ang in angles:
        r = math.radians(ang)
        bx = CX + rx_row * math.cos(r)
        by = cy_row + ry_row * math.sin(r)
        path(f'M{bx:.1f} {by:.1f}v13', 'none', 0, 'stroke="#4f5363" stroke-width="2"')
add('</g>')
path(shaft_d, 'none', 3.4)

# Side angled stone buttresses (foreshortened)
for side in (0, 1):
    flip_x = 256 if side else 0
    if side:
        add('<g transform="translate(256 0) scale(-1 1)">')
    else:
        add('<g>')
    poly([(64, 126), (52, 138), (47, 172), (62, 180), (69, 152)], '#73788a' if side else '#cdd1dc', 2.8)
    poly([(64, 126), (58, 138), (56, 177), (62, 180), (69, 152)], '#585d6f' if side else '#a3a8b6', 0)
    poly([(64, 126), (52, 138), (47, 172), (62, 180), (69, 152)], 'none', 2.8)
    add('</g>')

# Arched wooden door (compact for 60° tilt, anchored along front bottom curve)
path('M113 201V182Q113 170 128 170Q143 170 143 182V201Q128 205 113 201Z', '#585d6f', 2.8)
path('M118 201V183Q118 174 128 174Q138 174 138 183V201Q128 204 118 201Z', '#4a2410', 2.0)
path('M128 175V202M119 189H137', 'none', 0, 'stroke="#8a4a1c" stroke-width="2.2"')

# Purple banner with YELLOW central diamond gem on front wall
path('M115 139H141V165L128 173L115 165Z', '#6a2bb0', 2.6)
path('M131 140.5H139.5V164L131 169.5Z', '#4a1a85', 0)
# Yellow gem
poly([(128, 143), (138, 153), (128, 166), (118, 153)], '#ffc21f', 0)
poly([(128, 143), (118, 153), (128, 153)], '#fff6b0', 0)
poly([(128, 143), (138, 153), (128, 153)], '#ffe04a', 0)
poly([(138, 153), (128, 166), (128, 153)], '#e8920c', 0)
poly([(128, 143), (138, 153), (128, 166), (118, 153)], 'none', 2.2)

# ==================== 5. WIDE 60° PLATFORM & BACK PARAPET ====================
# Outer parapet collar ring (slight lip extending over shaft)
DECK_CY = 94
PAR_RX, PAR_RY = 67, 40

# Inner curved back parapet wall (rising behind floor)
back_wall_b = ellipse_pts(CX, DECK_CY, PAR_RX, PAR_RY, 180, 360, 18)
back_wall_t = ellipse_pts(CX, DECK_CY - MERLON_H * 0.55, PAR_RX, PAR_RY, 360, 180, 18)
poly(back_wall_b + back_wall_t, '#6e7486', 2.8)

# Back 3D merlons (crenellations curving across top-back arc)
for a0, a1 in ((190, 214), (226, 250), (260, 280), (290, 314), (326, 350)):
    merlon_3d(CX, DECK_CY - 2, PAR_RX, PAR_RY, IN_RX, IN_RY, a0, a1, MERLON_H, is_back=True)

# Wide elliptical stone deck floor (main visual cue of 60° tilt!)
add(f'<ellipse cx="{CX}" cy="{DECK_CY}" rx="{IN_RX + 1}" ry="{IN_RY + 1}" fill="#5c6274" stroke="{K}" stroke-width="2.6"/>')
add(f'<clipPath id="deckClip"><ellipse cx="{CX}" cy="{DECK_CY}" rx="{IN_RX}" ry="{IN_RY}"/></clipPath>')
add('<g clip-path="url(#deckClip)">')
# Deck radial highlight & inner parapet shadow
add(f'<ellipse cx="{CX - 6}" cy="{DECK_CY - 2}" rx="{IN_RX - 2}" ry="{IN_RY - 2}" fill="#7c8396"/>')
# Subtle stone floor rings + seams
add(f'<ellipse cx="{CX}" cy="{DECK_CY}" rx="34" ry="20" fill="none" stroke="#4f5466" stroke-width="1.8"/>')
for ang in (20, 75, 130, 185, 240, 295, 340):
    r = math.radians(ang)
    path(
        f'M{CX + 16*math.cos(r):.1f} {DECK_CY + 9.5*math.sin(r):.1f}'
        f'L{CX + IN_RX*math.cos(r):.1f} {DECK_CY + IN_RY*math.sin(r):.1f}',
        'none', 0, 'stroke="#4f5466" stroke-width="1.6" opacity="0.8"'
    )
# Cast shadow from back-left parapet onto the deck
add(f'<ellipse cx="{CX + 14}" cy="{DECK_CY + 10}" rx="{IN_RX + 2}" ry="{IN_RY + 1}" fill="none" stroke="#3e4252" stroke-width="10" opacity="0.28"/>')
add('</g>')

# Central raised stone platform (dais) for the back-center archer
add(f'<ellipse cx="{CX}" cy="{DECK_CY - 5}" rx="18" ry="10.5" fill="#73798c" stroke="{K}" stroke-width="2.2"/>')
add(f'<ellipse cx="{CX}" cy="{DECK_CY - 9}" rx="18" ry="10.5" fill="#cfd4e0" stroke="{K}" stroke-width="2.2"/>')

# ==================== 6. THREE YELLOW ARCHERS ON THE 60° DECK ====================
# Back-center archer standing on the central raised dais
archer(128, 63, -8, False, scale=0.80)
# Front-left archer aiming outward-left
archer(96, 86, 6, True, scale=0.82)
# Front-right archer aiming outward-right
archer(160, 86, 6, False, scale=0.82)

# ==================== 7. FRONT PARAPET WALL & 3D MERLONS ====================
# Front apron (continuous outer stone ring below merlons)
apron_h = 15
apron_t = ellipse_pts(CX, DECK_CY, PAR_RX, PAR_RY, 0, 180, 20)
apron_b = ellipse_pts(CX, DECK_CY + apron_h, PAR_RX, PAR_RY, 180, 0, 20)
apron_d = 'M' + 'L'.join(f'{x:.1f} {y:.1f}' for x, y in (apron_t + apron_b)) + 'Z'

add(f'<clipPath id="apronClip"><path d="{apron_d}"/></clipPath>')
path(apron_d, '#aeb3c0', 0)
add('<g clip-path="url(#apronClip)">')
poly([(55, 85), (96, 85), (96, 170), (55, 170)], '#d4d8e2', 0)
poly([(158, 85), (205, 85), (205, 170), (158, 170)], '#7d8395', 0)
# Horizontal rim crease
pts_mid = ellipse_pts(CX, DECK_CY + apron_h * 0.55, PAR_RX + 1, PAR_RY + 1, 5, 175, 16)
d_mid = 'M' + 'L'.join(f'{x:.1f} {y:.1f}' for x, y in pts_mid)
path(d_mid, 'none', 0, 'stroke="#4f5363" stroke-width="1.8"')
for ang in (30, 62, 90, 118, 150):
    r = math.radians(ang)
    mx = CX + PAR_RX * math.cos(r)
    my = DECK_CY + PAR_RY * math.sin(r) + apron_h * 0.55
    path(f'M{mx:.1f} {my:.1f}v{apron_h*0.5:.1f}', 'none', 0, 'stroke="#4f5363" stroke-width="1.8"')
add('</g>')
path(apron_d, 'none', 3.2)

# Front parapet top lip ledge (between merlons)
lip_outer = ellipse_pts(CX, DECK_CY, PAR_RX, PAR_RY, 0, 180, 20)
lip_inner = ellipse_pts(CX, DECK_CY, IN_RX, IN_RY, 180, 0, 20)
poly(lip_outer + lip_inner, '#dfe3ec', 2.4)

# Front 3D merlons (clear gaps so all 3 archers remain well-visible!)
for a0, a1 in ((8, 30), (42, 66), (114, 138), (150, 172)):
    merlon_3d(CX, DECK_CY, PAR_RX, PAR_RY, IN_RX, IN_RY, a0, a1, MERLON_H, is_back=False)

# Front-center low merlon (short so it frames the banner without blocking the archers)
merlon_3d(CX, DECK_CY, PAR_RX, PAR_RY, IN_RX, IN_RY, 79, 101, 7, is_back=False)

# ==================== 8. FRONT & SIDE PURPLE CRYSTALS ====================
front_crystals = [
    (40, 172, 10, 36, -8),
    (216, 172, 10, 36, 8),
    (54, 194, 10, 34, -5),
    (202, 194, 10, 34, 5),
    (75, 208, 9, 27, -3),
    (181, 208, 9, 27, 3),
    (96, 217, 7, 18, -2),
    (160, 217, 7, 18, 2),
]
for args in front_crystals:
    crystal(*args)

# Sparkles near crystals
for x, y, r in ((28, 136, 5.5), (228, 136, 5.5), (48, 102, 4), (208, 102, 4)):
    sparkle(x, y, r)

svg = (
    '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" '
    'viewBox="0 0 256 256" stroke-linejoin="round" stroke-linecap="round">\n'
    '<title>Tháp bắn cung (góc nghiêng ~60°)</title>\n'
    + '\n'.join(out)
    + '\n</svg>\n'
)
with open(sys.argv[1], 'w', encoding='utf-8') as f:
    f.write(svg)
