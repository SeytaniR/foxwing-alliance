#!/usr/bin/env python3
"""
Extract all 32 unique circular porthole skill icons from the 4x8 sheet
1798329002823.jpg using connected-component detection on the full sheet
(zero bleed from neighboring rims!) into crisp 128x128 RGBA PNGs.
"""
import os
from collections import deque
from PIL import Image, ImageDraw

SRC = "/home/antigravity/upload/9a63ade6-9426-472a-94d7-8bd11b599dbd/1798329002823.jpg"
OUT_DIR = "/home/antigravity/foxwing-alliance/public/assets/skills"
PREVIEW = "/tmp/foxwing_32_skills_preview.png"

GRID = [
    ["immelmann_loop", "flash_roll", "smoke_screen", "ember_afterburner"],
    ["flare_decoys", "eagle_focus", "heavy_salvo", "boreal_dome"],
    ["emp_pulse", "auto_turret", "carpet_bomb", "surgical_shot"],
    ["wingman_call", "armored_ram", "napalm_drop", "medkit_drop"],
    ["high_g_sweep", "cloud_cloak", "armor_piercer", "ambush_beacon"],
    ["wing_strafe", "cluster_munition", "supersonic_dive", "rapid_retune"],
    ["iron_bulwark", "shockwave_nova", "cruise_torpedo", "radar_lock"],
    ["rocket_barrage", "shrapnel_flak", "engine_overdrive", "command_aura"],
]


def is_bg(r, g, b, ref):
    dr, dg, db = r - ref[0], g - ref[1], b - ref[2]
    dist = (dr * dr + dg * dg + db * db) ** 0.5
    sat = max(r, g, b) - min(r, g, b)
    return dist < 24 and sat < 22


def find_icon_boxes(sheet):
    # Downscale 2x for fast connected-component icon detection
    w, h = sheet.size
    sw, sh = w // 2, h // 2
    small = sheet.resize((sw, sh), Image.BILINEAR).convert("RGB")
    px = small.load()
    ref = px[4, 4]

    vis = bytearray(sw * sh)
    boxes = []
    for y in range(sh):
        row = y * sw
        for x in range(sw):
            idx = row + x
            if vis[idx]:
                continue
            r, g, b = px[x, y]
            if is_bg(r, g, b, ref):
                vis[idx] = 1
                continue
            q = deque([(x, y)])
            vis[idx] = 1
            x0 = x1 = x
            y0 = y1 = y
            cnt = 0
            while q:
                cx, cy = q.popleft()
                cnt += 1
                if cx < x0: x0 = cx
                if cx > x1: x1 = cx
                if cy < y0: y0 = cy
                if cy > y1: y1 = cy
                for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
                    if 0 <= nx < sw and 0 <= ny < sh:
                        ni = ny * sw + nx
                        if not vis[ni]:
                            rr, gg, bb = px[nx, ny]
                            if not is_bg(rr, gg, bb, ref):
                                vis[ni] = 1
                                q.append((nx, ny))
            if cnt > 4000:
                # Expand by 4px on full-res for clean anti-aliased edge margin
                boxes.append((
                    max(0, x0 * 2 - 4),
                    max(0, y0 * 2 - 4),
                    min(w, x1 * 2 + 6),
                    min(h, y1 * 2 + 6),
                ))

    assert len(boxes) == 32, f"Expected 32 icon components, found {len(boxes)}"
    # Sort into 8 rows by center-y, then 4 columns by center-x
    boxes.sort(key=lambda b: (b[1] + b[3]) * 0.5)
    grid_boxes = []
    for r in range(8):
        row_b = sorted(boxes[r * 4:(r + 1) * 4], key=lambda b: (b[0] + b[2]) * 0.5)
        grid_boxes.append(row_b)
    return grid_boxes


def extract_icon(cell, ref):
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
        if is_bg(r, g, b, ref):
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
                dist = ((r - ref[0]) ** 2 + (g - ref[1]) ** 2 + (b - ref[2]) ** 2) ** 0.5
                if dist < 44:
                    a = int(max(0, min(255, (dist - 16) / 28.0 * 255)))
                    px[x, y] = (r, g, b, a)

    bbox = im.getbbox()
    if bbox:
        im = im.crop(bbox)

    size = 128
    avail = 124
    cw, ch = im.size
    scale = min(avail / max(1, cw), avail / max(1, ch))
    nw, nh = max(1, int(round(cw * scale))), max(1, int(round(ch * scale)))
    res = im.resize((nw, nh), Image.LANCZOS)
    out = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    out.paste(res, ((size - nw) // 2, (size - nh) // 2), res)
    return out


def main():
    flat = [s for row in GRID for s in row]
    assert len(flat) == 32 and len(set(flat)) == 32, "Skill IDs must be 32 unique entries!"

    os.makedirs(OUT_DIR, exist_ok=True)
    sheet = Image.open(SRC).convert("RGB")
    ref = sheet.getpixel((6, 6))
    grid_boxes = find_icon_boxes(sheet)

    pad = 10
    tile_w, tile_h = 148, 154
    prev = Image.new("RGBA", (4 * (tile_w + pad) + pad, 8 * (tile_h + pad) + pad), (14, 25, 38, 255))
    draw = ImageDraw.Draw(prev)

    for r in range(8):
        for c in range(4):
            name = GRID[r][c]
            box = grid_boxes[r][c]
            cell = sheet.crop(box)
            out = extract_icon(cell, ref)
            path = os.path.join(OUT_DIR, f"{name}.png")
            out.save(path, optimize=True)

            bx = pad + c * (tile_w + pad)
            by = pad + r * (tile_h + pad)
            prev.alpha_composite(out, (bx + (tile_w - 128) // 2, by + 4))
            draw.text((bx + 6, by + 134), f"({r},{c}) {name}", fill=(255, 226, 148, 255))
            print(f"Saved {path} box={box} ({os.path.getsize(path)} bytes)")

    prev.convert("RGB").save(PREVIEW)
    print(f"Saved preview -> {PREVIEW}")


if __name__ == "__main__":
    main()
