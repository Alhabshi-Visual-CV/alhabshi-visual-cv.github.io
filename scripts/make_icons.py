"""Favicon set from v18, the dallah (C10): npm run icons. Writes to public/:
favicon.ico (16, 32, 48), icon-192.png and icon-512.png (transparent), icon-maskable-512.png and
apple-touch-icon.png (on Floodlight Cream, inside the safe zone), and site.webmanifest.
Source: assets/processed/master/v18_icon_dallah.png (the C01 cut-out); run again if it changes.
"""
import json
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'public'
CREAM = (255, 244, 214, 255)  # --c-cream
NAVY = '#14213D'  # --c-navy

src = Image.open(ROOT / 'assets/processed/master/v18_icon_dallah.png').convert('RGBA')
src = src.crop(src.getchannel('A').point(lambda a: 255 if a > 8 else 0).getbbox())


def square(size: int, fill: float, background=(0, 0, 0, 0)) -> Image.Image:
    """The dallah centred on a square, its longer side at `fill` of the square."""
    canvas = Image.new('RGBA', (size, size), background)
    scale = size * fill / max(src.size)
    small = src.resize((max(1, round(src.width * scale)), max(1, round(src.height * scale))), Image.LANCZOS)
    canvas.alpha_composite(small, ((size - small.width) // 2, (size - small.height) // 2))
    return canvas


square(48, 0.94).save(OUT / 'favicon.ico', sizes=[(16, 16), (32, 32), (48, 48)])
square(192, 0.9).save(OUT / 'icon-192.png', optimize=True)
square(512, 0.9).save(OUT / 'icon-512.png', optimize=True)
# Maskable icons are cut to a circle or rounded square: keep the dallah inside the middle 70 percent
square(512, 0.66, CREAM).save(OUT / 'icon-maskable-512.png', optimize=True)
square(180, 0.78, CREAM).convert('RGB').save(OUT / 'apple-touch-icon.png', optimize=True)

manifest = {
    'name': 'Salem Alhabshi · Run of Show',
    'short_name': 'Run of Show',
    'start_url': './',
    'display': 'browser',
    'background_color': '#FFF4D6',
    'theme_color': NAVY,
    'icons': [
        {'src': './icon-192.png', 'sizes': '192x192', 'type': 'image/png'},
        {'src': './icon-512.png', 'sizes': '512x512', 'type': 'image/png'},
        {'src': './icon-maskable-512.png', 'sizes': '512x512', 'type': 'image/png', 'purpose': 'maskable'},
    ],
}
(OUT / 'site.webmanifest').write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
for name in ('favicon.ico', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png', 'site.webmanifest'):
    print(f'public/{name}: {round((OUT / name).stat().st_size / 1024, 1)} KB')
