#!/usr/bin/env python3
"""
Extract the painted Alliance Base (512x512) and Allied Outpost (256x256)
from pure white #FFFFFF JPGs into crisp transparent RGBA PNGs with clean
flood-fill background removal, interior trapped-white pocket cleanup (for
structural struts), and anti-aliased edge defringing.
"""
import os
from collections import deque
from PIL import Image

ROOT = "/home/antigravity/foxwing-alliance"
ART_DIR = "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/be7e8b46-3340-4461-858e-dd7be70c6e47"
ITEMS = [
    (
        os.path.join(ART_DIR, "alliance_base_art_1798387039286.jpg"),
        os.path.join(ROOT, "public/assets/structures/alliance_base.png"),
        512,
        492,
        True,
    ),
    (
        os.path.join(ART_DIR, "allied_outpost_art_1798387038780.jpg"),
        os.path.join(ROOT, "public/assets/structures/allied_outpost.png"),
        256,
        244,
        False,
    ),
]
PREVIEW = "/tmp/foxwing_structures_preview.png"


def is_white_bg(r, g, b):
    sat = max(r, g, b) - min(r, g, b)
    lum = (r + g + b) / 3.0
    return lum >= 238 and sat <= 18


def extract_one(src_path, out_path, canvas_size, fit_size, clear_pockets):
    os.makedirs(os.path.dirname(out_path), exist_ok=True)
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

    # Clear pure-white trapped holes inside truss struts / turbine rings
    if clear_pockets:
        visited = bytearray(bg)
        for y in range(h):
            for x in range(w):
                idx = y * w + x
                if visited[idx]:
                    continue
                r, g, b, _ = px[x, y]
                if r >= 248 and g >= 248 and b >= 248:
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
                                    if nr >= 242 and ng >= 242 and nb >= 242 and (max(nr, ng, nb) - min(nr, ng, nb)) <= 12:
                                        visited[nidx] = 1
                                        pq.append((nx, ny))
                    if len(comp) >= 18:
                        for cx, cy in comp:
                            bg[cy * w + cx] = 1

    # Remove background and feather 1px boundary ring to kill white halos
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
                if lum > 195 and sat < 35:
                    a = int(max(0, min(255, (246 - lum) / 51.0 * 255)))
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
    out.save(out_path, optimize=True)
    print(f"Saved {out_path} ({out.size}, {os.path.getsize(out_path)} bytes)")
    return out


def main():
    outs = [extract_one(*item) for item in ITEMS]
    # Dark ocean/sky preview strip
    prev = Image.new("RGBA", (820, 540), (16, 42, 68, 255))
    prev.alpha_composite(outs[0], (14, 14))
    prev.alpha_composite(outs[1], (546, 142))
    prev.convert("RGB").save(PREVIEW)
    print(f"Saved preview -> {PREVIEW}")


if __name__ == "__main__":
    main()
