#!/usr/bin/env python3
"""
Extract all 16 hero portraits from the four 2x2 sheets into grounded
bottom-flush 256x256 RGBA PNGs in public/assets/heroes/.
"""
import os
from collections import deque
from PIL import Image, ImageDraw

OUT_DIR = "/home/antigravity/foxwing-alliance/public/assets/heroes"
PREVIEW = "/tmp/foxwing_16_heroes_preview.png"

SHEETS = [
    (
        "/home/antigravity/upload/c68c254d-f08e-466c-8dc7-c0d86b7617f1/Gemini_Generated_Image.jpeg",
        ["fox", "wolf", "eagle", "owl"],
    ),
    (
        "/home/antigravity/upload/d6e58d8a-bad1-4bd8-ad43-7166ef189a11/1798327402026.jpg",
        ["fox_2", "wolf_2", "eagle_2", "owl_2"],
    ),
    (
        "/home/antigravity/upload/d6e58d8a-bad1-4bd8-ad43-7166ef189a11/1798327416994.jpg",
        ["fox_3", "wolf_3", "eagle_3", "owl_3"],
    ),
    (
        "/home/antigravity/upload/d6e58d8a-bad1-4bd8-ad43-7166ef189a11/1798327430189.jpg",
        ["fox_4", "wolf_4", "eagle_4", "owl_4"],
    ),
]


def is_bg_pixel(r, g, b, ref):
    dr = r - ref[0]
    dg = g - ref[1]
    db = b - ref[2]
    dist = (dr * dr + dg * dg + db * db) ** 0.5
    sat = max(r, g, b) - min(r, g, b)
    return dist < 22 and sat < 20


EXTRA_POCKET_SEEDS = {
    "owl": [(180, 105)],
    "fox_4": [(90, 145)],
}


def clear_pockets(out, ref, seeds):
    w, h = out.size
    px = out.load()
    bg = bytearray(w * h)
    q = deque()

    def try_seed(x, y):
        if x < 0 or y < 0 or x >= w or y >= h:
            return
        idx = y * w + x
        if bg[idx]:
            return
        r, g, b, a = px[x, y]
        if a > 0 and is_bg_pixel(r, g, b, ref):
            bg[idx] = 1
            q.append((x, y))

    for sx, sy in seeds:
        try_seed(sx, sy)

    while q:
        x, y = q.popleft()
        try_seed(x - 1, y)
        try_seed(x + 1, y)
        try_seed(x, y - 1)
        try_seed(x, y + 1)

    for y in range(h):
        for x in range(w):
            idx = y * w + x
            if bg[idx]:
                px[x, y] = (0, 0, 0, 0)
                continue
            r, g, b, a = px[x, y]
            if a == 0:
                continue
            near_bg = (
                (x > 0 and bg[idx - 1])
                or (x + 1 < w and bg[idx + 1])
                or (y > 0 and bg[idx - w])
                or (y + 1 < h and bg[idx + w])
            )
            if near_bg:
                dist = ((r - ref[0]) ** 2 + (g - ref[1]) ** 2 + (b - ref[2]) ** 2) ** 0.5
                if dist < 44:
                    alpha = int(max(0, min(a, (dist - 16) / 28.0 * 255)))
                    px[x, y] = (r, g, b, alpha)


def extract_portrait(cell, name=""):
    # Trim 4px inner inset so quadrant seam pixels never bleed in
    cw0, ch0 = cell.size
    inset = 4
    im = cell.crop((inset, inset, max(inset + 1, cw0 - inset), max(inset + 1, ch0 - inset))).convert("RGBA")
    w, h = im.size
    px = im.load()

    # Sample corner average color as background reference
    corners = [
        px[3, 3][:3],
        px[w - 4, 3][:3],
        px[3, h - 4][:3],
        px[w - 4, h - 4][:3],
    ]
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

    # 4-connected border flood-fill ONLY (preserves white fur/feathers!)
    for x in range(w):
        try_seed(x, 0)
        try_seed(x, h - 1)
    for y in range(h):
        try_seed(0, y)
        try_seed(w - 1, y)

    while q:
        x, y = q.popleft()
        if x > 0:
            try_seed(x - 1, y)
        if x + 1 < w:
            try_seed(x + 1, y)
        if y > 0:
            try_seed(x, y - 1)
        if y + 1 < h:
            try_seed(x, y + 1)

    # Clear background + soft 1px anti-aliased edge feathering
    for y in range(h):
        for x in range(w):
            idx = y * w + x
            if bg[idx]:
                px[x, y] = (0, 0, 0, 0)
                continue
            near_bg = (
                (x > 0 and bg[idx - 1])
                or (x + 1 < w and bg[idx + 1])
                or (y > 0 and bg[idx - w])
                or (y + 1 < h and bg[idx + w])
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

    # Scale to fit 246x250 inside 256x256 and anchor FLUSH to bottom edge (0px bottom gap)
    cw, ch = im.size
    size = 256
    max_w, max_h = 246, 250
    scale = min(max_w / max(1, cw), max_h / max(1, ch))
    nw, nh = max(1, int(round(cw * scale))), max(1, int(round(ch * scale)))
    res = im.resize((nw, nh), Image.LANCZOS)
    out = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    out.paste(res, ((size - nw) // 2, size - nh), res)
    if name in EXTRA_POCKET_SEEDS:
        clear_pockets(out, ref, EXTRA_POCKET_SEEDS[name])
    return out


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    # 4 columns (species) x 4 rows (sheets) inside framed dark navy boxes
    cell_w, cell_h = 264, 264
    pad = 12
    prev = Image.new("RGBA", (4 * (cell_w + pad) + pad, 4 * (cell_h + pad) + pad), (10, 18, 28, 255))
    draw = ImageDraw.Draw(prev)

    for row_idx, (src, names) in enumerate(SHEETS):
        sheet = Image.open(src)
        w, h = sheet.size
        hw, hh = w // 2, h // 2
        quads = [
            sheet.crop((0, 0, hw, hh)),
            sheet.crop((hw, 0, w, hh)),
            sheet.crop((0, hh, hw, h)),
            sheet.crop((hw, hh, w, h)),
        ]
        for col_idx, (name, cell) in enumerate(zip(names, quads)):
            out = extract_portrait(cell, name)
            path = os.path.join(OUT_DIR, f"{name}.png")
            out.save(path, optimize=True)

            bx = pad + col_idx * (cell_w + pad)
            by = pad + row_idx * (cell_h + pad)
            draw.rectangle([bx, by, bx + cell_w, by + cell_h], fill=(20, 34, 50, 255), outline=(214, 174, 96, 255), width=2)
            # Paste flush to bottom of inner frame
            prev.alpha_composite(out, (bx + (cell_w - 256) // 2, by + cell_h - 256))
            draw.text((bx + 8, by + 6), name, fill=(255, 226, 148, 255))
            print(f"Saved {path} ({os.path.getsize(path)} bytes)")

    prev.convert("RGB").save(PREVIEW)
    print(f"Saved preview -> {PREVIEW}")


if __name__ == "__main__":
    main()
