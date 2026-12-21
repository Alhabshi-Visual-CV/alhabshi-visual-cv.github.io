"""Find the 9 empty clearings on the Site Plan map (build prompt C05) and write their centres to content/siteplan.json.

The map, v14_site_plan_empty, is painted with 9 flat circles of pale sand along one winding path. This script finds
them by colour and roundness, puts them in path order (the path starts at the bottom left and winds up row by row,
like a snake, to the sea at the top right) and stores centre and diameter as percentages of the map, so the layout
scales with the image.

Salem tunes the numbers by hand in content/siteplan.json afterwards. So this script never overwrites existing spots
unless it is run with --force:

    npm run siteplan               # prints what it finds, writes only if no spots exist yet
    npm run siteplan -- --force    # replaces the spots (keeps everything else in the file)
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage

ROOT = Path(__file__).resolve().parent.parent
MAP = ROOT / 'assets/raw/v14_site_plan_empty.png'
OUT = ROOT / 'content/siteplan.json'

# The map icons from V15, in cue order: the badge for the Gate (CUE 00), then CUE 01 to 08.
ICONS = [f'v15_{n:02d}' for n in range(1, 10)]
CUES = [f'{n:02d}' for n in range(0, 9)]


def find_clearings(path: Path) -> list[dict]:
    rgb = np.asarray(Image.open(path).convert('RGB')).astype(np.int16)
    h, w, _ = rgb.shape
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    # Pale sand, about (252, 214, 152). The painted path has the same colour but is thin, so an opening removes it.
    sand = (r > 238) & (g > 195) & (g < 232) & (b > 125) & (b < 180) & (r - b > 75) & (r - b < 125)
    sand = ndimage.binary_opening(sand, structure=np.ones((31, 31)))
    sand = ndimage.binary_fill_holes(sand)
    labels, count = ndimage.label(sand)
    found = []
    for i in range(1, count + 1):
        ys, xs = np.nonzero(labels == i)
        area = len(xs)
        if area < (w * h) * 0.005:  # too small for a clearing
            continue
        box_w = xs.max() - xs.min() + 1
        box_h = ys.max() - ys.min() + 1
        roundness = area / (np.pi * (max(box_w, box_h) / 2) ** 2)  # 1 for a perfect disc
        if roundness < 0.7 or not 0.75 < box_w / box_h < 1.33:
            continue
        found.append({'x': xs.mean() / w * 100, 'y': ys.mean() / h * 100, 'd': (box_w + box_h) / 2 / w * 100})
    return found


def path_order(spots: list[dict]) -> list[dict]:
    """Rows from the bottom up; the bottom row runs left to right, the next right to left, and so on."""
    rows: list[list[dict]] = []
    for spot in sorted(spots, key=lambda s: -s['y']):
        if rows and abs(rows[-1][0]['y'] - spot['y']) < 12:
            rows[-1].append(spot)
        else:
            rows.append([spot])
    ordered = []
    for i, row in enumerate(rows):
        ordered += sorted(row, key=lambda s: s['x'], reverse=i % 2 == 1)
    return ordered


def main() -> None:
    force = '--force' in sys.argv
    spots = path_order(find_clearings(MAP))
    for n, spot in enumerate(spots):
        print(f"{n}: x {spot['x']:.1f}%  y {spot['y']:.1f}%  diameter {spot['d']:.1f}% of the width")
    if len(spots) != len(CUES):
        sys.exit(f'Found {len(spots)} clearings, expected {len(CUES)}. Nothing written.')

    data = json.loads(OUT.read_text(encoding='utf-8')) if OUT.exists() else {}
    if data.get('spots') and not force:
        print(f'{OUT.relative_to(ROOT)} already has spots (perhaps tuned by hand). Run with --force to replace them.')
        return
    data.setdefault(
        '_note',
        'Site Plan (C05). spots: one per cue, in cue order; x and y are the centre of the clearing on the map and d its '
        'diameter, all in percent of the map width (x, d) or height (y). Tune them by hand; scripts/siteplan_clearings.py '
        'found the first values. pages: where the two edge entries sit, in the same units.',
    )
    data['map'] = 'v14_site_plan_empty'
    data['spots'] = [
        {'cue': cue, 'icon': icon, 'x': round(s['x'], 1), 'y': round(s['y'], 1), 'd': round(s['d'], 1)}
        for cue, icon, s in zip(CUES, ICONS, spots)
    ]
    data.setdefault('pages', {'brief': {'x': 4, 'y': 6}, 'record': {'x': 96, 'y': 94}})
    OUT.write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print(f'Wrote {OUT.relative_to(ROOT)}')


if __name__ == '__main__':
    main()
