#!/usr/bin/env python3
"""
Extract the 4 hero portraits (fox, wolf, eagle, owl) from the attached 2x2 sheet
into transparent circular-friendly PNGs in public/assets/heroes/.
"""
import os
from collections import deque
from PIL import Image

SRC = "/home/antigravity/upload/c68c254d-f08e-466c-8dc7-c0d86b7617f1/Gemini_Generated_Image.jpeg"
OUT_DIR = "/home/antigravity/foxwing-alliance/public/assets/heroes"
PREVIEW = "/tmp/foxwing_heroes_preview.png"


def is_bg_pixel(r, g, b, ref):
    dr = r - ref[0]
    dg = g - ref[1]
    db = b - ref[2]
    dist = (dr * dr + dg * dg + db * db) ** 0.5
    sat = max(r, g, b) - min(r, g, b)
    return dist < 24 and sat < 22


def extract_portrait(cell):
    im = cell.convert("RGBA")
    w, h = im.size
    px = im.load()

    # Sample corner average color as exact light blue-gray background reference
    corners = [px[4, 4][:3], px[w - 5, 4][:3], px[4, h - 5][:3], px[w - 5, h - 5][:3]]
    ref = (
        sum(c[0] for c in corners) / 4.0,
        sum(c[1] for c in corners) / 4.0,
        sum(c[2] for c in corners) / 4.0,
    )

    bg = bytearray(w * h)
    q = deque()

    def try_seed(x, y):
        idx = y * w + x
        if bg[idx]:
            return
        r, g, b, _ = px[x, y]
        if is_bg_pixel(r, g, b, ref):
            bg[idx] = 1
            q.append((x, y))

    for x in range(w):
        try_seed(x, 0)
        try_seed(x, h - 1)
    for y in range(h):
        try_seed(0, y)
        try_seed(w - 1, y)

    while q:
        x, y = q.popleft()
        if x > 0: try_seed(x - 1, y)
        if x + 1 < w: try_seed(x + 1, y)
        if y > 0: try_seed(x, y - 1)
        if y + 1 < h: try_seed(x, y + 1)

    # Clear enclosed neutral light-gray pockets (e.g. gap between owl's arm & scarf)
    for y in range(h):
        for x in range(w):
            idx = y * w + x
            if bg[idx]:
                continue
            r, g, b, _ = px[x, y]
            dr = r - ref[0]
            dg = g - ref[1]
            db = b - ref[2]
            dist = (dr * dr + dg * dg + db * db) ** 0.5
            sat = max(r, g, b) - min(r, g, b)
            if dist < 14 and sat < 12 and r > 185 and y < int(h * 0.78):
                bg[idx] = 1

    # Clear background + soft anti-aliased edge feathering
    for y in range(h):
        for x in range(w):
            idx = y * w + x
            if bg[idx]:
                px[x, y] = (0, 0, 0, 0)
                continue
            near_bg = (
                (x > 0 and bg[idx - 1]) or (x + 1 < w and bg[idx + 1]) or
                (y > 0 and bg[idx - w]) or (y + 1 < h and bg[idx + w])
            )
            if near_bg:
                r, g, b, _ = px[x, y]
                dist = ((r - ref[0]) ** 2 + (g - ref[1]) ** 2 + (b - ref[2]) ** 2) ** 0.5
                if dist < 44:
                    alpha = int(max(0, min(255, (dist - 16) / 28.0 * 255)))
                    px[x, y] = (r, g, b, alpha)

    bbox = im.getbbox()
    if bbox:
        im = im.crop(bbox)

    # Fit cleanly inside 256x256 square aligned toward bottom-center
    cw, ch = im.size
    size = 256
    avail = 240
    scale = min(avail / max(1, cw), avail / max(1, ch))
    nw, nh = max(1, int(round(cw * scale))), max(1, int(round(ch * scale)))
    res = im.resize((nw, nh), Image.LANCZOS)
    out = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    out.paste(res, ((size - nw) // 2, size - nh - 6), res)
    return out


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    sheet = Image.open(SRC)
    w, h = sheet.size
    hw, hh = w // 2, h // 2
    quadrants = [
        ("fox",   sheet.crop((0, 0, hw, hh))),
        ("wolf",  sheet.crop((hw, 0, w, hh))),
        ("eagle", sheet.crop((0, hh, hw, h))),
        ("owl",   sheet.crop((hw, hh, w, h))),
    ]

    prev = Image.new("RGBA", (4 * 268 + 16, 280), (18, 38, 60, 255))
    for i, (name, cell) in enumerate(quadrants):
        out = extract_portrait(cell)
        path = os.path.join(OUT_DIR, f"{name}.png")
        out.save(path, optimize=True)
        prev.alpha_composite(out, (8 + i * 268, 12))
        print(f"Saved {path} ({os.path.getsize(path)} bytes)")

    prev.convert("RGB").save(PREVIEW)
    print(f"Saved preview -> {PREVIEW}")


if __name__ == "__main__":
    main()
