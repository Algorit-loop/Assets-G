"""Hiệp sĩ (hiep-si) v1 — Cel-Shaded 2D Sprite (256x256, nền trong suốt).

Cách chạy:
    python v1.py
Xuất ra:
    v1.png (cùng thư mục với script, không ghi đè nếu đã tồn tại trừ khi truyền --force)
"""

from __future__ import annotations

import math
import sys
from pathlib import Path
from PIL import Image, ImageDraw

# Vẽ ở độ phân giải 4x (1024x1024) rồi thu nhỏ bằng LANCZOS xuống 256x256
# để đường viền cel-shaded mượt, sắc nét và không bị răng cưa.
SCALE = 4
FINAL_SIZE = 256
W = H = FINAL_SIZE * SCALE  # 1024x1024

# Bảng màu Cel-Shaded 2D (tương phản rõ, mảng sáng/tối tách bạch)
INK = (24, 28, 44, 255)          # Viền đậm xanh đen trầm
INK_SOFT = (38, 44, 68, 255)

# Thép giáp (bạc xanh lạnh)
STEEL_HI = (236, 245, 255, 255)
STEEL_LIGHT = (205, 222, 240, 255)
STEEL_BASE = (162, 184, 210, 255)
STEEL_SHAD = (104, 126, 158, 255)
STEEL_DEEP = (66, 82, 110, 255)
WHITE_GLINT = (255, 255, 255, 255)

# Vàng hoàng gia (viền giáp, chuôi kiếm, viền khiên)
GOLD_HI = (255, 238, 145, 255)
GOLD_BASE = (244, 186, 46, 255)
GOLD_SHAD = (194, 126, 20, 255)
GOLD_DEEP = (138, 82, 12, 255)

# Xanh hoàng gia (áo choàng, giáp vải, mặt khiên)
BLUE_HI = (94, 152, 248, 255)
BLUE_BASE = (44, 98, 202, 255)
BLUE_SHAD = (28, 62, 142, 255)
BLUE_DEEP = (18, 40, 96, 255)

# Đỏ son (mào mũ lông vũ)
RED_HI = (255, 118, 112, 255)
RED_BASE = (224, 52, 62, 255)
RED_SHAD = (158, 24, 42, 255)
RED_DEEP = (106, 14, 28, 255)

# Da thuộc (thắt lưng, cán kiếm)
LEATHER_HI = (168, 108, 66, 255)
LEATHER_BASE = (122, 72, 40, 255)
LEATHER_SHAD = (78, 44, 24, 255)

# Khe mũ & mắt phát sáng
VISOR_DARK = (16, 20, 32, 255)
EYE_GLOW = (126, 240, 255, 255)
EYE_CORE = (240, 253, 255, 255)

OUTLINE_W = 12   # ~3px sau khi thu về 256x256
INNER_W = 8      # ~2px cho đường nét chi tiết bên trong


def cubic_bezier(p0, p1, p2, p3, steps=24):
    pts = []
    for i in range(steps + 1):
        t = i / steps
        mt = 1.0 - t
        x = (mt**3) * p0[0] + 3 * (mt**2) * t * p1[0] + 3 * mt * (t**2) * p2[0] + (t**3) * p3[0]
        y = (mt**3) * p0[1] + 3 * (mt**2) * t * p1[1] + 3 * mt * (t**2) * p2[1] + (t**3) * p3[1]
        pts.append((x, y))
    return pts


def quad_bezier(p0, p1, p2, steps=18):
    pts = []
    for i in range(steps + 1):
        t = i / steps
        mt = 1.0 - t
        x = (mt**2) * p0[0] + 2 * mt * t * p1[0] + (t**2) * p2[0]
        y = (mt**2) * p0[1] + 2 * mt * t * p1[1] + (t**2) * p2[1]
        pts.append((x, y))
    return pts


def chain_curves(segments):
    """Nối các đoạn đường cong / điểm thành một đa giác khép kín."""
    pts = []
    for seg in segments:
        if pts and seg and math.hypot(pts[-1][0] - seg[0][0], pts[-1][1] - seg[0][1]) < 1e-3:
            pts.extend(seg[1:])
        else:
            pts.extend(seg)
    return pts


def stroke_closed(draw: ImageDraw.ImageDraw, pts, color=INK, width=OUTLINE_W):
    """Vẽ đường viền khép kín mượt với khớp nối tròn ở mọi đỉnh."""
    if len(pts) < 2:
        return
    closed = list(pts) + [pts[0]]
    draw.line(closed, fill=color, width=width, joint="curve")
    r = width / 2.0
    for x, y in pts:
        draw.ellipse((x - r, y - r, x + r, y + r), fill=color)


def stroke_open(draw: ImageDraw.ImageDraw, pts, color=INK, width=INNER_W):
    """Vẽ đường nét mở mượt với đầu bo tròn."""
    if len(pts) < 2:
        return
    draw.line(pts, fill=color, width=width, joint="curve")
    r = width / 2.0
    for x, y in (pts[0], pts[-1]):
        draw.ellipse((x - r, y - r, x + r, y + r), fill=color)


def clipped_layer(base_img: Image.Image, mask_poly, draw_fn, outline=INK, outline_w=OUTLINE_W):
    """Vẽ một bộ phận có mặt nạ cắt (clip) để mảng sáng/tối cel-shaded gọn gàng trong viền."""
    layer = Image.new("RGBA", base_img.size, (0, 0, 0, 0))
    ldraw = ImageDraw.Draw(layer)
    ldraw.polygon(mask_poly, fill=(255, 255, 255, 255))

    # Tạo mặt nạ alpha từ đa giác
    mask = Image.new("L", base_img.size, 0)
    mdraw = ImageDraw.Draw(mask)
    mdraw.polygon(mask_poly, fill=255)

    content = Image.new("RGBA", base_img.size, (0, 0, 0, 0))
    cdraw = ImageDraw.Draw(content)
    draw_fn(cdraw)

    # Cắt nội dung theo mask rồi ghép vào ảnh gốc
    clipped = Image.new("RGBA", base_img.size, (0, 0, 0, 0))
    clipped.paste(content, (0, 0), mask)
    base_img.alpha_composite(clipped)

    if outline is not None and outline_w > 0:
        odraw = ImageDraw.Draw(base_img)
        stroke_closed(odraw, mask_poly, color=outline, width=outline_w)


def draw_cape(img: Image.Image):
    """Áo choàng xanh hoàng gia bay nhẹ ra phía sau bên trái."""
    cape_poly = chain_curves([
        [(360, 480)],
        cubic_bezier((360, 480), (260, 560), (205, 690), (158, 822)),
        quad_bezier((158, 822), (240, 868), (326, 842)),
        quad_bezier((326, 842), (430, 875), (560, 848)),
        quad_bezier((560, 848), (620, 720), (595, 510)),
        [(360, 480)],
    ])

    def paint(d: ImageDraw.ImageDraw):
        d.polygon(cape_poly, fill=BLUE_BASE)
        # Nếp gấp tối bên trong
        d.polygon([(195, 845), (315, 610), (410, 860)], fill=BLUE_SHAD)
        d.polygon([(380, 520), (610, 520), (610, 870), (430, 870)], fill=BLUE_DEEP)
        # Mảng sáng mép trái (ánh sáng từ trên trái)
        hi_band = chain_curves([
            cubic_bezier((360, 485), (275, 565), (218, 690), (172, 818)),
            [(222, 832)],
            cubic_bezier((222, 832), (265, 705), (312, 588), (382, 502)),
        ])
        d.polygon(hi_band, fill=BLUE_HI)
        # Viền vàng chạy dọc gấu áo choàng
        hem = chain_curves([
            quad_bezier((158, 804), (240, 848), (326, 824)),
            quad_bezier((326, 824), (430, 856), (560, 830)),
            [(560, 856), (150, 856)],
        ])
        d.polygon(hem, fill=GOLD_SHAD)
        hem_hi = chain_curves([
            quad_bezier((158, 804), (240, 848), (326, 824)),
            [(326, 844)],
            quad_bezier((326, 844), (240, 868), (158, 824)),
        ])
        d.polygon(hem_hi, fill=GOLD_BASE)

    clipped_layer(img, cape_poly, paint, outline=INK, outline_w=OUTLINE_W)


def draw_sword(img: Image.Image):
    """Kiếm bản rộng cầm ở tay phải hiệp sĩ (bên trái khung hình), hướng chéo lên trên."""
    # Trục kiếm: từ chuôi (275, 625) hướng lên mũi (118, 128)
    # Vector đơn vị dọc lưỡi: u = (-0.301, -0.953), pháp tuyến phải: n = (0.953, -0.301)
    hx, hy = 266.0, 562.0
    ang = math.radians(-107.5)
    ux, uy = math.cos(ang), math.sin(ang)
    nx, ny = -uy, ux  # hướng sang phải vuông góc lưỡi

    def pt(along, across):
        return (hx + ux * along + nx * across, hy + uy * along + ny * across)

    # 1. Lưỡi kiếm (blade)
    blade_poly = [
        pt(26, -34),
        pt(380, -28),
        pt(470, 0),    # mũi kiếm sắc nhọn
        pt(380, 28),
        pt(26, 34),
    ]

    def paint_blade(d: ImageDraw.ImageDraw):
        # Nửa trái đón sáng, nửa phải bóng cel-shaded
        d.polygon([pt(20, -40), pt(385, -34), pt(474, 0), pt(20, 0)], fill=STEEL_LIGHT)
        d.polygon([pt(20, 0), pt(474, 0), pt(385, 34), pt(20, 40)], fill=STEEL_SHAD)
        # Dải sáng gắt dọc mép trái
        d.polygon([pt(35, -34), pt(378, -28), pt(455, -2), pt(370, -10), pt(35, -14)], fill=STEEL_HI)
        # Vệt bóng sâu gần chuôi bên phải
        d.polygon([pt(20, 4), pt(160, 4), pt(140, 38), pt(20, 38)], fill=STEEL_DEEP)
        # Vệt lóe sáng chéo đặc trưng cel-shading
        d.polygon([pt(245, -34), pt(292, -32), pt(255, 34), pt(212, 34)], fill=WHITE_GLINT)
        d.polygon([pt(320, -32), pt(340, -30), pt(312, 32), pt(294, 32)], fill=STEEL_HI)
        # Sống kiếm ở giữa
        stroke_open(d, [pt(36, 0), pt(415, 0)], color=INK_SOFT, width=6)

    clipped_layer(img, blade_poly, paint_blade, outline=INK, outline_w=OUTLINE_W)

    # 2. Cán kiếm bọc da (grip) + Đốc kiếm vàng (pommel)
    grip_poly = [pt(-95, -15), pt(12, -16), pt(12, 16), pt(-95, 15)]

    def paint_grip(d: ImageDraw.ImageDraw):
        d.polygon(grip_poly, fill=LEATHER_BASE)
        d.polygon([pt(-98, 2), pt(15, 2), pt(15, 20), pt(-98, 20)], fill=LEATHER_SHAD)
        d.polygon([pt(-98, -18), pt(15, -18), pt(15, -6), pt(-98, -6)], fill=LEATHER_HI)
        # Đường quấn da chéo
        for s in (-72, -46, -20):
            stroke_open(d, [pt(s - 6, -16), pt(s + 10, 16)], color=INK, width=6)

    clipped_layer(img, grip_poly, paint_grip, outline=INK, outline_w=OUTLINE_W)

    # Đốc kiếm tròn vàng
    px, py = pt(-110, 0)
    pommel_poly = [(px + 25 * math.cos(a), py + 25 * math.sin(a)) for a in [i * math.pi / 12 for i in range(24)]]

    def paint_pommel(d: ImageDraw.ImageDraw):
        d.polygon(pommel_poly, fill=GOLD_BASE)
        d.ellipse((px - 28, py - 8, px + 28, py + 32), fill=GOLD_SHAD)
        d.ellipse((px - 16, py - 18, px + 4, py - 2), fill=GOLD_HI)

    clipped_layer(img, pommel_poly, paint_pommel, outline=INK, outline_w=OUTLINE_W)

    # 3. Thanh chắn tay vàng (crossguard) cong kiểu hiệp sĩ
    guard_poly = chain_curves([
        quad_bezier(pt(42, -92), pt(18, -45), pt(8, 0), steps=12),
        quad_bezier(pt(8, 0), pt(18, 45), pt(42, 92), steps=12),
        [pt(24, 98)],
        quad_bezier(pt(24, 98), pt(-8, 48), pt(-14, 0), steps=12),
        quad_bezier(pt(-14, 0), pt(-8, -48), pt(24, -98), steps=12),
    ])

    def paint_guard(d: ImageDraw.ImageDraw):
        d.polygon(guard_poly, fill=GOLD_BASE)
        d.polygon([pt(50, 0), pt(50, 110), pt(-20, 110), pt(-20, 0)], fill=GOLD_SHAD)
        d.polygon([pt(45, -95), pt(22, -95), pt(6, -10), pt(26, -10)], fill=GOLD_HI)

    clipped_layer(img, guard_poly, paint_guard, outline=INK, outline_w=OUTLINE_W)

    # Viên đá quý xanh ở giữa crossguard
    gem_poly = [pt(24, 0), pt(12, 16), pt(-4, 0), pt(12, -16)]

    def paint_gem(d: ImageDraw.ImageDraw):
        d.polygon(gem_poly, fill=BLUE_BASE)
        d.polygon([pt(24, 0), pt(12, -16), pt(12, 0)], fill=BLUE_HI)
        d.polygon([pt(12, 0), pt(12, 16), pt(-4, 0)], fill=BLUE_DEEP)

    clipped_layer(img, gem_poly, paint_gem, outline=INK, outline_w=INNER_W)


def draw_legs_and_boots(img: Image.Image):
    """Chân giáp thép và ủng sắt vững chãi."""
    # Chân phải (bên trái khung hình)
    left_leg = chain_curves([
        [(372, 705), (466, 705), (458, 868)],
        quad_bezier((458, 868), (470, 902), (462, 922)),
        quad_bezier((462, 922), (382, 938), (308, 920)),
        quad_bezier((308, 920), (304, 882), (350, 864)),
        [(372, 705)],
    ])

    def paint_left_leg(d: ImageDraw.ImageDraw):
        d.polygon(left_leg, fill=STEEL_BASE)
        # Bóng bên phải ống chân
        d.polygon([(418, 700), (475, 700), (475, 935), (402, 935)], fill=STEEL_SHAD)
        # Mảng sáng phía trái
        d.polygon([(368, 705), (400, 705), (388, 875), (350, 875)], fill=STEEL_HI)
        # Mũi giày bóng sáng
        d.ellipse((322, 872, 390, 906), fill=STEEL_LIGHT)
        # Đế giày tối
        d.rectangle((300, 906, 475, 940), fill=STEEL_DEEP)
        stroke_open(d, [(310, 906), (464, 906)], color=INK, width=INNER_W)
        # Khớp gối giáp (poleyn)
        knee = [(356, 765), (466, 765), (462, 814), (410, 828), (354, 812)]
        d.polygon(knee, fill=STEEL_LIGHT)
        d.polygon([(412, 765), (466, 765), (462, 814), (410, 828)], fill=STEEL_SHAD)
        stroke_closed(d, knee, color=INK, width=INNER_W)

    clipped_layer(img, left_leg, paint_left_leg, outline=INK, outline_w=OUTLINE_W)

    # Chân trái (bên phải khung hình, hơi lùi và xoay nhẹ)
    right_leg = chain_curves([
        [(520, 705), (616, 705), (636, 862)],
        quad_bezier((636, 862), (684, 878), (688, 916)),
        quad_bezier((688, 916), (614, 938), (528, 922)),
        quad_bezier((528, 922), (522, 892), (534, 862)),
        [(520, 705)],
    ])

    def paint_right_leg(d: ImageDraw.ImageDraw):
        d.polygon(right_leg, fill=STEEL_BASE)
        d.polygon([(574, 700), (695, 700), (695, 935), (566, 935)], fill=STEEL_SHAD)
        d.polygon([(520, 705), (558, 705), (562, 870), (532, 870)], fill=STEEL_LIGHT)
        d.ellipse((602, 872, 668, 904), fill=STEEL_BASE)
        # Đế giày
        d.rectangle((520, 906, 695, 940), fill=STEEL_DEEP)
        stroke_open(d, [(528, 906), (686, 906)], color=INK, width=INNER_W)
        # Khớp gối giáp
        knee = [(520, 765), (626, 765), (630, 812), (578, 828), (524, 814)]
        d.polygon(knee, fill=STEEL_LIGHT)
        d.polygon([(578, 765), (626, 765), (630, 812), (578, 828)], fill=STEEL_SHAD)
        stroke_closed(d, knee, color=INK, width=INNER_W)

    clipped_layer(img, right_leg, paint_right_leg, outline=INK, outline_w=OUTLINE_W)


def draw_torso_and_armor(img: Image.Image):
    """Giáp ngực thép, viền vàng, thắt lưng da và vạt áo hoàng gia (tabard)."""
    # 1. Vạt áo xanh hoàng gia rủ giữa hai chân
    tabard_poly = [
        (428, 690), (560, 690), (576, 845), (494, 876), (412, 845)
    ]

    def paint_tabard(d: ImageDraw.ImageDraw):
        d.polygon(tabard_poly, fill=BLUE_BASE)
        d.polygon([(494, 690), (580, 690), (580, 880), (494, 880)], fill=BLUE_SHAD)
        d.polygon([(426, 690), (456, 690), (444, 855), (410, 845)], fill=BLUE_HI)
        # Viền vàng chữ V ở đuôi vạt áo
        trim = [(412, 820), (494, 852), (576, 820), (576, 845), (494, 876), (412, 845)]
        d.polygon(trim, fill=GOLD_BASE)
        d.polygon([(494, 852), (576, 820), (576, 845), (494, 876)], fill=GOLD_SHAD)
        # Đường chỉ vàng giữa
        stroke_open(d, [(494, 705), (494, 852)], color=GOLD_HI, width=10)

    clipped_layer(img, tabard_poly, paint_tabard, outline=INK, outline_w=OUTLINE_W)

    # 2. Giáp hông (tassets) hai bên
    for side, pts in [
        (-1, [(348, 675), (434, 682), (424, 762), (336, 744)]),
        (1, [(554, 682), (640, 675), (652, 744), (564, 762)]),
    ]:
        def paint_tasset(d: ImageDraw.ImageDraw, s=side, p=pts):
            d.polygon(p, fill=STEEL_BASE if s < 0 else STEEL_SHAD)
            if s < 0:
                d.polygon([(348, 675), (382, 678), (370, 752), (336, 744)], fill=STEEL_HI)
            else:
                d.polygon([(604, 678), (640, 675), (652, 744), (618, 752)], fill=STEEL_DEEP)
            # Viền vàng dưới giáp hông
            d.polygon([p[3], p[2], (p[2][0], p[2][1] - 18), (p[3][0], p[3][1] - 18)],
                      fill=GOLD_BASE if s < 0 else GOLD_SHAD)

        clipped_layer(img, pts, paint_tasset, outline=INK, outline_w=OUTLINE_W)

    # 3. Giáp ngực chính (cuirass)
    cuirass_poly = chain_curves([
        quad_bezier((372, 480), (494, 462), (616, 480)),
        quad_bezier((616, 480), (632, 578), (602, 668)),
        quad_bezier((602, 668), (494, 704), (386, 668)),
        quad_bezier((386, 668), (356, 578), (372, 480)),
    ])

    def paint_cuirass(d: ImageDraw.ImageDraw):
        # Nửa trái sáng, nửa phải bóng theo sống ngực
        d.polygon(cuirass_poly, fill=STEEL_BASE)
        d.polygon([(494, 455), (640, 455), (640, 710), (494, 710)], fill=STEEL_SHAD)
        # Bóng sâu cạnh phải
        d.polygon([(568, 470), (640, 470), (640, 710), (558, 710)], fill=STEEL_DEEP)
        # Mảng sáng mạnh trên ngực trái
        d.polygon([(382, 486), (484, 482), (476, 608), (392, 594)], fill=STEEL_LIGHT)
        d.polygon([(396, 502), (448, 498), (434, 576), (398, 566)], fill=STEEL_HI)
        # Vệt phản chiếu sắc nét
        d.polygon([(412, 514), (432, 512), (422, 558), (406, 554)], fill=WHITE_GLINT)
        # Sống giữa ngực
        stroke_open(d, [(494, 495), (494, 678)], color=INK_SOFT, width=7)
        # Cổ áo giáp viền vàng (tô riêng nửa trái sáng và nửa phải tối, không lem ra giáp ngực)
        collar_l = chain_curves([
            quad_bezier((404, 474), (449, 498), (494, 498)),
            [(494, 524)],
            quad_bezier((494, 524), (449, 524), (404, 498)),
        ])
        collar_r = chain_curves([
            quad_bezier((494, 498), (539, 498), (584, 474)),
            [(584, 498)],
            quad_bezier((584, 498), (539, 524), (494, 524)),
        ])
        collar = chain_curves([
            quad_bezier((404, 474), (494, 522), (584, 474)),
            [(584, 498)],
            quad_bezier((584, 498), (494, 548), (404, 498)),
        ])
        d.polygon(collar_l, fill=GOLD_BASE)
        d.polygon(collar_r, fill=GOLD_SHAD)
        stroke_closed(d, collar, color=INK, width=INNER_W)
        # Biểu tượng chữ thập vàng nhỏ giữa ngực
        cx, cy = 494, 588
        d.rectangle((cx - 12, cy - 34, cx + 12, cy + 38), fill=GOLD_BASE, outline=INK, width=6)
        d.rectangle((cx - 32, cy - 12, cx + 32, cy + 12), fill=GOLD_BASE, outline=INK, width=6)
        d.rectangle((cx - 6, cy - 28, cx + 2, cy + 32), fill=GOLD_HI)

    clipped_layer(img, cuirass_poly, paint_cuirass, outline=INK, outline_w=OUTLINE_W)

    # 4. Thắt lưng da + Khóa vàng
    belt_poly = chain_curves([
        quad_bezier((378, 650), (494, 676), (610, 650)),
        [(614, 696)],
        quad_bezier((614, 696), (494, 722), (374, 696)),
    ])

    def paint_belt(d: ImageDraw.ImageDraw):
        d.polygon(belt_poly, fill=LEATHER_BASE)
        d.polygon([(494, 645), (620, 645), (620, 730), (494, 730)], fill=LEATHER_SHAD)
        d.polygon([(375, 650), (494, 668), (494, 682), (375, 666)], fill=LEATHER_HI)

    clipped_layer(img, belt_poly, paint_belt, outline=INK, outline_w=OUTLINE_W)

    # Khóa thắt lưng vàng
    buckle = [(458, 654), (530, 654), (530, 720), (458, 720)]

    def paint_buckle(d: ImageDraw.ImageDraw):
        d.polygon(buckle, fill=GOLD_BASE)
        d.polygon([(496, 654), (530, 654), (530, 720), (496, 720)], fill=GOLD_SHAD)
        d.polygon([(462, 658), (494, 658), (494, 676), (462, 676)], fill=GOLD_HI)
        d.rectangle((476, 672, 512, 702), fill=LEATHER_SHAD, outline=INK, width=7)

    clipped_layer(img, buckle, paint_buckle, outline=INK, outline_w=INNER_W)


def draw_arms_and_pauldrons(img: Image.Image):
    """Cánh tay giáp cầm kiếm (trái) và giáp vai (pauldrons) hai bên."""
    # Cánh tay phải (bên trái ảnh) nối từ vai (355, 535) ra găng tay cầm kiếm (288, 610)
    arm_poly = [
        (368, 520), (402, 584), (318, 636), (274, 588)
    ]

    def paint_arm(d: ImageDraw.ImageDraw):
        d.polygon(arm_poly, fill=STEEL_BASE)
        d.polygon([(274, 598), (405, 560), (405, 650), (274, 650)], fill=STEEL_SHAD)
        d.polygon([(282, 586), (366, 524), (382, 550), (298, 608)], fill=STEEL_HI)

    clipped_layer(img, arm_poly, paint_arm, outline=INK, outline_w=OUTLINE_W)

    # Găng tay thép (gauntlet) nắm chặt cán kiếm
    gauntlet_poly = [
        (246, 582), (310, 568), (332, 622), (276, 650), (242, 624)
    ]

    def paint_gauntlet(d: ImageDraw.ImageDraw):
        d.polygon(gauntlet_poly, fill=STEEL_LIGHT)
        d.polygon([(278, 596), (336, 584), (336, 656), (250, 656)], fill=STEEL_SHAD)
        d.polygon([(252, 584), (304, 574), (308, 596), (254, 608)], fill=STEEL_HI)
        # Các đốt ngón tay giáp
        stroke_open(d, [(256, 610), (314, 594)], color=INK, width=7)
        stroke_open(d, [(264, 628), (322, 612)], color=INK, width=7)

    clipped_layer(img, gauntlet_poly, paint_gauntlet, outline=INK, outline_w=OUTLINE_W)

    # Giáp vai trái (bên trái khung hình — đón sáng mạnh)
    l_pauldron = chain_curves([
        quad_bezier((310, 578), (292, 488), (376, 464)),
        quad_bezier((376, 464), (424, 462), (434, 514)),
        quad_bezier((434, 514), (392, 572), (310, 578)),
    ])

    def paint_l_pauldron(d: ImageDraw.ImageDraw):
        d.polygon(l_pauldron, fill=STEEL_LIGHT)
        d.polygon([(350, 518), (440, 496), (440, 585), (305, 585)], fill=STEEL_SHAD)
        d.ellipse((318, 474, 404, 530), fill=STEEL_HI)
        d.ellipse((336, 482, 374, 504), fill=WHITE_GLINT)
        # Viền vàng dưới giáp vai
        rim = chain_curves([
            quad_bezier((308, 560), (386, 554), (430, 500)),
            [(440, 520)],
            quad_bezier((440, 520), (392, 584), (308, 584)),
        ])
        d.polygon(rim, fill=GOLD_BASE)
        stroke_open(d, quad_bezier((312, 558), (384, 550), (428, 500)), color=INK, width=INNER_W)

    clipped_layer(img, l_pauldron, paint_l_pauldron, outline=INK, outline_w=OUTLINE_W)

    # Giáp vai phải (bên phải khung hình — phần bóng hơn)
    r_pauldron = chain_curves([
        quad_bezier((678, 578), (696, 488), (612, 464)),
        quad_bezier((612, 464), (564, 462), (554, 514)),
        quad_bezier((554, 514), (596, 572), (678, 578)),
    ])

    def paint_r_pauldron(d: ImageDraw.ImageDraw):
        d.polygon(r_pauldron, fill=STEEL_BASE)
        d.polygon([(604, 470), (700, 470), (700, 585), (576, 585)], fill=STEEL_SHAD)
        d.polygon([(636, 505), (700, 505), (700, 585), (620, 585)], fill=STEEL_DEEP)
        d.ellipse((574, 474, 636, 518), fill=STEEL_LIGHT)
        rim = chain_curves([
            quad_bezier((680, 560), (602, 554), (558, 500)),
            [(548, 520)],
            quad_bezier((548, 520), (596, 584), (680, 584)),
        ])
        d.polygon(rim, fill=GOLD_SHAD)
        stroke_open(d, quad_bezier((676, 558), (604, 550), (560, 500)), color=INK, width=INNER_W)

    clipped_layer(img, r_pauldron, paint_r_pauldron, outline=INK, outline_w=OUTLINE_W)


def draw_helmet_and_plume(img: Image.Image):
    """Mũ giáp hiệp sĩ với mào lông đỏ rực và khe mắt phát sáng."""
    # 1. Mào lông vũ đỏ (plume) uốn cong mạnh mẽ sang phải-trên để cân bằng với lưỡi kiếm bên trái
    plume_poly = chain_curves([
        cubic_bezier((472, 232), (484, 108), (624, 72), (760, 128)),
        quad_bezier((760, 128), (724, 154), (700, 166)),
        quad_bezier((700, 166), (748, 174), (776, 206)),
        quad_bezier((776, 206), (714, 224), (664, 222)),
        quad_bezier((664, 222), (700, 248), (718, 286)),
        cubic_bezier((718, 286), (622, 280), (566, 250), (528, 246)),
        [(472, 232)],
    ])

    def paint_plume(d: ImageDraw.ImageDraw):
        d.polygon(plume_poly, fill=RED_BASE)
        # Bóng sâu phía dưới mào
        d.polygon([(470, 205), (785, 195), (785, 300), (470, 300)], fill=RED_SHAD)
        d.polygon([(560, 235), (740, 235), (740, 300), (540, 300)], fill=RED_DEEP)
        # Mảng sáng rực ở sống trên mào lông
        hi_arc = chain_curves([
            cubic_bezier((480, 215), (496, 118), (622, 86), (742, 128)),
            quad_bezier((742, 128), (628, 126), (526, 218)),
        ])
        d.polygon(hi_arc, fill=RED_HI)
        # Đường tách chùm lông
        stroke_open(d, quad_bezier((560, 178), (636, 164), (700, 166)), color=INK, width=INNER_W)
        stroke_open(d, quad_bezier((564, 212), (620, 216), (664, 222)), color=INK, width=INNER_W)

    clipped_layer(img, plume_poly, paint_plume, outline=INK, outline_w=OUTLINE_W)

    # Đế gắn mào vàng trên đỉnh mũ
    crest_mount = [(458, 216), (538, 216), (550, 254), (446, 254)]

    def paint_mount(d: ImageDraw.ImageDraw):
        d.polygon(crest_mount, fill=GOLD_BASE)
        d.polygon([(500, 216), (550, 216), (550, 254), (500, 254)], fill=GOLD_SHAD)
        d.polygon([(462, 220), (498, 220), (496, 236), (456, 236)], fill=GOLD_HI)

    clipped_layer(img, crest_mount, paint_mount, outline=INK, outline_w=OUTLINE_W)

    # 2. Thân mũ giáp (helmet dome + faceguard)
    helmet_poly = chain_curves([
        cubic_bezier((354, 360), (350, 254), (422, 228), (496, 228)),
        cubic_bezier((496, 228), (576, 228), (642, 258), (636, 364)),
        quad_bezier((636, 364), (634, 456), (578, 492)),
        quad_bezier((578, 492), (506, 524), (424, 494)),
        quad_bezier((424, 494), (356, 458), (354, 360)),
    ])

    def paint_helmet(d: ImageDraw.ImageDraw):
        d.polygon(helmet_poly, fill=STEEL_BASE)
        # Bóng cel-shaded bên phải mũ
        d.polygon([(518, 220), (650, 220), (650, 530), (506, 530)], fill=STEEL_SHAD)
        d.polygon([(584, 240), (650, 240), (650, 530), (566, 530)], fill=STEEL_DEEP)
        # Mảng sáng lớn phía trên trái
        d.ellipse((362, 238, 526, 366), fill=STEEL_LIGHT)
        d.ellipse((380, 250, 488, 324), fill=STEEL_HI)
        # Điểm sáng lóe trắng
        d.ellipse((396, 264, 444, 294), fill=WHITE_GLINT)
        # Phần má trái sáng nhẹ
        d.polygon([(366, 404), (484, 418), (480, 502), (392, 478)], fill=STEEL_LIGHT)

        # Sống mũ vàng chạy dọc trán
        ridge = [(488, 228), (512, 228), (518, 336), (500, 356), (482, 336)]
        d.polygon(ridge, fill=GOLD_BASE)
        d.polygon([(500, 228), (512, 228), (518, 336), (500, 356)], fill=GOLD_SHAD)
        d.polygon([(488, 232), (499, 232), (498, 328), (484, 328)], fill=GOLD_HI)
        stroke_closed(d, ridge, color=INK, width=INNER_W)

        # Đai trán vàng phía trên khe mắt (chia mảng sáng/tối gọn bên trong đai)
        brow_top = quad_bezier((354, 338), (500, 362), (638, 336), steps=24)
        brow_bot = quad_bezier((638, 362), (500, 388), (354, 364), steps=24)
        brow = brow_top + brow_bot
        mid_i = len(brow_top) // 2
        brow_l = brow_top[: mid_i + 1] + brow_bot[mid_i:]
        brow_r = brow_top[mid_i:] + brow_bot[: mid_i + 1]
        d.polygon(brow_l, fill=GOLD_BASE)
        d.polygon(brow_r, fill=GOLD_SHAD)
        stroke_closed(d, brow, color=INK, width=INNER_W)

        # Khe mắt (visor) tối hình chữ T sắc sảo
        visor_poly = [
            (378, 368), (500, 384), (618, 366),
            (614, 414), (522, 424), (516, 492),
            (484, 492), (478, 424), (384, 414),
        ]
        d.polygon(visor_poly, fill=VISOR_DARK)
        stroke_closed(d, visor_poly, color=INK, width=INNER_W)

        # Đôi mắt anh hùng sáng rực bên trong khe mũ
        # Mắt trái (phía trái khuôn mặt)
        d.polygon([(414, 386), (464, 392), (456, 410), (418, 405)], fill=EYE_GLOW)
        d.polygon([(424, 391), (454, 395), (450, 404), (426, 401)], fill=EYE_CORE)
        # Mắt phải (phía phải khuôn mặt)
        d.polygon([(534, 392), (584, 386), (578, 405), (540, 410)], fill=EYE_GLOW)
        d.polygon([(542, 395), (572, 391), (568, 401), (546, 404)], fill=EYE_CORE)

        # Khe thở nhỏ hai bên má giáp
        for bx in (406, 434):
            stroke_open(d, [(bx, 444), (bx + 12, 470)], color=INK, width=8)
        for bx in (560, 588):
            stroke_open(d, [(bx + 12, 444), (bx, 470)], color=INK, width=8)

    clipped_layer(img, helmet_poly, paint_helmet, outline=INK, outline_w=OUTLINE_W)


def draw_shield(img: Image.Image):
    """Khiên hiệp sĩ (heater shield) viền vàng, nền xanh hoàng gia và huy hiệu vàng nổi bật."""
    # Khiên đặt phía trước tay trái hiệp sĩ (bên phải ảnh)
    shield_outer = chain_curves([
        quad_bezier((566, 514), (722, 488), (878, 522)),
        cubic_bezier((878, 522), (882, 686), (826, 800), (722, 874)),
        cubic_bezier((722, 874), (612, 802), (558, 686), (566, 514)),
    ])

    shield_inner = chain_curves([
        quad_bezier((598, 542), (722, 520), (846, 548)),
        cubic_bezier((846, 548), (848, 678), (802, 774), (722, 836)),
        cubic_bezier((722, 836), (636, 774), (592, 678), (598, 542)),
    ])

    def paint_shield(d: ImageDraw.ImageDraw):
        # 1. Viền vàng ngoài
        d.polygon(shield_outer, fill=GOLD_BASE)
        # Bóng vàng nửa phải & dưới
        d.polygon([(722, 480), (895, 480), (895, 885), (722, 885)], fill=GOLD_SHAD)
        d.polygon([(550, 740), (895, 670), (895, 885), (550, 885)], fill=GOLD_DEEP)
        # Mảng sáng vàng góc trên trái
        d.polygon([(556, 500), (735, 485), (700, 560), (556, 620)], fill=GOLD_HI)

        # 2. Mặt khiên xanh hoàng gia bên trong
        d.polygon(shield_inner, fill=BLUE_BASE)
        # Dải bóng chéo cel-shaded bên phải-dưới
        d.polygon([(722, 515), (860, 515), (860, 850), (722, 850)], fill=BLUE_SHAD)
        d.polygon([(620, 795), (860, 650), (860, 850), (620, 850)], fill=BLUE_DEEP)
        # Dải sáng chéo sắc nét góc trên trái
        d.polygon([(590, 535), (708, 520), (590, 670)], fill=BLUE_HI)
        d.polygon([(604, 682), (736, 520), (762, 522), (618, 708)], fill=BLUE_HI)

        # Đường viền giữa khung vàng và mặt xanh
        stroke_closed(d, shield_inner, color=INK, width=INNER_W)

        # 3. Huy hiệu vàng giữa khiên (chữ thập hoàng gia cách điệu + thoi sáng)
        cx, cy = 722, 666
        cross_poly = [
            (cx, cy - 104),
            (cx + 28, cy - 72), (cx + 18, cy - 18),
            (cx + 76, cy - 26), (cx + 96, cy),
            (cx + 76, cy + 26), (cx + 18, cy + 18),
            (cx + 28, cy + 92), (cx, cy + 122),
            (cx - 28, cy + 92), (cx - 18, cy + 18),
            (cx - 76, cy + 26), (cx - 96, cy),
            (cx - 76, cy - 26), (cx - 18, cy - 18),
            (cx - 28, cy - 72),
        ]
        d.polygon(cross_poly, fill=GOLD_BASE)
        # Nửa phải huy hiệu đổ bóng
        right_half = [
            (cx, cy - 104),
            (cx + 28, cy - 72), (cx + 18, cy - 18),
            (cx + 76, cy - 26), (cx + 96, cy),
            (cx + 76, cy + 26), (cx + 18, cy + 18),
            (cx + 28, cy + 92), (cx, cy + 122),
        ]
        d.polygon(right_half, fill=GOLD_SHAD)
        # Điểm sáng trên nhánh trên và trái
        d.polygon([(cx, cy - 96), (cx - 20, cy - 68), (cx - 10, cy - 14), (cx, cy - 14)], fill=GOLD_HI)
        d.polygon([(cx - 86, cy), (cx - 68, cy - 18), (cx - 14, cy - 12), (cx - 14, cy)], fill=GOLD_HI)
        stroke_closed(d, cross_poly, color=INK, width=INNER_W)

        # Đinh tán thép nhỏ quanh viền vàng của khiên
        for rx, ry in [(584, 536), (722, 506), (860, 540), (854, 676), (722, 854), (588, 676)]:
            d.ellipse((rx - 9, ry - 9, rx + 9, ry + 9), fill=STEEL_HI, outline=INK, width=5)

    clipped_layer(img, shield_outer, paint_shield, outline=INK, outline_w=OUTLINE_W)


def draw_ground_shadow(img: Image.Image):
    """Bóng đổ nhẹ dưới chân giúp nhân vật đứng vững trên mặt đất."""
    shadow_layer = Image.new("RGBA", img.size, (0, 0, 0, 0))
    sd = ImageDraw.Draw(shadow_layer)
    sd.ellipse((276, 892, 744, 962), fill=(20, 26, 48, 64))
    img.alpha_composite(shadow_layer)


def render_knight() -> Image.Image:
    canvas = Image.new("RGBA", (W, H), (0, 0, 0, 0))

    # Vẽ theo thứ tự chiều sâu (từ sau ra trước)
    draw_ground_shadow(canvas)
    draw_cape(canvas)
    draw_sword(canvas)
    draw_legs_and_boots(canvas)
    draw_torso_and_armor(canvas)
    draw_arms_and_pauldrons(canvas)
    draw_helmet_and_plume(canvas)
    draw_shield(canvas)

    return canvas.resize((FINAL_SIZE, FINAL_SIZE), Image.Resampling.LANCZOS)


def main():
    out_path = Path(__file__).with_name("v1.png")
    force = "--force" in sys.argv
    if out_path.exists() and not force:
        raise FileExistsError(f"{out_path} đã tồn tại. Không ghi đè bản cũ.")

    img = render_knight()
    img.save(out_path, format="PNG")
    print(f"Đã xuất {out_path} ({img.size[0]}x{img.size[1]}, mode={img.mode})")


if __name__ == "__main__":
    main()
