#!/usr/bin/env python3
"""Extract transparent PNG sprites for Iron Vault Airship Mega Boss (v0.24.0-alpha).

Uses pure Pillow border flood-fill BFS for white background removal so bright
interior highlights (silver ore bars, cyan coils, amber lenses) stay opaque.
"""
from collections import deque
from pathlib import Path
from PIL import Image

OUT_DIR = Path("public/assets/bosses")
OUT_DIR.mkdir(parents=True, exist_ok=True)

P1_SRC = Path("/home/antigravity/upload/8d62c538-7186-418b-95a7-202303f9dfe4/1798534856546.jpg")
P2_SRC = Path(
    "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/"
    "be7e8b46-3340-4461-858e-dd7be70c6e47/airship_p2_art_1798534150143.jpg"
)
PARTS_SRC = Path("/home/antigravity/upload/8d62c538-7186-418b-95a7-202303f9dfe4/1798534888871.jpg")


def flood_fill_white(img: Image.Image, thr: int = 238, soft: int = 208) -> Image.Image:
    im = img.convert("RGBA")
    w, h = im.size
    px = im.load()

    def is_bg_cand(x: int, y: int) -> bool:
        r, g, b, _ = px[x, y]
        return r >= thr and g >= thr and b >= thr and (max(r, g, b) - min(r, g, b)) <= 24

    visited = bytearray(w * h)
    q: deque[tuple[int, int]] = deque()
    for x in range(w):
        for y in (0, h - 1):
            idx = y * w + x
            if not visited[idx] and is_bg_cand(x, y):
                visited[idx] = 1
                q.append((x, y))
    for y in range(h):
        for x in (0, w - 1):
            idx = y * w + x
            if not visited[idx] and is_bg_cand(x, y):
                visited[idx] = 1
                q.append((x, y))

    while q:
        cx, cy = q.popleft()
        px[cx, cy] = (px[cx, cy][0], px[cx, cy][1], px[cx, cy][2], 0)
        if cx > 0:
            i = cy * w + (cx - 1)
            if not visited[i] and is_bg_cand(cx - 1, cy):
                visited[i] = 1
                q.append((cx - 1, cy))
        if cx + 1 < w:
            i = cy * w + (cx + 1)
            if not visited[i] and is_bg_cand(cx + 1, cy):
                visited[i] = 1
                q.append((cx + 1, cy))
        if cy > 0:
            i = (cy - 1) * w + cx
            if not visited[i] and is_bg_cand(cx, cy - 1):
                visited[i] = 1
                q.append((cx, cy - 1))
        if cy + 1 < h:
            i = (cy + 1) * w + cx
            if not visited[i] and is_bg_cand(cx, cy + 1):
                visited[i] = 1
                q.append((cx, cy + 1))

    # 1px anti-alias feathering on neutral bright pixels bordering removed background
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
    return im


def trim_and_save(im: Image.Image, out_path: Path, max_dim: int, pad: int = 8) -> Image.Image:
    w, h = im.size
    alpha = im.split()[3]
    bbox = alpha.point(lambda a: 255 if a > 12 else 0).getbbox()
    assert bbox is not None, f"Empty image for {out_path}"
    x0, y0, x1, y1 = max(0, bbox[0] - pad), max(0, bbox[1] - pad), min(w, bbox[2] + pad), min(h, bbox[3] + pad)
    crop = im.crop((x0, y0, x1, y1))
    scale = min(1.0, max_dim / max(crop.width, crop.height))
    if scale < 1.0:
        crop = crop.resize((max(1, round(crop.width * scale)), max(1, round(crop.height * scale))), Image.Resampling.LANCZOS)
    crop.save(out_path, optimize=True)
    return crop


def clean_and_locate_white_holes(im: Image.Image, min_area: int = 120) -> list[tuple[float, float, int]]:
    w, h = im.size
    px = im.load()
    seen = bytearray(w * h)
    holes = []
    for y in range(h):
        for x in range(w):
            i = y * w + x
            if seen[i]:
                continue
            r, g, b, a = px[x, y]
            if a > 200 and r >= 244 and g >= 244 and b >= 244:
                q: deque[tuple[int, int]] = deque([(x, y)])
                seen[i] = 1
                pts = []
                while q:
                    cx, cy = q.popleft()
                    pts.append((cx, cy))
                    for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
                        if 0 <= nx < w and 0 <= ny < h:
                            ni = ny * w + nx
                            if not seen[ni]:
                                nr, ng, nb, na = px[nx, ny]
                                if na > 200 and nr >= 244 and ng >= 244 and nb >= 244:
                                    seen[ni] = 1
                                    q.append((nx, ny))
                if len(pts) >= min_area:
                    mx = sum(p[0] for p in pts) / len(pts)
                    my = sum(p[1] for p in pts) / len(pts)
                    holes.append((round(mx / w, 4), round(my / h, 4), len(pts)))
                    for hx, hy in pts:
                        hr, hg, hb, _ = px[hx, hy]
                        px[hx, hy] = (hr, hg, hb, 0)
    return holes


def find_gear_center_norm(im: Image.Image) -> tuple[float, float]:
    w, h = im.size
    px = im.load()
    spans = []
    for y in range(int(h * 0.25), h):
        xs = [x for x in range(w) if px[x, y][3] > 24]
        spans.append((len(xs), y, (sum(xs) / len(xs)) if xs else w * 0.5))
    best_span = max(t[0] for t in spans)
    near = [(y, mx) for sp, y, mx in spans if sp >= best_span * 0.96]
    cy = sum(t[0] for t in near) / len(near)
    cx = sum(t[1] for t in near) / len(near)
    return (round(cx / w, 4), round(cy / h, 4))


def split_parts_sheet(img: Image.Image) -> list[Image.Image]:
    rgba = flood_fill_white(img, thr=238, soft=208)
    w, h = rgba.size
    px = rgba.load()
    segs = []
    in_seg = False
    x0 = 0
    for x in range(w):
        cnt = sum(1 for y in range(0, h, 2) if px[x, y][3] > 24)
        has = cnt > 8
        if has and not in_seg:
            in_seg = True
            x0 = x
        elif not has and in_seg:
            in_seg = False
            if x - x0 > 60:
                segs.append((x0, x))
    if in_seg and w - x0 > 60:
        segs.append((x0, w))
    print(f"Found {len(segs)} parts: {segs}")
    assert len(segs) == 3, f"Expected 3 parts, got {len(segs)}"
    return [rgba.crop((max(0, a - 8), 0, min(w, b + 8), h)) for a, b in segs]


def main() -> None:
    p1 = trim_and_save(flood_fill_white(Image.open(P1_SRC)), OUT_DIR / "airship_p1.png", 512, 8)
    print(f"airship_p1.png: {p1.size}, aspect w/h={p1.width/p1.height:.4f}")

    p2_raw = trim_and_save(flood_fill_white(Image.open(P2_SRC)), OUT_DIR / "airship_p2.png", 512, 8)
    holes = clean_and_locate_white_holes(p2_raw, min_area=120)
    p2_raw.save(OUT_DIR / "airship_p2.png", optimize=True)
    print(f"airship_p2.png: {p2_raw.size}, aspect w/h={p2_raw.width/p2_raw.height:.4f}, corner_holes={holes}")

    left, center, right = split_parts_sheet(Image.open(PARTS_SRC))
    tc = trim_and_save(left, OUT_DIR / "airship_turret_center.png", 256, 6)
    print(f"airship_turret_center.png: {tc.size}, gear_pivot={find_gear_center_norm(tc)}")

    tk = trim_and_save(center, OUT_DIR / "airship_turret_corner.png", 192, 6)
    print(f"airship_turret_corner.png: {tk.size}, gear_pivot={find_gear_center_norm(tk)}")

    ms = trim_and_save(right, OUT_DIR / "airship_missile.png", 160, 6)
    print(f"airship_missile.png: {ms.size}")


if __name__ == "__main__":
    main()
