"""Salem's real photos for the Route (build prompt C04): content/photos -> assets/processed/photos.

Every JPG, PNG or WebP in content/photos is turned upright (EXIF orientation), resized to small web widths
and saved as WebP and AVIF without any metadata, so camera details and GPS locations never reach the site.
The site reads assets/processed/photos/manifest.json; content/photos.json says which photo goes where.

Run: npm run photos
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / "content" / "photos"
OUT = ROOT / "assets" / "processed" / "photos"
WIDTHS = (320, 640)  # polaroids and the CUE 05 strip are small; 640 covers them at 2x
SUFFIXES = {".jpg", ".jpeg", ".png", ".webp"}


def main() -> int:
    OUT.mkdir(parents=True, exist_ok=True)
    manifest: dict[str, dict] = {}
    files = sorted(p for p in SOURCE.iterdir() if p.suffix.lower() in SUFFIXES)
    for path in files:
        with Image.open(path) as opened:
            img = ImageOps.exif_transpose(opened).convert("RGB")
        entry: dict = {"w": img.width, "h": img.height, "webp": [], "avif": []}
        for width in sorted({min(w, img.width) for w in WIDTHS}):
            height = round(img.height * width / img.width)
            small = img.resize((width, height), Image.LANCZOS)
            for fmt, quality in (("webp", 80), ("avif", 55)):
                name = f"{path.stem}-{width}.{fmt}"
                small.save(OUT / name, fmt.upper(), quality=quality)  # no exif= argument: metadata is dropped
                entry[fmt].append({"w": width, "h": height, "src": f"/assets/processed/photos/{name}", "bytes": (OUT / name).stat().st_size})
        manifest[path.name] = entry
        print(f"{path.name}: {img.width}x{img.height} -> {', '.join(str(f['w']) for f in entry['webp'])}")
    # Remove outputs of photos that are gone
    keep = {Path(f["src"]).name for e in manifest.values() for fmt in ("webp", "avif") for f in e[fmt]}
    for old in OUT.iterdir():
        if old.name != "manifest.json" and old.name not in keep:
            old.unlink()
    (OUT / "manifest.json").write_text(json.dumps({"photos": manifest}, indent=2) + "\n", encoding="utf-8")
    listed = json.loads((ROOT / "content" / "photos.json").read_text(encoding="utf-8"))
    for key, value in listed.items():
        if key.startswith("_"):
            continue
        for item in value.get("items", []):
            if item.get("file") not in manifest:
                print(f"photos.json lists {item.get('file')!r} for CUE {key}, but content/photos has no such file", file=sys.stderr)
    print(f"{len(manifest)} photo(s) processed")
    return 0


if __name__ == "__main__":
    sys.exit(main())
