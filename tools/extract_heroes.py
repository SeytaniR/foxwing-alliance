#!/usr/bin/env python3
"""
Extract all 16 hero busts from the four 2x2 pilot sheets and composite each
into its matching ornate species frame from 1798328109894.jpg into uniform
300x356 RGBA PNGs in public/assets/heroes/.
"""
import math
import os
from collections import deque
from PIL import Image, ImageDraw, ImageFilter

OUT_DIR = "/home/antigravity/foxwing-alliance/public/assets/heroes"
PREVIEW = "/tmp/foxwing_16_framed_preview.png"
FRAME_SHEET = "/home/antigravity/upload/6036504d-643d-47fe-9fe4-f20954b79f4e/1798328109894.jpg"

OUT_W, OUT_H = 300, 356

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

# Species studio radial backdrop colors: (inner_rgb, outer_rgb)
STUDIO_COLORS = {
    "wolf":  ((46, 66, 86), (13, 22, 34)),
    "fox":   ((66, 46, 36), (18, 15, 20)),
    "eagle": ((32, 62, 56), (11, 22, 26)),
    "owl":   ((56, 48, 38), (14, 21, 32)),
}

# Enclosed background pocket seeds on 256x256 pilot extraction (under raised arms)
EXTRA_POCKET_SEEDS = {
    "owl": [(180, 105)],
    "fox_4": [(90, 145)],
}


def is_bg_pixel(r, g, b, ref, dist_thr=22, sat_thr=20):
    dr = r - ref[0]
    dg = g - ref[1]
    db = b - ref[2]
    dist = (dr * dr + dg * dg + db * db) ** 0.5
    sat = max(r, g, b) - min(r, g, b)
    return dist < dist_thr and sat < sat_thr


def bfs_bg(im, seeds, ref, dist_thr=24, sat_thr=22):
    w, h = im.size
    px = im.load()
    vis = bytearray(w * h)
    q = deque()
    for sx, sy in seeds:
        if 0 <= sx < w and 0 <= sy < h:
            idx = sy * w + sx
            if vis[idx]:
                continue
            r, g, b, _ = px[sx, sy]
            if is_bg_pixel(r, g, b, ref, dist_thr, sat_thr):
                vis[idx] = 1
                q.append((sx, sy))
    while q:
        x, y = q.popleft()
        for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
            if 0 <= nx < w and 0 <= ny < h:
                ni = ny * w + nx
                if vis[ni]:
                    continue
                r, g, b, _ = px[nx, ny]
                if is_bg_pixel(r, g, b, ref, dist_thr, sat_thr):
                    vis[ni] = 1
                    q.append((nx, ny))
    return vis


def feather_mask(im, mask, ref):
    w, h = im.size
    px = im.load()
    for y in range(h):
        for x in range(w):
            idx = y * w + x
            if mask[idx]:
                px[x, y] = (0, 0, 0, 0)
                continue
            near = (
                (x > 0 and mask[idx - 1])
                or (x + 1 < w and mask[idx + 1])
                or (y > 0 and mask[idx - w])
                or (y + 1 < h and mask[idx + w])
            )
            if near:
                r, g, b, a = px[x, y]
                if a == 0:
                    continue
                dist = ((r - ref[0]) ** 2 + (g - ref[1]) ** 2 + (b - ref[2]) ** 2) ** 0.5
                if dist < 44:
                    na = int(max(0, min(a, (dist - 16) / 28.0 * 255)))
                    px[x, y] = (r, g, b, na)


def extract_frames():
    sheet = Image.open(FRAME_SHEET).convert("RGBA")
    w, h = sheet.size
    hw, hh = w // 2, h // 2
    # NOTE: Wolf is top-left and Fox is top-right on 1798328109894.jpg!
    cells = {
        "wolf":  sheet.crop((4, 4, hw - 4, hh - 4)),
        "fox":   sheet.crop((hw + 4, 4, w - 4, hh - 4)),
        "eagle": sheet.crop((4, hh + 4, hw - 4, h - 4)),
        "owl":   sheet.crop((hw + 4, hh + 4, w - 4, h - 4)),
    }
    frames = {}
    for species, cell in cells.items():
        cw, ch = cell.size
        px = cell.load()
        corners = [px[4, 4][:3], px[cw - 5, 4][:3], px[4, ch - 5][:3], px[cw - 5, ch - 5][:3]]
        ref = tuple(sum(c[i] for c in corners) / 4.0 for i in range(3))

        edge_seeds = (
            [(x, 0) for x in range(cw)]
            + [(x, ch - 1) for x in range(cw)]
            + [(0, y) for y in range(ch)]
            + [(cw - 1, y) for y in range(ch)]
        )
        outer = bfs_bg(cell, edge_seeds, ref, 24, 22)
        inner = bfs_bg(cell, [(cw // 2, ch // 2)], ref, 24, 22)

        # Compute tight bbox of frame (non-outer) and inner window
        fx0, fy0, fx1, fy1 = cw, ch, 0, 0
        ix0, iy0, ix1, iy1 = cw, ch, 0, 0
        combined = bytearray(cw * ch)
        for y in range(ch):
            row = y * cw
            for x in range(cw):
                idx = row + x
                if not outer[idx]:
                    if x < fx0: fx0 = x
                    if x > fx1: fx1 = x
                    if y < fy0: fy0 = y
                    if y > fy1: fy1 = y
                if inner[idx]:
                    if x < ix0: ix0 = x
                    if x > ix1: ix1 = x
                    if y < iy0: iy0 = y
                    if y > iy1: iy1 = y
                if outer[idx] or inner[idx]:
                    combined[idx] = 1

        feather_mask(cell, combined, ref)

        # Build cropped frame RGBA and 2px-dilated inner mask (eliminates interior halo seam)
        cropped_frame = cell.crop((fx0, fy0, fx1 + 1, fy1 + 1))
        inner_img = Image.new("L", (cw, ch), 0)
        in_px = inner_img.load()
        for y in range(fy0, fy1 + 1):
            row = y * cw
            for x in range(fx0, fx1 + 1):
                if inner[row + x]:
                    in_px[x, y] = 255
        cropped_inner = inner_img.crop((fx0, fy0, fx1 + 1, fy1 + 1)).filter(ImageFilter.MaxFilter(5))
        frames[species] = {
            "frame": cropped_frame,
            "inner_mask": cropped_inner,
            "inner_box": (ix0 - fx0, iy0 - fy0, ix1 - fx0, iy1 - fy0),
        }
        print(f"Frame {species:5s}: {cropped_frame.size} inner={(ix0-fx0, iy0-fy0, ix1-fx0, iy1-fy0)}")
    return frames


def extract_bust(cell, name):
    cw0, ch0 = cell.size
    inset = 4
    im = cell.crop((inset, inset, max(inset + 1, cw0 - inset), max(inset + 1, ch0 - inset))).convert("RGBA")
    w, h = im.size
    px = im.load()
    corners = [px[3, 3][:3], px[w - 4, 3][:3], px[3, h - 4][:3], px[w - 4, h - 4][:3]]
    ref = tuple(sum(c[i] for c in corners) / 4.0 for i in range(3))

    edge_seeds = (
        [(x, 0) for x in range(w)]
        + [(x, h - 1) for x in range(w)]
        + [(0, y) for y in range(h)]
        + [(w - 1, y) for y in range(h)]
    )
    bg = bfs_bg(im, edge_seeds, ref, 22, 20)
    feather_mask(im, bg, ref)

    bbox = im.getbbox()
    if bbox:
        im = im.crop(bbox)

    # Apply targeted enclosed-pocket clearing (matching normalized 256x256 seed coords)
    if name in EXTRA_POCKET_SEEDS:
        cw, ch = im.size
        size = 256
        scale = min(246 / max(1, cw), 250 / max(1, ch))
        nw, nh = max(1, int(round(cw * scale))), max(1, int(round(ch * scale)))
        ox, oy = (size - nw) // 2, size - nh
        mapped_seeds = [
            (int((sx - ox) / scale), int((sy - oy) / scale))
            for sx, sy in EXTRA_POCKET_SEEDS[name]
        ]
        p_bg = bfs_bg(im, mapped_seeds, ref, 22, 20)
        feather_mask(im, p_bg, ref)

    return im


def make_studio_gradient(size, inner_box, species):
    w, h = size
    ix0, iy0, ix1, iy1 = inner_box
    cx = (ix0 + ix1) * 0.5
    cy = iy0 + (iy1 - iy0) * 0.36
    rad = max(ix1 - ix0, iy1 - iy0) * 0.62
    c_in, c_out = STUDIO_COLORS[species]

    # Fast quarter-res radial gradient upscaled smoothly
    sw, sh = max(2, w // 4), max(2, h // 4)
    grad = Image.new("RGBA", (sw, sh), (*c_out, 255))
    gpx = grad.load()
    for y in range(sh):
        dy = (y * 4 - cy) / rad
        for x in range(sw):
            dx = (x * 4 - cx) / rad
            t = min(1.0, math.sqrt(dx * dx + dy * dy))
            t = t * t * (3.0 - 2.0 * t)
            r = int(c_in[0] + (c_out[0] - c_in[0]) * t)
            g = int(c_in[1] + (c_out[1] - c_in[1]) * t)
            b = int(c_in[2] + (c_out[2] - c_in[2]) * t)
            gpx[x, y] = (r, g, b, 255)
    return grad.resize((w, h), Image.BILINEAR)


def composite_portrait(bust, frame_info, species, name):
    frame = frame_info["frame"]
    inner_mask = frame_info["inner_mask"]
    ix0, iy0, ix1, iy1 = frame_info["inner_box"]
    fw, fh = frame.size
    iw, ih = ix1 - ix0 + 1, iy1 - iy0 + 1

    interior = make_studio_gradient((fw, fh), frame_info["inner_box"], species)

    # Scale bust cleanly inside octagonal window; lower shoulders tuck behind angled bottom bevels
    bw, bh = bust.size
    max_w = int(iw * 1.03)
    max_h = int(ih * 0.96)
    scale = min(max_w / max(1, bw), max_h / max(1, bh))
    nw, nh = max(1, int(round(bw * scale))), max(1, int(round(bh * scale)))
    res = bust.resize((nw, nh), Image.LANCZOS)

    px = ix0 + (iw - nw) // 2
    py = iy1 - nh + 14
    # Keep top of head/ears visible below the top animal emblem chin/beak
    min_top = iy0 + int(ih * 0.04)
    if py < min_top:
        py = min_top

    interior.alpha_composite(res, (px, py))

    # Clip interior to dilated inner window mask, then overlay crisp ornate frame on top
    clipped = Image.new("RGBA", (fw, fh), (0, 0, 0, 0))
    clipped.paste(interior, (0, 0), inner_mask)
    clipped.alpha_composite(frame, (0, 0))

    # Normalize to uniform 300x356 badge PNG (horizontally centered, bottom-aligned with 2px margin)
    s_out = min((OUT_W - 4) / max(1, fw), (OUT_H - 4) / max(1, fh))
    ow, oh = max(1, int(round(fw * s_out))), max(1, int(round(fh * s_out)))
    norm = clipped.resize((ow, oh), Image.LANCZOS)
    out = Image.new("RGBA", (OUT_W, OUT_H), (0, 0, 0, 0))
    out.paste(norm, ((OUT_W - ow) // 2, OUT_H - oh - 2), norm)
    return out


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    frames = extract_frames()

    pad = 14
    prev = Image.new(
        "RGBA",
        (4 * (OUT_W + pad) + pad, 4 * (OUT_H + pad) + pad),
        (14, 25, 38, 255),
    )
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
            species = name.split("_")[0]
            bust = extract_bust(cell, name)
            out = composite_portrait(bust, frames[species], species, name)
            path = os.path.join(OUT_DIR, f"{name}.png")
            out.save(path, optimize=True)

            bx = pad + col_idx * (OUT_W + pad)
            by = pad + row_idx * (OUT_H + pad)
            prev.alpha_composite(out, (bx, by))
            draw.text((bx + 6, by + 4), name, fill=(255, 226, 148, 255))
            print(f"Saved {path} ({os.path.getsize(path)} bytes)")

    prev.convert("RGB").save(PREVIEW)
    print(f"Saved preview -> {PREVIEW}")


if __name__ == "__main__":
    main()
