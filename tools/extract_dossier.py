"""Pure-Pillow extractor for Dossier hazard plates & emblem (no numpy needed)."""
from collections import deque
from pathlib import Path
from PIL import Image

BRAIN = Path(
    "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox"
    "/be7e8b46-3340-4461-858e-dd7be70c6e47"
)
SHEET = BRAIN / "dossier_hazards_sheet_1798638385529.jpg"
EMBLEM = BRAIN / "dossier_emblem_1798638383037.jpg"
OUT_DIR = Path("/home/antigravity/foxwing-alliance/public/assets/dossier")

NAMES = [
    ["hazard_lightning.png", "hazard_solar_beam.png", "hazard_veil_acid.png"],
    ["hazard_mortar.png", "hazard_toxic_cloud.png", "hazard_honey_trap.png"],
]


def is_brass_divider(r: int, g: int, b: int) -> bool:
    """True for muted brownish-gold riveted frame pixels."""
    return r > 55 and g > 40 and b < 95 and (r - b) > 22 and (g - b) > 8 and r < 165


def find_grid_bounds(img: Image.Image):
    w, h = img.size
    px = img.load()
    # Find vertical brass divider centers around 0, w/3, 2w/3, w-1 and horizontal at 0, h/2, h-1
    def best_col(approx: int, span: int) -> int:
        best_x, best_score = approx, -1.0
        for x in range(max(0, approx - span), min(w, approx + span)):
            hits = sum(1 for y in range(0, h, 4) if is_brass_divider(*px[x, y][:3]))
            if hits > best_score:
                best_score = hits
                best_x = x
        return best_x

    def best_row(approx: int, span: int) -> int:
        best_y, best_score = approx, -1.0
        for y in range(max(0, approx - span), min(h, approx + span)):
            hits = sum(1 for x in range(0, w, 4) if is_brass_divider(*px[x, y][:3]))
            if hits > best_score:
                best_score = hits
                best_y = y
        return best_y

    xs = [best_col(0, 18), best_col(w // 3, 28), best_col((2 * w) // 3, 28), best_col(w - 1, 18)]
    ys = [best_row(0, 18), best_row(h // 2, 28), best_row(h - 1, 18)]
    return xs, ys


def extract_hazards() -> None:
    img = Image.open(SHEET).convert("RGB")
    w, h = img.size
    xs, ys = find_grid_bounds(img)
    print(f"Sheet size={w}x{h}, xs={xs}, ys={ys}")
    pad_x = max(16, int(w * 0.017))
    pad_y = max(16, int(h * 0.025))
    for r in range(2):
        for c in range(3):
            x0, x1 = xs[c] + pad_x, xs[c + 1] - pad_x
            y0, y1 = ys[r] + pad_y, ys[r + 1] - pad_y
            crop = img.crop((x0, y0, x1, y1))
            # Center-crop to square
            cw, ch = crop.size
            s = min(cw, ch)
            left = (cw - s) // 2
            top = (ch - s) // 2
            sq = crop.crop((left, top, left + s, top + s)).resize((256, 256), Image.LANCZOS)
            out_path = OUT_DIR / NAMES[r][c]
            sq.save(out_path, optimize=True)
            print(f"Saved {out_path.name} from ({x0},{y0})-({x1},{y1}) sq={s}")


def extract_emblem() -> None:
    img = Image.open(EMBLEM).convert("RGBA")
    w, h = img.size
    px = img.load()

    def is_bg_white(r: int, g: int, b: int) -> bool:
        return r >= 232 and g >= 232 and b >= 228 and (max(r, g, b) - min(r, g, b)) <= 22

    # Flood-fill outer background starting from all 4 borders
    visited = [[False] * w for _ in range(h)]
    q: deque[tuple[int, int]] = deque()
    for x in range(w):
        for y in (0, h - 1):
            if not visited[y][x] and is_bg_white(*px[x, y][:3]):
                visited[y][x] = True
                q.append((x, y))
    for y in range(h):
        for x in (0, w - 1):
            if not visited[y][x] and is_bg_white(*px[x, y][:3]):
                visited[y][x] = True
                q.append((x, y))

    while q:
        cx, cy = q.popleft()
        px[cx, cy] = (255, 255, 255, 0)
        for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
            if 0 <= nx < w and 0 <= ny < h and not visited[ny][nx]:
                r, g, b, _ = px[nx, ny]
                if is_bg_white(r, g, b):
                    visited[ny][nx] = True
                    q.append((nx, ny))

    # Also clear small enclosed pure-white cutouts between gears/ring & wings
    for y in range(1, h - 1):
        for x in range(1, w - 1):
            if px[x, y][3] == 0:
                continue
            r, g, b, a = px[x, y]
            # Keep the cream compass face near the center (r/g/b slightly warm)
            dist_center = ((x - w * 0.5) ** 2 + (y - h * 0.5) ** 2) ** 0.5
            if dist_center > w * 0.14 and r >= 248 and g >= 248 and b >= 246:
                px[x, y] = (255, 255, 255, 0)

    # Gentle alpha feather on border pixels touching transparency
    updates = []
    for y in range(1, h - 1):
        for x in range(1, w - 1):
            r, g, b, a = px[x, y]
            if a == 0:
                continue
            touches_alpha = (
                px[x - 1, y][3] == 0 or px[x + 1, y][3] == 0
                or px[x, y - 1][3] == 0 or px[x, y + 1][3] == 0
            )
            if touches_alpha and r > 185 and g > 180 and b > 170:
                lum = (r + g + b) / 3.0
                na = max(0, min(255, int((250 - lum) * 3.8)))
                updates.append((x, y, (r, g, b, na)))
    for x, y, val in updates:
        px[x, y] = val

    bbox = img.getbbox()
    if bbox:
        img = img.crop(bbox)
    bw, bh = img.size
    canvas = Image.new("RGBA", (256, 256), (0, 0, 0, 0))
    scale = min(236 / bw, 236 / bh)
    rw, rh = int(round(bw * scale)), int(round(bh * scale))
    resized = img.resize((rw, rh), Image.LANCZOS)
    canvas.paste(resized, ((256 - rw) // 2, (256 - rh) // 2), resized)
    out_path = OUT_DIR / "dossier_emblem.png"
    canvas.save(out_path, optimize=True)
    print(f"Saved {out_path.name} (bbox={bbox}, placed={rw}x{rh})")


if __name__ == "__main__":
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    extract_hazards()
    extract_emblem()
