#!/usr/bin/env python3
"""
Extract the Flying Bee Hive, Worker Bee, and Giant Queen Bee from pure #FFFFFF JPGs
into crisp transparent RGBA PNGs with clean edge defringing, plus wing splitting
and visual verification previews.
"""
import os
from collections import deque
from PIL import Image, ImageDraw

ROOT = "/home/antigravity/foxwing-alliance"
ART_DIR = "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/be7e8b46-3340-4461-858e-dd7be70c6e47"
OUT_DIR = os.path.join(ROOT, "public/assets/bosses")

ITEMS = [
    ("hive_carrier", os.path.join(ART_DIR, "boss_hive_carrier_art_1798398198055.jpg"), 320, 304, True),
    ("bee_worker", os.path.join(ART_DIR, "boss_bee_worker_art_1798398202105.jpg"), 128, 120, False),
    ("bee_queen", os.path.join(ART_DIR, "boss_bee_queen_art_1798398199899.jpg"), 256, 244, False),
]


def is_white_bg(r, g, b, lum_min=234, sat_max=20):
    sat = max(r, g, b) - min(r, g, b)
    lum = (r + g + b) / 3.0
    return lum >= lum_min and sat <= sat_max


def extract_one(name, src_path, canvas_size, fit_size, clear_pockets):
    os.makedirs(OUT_DIR, exist_ok=True)
    im = Image.open(src_path).convert("RGBA")
    w, h = im.size
    px = im.load()

    bg = bytearray(w * h)
    q = deque()

    def seed(x, y):
        idx = y * w + x
        if bg[idx]:
            return
        r, g, b, _ = px[x, y]
        if is_white_bg(r, g, b):
            bg[idx] = 1
            q.append((x, y))

    for x in range(w):
        seed(x, 0)
        seed(x, h - 1)
    for y in range(h):
        seed(0, y)
        seed(w - 1, y)

    while q:
        x, y = q.popleft()
        if x > 0: seed(x - 1, y)
        if x + 1 < w: seed(x + 1, y)
        if y > 0: seed(x, y - 1)
        if y + 1 < h: seed(x, y + 1)

    if clear_pockets:
        visited = bytearray(bg)
        for y in range(h):
            for x in range(w):
                idx = y * w + x
                if visited[idx]:
                    continue
                r, g, b, _ = px[x, y]
                if r >= 244 and g >= 244 and b >= 244 and (max(r, g, b) - min(r, g, b)) <= 12:
                    comp = []
                    pq = deque([(x, y)])
                    visited[idx] = 1
                    while pq:
                        cx, cy = pq.popleft()
                        comp.append((cx, cy))
                        for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
                            if 0 <= nx < w and 0 <= ny < h:
                                nidx = ny * w + nx
                                if not visited[nidx]:
                                    nr, ng, nb, _ = px[nx, ny]
                                    if nr >= 236 and ng >= 236 and nb >= 236 and (max(nr, ng, nb) - min(nr, ng, nb)) <= 18:
                                        visited[nidx] = 1
                                        pq.append((nx, ny))
                    if len(comp) >= 16:
                        for cx, cy in comp:
                            bg[cy * w + cx] = 1

    for y in range(h):
        for x in range(w):
            idx = y * w + x
            if bg[idx]:
                px[x, y] = (0, 0, 0, 0)
                continue
            near = (
                (x > 0 and bg[idx - 1])
                or (x + 1 < w and bg[idx + 1])
                or (y > 0 and bg[idx - w])
                or (y + 1 < h and bg[idx + w])
            )
            if near:
                r, g, b, _ = px[x, y]
                lum = (r + g + b) / 3.0
                sat = max(r, g, b) - min(r, g, b)
                if lum > 192 and sat < 36:
                    a = int(max(0, min(255, (244 - lum) / 52.0 * 255)))
                    px[x, y] = (int(r * 0.72), int(g * 0.72), int(b * 0.72), a)

    bbox = im.getbbox()
    if bbox:
        im = im.crop(bbox)
    cw, ch = im.size
    scale = min(fit_size / max(1, cw), fit_size / max(1, ch))
    nw, nh = max(1, int(round(cw * scale))), max(1, int(round(ch * scale)))
    res = im.resize((nw, nh), Image.LANCZOS)
    out = Image.new("RGBA", (canvas_size, canvas_size), (0, 0, 0, 0))
    out.paste(res, ((canvas_size - nw) // 2, (canvas_size - nh) // 2), res)
    out_path = os.path.join(OUT_DIR, f"{name}.png")
    out.save(out_path, optimize=True)
    print(f"Saved {out_path} ({out.size}, {os.path.getsize(out_path)} bytes)")
    return out


def save_grid_preview(outs):
    total_w = sum(im.size[0] + 24 for im in outs) + 16
    max_h = max(im.size[1] for im in outs) + 40
    canvas = Image.new("RGB", (total_w, max_h), (14, 34, 54))
    draw = ImageDraw.Draw(canvas)
    ox = 16
    for (name, *_), im in zip(ITEMS, outs):
        sz = im.size[0]
        bg = Image.new("RGBA", (sz, sz), (18, 42, 66, 255))
        bg.alpha_composite(im)
        d = ImageDraw.Draw(bg)
        for k in range(1, 10):
            pos = int(sz * k / 10)
            col = (255, 80, 80, 180) if k == 5 else (120, 220, 255, 110)
            d.line([(pos, 0), (pos, sz)], fill=col, width=1)
            d.line([(0, pos), (sz, pos)], fill=col, width=1)
            d.text((pos + 1, 1), f".{k}", fill=(255, 255, 140))
            d.text((1, pos + 1), f".{k}", fill=(255, 255, 140))
        canvas.paste(bg.convert("RGB"), (ox, 24))
        draw.text((ox, 6), f"{name} ({sz}x{sz})", fill=(255, 230, 140))
        ox += sz + 24
    canvas.save("/tmp/hive_grid.png")
    print("Saved /tmp/hive_grid.png")


def split_bee_wings(img, name, max_u, v_min, v_max, front_leg_fn, mid_leg_fn, min_comp, wing_col_u):
    """Split a top-down bee RGBA sprite into body + left/right wing PNGs (full frame)."""
    im = img.copy().convert("RGBA")
    w, h = im.size
    px = im.load()

    def extract_wing_mask(is_left):
        mask = [[0] * w for _ in range(h)]
        for y in range(h):
            v = y / h
            if not (v_min <= v <= v_max):
                continue
            for x in range(w):
                r, g, b, a = px[x, y]
                if a == 0:
                    continue
                u = (x / w) if is_left else (1.0 - x / w)
                if u > max_u:
                    continue
                if front_leg_fn(u, v) or mid_leg_fn(u, v):
                    continue
                # Near thorax shoulder (u >= wing_col_u), only grab pale translucent wing tones (never dark bronze legs)
                if u >= wing_col_u and v < 0.305 and ((r + g + b) / 3.0 < 125 or b < 95):
                    continue
                mask[y][x] = 1
        vis = [[0] * w for _ in range(h)]
        keep = [[0] * w for _ in range(h)]
        for y in range(h):
            for x in range(w):
                if mask[y][x] and not vis[y][x]:
                    comp = []
                    q = deque([(x, y)])
                    vis[y][x] = 1
                    while q:
                        cx, cy = q.popleft()
                        comp.append((cx, cy))
                        for dx in (-1, 0, 1):
                            for dy in (-1, 0, 1):
                                if dx == 0 and dy == 0:
                                    continue
                                nx, ny = cx + dx, cy + dy
                                if 0 <= nx < w and 0 <= ny < h and mask[ny][nx] and not vis[ny][nx]:
                                    vis[ny][nx] = 1
                                    q.append((nx, ny))
                    if len(comp) >= min_comp:
                        for cx, cy in comp:
                            keep[cy][cx] = 1
        return keep

    ml = extract_wing_mask(True)
    mr = extract_wing_mask(False)

    body = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    wl = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    wr = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    bpx, lpx, rpx = body.load(), wl.load(), wr.load()
    for y in range(h):
        for x in range(w):
            c = px[x, y]
            if c[3] == 0:
                continue
            if ml[y][x]:
                lpx[x, y] = c
            elif mr[y][x]:
                rpx[x, y] = c
            else:
                bpx[x, y] = c

    for suffix, out_im in (("body", body), ("wing_l", wl), ("wing_r", wr)):
        p = os.path.join(OUT_DIR, f"{name}_{suffix}.png")
        out_im.save(p, optimize=True)
        print(f"Saved {p} ({out_im.size}, {os.path.getsize(p)} bytes)")
    return body, wl, wr


def main():
    outs = [extract_one(*item) for item in ITEMS]
    save_grid_preview(outs)

    wb, wwl, wwr = split_bee_wings(
        outs[1], "bee_worker", max_u=0.398, v_min=0.19, v_max=0.495,
        front_leg_fn=lambda u, v: (v < 0.30 and u > 0.28 and v < 0.24 + (u - 0.28) * 0.7),
        mid_leg_fn=lambda u, v: (v > 0.435 and u > 0.30 and v > 0.498 - (u - 0.30) * 0.45),
        min_comp=80, wing_col_u=0.28,
    )
    qb, qwl, qwr = split_bee_wings(
        outs[2], "bee_queen", max_u=0.395, v_min=0.18, v_max=0.502,
        front_leg_fn=lambda u, v: (v < 0.31 and u > 0.29 and v < 0.25 + (u - 0.29) * 0.7),
        mid_leg_fn=lambda u, v: (v > 0.435 and u > 0.30 and v > 0.505 - (u - 0.30) * 0.48),
        min_comp=180, wing_col_u=0.30,
    )

    prev = Image.new("RGB", (1040, 440), (16, 40, 64))
    row1 = Image.new("RGBA", (1040, 150), (16, 40, 64, 255))
    for i, im in enumerate((outs[1], wb, wwl, wwr)):
        row1.alpha_composite(im, (16 + i * 160, 10))
    prev.paste(row1.convert("RGB"), (0, 8))
    row2 = Image.new("RGBA", (1040, 270), (16, 40, 64, 255))
    for i, im in enumerate((outs[2], qb, qwl, qwr)):
        row2.alpha_composite(im, (4 + i * 258, 6))
    prev.paste(row2.convert("RGB"), (0, 162))
    prev.save("/tmp/hive_split_preview.png")
    print("Saved /tmp/hive_split_preview.png")


if __name__ == "__main__":
    main()
