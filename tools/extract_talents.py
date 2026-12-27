#!/usr/bin/env python3
"""
Extract all 20 unique pilot upgrade icons from the 4x5 sheet 1798372801979.jpg
using row/column projection valleys (preserving disconnected floating details like
radio waves, bullets, lightning, stars, moon, gears, and ECG lines) into crisp
128x128 transparent RGBA PNGs.
"""
import os
from collections import deque
from PIL import Image, ImageDraw

SRC = "/home/antigravity/upload/74b69c66-76dc-4433-8aa1-6a668d946c35/1798372801979.jpg"
OUT_DIR = "/home/antigravity/foxwing-alliance/public/assets/talents"
PREVIEW = "/tmp/foxwing_20_talents_preview.png"

GRID = [
    ["eagle_eye", "ace_goggles", "g_force_meter", "reflex_stick"],
    ["flight_logbook", "chrono_gears", "navigator_compass", "command_radio"],
    ["gunner_sight", "adrenaline_heart", "field_medkit", "survival_pack"],
    ["field_mechanic", "fuel_efficiency", "acrobatic_wings", "night_optics"],
    ["flak_vest", "tactical_recon", "valor_medal", "commander_wings"],
]


def is_bg(r, g, b, ref, max_dist=22, max_sat=18):
    dr, dg, db = r - ref[0], g - ref[1], b - ref[2]
    dist = (dr * dr + dg * dg + db * db) ** 0.5
    sat = max(r, g, b) - min(r, g, b)
    return dist < max_dist and sat < max_sat


def find_valleys(profile, count, total_len):
    """Find `count` clean split positions inside expected gutters between icons."""
    splits = []
    step = total_len / (count + 1)
    for i in range(1, count + 1):
        center = int(round(i * step))
        lo = max(0, center - int(step * 0.25))
        hi = min(total_len - 1, center + int(step * 0.25))
        min_v = min(profile[lo:hi + 1])
        # Pick midpoint of the widest valley close to min_v
        cand = [idx for idx in range(lo, hi + 1) if profile[idx] <= min_v + 2]
        splits.append(cand[len(cand) // 2])
    return splits


def compute_grid_boxes(sheet, ref):
    w, h = sheet.size
    px = sheet.load()
    col_cnt = [0] * w
    row_cnt = [0] * h
    for y in range(0, h, 2):
        for x in range(0, w, 2):
            r, g, b = px[x, y]
            if not is_bg(r, g, b, ref, 20, 16):
                col_cnt[x] += 1
                if x + 1 < w:
                    col_cnt[x + 1] += 1
                row_cnt[y] += 1
                if y + 1 < h:
                    row_cnt[y + 1] += 1
    xs = [0] + find_valleys(col_cnt, 3, w) + [w]
    ys = [0] + find_valleys(row_cnt, 4, h) + [h]
    print("Column splits:", xs)
    print("Row splits:", ys)
    return xs, ys


def is_cool_gray_bg(r, g, b, ref, max_dist=22, max_sat=14):
    if r > b + 4:  # protect warm cream/ivory/white sclera, paper, bandages, clock faces
        return False
    return is_bg(r, g, b, ref, max_dist, max_sat)


# Icons that have enclosed cool-gray backdrop holes behind straps/wreaths/swirls/wings
POCKET_ICONS = {
    "eagle_eye", "ace_goggles", "reflex_stick", "command_radio",
    "acrobatic_wings", "commander_wings", "valor_medal", "field_mechanic",
    "chrono_gears", "tactical_recon", "gunner_sight",
}


def extract_icon(cell, ref, clear_pockets=False):
    im = cell.convert("RGBA")
    w, h = im.size
    px = im.load()

    bg = bytearray(w * h)
    q = deque()

    def seed(x, y):
        idx = y * w + x
        if bg[idx]:
            return
        r, g, b, _ = px[x, y]
        if is_bg(r, g, b, ref, 26, 20):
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
        vis_in = bytearray(w * h)
        for y in range(1, h - 1):
            for x in range(1, w - 1):
                idx = y * w + x
                if bg[idx] or vis_in[idx]:
                    continue
                r, g, b, _ = px[x, y]
                if is_cool_gray_bg(r, g, b, ref, 22, 13):
                    comp = []
                    pq = deque([(x, y)])
                    vis_in[idx] = 1
                    while pq:
                        cx, cy = pq.popleft()
                        comp.append((cx, cy))
                        for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
                            if 0 <= nx < w and 0 <= ny < h:
                                ni = ny * w + nx
                                if not bg[ni] and not vis_in[ni]:
                                    rr, gg, bb, _ = px[nx, ny]
                                    if is_cool_gray_bg(rr, gg, bb, ref, 22, 13):
                                        vis_in[ni] = 1
                                        pq.append((nx, ny))
                    if len(comp) >= 60:
                        for cx, cy in comp:
                            bg[cy * w + cx] = 1

    # Clear marked background pixels
    for y in range(h):
        for x in range(w):
            if bg[y * w + x]:
                px[x, y] = (0, 0, 0, 0)

    # 2-pass defringe to eliminate anti-aliased light-gray speckles and soft halos
    for pass_i in range(2):
        updates = []
        max_d = 54 if pass_i == 0 else 42
        for y in range(h):
            for x in range(w):
                r, g, b, a = px[x, y]
                if a == 0:
                    continue
                near_bg = (
                    (x > 0 and px[x - 1, y][3] == 0)
                    or (x + 1 < w and px[x + 1, y][3] == 0)
                    or (y > 0 and px[x, y - 1][3] == 0)
                    or (y + 1 < h and px[x, y + 1][3] == 0)
                )
                if near_bg:
                    dist = ((r - ref[0]) ** 2 + (g - ref[1]) ** 2 + (b - ref[2]) ** 2) ** 0.5
                    sat = max(r, g, b) - min(r, g, b)
                    if dist < max_d and sat < 24 and b >= r - 6:
                        if dist < 28:
                            updates.append((x, y, (0, 0, 0, 0)))
                        else:
                            na = int(max(0, min(a, (dist - 24) / (max_d - 24) * 255)))
                            updates.append((x, y, (r, g, b, na)))
        for x, y, val in updates:
            px[x, y] = val

    bbox = im.getbbox()
    if bbox:
        im = im.crop(bbox)

    size = 128
    avail = 122
    cw, ch = im.size
    scale = min(avail / max(1, cw), avail / max(1, ch))
    nw, nh = max(1, int(round(cw * scale))), max(1, int(round(ch * scale)))
    res = im.resize((nw, nh), Image.LANCZOS)
    out = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    out.paste(res, ((size - nw) // 2, (size - nh) // 2), res)
    return out


def main():
    flat = [s for row in GRID for s in row]
    assert len(flat) == 20 and len(set(flat)) == 20

    os.makedirs(OUT_DIR, exist_ok=True)
    sheet = Image.open(SRC).convert("RGB")
    ref = sheet.getpixel((6, 6))
    xs, ys = compute_grid_boxes(sheet, ref)

    pad = 10
    tile_w, tile_h = 152, 156
    prev = Image.new("RGBA", (4 * (tile_w + pad) + pad, 5 * (tile_h + pad) + pad), (14, 25, 38, 255))
    draw = ImageDraw.Draw(prev)

    for r in range(5):
        for c in range(4):
            name = GRID[r][c]
            box = (xs[c], ys[r], xs[c + 1], ys[r + 1])
            cell = sheet.crop(box)
            out = extract_icon(cell, ref, clear_pockets=(name in POCKET_ICONS))
            path = os.path.join(OUT_DIR, f"{name}.png")
            out.save(path, optimize=True)

            bx = pad + c * (tile_w + pad)
            by = pad + r * (tile_h + pad)
            prev.alpha_composite(out, (bx + (tile_w - 128) // 2, by + 4))
            draw.text((bx + 6, by + 135), f"({r},{c}) {name}", fill=(255, 226, 148, 255))
            print(f"Saved {path} box={box} ({os.path.getsize(path)} bytes)")

    prev.convert("RGB").save(PREVIEW)
    print(f"Saved preview -> {PREVIEW}")


if __name__ == "__main__":
    main()
