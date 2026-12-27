#!/usr/bin/env python3
"""
Extract the 3 hand-painted bosses from pure white #FFFFFF JPGs into crisp
transparent RGBA PNGs with clean flood-fill background removal, optional
trapped-white pocket cleanup (for metal struts/barrels), and anti-aliased
edge defringing.
"""
import os
from collections import deque
from PIL import Image

ROOT = "/home/antigravity/foxwing-alliance"
ART_DIR = "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/be7e8b46-3340-4461-858e-dd7be70c6e47"
ITEMS = [
    (
        os.path.join(ART_DIR, "boss_leviathan_art_1798391481081.jpg"),
        os.path.join(ROOT, "public/assets/bosses/leviathan.png"),
        384,
        368,
        True,
    ),
    (
        os.path.join(ART_DIR, "boss_wasp_queen_art_1798391481592.jpg"),
        os.path.join(ROOT, "public/assets/bosses/wasp_queen.png"),
        256,
        244,
        False,
    ),
    (
        os.path.join(ART_DIR, "boss_colossus_art_1798391480015.jpg"),
        os.path.join(ROOT, "public/assets/bosses/colossus.png"),
        288,
        274,
        True,
    ),
]
PREVIEW = "/tmp/foxwing_bosses_preview.png"


def is_white_bg(r, g, b, lum_min=234, sat_max=20):
    sat = max(r, g, b) - min(r, g, b)
    lum = (r + g + b) / 3.0
    return lum >= lum_min and sat <= sat_max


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

    if clear_pockets:
        visited = bytearray(bg)
        for y in range(h):
            for x in range(w):
                idx = y * w + x
                if visited[idx]:
                    continue
                r, g, b, _ = px[x, y]
                if r >= 246 and g >= 246 and b >= 246 and (max(r, g, b) - min(r, g, b)) <= 12:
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
                                    if nr >= 238 and ng >= 238 and nb >= 238 and (max(nr, ng, nb) - min(nr, ng, nb)) <= 16:
                                        visited[nidx] = 1
                                        pq.append((nx, ny))
                    if len(comp) >= 16:
                        for cx, cy in comp:
                            bg[cy * w + cx] = 1

    # Remove background and softly defringe outer 1px anti-aliased edge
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
                    px[x, y] = (int(r * 0.7), int(g * 0.7), int(b * 0.7), a)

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
    prev = Image.new("RGBA", (980, 420), (16, 42, 68, 255))
    prev.alpha_composite(outs[0], (14, 18))
    prev.alpha_composite(outs[1], (412, 82))
    prev.alpha_composite(outs[2], (678, 66))
    prev.convert("RGB").save(PREVIEW)
    print(f"Saved preview -> {PREVIEW}")


if __name__ == "__main__":
    main()
