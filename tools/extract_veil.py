#!/usr/bin/env python3
"""Extract transparent PNG sprites for 'O Veu' (Veil Dimension, v0.25.0-alpha).

- veil_arena_center.png: border white flood-fill + 1px feathering.
- veil_wormhole.png: border black flood-fill + smooth outer alpha fade
  so the dark central abyss, gears, and crystals remain 100% solid.
"""
from collections import deque
from pathlib import Path
from PIL import Image

OUT_DIR = Path("public/assets/veil")
OUT_DIR.mkdir(parents=True, exist_ok=True)

ARENA_SRC = Path("/home/antigravity/upload/01c55269-108a-4101-8d8d-721af18112f9/1798555642767.jpg")
WORMHOLE_SRC = Path("/home/antigravity/upload/01c55269-108a-4101-8d8d-721af18112f9/1798555635381.jpg")


def extract_white_bg(img: Image.Image, out_path: Path, size: int = 512, thr: int = 238, soft: int = 208) -> None:
    im = img.convert("RGBA")
    if max(im.size) > 1024:
        im.thumbnail((1024, 1024), Image.Resampling.LANCZOS)
    w, h = im.size
    px = im.load()

    def is_bg(x: int, y: int) -> bool:
        r, g, b, _ = px[x, y]
        return r >= thr and g >= thr and b >= thr and (max(r, g, b) - min(r, g, b)) <= 24

    visited = bytearray(w * h)
    q: deque[tuple[int, int]] = deque()
    for x in range(w):
        for y in (0, h - 1):
            if is_bg(x, y):
                visited[y * w + x] = 1
                q.append((x, y))
    for y in range(h):
        for x in (0, w - 1):
            idx = y * w + x
            if not visited[idx] and is_bg(x, y):
                visited[idx] = 1
                q.append((x, y))
    while q:
        cx, cy = q.popleft()
        r, g, b, _ = px[cx, cy]
        px[cx, cy] = (r, g, b, 0)
        for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
            if 0 <= nx < w and 0 <= ny < h:
                ni = ny * w + nx
                if not visited[ni] and is_bg(nx, ny):
                    visited[ni] = 1
                    q.append((nx, ny))

    for y in range(1, h - 1):
        row = y * w
        for x in range(1, w - 1):
            if visited[row + x]:
                continue
            if visited[row + x - 1] or visited[row + x + 1] or visited[row - w + x] or visited[row + w + x]:
                r, g, b, _ = px[x, y]
                lum = (r + g + b) / 3.0
                sat = max(r, g, b) - min(r, g, b)
                if lum >= soft and sat <= 26:
                    a = int(max(0, min(255, (thr - lum) / max(1, (thr - soft)) * 255)))
                    px[x, y] = (r, g, b, a)

    alpha = im.split()[3]
    bbox = alpha.point(lambda a: 255 if a > 12 else 0).getbbox()
    if bbox:
        pad = 10
        im = im.crop((max(0, bbox[0] - pad), max(0, bbox[1] - pad), min(w, bbox[2] + pad), min(h, bbox[3] + pad)))
    im.thumbnail((size, size), Image.Resampling.LANCZOS)
    im.save(out_path, optimize=True)
    print(f"{out_path.name}: {im.size}")


def extract_wormhole_black_bg(img: Image.Image, out_path: Path, size: int = 512) -> None:
    """Remove only border-connected dark pixels with smooth glow fade; keep dark inner abyss opaque."""
    im = img.convert("RGBA")
    if max(im.size) > 1024:
        im.thumbnail((1024, 1024), Image.Resampling.LANCZOS)
    w, h = im.size
    px = im.load()

    def is_outer_dark(x: int, y: int) -> bool:
        r, g, b, _ = px[x, y]
        return max(r, g, b) <= 22

    # BFS from outer edges for near-black pixels
    visited = bytearray(w * h)
    q: deque[tuple[int, int]] = deque()
    for x in range(w):
        for y in (0, h - 1):
            if is_outer_dark(x, y):
                visited[y * w + x] = 1
                q.append((x, y))
    for y in range(h):
        for x in (0, w - 1):
            idx = y * w + x
            if not visited[idx] and is_outer_dark(x, y):
                visited[idx] = 1
                q.append((x, y))
    while q:
        cx, cy = q.popleft()
        for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
            if 0 <= nx < w and 0 <= ny < h:
                ni = ny * w + nx
                if not visited[ni] and is_outer_dark(nx, ny):
                    visited[ni] = 1
                    q.append((nx, ny))

    # Outer radial soft feather outside radius 0.41*w while preserving inner abyss center (r < 0.25*w)
    cx0, cy0 = w * 0.5, h * 0.5
    max_r = min(w, h) * 0.48
    for y in range(h):
        row = y * w
        dy = y - cy0
        for x in range(w):
            r, g, b, _ = px[x, y]
            dist = (dy * dy + (x - cx0) * (x - cx0)) ** 0.5
            if visited[row + x]:
                px[x, y] = (r, g, b, 0)
            elif dist > max_r * 0.72:
                # Feather dim purple/black halo outside outer brass ring smoothly into transparency
                peak = max(r, g, b)
                if peak < 78:
                    fade = max(0.0, min(1.0, (peak - 18) / 60.0))
                    edge_fade = max(0.0, min(1.0, (max_r - dist) / (max_r * 0.14)))
                    px[x, y] = (r, g, b, int(255 * min(1.0, fade * 0.9 + edge_fade * 0.4)))

    im.thumbnail((size, size), Image.Resampling.LANCZOS)
    im.save(out_path, optimize=True)
    print(f"{out_path.name}: {im.size}")


if __name__ == "__main__":
    extract_white_bg(Image.open(ARENA_SRC), OUT_DIR / "veil_arena_center.png", 512)
    extract_wormhole_black_bg(Image.open(WORMHOLE_SRC), OUT_DIR / "veil_wormhole.png", 512)
