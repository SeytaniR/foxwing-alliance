#!/usr/bin/env python3
"""Extract 6 transparent PNG sprites for the Giant Mining Station (pure PIL, no numpy)."""
from collections import deque
from pathlib import Path
from PIL import Image, ImageDraw

SRC_DIR = Path('/home/antigravity/upload/868783a0-578f-4e44-a928-e93e7f2ecc9a')
OUT_DIR = Path('/home/antigravity/foxwing-alliance/public/assets/mining')
OUT_DIR.mkdir(parents=True, exist_ok=True)


def is_bg_white(r: int, g: int, b: int, thr: int = 238, sat_max: int = 22) -> bool:
    return r >= thr and g >= thr and b >= thr and (max(r, g, b) - min(r, g, b)) <= sat_max


def flood_remove_bg(img: Image.Image, thr: int = 236, sat_max: int = 24) -> Image.Image:
    im = img.convert('RGBA')
    w, h = im.size
    px = im.load()
    visited = bytearray(w * h)
    q: deque[tuple[int, int]] = deque()

    def push(x: int, y: int) -> None:
        idx = y * w + x
        if visited[idx]:
            return
        r, g, b, _ = px[x, y]
        if is_bg_white(r, g, b, thr, sat_max):
            visited[idx] = 1
            q.append((x, y))

    for x in range(w):
        push(x, 0)
        push(x, h - 1)
    for y in range(h):
        push(0, y)
        push(w - 1, y)

    while q:
        x, y = q.popleft()
        px[x, y] = (0, 0, 0, 0)
        if x > 0:
            push(x - 1, y)
        if x + 1 < w:
            push(x + 1, y)
        if y > 0:
            push(x, y - 1)
        if y + 1 < h:
            push(x, y + 1)

    # Anti-fringe pass: soften 1px bright border touching transparency
    for y in range(1, h - 1):
        for x in range(1, w - 1):
            r, g, b, a = px[x, y]
            if a == 0:
                continue
            if px[x - 1, y][3] == 0 or px[x + 1, y][3] == 0 or px[x, y - 1][3] == 0 or px[x, y + 1][3] == 0:
                sat = max(r, g, b) - min(r, g, b)
                if r > 205 and g > 205 and b > 205 and sat < 24:
                    lum = (r + g + b) / 3.0
                    na = int(max(0, min(255, (244 - lum) * 7.5)))
                    px[x, y] = (r, g, b, min(a, na))
    return im


def punch_white_pockets(im: Image.Image, thr: int = 230, sat_max: int = 20) -> Image.Image:
    w, h = im.size
    px = im.load()
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a == 0:
                continue
            if r >= thr and g >= thr and b >= thr and (max(r, g, b) - min(r, g, b)) <= sat_max:
                px[x, y] = (0, 0, 0, 0)
    return im


def trim_alpha(im: Image.Image, pad: int = 4) -> tuple[Image.Image, tuple[int, int, int, int]]:
    bbox = im.getbbox()
    if not bbox:
        return im, (0, 0, im.width, im.height)
    x0 = max(0, bbox[0] - pad)
    y0 = max(0, bbox[1] - pad)
    x1 = min(im.width, bbox[2] + pad)
    y1 = min(im.height, bbox[3] + pad)
    return im.crop((x0, y0, x1, y1)), (x0, y0, x1, y1)


def keep_largest_component(im: Image.Image, min_ratio: float = 0.02) -> Image.Image:
    w, h = im.size
    px = im.load()
    seen = bytearray(w * h)
    comps: list[list[tuple[int, int]]] = []
    for y in range(h):
        for x in range(w):
            if px[x, y][3] == 0 or seen[y * w + x]:
                continue
            q = deque([(x, y)])
            seen[y * w + x] = 1
            comp = []
            while q:
                cx, cy = q.popleft()
                comp.append((cx, cy))
                for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
                    if 0 <= nx < w and 0 <= ny < h and not seen[ny * w + nx] and px[nx, ny][3] > 0:
                        seen[ny * w + nx] = 1
                        q.append((nx, ny))
            comps.append(comp)
    if not comps:
        return im
    max_len = max(len(c) for c in comps)
    for c in comps:
        if len(c) < max_len * min_ratio:
            for cx, cy in c:
                px[cx, cy] = (0, 0, 0, 0)
    return im


def remove_dangling_crane_hook(im: Image.Image) -> Image.Image:
    """Remove the small vertical pulley/hook hanging below the crane lattice boom."""
    w, h = im.size
    px = im.load()
    # In the crane boom crop, the right boom narrows past x > 0.72*w and the hook hangs below y > 0.56*h
    # Scan columns right of 0.72*w and find the bottom edge of the horizontal truss.
    for x in range(int(w * 0.78), w):
        # Find main truss horizontal band near mid-height (0.35*h..0.58*h)
        truss_bot = int(h * 0.58)
        for y in range(int(h * 0.50), int(h * 0.66)):
            # Clear thin dangling cable/hook starting where row becomes narrow
            pass
    # Safer: find the vertical center of the circular base on left side (x in 0..0.38*w)
    ys_sum = 0
    ys_cnt = 0
    for y in range(h):
        for x in range(0, int(w * 0.36)):
            if px[x, y][3] > 120:
                ys_sum += y
                ys_cnt += 1
    cy = ys_sum / max(1, ys_cnt)
    # Remove everything below cy + 0.14*h for x > 0.75*w (cleanly trims dangling cable+hook)
    cut_y = int(cy + h * 0.145)
    for y in range(cut_y, h):
        for x in range(int(w * 0.74), w):
            px[x, y] = (0, 0, 0, 0)
    return keep_largest_component(im, 0.05)


def remove_top_chain(im: Image.Image) -> Image.Image:
    """Remove the vertical chain sticking above the wrecking ball so the sphere centers cleanly."""
    w, h = im.size
    px = im.load()
    # Compute row opaque widths to find where the narrow vertical chain meets the wide ball body.
    widths = []
    for y in range(h):
        xs = [x for x in range(w) if px[x, y][3] > 120]
        widths.append((len(xs), min(xs) if xs else w, max(xs) if xs else 0))
    max_w = max(r[0] for r in widths)
    # Find the top of the ball (first row from top where width exceeds 26% of max width)
    cut_y = 0
    for y, (rw, _, _) in enumerate(widths):
        if rw > max_w * 0.26:
            cut_y = max(0, y - 4)
            break
    # Clear the narrow chain band above cut_y around center X
    mid_x = w // 2
    for y in range(0, cut_y):
        for x in range(int(mid_x - max_w * 0.16), int(mid_x + max_w * 0.16)):
            if 0 <= x < w:
                px[x, y] = (0, 0, 0, 0)
    return keep_largest_component(im, 0.08)


def pad_square(im: Image.Image, size: int) -> Image.Image:
    side = max(im.width, im.height)
    sq = Image.new('RGBA', (side, side), (0, 0, 0, 0))
    sq.paste(im, ((side - im.width) // 2, (side - im.height) // 2))
    return sq.resize((size, size), Image.Resampling.LANCZOS)


def find_valley_split(img: Image.Image) -> tuple[int, int]:
    gray = img.convert('L')
    w, h = gray.size
    px = gray.load()
    best_x, best_xs = w // 2, -1
    for x in range(int(w * 0.42), int(w * 0.58)):
        s = sum(1 for y in range(h) if px[x, y] > 240)
        if s > best_xs:
            best_xs = s
            best_x = x
    best_y, best_ys = h // 2, -1
    for y in range(int(h * 0.42), int(h * 0.58)):
        s = sum(1 for x in range(w) if px[x, y] > 240)
        if s > best_ys:
            best_ys = s
            best_y = y
    return best_x, best_y


def resize_max_w(im: Image.Image, max_w: int) -> Image.Image:
    if im.width <= max_w:
        return im
    nh = round(im.height * (max_w / im.width))
    return im.resize((max_w, nh), Image.Resampling.LANCZOS)


def resize_max_dim(im: Image.Image, max_d: int) -> Image.Image:
    if max(im.width, im.height) <= max_d:
        return im
    sc = max_d / max(im.width, im.height)
    return im.resize((round(im.width * sc), round(im.height * sc)), Image.Resampling.LANCZOS)


def main() -> None:
    # 1. Station platform
    plat_raw = Image.open(SRC_DIR / '1798424943949.jpg')
    plat_bg = flood_remove_bg(plat_raw, thr=235, sat_max=25)
    plat, plat_bbox = trim_alpha(plat_bg, pad=2)
    plat = resize_max_w(plat, 896)
    plat.save(OUT_DIR / 'station_platform.png')
    print(f'station_platform.png: {plat.size}, aspect={plat.width/plat.height:.3f}, src_bbox={plat_bbox}')

    # Measure key platform landmarks visually via alpha/symmetry (relative to -0.5..+0.5)
    # Runway, 2 parking pads, central drill socket, 4 corner AA circular pads:
    print('  Suggested normalized offsets (w=540, h=304) to verify against image:')
    print('  runway left, central drill ~center, 4 AA at corners')

    # 2. Mothership
    ms_raw = Image.open(SRC_DIR / '1798425010030.jpg')
    ms_bg = flood_remove_bg(ms_raw, thr=235, sat_max=25)
    ms, _ = trim_alpha(ms_bg, pad=4)
    ms = resize_max_w(ms, 512)
    ms.save(OUT_DIR / 'mothership.png')
    print(f'mothership.png: {ms.size}, aspect={ms.width/ms.height:.3f}')

    # 3. 2x2 sheet: crane_boom, drill_core, wrecking_ball, scout_drone
    sheet = Image.open(SRC_DIR / '1798424987707.jpg')
    sx, sy = find_valley_split(sheet)
    print(f'2x2 valley split: ({sx}, {sy}) of {sheet.size}')
    q_tl = sheet.crop((0, 0, sx, sy))
    q_tr = sheet.crop((sx, 0, sheet.width, sy))
    q_bl = sheet.crop((0, sy, sx, sheet.height))
    q_br = sheet.crop((sx, sy, sheet.width, sheet.height))

    # Crane boom
    crane = flood_remove_bg(q_tl, thr=232, sat_max=24)
    crane = punch_white_pockets(crane, thr=226, sat_max=18)
    crane = remove_dangling_crane_hook(crane)
    crane, _ = trim_alpha(crane, pad=4)
    # Measure circular gear pivot center on the left 42% of crane boom
    cpx = crane.load()
    xs_s = ys_s = cnt = 0
    for y in range(crane.height):
        for x in range(int(crane.width * 0.40)):
            if cpx[x, y][3] > 180:
                xs_s += x
                ys_s += y
                cnt += 1
    # Better pivot estimate: vertical midpoint of full crane circular base and center of its outer gear ring
    # Find min/max y in left circular region (x in 0.06..0.38)
    col_span = []
    for x in range(int(crane.width * 0.05), int(crane.width * 0.40)):
        ys = [y for y in range(crane.height) if cpx[x, y][3] > 180]
        if ys:
            col_span.append((max(ys) - min(ys), x, (min(ys) + max(ys)) / 2.0))
    col_span.sort(reverse=True)
    top_cols = col_span[:max(1, len(col_span) // 6)]
    piv_x = sum(c[1] for c in top_cols) / len(top_cols)
    piv_y = sum(c[2] for c in top_cols) / len(top_cols)
    crane = resize_max_dim(crane, 420)
    crane.save(OUT_DIR / 'crane_boom.png')
    # Re-normalize pivot fractions
    print(f'crane_boom.png: {crane.size}, pivot_frac=({piv_x / (crane.width * max(1, 1)):.3f})')
    # Use unscaled image dimensions stored right before resize:
    orig_cw = (crane.width)
    # Better: compute directly on resized crane!
    rpx = crane.load()
    rcol = []
    for x in range(int(crane.width * 0.04), int(crane.width * 0.42)):
        ys = [y for y in range(crane.height) if rpx[x, y][3] > 180]
        if ys:
            rcol.append((max(ys) - min(ys), x, (min(ys) + max(ys)) / 2.0))
    rcol.sort(reverse=True)
    rtop = rcol[:max(1, len(rcol) // 5)]
    rpiv_x = sum(c[1] for c in rtop) / len(rtop)
    rpiv_y = sum(c[2] for c in rtop) / len(rtop)
    print(f'  EXACT crane_boom pivot_frac=({rpiv_x / crane.width:.3f}, {rpiv_y / crane.height:.3f}), aspect={crane.width/crane.height:.3f}')

    # Drill core
    drill = flood_remove_bg(q_tr, thr=232, sat_max=24)
    drill, _ = trim_alpha(drill, pad=4)
    drill = pad_square(drill, 256)
    drill.save(OUT_DIR / 'drill_core.png')
    print(f'drill_core.png: {drill.size}')

    # Wrecking ball
    ball = flood_remove_bg(q_bl, thr=232, sat_max=24)
    ball = remove_top_chain(ball)
    ball, _ = trim_alpha(ball, pad=4)
    ball = pad_square(ball, 256)
    ball.save(OUT_DIR / 'wrecking_ball.png')
    print(f'wrecking_ball.png: {ball.size}')

    # Scout drone
    drone = flood_remove_bg(q_br, thr=232, sat_max=24)
    drone = punch_white_pockets(drone, thr=234, sat_max=16)
    drone, _ = trim_alpha(drone, pad=4)
    drone = resize_max_dim(drone, 192)
    drone.save(OUT_DIR / 'scout_drone.png')
    print(f'scout_drone.png: {drone.size}, aspect={drone.width/drone.height:.3f}')

    # Dark checkerboard preview sheet
    names = ['station_platform.png', 'mothership.png', 'crane_boom.png', 'drill_core.png', 'wrecking_ball.png', 'scout_drone.png']
    cell_w, cell_h = 340, 260
    grid = Image.new('RGB', (cell_w * 3, cell_h * 2), (24, 34, 46))
    draw = ImageDraw.Draw(grid)
    for idx, name in enumerate(names):
        gx = (idx % 3) * cell_w
        gy = (idx // 3) * cell_h
        for cy in range(0, cell_h, 20):
            for cx in range(0, cell_w, 20):
                col = (34, 46, 60) if ((cx // 20 + cy // 20) % 2 == 0) else (22, 30, 42)
                draw.rectangle((gx + cx, gy + cy, gx + cx + 19, gy + cy + 19), fill=col)
        im = Image.open(OUT_DIR / name).convert('RGBA')
        sc = min((cell_w - 28) / im.width, (cell_h - 40) / im.height)
        im_r = im.resize((max(1, round(im.width * sc)), max(1, round(im.height * sc))), Image.Resampling.LANCZOS)
        px_x = gx + (cell_w - im_r.width) // 2
        px_y = gy + 24 + (cell_h - 28 - im_r.height) // 2
        grid.paste(im_r, (px_x, px_y), im_r)
        # Draw pivot crosshair on crane_boom
        if name == 'crane_boom.png':
            cx_p = px_x + int(im_r.width * (rpiv_x / crane.width))
            cy_p = px_y + int(im_r.height * (rpiv_y / crane.height))
            draw.ellipse((cx_p - 5, cy_p - 5, cx_p + 5, cy_p + 5), outline=(255, 60, 60), width=2)
        draw.text((gx + 10, gy + 6), f'{name} {im.size}', fill=(235, 240, 248))
    grid.save('/tmp/mining_grid.png')
    print('Saved preview to /tmp/mining_grid.png')


if __name__ == '__main__':
    main()
