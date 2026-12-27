#!/usr/bin/env python3
"""
Extract both user-supplied hand-painted Iron Starfish sprites (Phase 1 cannons +
Phase 2 battle-scarred flamethrowers) into true-hub-centered 256x256 RGBA PNGs
so 60 FPS radial rotation has zero wobble.
"""
import math
import os
from collections import deque
from PIL import Image, ImageDraw

ROOT = "/home/antigravity/foxwing-alliance"
UPLOAD_DIR = "/home/antigravity/upload/edce4245-d25a-40ee-9a1e-e1ee8d9df6f6"
OUT_DIR = os.path.join(ROOT, "public/assets/bosses")

ITEMS = [
    ("starfish", os.path.join(UPLOAD_DIR, "1798404536883.jpg"), 256, 244),
    ("starfish_p2", os.path.join(UPLOAD_DIR, "1798404590827.jpg"), 256, 244),
]


def is_white_bg(r, g, b, lum_min=234, sat_max=20):
    sat = max(r, g, b) - min(r, g, b)
    lum = (r + g + b) / 3.0
    return lum >= lum_min and sat <= sat_max


def extract_star(name, src_path, canvas_size, fit_diam):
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

    # Clear trapped white pockets (between rivets/struts/pipes)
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

    # Remove background & defringe outer 1px anti-aliased edge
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
    x0, y0, x1, y1 = bbox
    cx = w * 0.5
    cy = h * 0.5
    true_r = max(cy - y0, y1 - cy, cx - x0, x1 - cx)
    # Pad slightly so nothing clips when scaling to fit_diam
    crop_half = true_r * (canvas_size / fit_diam)

    # Paste onto symmetric square canvas centered precisely at (cx, cy)
    sq_size = int(round(crop_half * 2))
    sq = Image.new("RGBA", (sq_size, sq_size), (0, 0, 0, 0))
    paste_x = int(round(crop_half - cx))
    paste_y = int(round(crop_half - cy))
    sq.paste(im, (paste_x, paste_y), im)

    out = sq.resize((canvas_size, canvas_size), Image.LANCZOS)
    out_path = os.path.join(OUT_DIR, f"{name}.png")
    out.save(out_path, optimize=True)
    print(f"Saved {out_path} ({out.size}, {os.path.getsize(out_path)} bytes) hub=({cx:.1f},{cy:.1f}) r={true_r:.1f}")
    return out


def main():
    outs = [extract_star(*item) for item in ITEMS]
    prev = Image.new("RGB", (560, 290), (14, 34, 54))
    draw = ImageDraw.Draw(prev)
    for idx, (name, im) in enumerate(zip(("starfish", "starfish_p2"), outs)):
        sz = im.size[0]
        bg = Image.new("RGBA", (sz, sz), (18, 42, 66, 255))
        bg.alpha_composite(im)
        d = ImageDraw.Draw(bg)
        c = sz * 0.5
        # Concentric radius rings at 0.34, 0.38, 0.43, 0.47 of canvas size
        for frac, col in ((0.18, (255, 255, 120, 140)), (0.35, (120, 255, 220, 160)), (0.43, (255, 160, 80, 180)), (0.475, (255, 90, 90, 200))):
            rr = sz * frac
            d.ellipse([c - rr, c - rr, c + rr, c + rr], outline=col, width=1)
        # 5 radial arm guidelines (k*72° - 90°)
        for k in range(5):
            a = math.radians(-90 + k * 72)
            d.line([(c, c), (c + math.cos(a) * sz * 0.49, c + math.sin(a) * sz * 0.49)], fill=(255, 230, 80, 180), width=1)
        d.line([(c - 10, c), (c + 10, c)], fill=(255, 50, 50, 255), width=1)
        d.line([(c, c - 10), (c, c + 10)], fill=(255, 50, 50, 255), width=1)
        ox = 16 + idx * 272
        prev.paste(bg.convert("RGB"), (ox, 22))
        draw.text((ox, 5), f"{name} ({sz}x{sz})", fill=(255, 230, 140))
    prev.save("/tmp/starfish_grid.png")
    print("Saved /tmp/starfish_grid.png")


if __name__ == "__main__":
    main()
