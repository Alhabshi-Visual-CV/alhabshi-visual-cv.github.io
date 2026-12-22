#!/usr/bin/env python3
"""Asset pipeline for the Run of Show site (PROJECT_BRIEF.md 4.4, 6 and 7; build prompt C01).

Reads every PNG in assets/raw and writes to assets/processed:
  master/<id>.png          keyed and trimmed (characters: normalised) at full resolution, for later
                           steps such as favicons and the Open Graph image. Full scenes have no master:
                           the raw file is the master.
  web/<id>-<width>.webp    WebP (quality 85) and AVIF at the widths listed in the manifest
  manifest.json            every asset: name, kind, size, baseline, anchor, files and keying stats

Sprite names live in assets/names.json. Rename there and run again.

Usage:
  npm run assets              process everything
  npm run assets -- v12 v02   only ids that start with these prefixes (the manifest keeps the rest)
"""
from __future__ import annotations

import json
import sys
import time
from dataclasses import dataclass, field
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage as ndi

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "assets" / "raw"
OUT = ROOT / "assets" / "processed"
WEB = OUT / "web"
MASTER = OUT / "master"
MANIFEST = OUT / "manifest.json"
NAMES = ROOT / "assets" / "names.json"
WEB_URL = "/assets/processed/web/"

WEBP_QUALITY = 85
AVIF_QUALITY = 60  # visually close to WebP 85, much smaller

# Full painted scenes: no chroma background, never keyed (section 4.4 rule 5).
SCENES = {
    "v00_style_frame",
    "v07_conference_stage",
    "v08_stadium_night",
    "v09_research_desk",
    "v10_gainesville_oak",
    "v11_redsea_horizon",
    "v14_site_plan_empty",
    "v17_og_image",
}

# Sheets split into separate sprites: raw id -> (id prefix of the parts, expected count).
SHEETS = {
    "v01_character_sheet": ("v01", 7),  # four turnaround figures, three head busts (colour chips dropped)
    "v03_outfit_thobe_sheet": ("v03_thobe", 2),
    "v03_outfit_staff_sheet": ("v03_staff", 2),
    "v03_outfit_gown_sheet": ("v03_gown", 2),
    "v12_props_sheet": ("v12", 10),
    "v12_props_sheet_magenta": ("v12_magenta", 10),  # the first v12, kept only for its Hijazi lantern (PICKS)
    "v15_map_icons_sheet": ("v15", 9),
    "v16_brief_objects_sheet": ("v16", 10),
}

# Suggested display width in CSS px on a 1440 px wide viewport. Exports are 1x, 2x, and 640 px for
# mobile when the 1x is wider than that; never wider than the source.
DISPLAY = {
    "scene": 1440,
    "landmark": 640,
    "portrait": 160,
    "head_ref": 160,
    "ground": 720,
    "prop": 360,
    "map_icon": 120,
    "brief_object": 280,
    "icon": 256,
}
DISPLAY_OVERRIDE = {"v14_site_plan_empty": 1200, "v17_og_image": 1200}
CHARACTER_CSS_HEIGHT = 520  # head to feet, CSS px, on a 1440 x 900 viewport

KEYS = {"green": np.array([0.0, 1.0, 0.0]), "magenta": np.array([1.0, 0.0, 1.0])}

# Keying thresholds. s = key strength normalised so the background is 1.0.
# Below LO a pixel is fully kept, above HI fully removed. Green keeps a high LO to protect painted
# foliage. Magenta uses a low LO so thin moss tips blended into the backdrop are unmixed; pinks deeper
# inside a subject (the shrub's flowers) are protected by CORE_PX instead.
LO_HI = {"green": (0.35, 0.80), "magenta": (0.15, 0.80)}
CORE_S = (0.45, 0.55)  # ...but only for pixels whose key strength is below this ramp
GREEN_CAP = 0.15  # on green sheets, green may exceed max(red, blue) by at most this much (olive leaves pass)
CORE_PX = (2.0, 5.0)  # pixels this far from any backdrop colour are always opaque (ramp from 2 to 5 px)
# Key dominance (strength / brightness) removes dark key-coloured pixels. The magenta sheets have soft
# cast shadows (a darker, duller magenta), so magenta uses a lower ramp; green images have no shadows
# and keep the higher ramp so dark foliage stays opaque.
RATIO_RAMP = {"green": (0.72, 0.92), "magenta": (0.38, 0.58)}
PROJ_SIGMA = 2.0  # px, neighbourhood for the local foreground colour on magenta edges
DEEP_PX = 3.0  # px from the backdrop where a magenta subject's colour is trusted as clean
CAST_LO, CAST_HI = 0.18, 0.30  # magenta cast relative to brightness: below LO removed, above HI kept if red-leaning
RED_LEAD = (0.8, 1.6)  # (R - B) / cast: below 0.8 a cast is lilac contamination, above 1.6 a real pink
SPILL_ALLOW = 0.06  # how much key colour may remain on edge pixels after despill
EDGE_BAND = 2  # px around transparency that get despill
FEATHER_SIGMA = 0.6  # the 1 px edge feather
MIN_ISLAND = 40  # px; opaque specks smaller than this are noise
FLAG_REMOVED_PCT = 2.0


@dataclass
class Asset:
    id: str
    kind: str
    source: str
    chroma: str | None
    image: Image.Image  # RGBA for keyed assets, RGB for scenes
    baseline: float | None = None  # fraction of height: feet, building base or ground line
    anchor: dict = field(default_factory=lambda: {"x": 0.5, "y": 1.0})
    display: int = 0
    removed_pct: float = 0.0
    notes: list = field(default_factory=list)


# Parts taken from another sheet in place of the same part of the main sheet. Each picked part is
# scaled by the ratio of the two sheets' widths so it matches the main sheet's drawing scale; the
# sheet's other parts are discarded. v12_08: the green v12 drew a European street lamp, so the
# Hijazi brass lantern comes from the first (magenta) v12 (decided 20 Dec 2026).
PICKS = {
    "v12_props_sheet_magenta": {"scale_to": "v12_props_sheet", "parts": {8: "v12_08"}},
}


# ---------------------------------------------------------------- keying


def detect_chroma(rgb: np.ndarray) -> str | None:
    """Pure green or magenta, by majority of the four corners (a portrait or ground strip touches two)."""
    h, w, _ = rgb.shape
    k = max(4, min(h, w) // 50)
    corners = [rgb[:k, :k], rgb[:k, -k:], rgb[-k:, :k], rgb[-k:, -k:]]
    votes = {name: 0 for name in KEYS}
    for patch in corners:
        mean = patch.reshape(-1, 3).mean(0)
        for name, key in KEYS.items():
            if np.abs(mean - key).max() < 0.2:
                votes[name] += 1
    best = max(votes, key=votes.get)
    return best if votes[best] >= 2 else None


def key_strength(rgb: np.ndarray, chroma: str) -> np.ndarray:
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    if chroma == "green":
        return g - np.maximum(r, b)
    return np.minimum(r, b) - g


def ramp(x: np.ndarray, lo: float, hi: float) -> np.ndarray:
    return np.clip((x - lo) / (hi - lo), 0.0, 1.0)


def key_out(rgb: np.ndarray, chroma: str) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """Returns (rgb, alpha, eaten). rgb is despilled and bled into transparent areas; eaten estimates,
    per pixel, how much subject was removed by mistake (see removed_pct)."""
    key = KEYS[chroma]
    near = np.abs(rgb - key).max(-1) < 0.25
    bg = np.median(rgb[near], axis=0) if near.sum() > 100 else key
    s_bg = max(float(key_strength(bg[None, None], chroma)[0, 0]), 0.5)

    strength = key_strength(rgb, chroma)
    s = strength / s_bg
    value = rgb.max(-1)
    ratio = np.where(value > 0.04, strength / np.maximum(value, 1e-3), 0.0)
    lo, hi = LO_HI[chroma]
    ratio_lo, ratio_hi = RATIO_RAMP[chroma]
    alpha = np.minimum(1.0 - ramp(s, lo, hi), 1.0 - ramp(ratio, ratio_lo, ratio_hi))
    keylike = (s > 0.85) | (ratio > ratio_hi)
    depth = ndi.distance_transform_edt(~keylike)
    # Deep inside a subject, keep moderately key-tinted paint opaque (pink flowers on magenta), but never
    # strongly key-coloured pixels: those are gaps in foliage where the backdrop shows through.
    alpha = np.maximum(alpha, ramp(depth, *CORE_PX) * (1.0 - ramp(s, *CORE_S)))

    fg_est = None
    if chroma == "magenta":
        alpha, fg_est = magenta_projection(rgb, alpha, bg, depth)

    # Remove opaque specks of noise
    labels, n = ndi.label(alpha > 0.5)
    if n:
        sizes = ndi.sum(np.ones_like(alpha), labels, index=np.arange(1, n + 1))
        tiny = np.isin(labels, np.flatnonzero(sizes < MIN_ISLAND) + 1)
        alpha[tiny] = 0.0

    # Colour decontamination: unmix the backdrop from partly transparent pixels. The unmixing uses the
    # plain linear matte (1 - s), which removes exactly the key colour, so a dark magenta shadow becomes
    # dark grey rather than green, and a grey moss strand stays grey rather than pink.
    if fg_est is None:
        unmix = np.clip(1.0 - np.clip(s, 0.0, None), 0.05, 1.0)[..., None]
        fg = np.clip((rgb - (1.0 - unmix) * bg) / unmix, 0.0, 1.0)
    else:
        a3 = np.maximum(alpha, 0.05)[..., None]
        fg = np.clip((rgb - (1.0 - a3) * bg) / a3, 0.0, 1.0)
        # Faint pixels carry little colour information: lean on the local foreground colour
        trust = ramp(alpha, 0.6, 0.95)[..., None]
        fg = trust * fg + (1.0 - trust) * fg_est
    out = np.where(alpha[..., None] < 0.999, fg, rgb)

    # Despill a thin band around every transparent edge
    band = ndi.binary_dilation(alpha < 0.999, iterations=EDGE_BAND) & (alpha > 0.0)
    r, g, b = out[..., 0], out[..., 1], out[..., 2]
    if chroma == "green":
        g_lim = np.minimum(g, np.maximum(r, b) + SPILL_ALLOW)
        out[..., 1] = np.where(band, g_lim, g)
        # Inside the subject, no fluorescent backdrop green survives: cap green at a natural leaf level
        out[..., 1] = np.minimum(out[..., 1], np.maximum(out[..., 0], out[..., 2]) + GREEN_CAP)
    else:
        excess = np.clip(np.minimum(r, b) - g - SPILL_ALLOW, 0.0, None)
        out[..., 0] = np.where(band, r - excess, r)
        out[..., 2] = np.where(band, b - excess, b)

    # Magenta sheets: the generator painted thin grey details (Spanish moss, plastic, highlights) with a
    # magenta cast. Contamination keeps red and blue about equal (lilac); real pinks lean red (the shrub's
    # flowers: red well above blue). Neutralise weak casts everywhere and strong casts unless red-leaning.
    if chroma == "magenta":
        r, g, b = out[..., 0], out[..., 1], out[..., 2]
        excess = np.clip(np.minimum(r, b) - g, 0.0, None)
        strong = ramp(excess / np.maximum(out.max(-1), 1e-3), CAST_LO, CAST_HI)
        red_lead = ramp((r - b) / np.maximum(excess, 1e-3), *RED_LEAD)
        neutralise = 1.0 - strong * red_lead
        out[..., 0] = r - excess * neutralise
        out[..., 2] = b - excess * neutralise

    # Bleed edge colours into transparent pixels so resizing and feathering never pull in green or magenta
    known = alpha > 0.05
    if (~known).any() and known.any():
        _, (iy, ix) = ndi.distance_transform_edt(~known, return_indices=True)
        out = np.where(known[..., None], out, out[iy, ix])

    alpha = np.clip(ndi.gaussian_filter(alpha, FEATHER_SIGMA), 0.0, 1.0)

    # Estimate of subject removed by mistake: partly or fully transparent pixels that are not next to
    # background-like colour. A clean key only has transparency at or near the backdrop.
    near_key = ndi.binary_dilation(keylike, iterations=3)
    # Strongly key-coloured pixels (gaps in foliage) are meant to go, so they never count as eaten.
    eaten = (1.0 - alpha) * (~near_key) * (1.0 - ramp(s, *CORE_S))
    return out, alpha, eaten


def magenta_projection(rgb: np.ndarray, alpha: np.ndarray, bg: np.ndarray, depth: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """Better alpha for magenta edges. Magenta mixed into yellow or green paint gives salmon pixels whose
    blue is still below green, so min(R,B) - G calls them clean and the edge keeps a salmon rim. Here the
    local foreground colour F is taken from pixels at least DEEP_PX inside the subject, and every edge
    pixel (and any tinted pixel) is projected onto the line from the backdrop B to F:
    a = (P-B).(F-B) / |F-B|^2. Pink subjects stay opaque because their own interior is pink."""
    value = np.maximum(rgb.max(-1), 1e-3)
    cast = np.clip(np.minimum(rgb[..., 0], rgb[..., 2]) - rgb[..., 1], 0.0, None) / value
    deep = (depth >= DEEP_PX) & (alpha >= 0.999)
    weight = ndi.gaussian_filter(deep.astype(float), PROJ_SIGMA)
    fg = np.dstack([ndi.gaussian_filter(rgb[..., c] * deep, PROJ_SIGMA) for c in range(3)])
    fg = fg / np.maximum(weight, 1e-6)[..., None]
    if deep.any():
        # Thin parts with no interior nearby (moss strands, ropes): take the nearest interior pixel
        _, (iy, ix) = ndi.distance_transform_edt(~deep, return_indices=True)
        fg = np.where((weight < 0.05)[..., None], rgb[iy, ix], fg)
    d = fg - bg
    denom = (d * d).sum(-1)
    a_proj = np.clip(((rgb - bg) * d).sum(-1) / np.maximum(denom, 1e-6), 0.0, 1.0)
    use = (denom > 0.15) & ((depth < DEEP_PX) | (cast > 0.08))
    return np.where(use, np.minimum(alpha, a_proj), alpha), fg


def removed_pct(alpha: np.ndarray, eaten: np.ndarray) -> float:
    """Share of the subject that was made transparent away from any backdrop colour (report rule 9)."""
    subject = alpha.sum() + eaten.sum()
    return round(float(eaten.sum() / subject * 100), 2) if subject else 0.0


# ---------------------------------------------------------------- geometry helpers


def to_rgba(rgb: np.ndarray, alpha: np.ndarray) -> Image.Image:
    data = np.dstack([rgb, alpha])
    return Image.fromarray(np.round(data * 255).astype(np.uint8))  # 4 channels: RGBA


def content_box(alpha: np.ndarray, threshold: float = 0.02) -> tuple[int, int, int, int]:
    ys, xs = np.nonzero(alpha > threshold)
    return int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1


def trim(img: Image.Image, keep_width: bool = False, pad_frac: float = 0.02) -> Image.Image:
    """Crop to the content plus 2% padding. No padding where the subject is cut by the frame."""
    a = np.asarray(img)[..., 3] / 255.0
    x0, y0, x1, y1 = content_box(a)
    w, h = img.size
    pad = round(pad_frac * max(x1 - x0, y1 - y0))
    if keep_width:
        x0, x1 = 0, w
    touches = {"l": x0 <= 1, "t": y0 <= 1, "r": x1 >= w - 1, "b": y1 >= h - 1}
    crop = img.crop((x0, y0, x1, y1))
    pl = 0 if keep_width or touches["l"] else pad
    pr = 0 if keep_width or touches["r"] else pad
    pt = 0 if touches["t"] else pad
    pb = 0 if touches["b"] else pad
    canvas = Image.new("RGBA", (crop.width + pl + pr, crop.height + pt + pb), (0, 0, 0, 0))
    canvas.paste(crop, (pl, pt))
    return canvas


def bottom_fraction(img: Image.Image) -> float:
    a = np.asarray(img)[..., 3]
    rows = np.flatnonzero((a > 128).sum(1) >= 3)
    return round(float(rows.max() + 1) / img.height, 4) if rows.size else 1.0


def split_sheet(rgb: np.ndarray, alpha: np.ndarray, expected: int) -> tuple[list[tuple[np.ndarray, np.ndarray]], str]:
    """Connected components on the alpha channel, in reading order. A small bridge radius keeps
    neighbouring items apart; small detached bits (a leaf, a strand of moss) join the nearest item."""
    h, w = alpha.shape
    solid = alpha > 0.1
    radius = max(4, int(0.005 * max(h, w)))
    labels, n = ndi.label(ndi.binary_dilation(solid, iterations=radius))
    areas = ndi.sum(solid, labels, index=np.arange(1, n + 1))
    big = [i + 1 for i, area in enumerate(areas) if area >= 0.004 * h * w]
    big_map = np.where(np.isin(labels, big), labels, 0)
    if not big:
        return [], "no parts found"
    # Small detached bits (a leaf, a strand of moss) join the nearest big item if they are close to it.
    # Bits far from every item (the colour chips on the v01 sheet) are not part of any sprite: dropped.
    dist, (iy, ix) = ndi.distance_transform_edt(big_map == 0, return_indices=True)
    owner = np.where(dist <= max(12, 0.02 * max(h, w)), big_map[iy, ix], 0)
    stray_labels, n_stray = ndi.label(solid & (owner == 0))
    if n_stray:
        print(f"    dropped {n_stray} detached bit(s), {int((stray_labels > 0).sum())} px, far from any item")

    parts = []
    for idx in big:
        region = owner == idx
        ys, xs = np.nonzero(solid & region)
        parts.append({"region": region, "box": (xs.min(), ys.min(), xs.max(), ys.max())})

    # More parts than the sheet should hold: keep the largest (the extras are reference marks such as the
    # colour chips on the v01 sheet) and say what was dropped
    if len(parts) > expected:
        for p in parts:
            p["area"] = int((solid & p["region"]).sum())
        parts.sort(key=lambda p: p["area"], reverse=True)
        extra = parts[expected:]
        parts = parts[:expected]
        boxes = ", ".join(f"{e['box'][2] - e['box'][0] + 1}x{e['box'][3] - e['box'][1] + 1} at ({e['box'][0]},{e['box'][1]})" for e in extra)
        print(f"    dropped {len(extra)} extra part(s), smaller than every sprite: {boxes}")

    # Reading order: group into rows by vertical centre, then left to right
    heights = [p["box"][3] - p["box"][1] for p in parts]
    tolerance = 0.5 * float(np.median(heights))
    parts.sort(key=lambda p: (p["box"][1] + p["box"][3]) / 2)
    rows: list[list[dict]] = []
    for p in parts:
        cy = (p["box"][1] + p["box"][3]) / 2
        if rows and abs(cy - np.mean([(q["box"][1] + q["box"][3]) / 2 for q in rows[-1]])) < tolerance:
            rows[-1].append(p)
        else:
            rows.append([p])
    ordered = [p for row in rows for p in sorted(row, key=lambda p: p["box"][0])]

    note = "" if len(ordered) == expected else f"found {len(ordered)} parts, expected {expected}"
    return [(rgb, np.where(p["region"], alpha, 0.0)) for p in ordered], note


# ---------------------------------------------------------------- characters


def measure_figure(img: Image.Image) -> dict:
    """Feet baseline, torso centre and top of head (not the raised hand) in pixels."""
    a = np.asarray(img)[..., 3] > 128
    rows = np.flatnonzero(a.sum(1) >= 3)
    top, bottom = int(rows.min()), int(rows.max())
    height = bottom - top
    band = a[top + int(0.30 * height) : top + int(0.55 * height)]
    xs = np.nonzero(band)[1]
    torso_x = float(xs.mean()) if xs.size else img.width / 2
    half = max(4, int(0.07 * height))
    column = a[:, max(0, int(torso_x) - half) : int(torso_x) + half]
    head_rows = np.flatnonzero(column.sum(1) >= 2)
    head = int(head_rows.min()) if head_rows.size else top
    return {"baseline": bottom + 1, "torso_x": torso_x, "head": head}


def normalise_characters(assets: list[Asset]) -> None:
    """Same head-to-feet height, feet on one baseline, torso centred, all on one canvas size,
    so swapping poses or outfits never makes the figure jump. Centred anchors also make the
    Arabic mirror (scaleX(-1)) keep the figure in place."""
    if not assets:
        return
    measures = {x.id: measure_figure(x.image) for x in assets}
    heights = {k: m["baseline"] - m["head"] for k, m in measures.items()}
    target = min(heights.values())  # never upscale

    scaled = []
    for x in assets:
        m = measures[x.id]
        f = target / heights[x.id]
        img = x.image.resize((round(x.image.width * f), round(x.image.height * f)), Image.LANCZOS) if f != 1 else x.image
        ax, by = m["torso_x"] * f, m["baseline"] * f
        x0, y0, x1, y1 = content_box(np.asarray(img)[..., 3] / 255.0)
        scaled.append((x, img, ax, by, (x0, y0, x1, y1)))

    pad = round(0.02 * target)
    half_w = max(max(ax - b[0], b[2] - ax) for _, _, ax, _, b in scaled)
    up = max(by - b[1] for _, _, _, by, b in scaled)
    down = max(max(b[3] - by, 0) for _, _, _, by, b in scaled)
    width = int(np.ceil(2 * half_w)) + 2 * pad
    height = int(np.ceil(up + down)) + 2 * pad
    base_y = pad + int(np.ceil(up))

    for x, img, ax, by, _ in scaled:
        canvas = Image.new("RGBA", (width, height), (0, 0, 0, 0))
        canvas.alpha_composite(img, (round(width / 2 - ax), round(base_y - by)))
        x.image = canvas
        x.baseline = round(base_y / height, 4)
        x.anchor = {"x": 0.5, "y": x.baseline}
        x.display = round(width * CHARACTER_CSS_HEIGHT / target)
        x.notes.append(f"head {round((base_y - target) / height, 4)}")


# ---------------------------------------------------------------- ground strips


def level_columns(data: np.ndarray) -> tuple[np.ndarray, float]:
    """Take out the slow drift of light from one side to the other (the promenade darkens by a fifth from left to right).
    Repeated, it shows as a hard step at every seam, which no short cross-fade hides. The paving's own pattern stays."""
    height, width = data.shape[:2]
    out = data.copy()
    # A wide moving average, mirrored at the ends, in four bands of rows (the light also changes with depth)
    span = width // 5 | 1
    kernel = np.hanning(span + 2)[1:-1]
    kernel /= kernel.sum()
    ground = data[..., 3] > 128
    rows = np.flatnonzero(ground.any(1))
    edges = np.linspace(rows[0], rows[-1] + 1, 5).astype(int)
    centres, gains = [], []
    for top, bottom in zip(edges[:-1], edges[1:]):
        weight = ground[top:bottom, :, None]
        mean = (data[top:bottom, :, :3] * weight).sum(0) / np.maximum(weight.sum(0), 1)
        slow = np.stack([np.convolve(np.pad(mean[:, c], span // 2, mode="reflect"), kernel, mode="valid") for c in range(3)], axis=1)
        gains.append(slow.mean(0) / np.maximum(slow, 1))
        centres.append((top + bottom) / 2)
    drift = float(max(np.ptp(g) for g in gains))
    stack = np.stack(gains)  # bands, columns, channels
    at = np.interp(np.arange(height), centres, np.arange(4))
    low = np.floor(at).astype(int)
    high = np.minimum(low + 1, 3)
    mix = (at - low)[:, None, None]
    out[..., :3] = np.clip(data[..., :3] * (stack[low] * (1 - mix) + stack[high] * mix), 0, 255)
    return out, drift


def make_tileable(img: Image.Image, seam: int = 64) -> tuple[Image.Image, str]:
    """Level the light across the strip, then check that the left and right edges meet; if not, cross-fade a 64 px seam."""
    data, drift = level_columns(np.asarray(img).astype(np.float64))
    img = Image.fromarray(np.round(data).astype(np.uint8))
    ground = data[..., 3] > 128
    rows = ground.any(1)
    left, right = data[rows, :4, :3], data[rows, -4:, :3]
    seam_diff = float(np.abs(left[:, 0] - right[:, -1]).mean())
    inner = data[rows, :, :3]
    typical = float(np.abs(np.diff(inner, axis=1)).mean())
    if seam_diff <= 2.5 * typical:
        return img, f"light levelled by {drift:.0%}, tiles cleanly (edge diff {seam_diff:.1f}, typical {typical:.1f})"
    w = data.shape[1]
    t = np.linspace(0, 1, seam)[None, :, None]
    blended = data[:, w - seam :] * (1 - t) + data[:, :seam] * t
    out = data[:, : w - seam].copy()
    out[:, :seam] = blended
    fixed = Image.fromarray(np.round(out).astype(np.uint8))  # 4 channels: RGBA
    return fixed, f"light levelled by {drift:.0%}, seam fixed with a {seam} px cross-fade (edge diff {seam_diff:.1f}, typical {typical:.1f})"


# ---------------------------------------------------------------- export


def widths_for(display: int, source_width: int) -> list[int]:
    ladder = {display, display * 2}
    if display > 640:
        ladder.add(640)
    return sorted({min(w, source_width) for w in ladder})


def export(asset: Asset) -> dict:
    for old in WEB.glob(f"{asset.id}-*"):
        old.unlink()
    img = asset.image
    files: dict[str, list] = {"webp": [], "avif": []}
    for w in widths_for(asset.display, img.width):
        h = round(img.height * w / img.width)
        resized = img if w == img.width else img.resize((w, h), Image.LANCZOS)
        for fmt, opts in (("webp", {"quality": WEBP_QUALITY, "method": 5}), ("avif", {"quality": AVIF_QUALITY, "speed": 6})):
            name = f"{asset.id}-{w}.{fmt}"
            resized.save(WEB / name, fmt.upper(), **opts)
            files[fmt].append({"w": w, "h": h, "src": WEB_URL + name, "bytes": (WEB / name).stat().st_size})
    if asset.kind != "scene":
        asset.image.save(MASTER / f"{asset.id}.png", optimize=False, compress_level=6)
    return files


# ---------------------------------------------------------------- per raw file


def kind_of(asset_id: str) -> str:
    if asset_id in SCENES:
        return "scene"
    if asset_id == "v02_portrait_badge":
        return "portrait"
    if asset_id in ("v01_05", "v01_06", "v01_07"):
        return "head_ref"
    if asset_id.startswith("v01_"):
        return "character_ref"
    if asset_id.startswith(("v02_pose", "v03_")):
        return "character"
    if asset_id.startswith("v13_"):
        return "ground"
    if asset_id.startswith(("v04_", "v05_", "v06_")):
        return "landmark"
    if asset_id.startswith("v12_"):
        return "prop"
    if asset_id.startswith("v15_"):
        return "map_icon"
    if asset_id.startswith("v16_"):
        return "brief_object"
    if asset_id.startswith("v18_"):
        return "icon"
    return "landmark"


def process_raw(path: Path) -> list[Asset]:
    stem = path.stem
    src = str(path.relative_to(ROOT))
    image = Image.open(path).convert("RGB")
    if stem in SCENES:
        a = Asset(stem, "scene", src, None, image)
        a.anchor = {"x": 0.5, "y": 1.0}
        a.notes.append("full scene, not keyed")
        return [a]

    rgb = np.asarray(image).astype(np.float64) / 255.0
    chroma = detect_chroma(rgb)
    if chroma is None:
        a = Asset(stem, kind_of(stem), src, None, image)
        a.notes.append("WARNING: no chroma background found, exported as a scene")
        return [a]

    out_rgb, alpha, eaten = key_out(rgb, chroma)

    if stem in SHEETS:
        prefix, expected = SHEETS[stem]
        parts, note = split_sheet(out_rgb, alpha, expected)
        assets = []
        for i, (prgb, palpha) in enumerate(parts, start=1):
            pid = f"{prefix}_{i:02d}"
            img = trim(to_rgba(prgb, palpha))
            region = ndi.binary_dilation(palpha > 0, iterations=6)
            a = Asset(pid, kind_of(pid), src, chroma, img, removed_pct=removed_pct(palpha, eaten * region))
            if note:
                a.notes.append("WARNING: " + note)
            assets.append(a)
        if stem in PICKS:
            assets = pick_parts(stem, path, assets)
        return assets

    kind = kind_of(stem)
    img = to_rgba(out_rgb, alpha)
    a = Asset(stem, kind, src, chroma, img, removed_pct=removed_pct(alpha, eaten))
    if kind == "ground":
        a.image = trim(img, keep_width=True)
        a.image, note = make_tileable(a.image)
        a.notes.append(note)
        ga = np.asarray(a.image)[..., 3] > 128
        horizon = int(np.flatnonzero(ga.mean(1) > 0.5).min())
        a.baseline = round(horizon / a.image.height, 4)
        a.anchor = {"x": 0.0, "y": 1.0}
    else:
        a.image = trim(img)
    return [a]


def pick_parts(stem: str, path: Path, assets: list[Asset]) -> list[Asset]:
    rule = PICKS[stem]
    main_sheet = RAW / f"{rule['scale_to']}.png"
    scale = Image.open(main_sheet).width / Image.open(path).width if main_sheet.exists() else 1.0
    picked = []
    for n, target in rule["parts"].items():
        if n > len(assets):
            print(f"    WARNING: {path.name} has no part {n}")
            continue
        a = assets[n - 1]
        if abs(scale - 1.0) > 0.01:
            a.image = a.image.resize((round(a.image.width * scale), round(a.image.height * scale)), Image.LANCZOS)
        a.notes.append(f"from {path.name} part {n}, scaled x{scale:.3f} to match {rule['scale_to']}")
        a.id, a.kind = target, kind_of(target)
        picked.append(a)
    return picked


def finish(asset: Asset) -> None:
    if not asset.display:
        asset.display = DISPLAY_OVERRIDE.get(asset.id, DISPLAY.get(asset.kind, 400))
    if asset.baseline is None and asset.kind in ("landmark", "prop", "map_icon", "brief_object", "icon", "head_ref"):
        asset.baseline = bottom_fraction(asset.image)
        asset.anchor = {"x": 0.5, "y": asset.baseline}
    if asset.kind == "portrait":
        asset.anchor = {"x": 0.5, "y": 0.5}


def main(prefixes: list[str]) -> int:
    started = time.time()
    WEB.mkdir(parents=True, exist_ok=True)
    MASTER.mkdir(parents=True, exist_ok=True)
    names = {k: v for k, v in json.loads(NAMES.read_text("utf-8")).items() if not k.startswith("_")}
    manifest = json.loads(MANIFEST.read_text("utf-8")) if MANIFEST.exists() and prefixes else {"assets": {}}

    raws = sorted(RAW.glob("*.png"))
    if prefixes:
        raws = [p for p in raws if p.stem.startswith(tuple(prefixes))]
    if not raws:
        print("No raw images matched.")
        return 1

    assets: list[Asset] = []
    for path in raws:
        t = time.time()
        parts = process_raw(path)
        assets.extend(parts)
        print(f"  keyed {path.name:32s} -> {len(parts)} asset(s) in {time.time() - t:.1f}s")

    # A picked part replaces the part with the same id from the main sheet (PICKS)
    assets = list({a.id: a for a in assets}.values())

    # Characters share one canvas, so normalise them together (all of them when any is processed)
    characters = [a for a in assets if a.kind == "character"]
    if characters and prefixes:
        print("  note: characters are normalised together; run without prefixes after changing any pose")
    normalise_characters(characters)
    # The v01 reference views are smaller; normalise them on their own so they never shrink the poses.
    normalise_characters([a for a in assets if a.kind == "character_ref"])

    for a in assets:
        finish(a)
        t = time.time()
        files = export(a)
        manifest["assets"][a.id] = {
            "name": names.get(a.id, a.id.split("_", 1)[1] if "_" in a.id else a.id),
            "kind": a.kind,
            "source": a.source,
            "chroma": a.chroma,
            "width": a.image.width,
            "height": a.image.height,
            "aspect": round(a.image.width / a.image.height, 4),
            "baseline": a.baseline,
            "anchor": a.anchor,
            "displayWidth": a.display,
            "master": None if a.kind == "scene" else f"/assets/processed/master/{a.id}.png",
            "files": files,
            "removedPct": a.removed_pct,
            "flagged": a.removed_pct > FLAG_REMOVED_PCT or any(n.startswith("WARNING") for n in a.notes),
            "notes": a.notes,
        }
        print(f"  wrote {a.id:28s} {len(files['webp'])} sizes in {time.time() - t:.1f}s")

    manifest["generated"] = time.strftime("%Y-%m-%d %H:%M")
    manifest["assets"] = dict(sorted(manifest["assets"].items()))
    MANIFEST.write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + "\n", "utf-8")

    # Report
    print("\nREPORT")
    print(f"{'id':28s} {'name':26s} {'kind':13s} {'chroma':8s} {'size':>11s} {'removed':>8s}  notes")
    flagged = 0
    for a in assets:
        entry = manifest["assets"][a.id]
        mark = "!" if entry["flagged"] else " "
        flagged += entry["flagged"]
        size = f"{a.image.width}x{a.image.height}"
        print(f"{mark}{a.id:27s} {entry['name']:26s} {a.kind:13s} {a.chroma or '-':8s} {size:>11s} {a.removed_pct:7.2f}%  {'; '.join(a.notes)}")
    total = sum(f["bytes"] for e in manifest["assets"].values() for f in e["files"]["webp"] + e["files"]["avif"])
    print(f"\n{len(assets)} assets, {flagged} flagged (more than {FLAG_REMOVED_PCT}% of subject removed, or a warning).")
    print(f"Web files total {total / 1e6:.1f} MB. Done in {time.time() - started:.0f}s. Manifest: {MANIFEST.relative_to(ROOT)}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
