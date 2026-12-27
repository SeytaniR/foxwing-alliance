"""Extract 12 hand-painted dieselpunk item icons from three 2x2 sheets into public/assets/items/ (pure PIL)."""
from collections import deque
from pathlib import Path
from PIL import Image

UPLOAD_DIR = Path("/home/antigravity/upload/0b5101f6-451e-4e7a-b226-a61bcdf261bb")
OUT_DIR = Path("/home/antigravity/foxwing-alliance/public/assets/items")
OUT_DIR.mkdir(parents=True, exist_ok=True)

SHEETS = [
    ("1798408830682.jpg", ["ore_diamond", "ore_gold", "ore_silver", "ore_bronze"]),
    ("1798408838640.jpg", ["crystal_core", "reinforced_metal", "welding_kit", "carbon_fiber"]),
    ("1798408821033.jpg", ["ammo_diamond", "ammo_gold", "ammo_silver", "ammo_bronze"]),
]


def remove_exterior_white(img: Image.Image) -> Image.Image:
    # Work at <= 512px for crisp speed and clean downsampling
    if max(img.width, img.height) > 512:
        sc = 512.0 / max(img.width, img.height)
        img = img.resize((round(img.width * sc), round(img.height * sc)), Image.Resampling.LANCZOS)
    rgba = img.convert("RGBA")
    w, h = rgba.size
    px = rgba.load()

    def is_bg(x: int, y: int) -> bool:
        r, g, b, _ = px[x, y]
        return r > 236 and g > 236 and b > 236 and abs(r - g) < 18 and abs(g - b) < 18 and abs(r - b) < 18

    visited = bytearray(w * h)
    q: deque[tuple[int, int]] = deque()
    for x in range(w):
        if is_bg(x, 0):
            visited[x] = 1; q.append((x, 0))
        if is_bg(x, h - 1):
            visited[(h - 1) * w + x] = 1; q.append((x, h - 1))
    for y in range(h):
        if not visited[y * w] and is_bg(0, y):
            visited[y * w] = 1; q.append((0, y))
        if not visited[y * w + w - 1] and is_bg(w - 1, y):
            visited[y * w + w - 1] = 1; q.append((w - 1, y))

    while q:
        cx, cy = q.popleft()
        if cx > 0:
            i = cy * w + (cx - 1)
            if not visited[i] and is_bg(cx - 1, cy):
                visited[i] = 1; q.append((cx - 1, cy))
        if cx + 1 < w:
            i = cy * w + (cx + 1)
            if not visited[i] and is_bg(cx + 1, cy):
                visited[i] = 1; q.append((cx + 1, cy))
        if cy > 0:
            i = (cy - 1) * w + cx
            if not visited[i] and is_bg(cx, cy - 1):
                visited[i] = 1; q.append((cx, cy - 1))
        if cy + 1 < h:
            i = (cy + 1) * w + cx
            if not visited[i] and is_bg(cx, cy + 1):
                visited[i] = 1; q.append((cx, cy + 1))

    for y in range(h):
        row = y * w
        for x in range(w):
            if visited[row + x]:
                r, g, b, _ = px[x, y]
                px[x, y] = (r, g, b, 0)
            else:
                near = (
                    (x > 0 and visited[row + x - 1])
                    or (x + 1 < w and visited[row + x + 1])
                    or (y > 0 and visited[row - w + x])
                    or (y + 1 < h and visited[row + w + x])
                )
                if near:
                    r, g, b, _ = px[x, y]
                    lum = (r + g + b) / 3.0
                    sat = max(r, g, b) - min(r, g, b)
                    if lum > 185 and sat < 35:
                        a = int(max(0, min(255, (252.0 - lum) * 3.8)))
                        px[x, y] = (r, g, b, a)
    return rgba


def crop_and_fit(img: Image.Image, target_box: int = 116, canvas_size: int = 128) -> Image.Image:
    bbox = img.point(lambda p: p if p > 16 else 0).split()[3].getbbox()
    if not bbox:
        return Image.new("RGBA", (canvas_size, canvas_size), (0, 0, 0, 0))
    pad = 4
    x0, y0, x1, y1 = bbox
    cropped = img.crop((max(0, x0 - pad), max(0, y0 - pad), min(img.width, x1 + pad), min(img.height, y1 + pad)))
    scale = min(target_box / cropped.width, target_box / cropped.height)
    nw, nh = max(1, round(cropped.width * scale)), max(1, round(cropped.height * scale))
    resized = cropped.resize((nw, nh), Image.Resampling.LANCZOS)
    out = Image.new("RGBA", (canvas_size, canvas_size), (0, 0, 0, 0))
    out.paste(resized, ((canvas_size - nw) // 2, (canvas_size - nh) // 2), resized)
    return out


def main() -> None:
    saved = []
    for fname, names in SHEETS:
        src = Image.open(UPLOAD_DIR / fname).convert("RGB")
        hw, hh = src.width // 2, src.height // 2
        quads = [
            (0, 0, hw, hh),
            (hw, 0, src.width, hh),
            (0, hh, hw, src.height),
            (hw, hh, src.width, src.height),
        ]
        for box, name in zip(quads, names):
            cut = remove_exterior_white(src.crop(box))
            if name in ("crystal_core", "welding_kit"):
                px = cut.load()
                cw, ch = cut.size
                for yy in range(ch):
                    for xx in range(cw):
                        r, g, b, a = px[xx, yy]
                        if a > 0 and r > 244 and g > 244 and b > 244 and (max(r, g, b) - min(r, g, b)) < 10:
                            px[xx, yy] = (r, g, b, 0)
            icon = crop_and_fit(cut)
            out_path = OUT_DIR / f"{name}.png"
            icon.save(out_path, optimize=True)
            saved.append((name, icon))
            print(f"saved {out_path.name} ({out_path.stat().st_size} bytes)")

    cell = 148
    grid = Image.new("RGBA", (cell * 4, cell * 3), (16, 27, 40, 255))
    for i, (_, icon) in enumerate(saved):
        gx = (i % 4) * cell + (cell - 128) // 2
        gy = (i // 4) * cell + (cell - 128) // 2
        grid.paste(icon, (gx, gy), icon)
    grid.save("/tmp/items_grid.png")
    print("preview saved to /tmp/items_grid.png")


if __name__ == "__main__":
    main()
