#!/usr/bin/env python3
"""
Extract the generated dieselpunk rivet currency icon into a crisp
96x96 transparent RGBA PNG in public/assets/ui/rivet_icon.png.
"""
import os
from collections import deque
from PIL import Image

SRC = "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/be7e8b46-3340-4461-858e-dd7be70c6e47/rivet_currency_icon_1798335159676.jpg"
OUT = "/home/antigravity/foxwing-alliance/public/assets/ui/rivet_icon.png"
PREVIEW = "/tmp/rivet_preview.png"


def is_bg(r, g, b, ref):
    dr, dg, db = r - ref[0], g - ref[1], b - ref[2]
    dist = (dr * dr + dg * dg + db * db) ** 0.5
    sat = max(r, g, b) - min(r, g, b)
    return dist < 24 and sat < 22


def main():
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    im = Image.open(SRC).convert("RGBA")
    w, h = im.size
    px = im.load()
    corners = [px[4, 4][:3], px[w - 5, 4][:3], px[4, h - 5][:3], px[w - 5, h - 5][:3]]
    ref = tuple(sum(c[i] for c in corners) / 4.0 for i in range(3))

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

    size = 96
    avail = 90
    cw, ch = im.size
    scale = min(avail / max(1, cw), avail / max(1, ch))
    nw, nh = max(1, int(round(cw * scale))), max(1, int(round(ch * scale)))
    res = im.resize((nw, nh), Image.LANCZOS)
    out = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    out.paste(res, ((size - nw) // 2, (size - nh) // 2), res)
    out.save(OUT, optimize=True)
    print(f"Saved {OUT} ({os.path.getsize(OUT)} bytes)")

    # Dark HUD preview showing 96px + 20px + 16px readability
    prev = Image.new("RGBA", (190, 112), (14, 25, 38, 255))
    prev.alpha_composite(out, (8, 8))
    prev.alpha_composite(out.resize((32, 32), Image.LANCZOS), (116, 18))
    prev.alpha_composite(out.resize((18, 18), Image.LANCZOS), (123, 64))
    prev.convert("RGB").save(PREVIEW)
    print(f"Saved preview -> {PREVIEW}")


if __name__ == "__main__":
    main()
