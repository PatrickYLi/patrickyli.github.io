#!/usr/bin/env python3
"""Build a photo album from numbered JPEGs. Requires Pillow with WebP support and Ruby."""

import argparse
from datetime import date, datetime, timezone
import io
import json
from pathlib import Path
import re
import subprocess
import tempfile

from PIL import Image, ImageCms, ImageOps


ROOT = Path(__file__).resolve().parents[1]
WIDTHS = (640, 1280, 2048)
SRGB = ImageCms.ImageCmsProfile(ImageCms.createProfile("sRGB"))


def ruby_yaml(program, source):
    # Use the YAML reader shipped with Jekyll's Ruby, including for hand-edited albums.
    return subprocess.run(
        ["ruby", "-ryaml", "-rjson", "-rdate", "-e", program],
        input=source, text=True, capture_output=True, check=True,
    ).stdout


def read_album(path):
    if not path.exists():
        return {}, ""
    header, body = path.read_text().removeprefix("---\n").split("\n---", 1)
    data = ruby_yaml(
        "print JSON.generate(YAML.safe_load(STDIN.read, permitted_classes: [Date, Time]))",
        header,
    )
    return json.loads(data), body.lstrip("\n")


def numbered_photos(directory):
    photos = {}
    for path in directory.iterdir():
        if path.name.startswith(".") or not path.is_file() or path.suffix.lower() not in {".jpeg", ".jpg"}:
            continue
        suffix = re.search(r"(\d+)$", path.stem)
        if not suffix:
            raise ValueError(f"Give {path.name} a numeric suffix to set its position in the album.")
        photo_id = str(int(suffix[1])).zfill(2)
        if photo_id in photos:
            raise ValueError(f"{photos[photo_id].name} and {path.name} share the number {photo_id}.")
        photos[photo_id] = path
    if not photos:
        raise ValueError(f"No JPEGs found in {directory}.")
    return dict(sorted(photos.items(), key=lambda item: int(item[0])))


def render(path, photo_id, alt, output):
    with Image.open(path) as image:
        original_width, original_height = image.size
        rotated = image.getexif().get(274) in {5, 6, 7, 8}
        if rotated:
            original_width, original_height = original_height, original_width
        width = min(original_width, WIDTHS[-1])
        height = max(1, round(original_height * width / original_width))
        image.draft("RGB", (height, width) if rotated else (width, height))
        icc = image.info.get("icc_profile")
        picture = ImageOps.exif_transpose(image).resize((width, height), Image.Resampling.LANCZOS)
        if icc:
            picture = ImageCms.profileToProfile(
                picture, ImageCms.ImageCmsProfile(io.BytesIO(icc)), SRGB, outputMode="RGB",
            )
        else:
            picture = picture.convert("RGB")

        widths = sorted({min(width, target) for target in WIDTHS})
        for target in widths:
            size = (target, max(1, round(original_height * target / original_width)))
            scaled = picture if target == width else picture.resize(size, Image.Resampling.LANCZOS)
            scaled.save(output / f"{photo_id}-{target}.webp", "WEBP",
                        quality=84, method=5, icc_profile=SRGB.tobytes())
    return {"id": photo_id, "width": width, "height": height, "widths": widths, "alt": alt}


def prepare(args):
    if not re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", args.slug):
        raise ValueError("Use lowercase letters, numbers and hyphens for the album slug.")
    manifest = ROOT / "_albums" / f"{args.slug}.md"
    destination = ROOT / "assets" / "photos" / args.slug
    album, body = read_album(manifest)
    if not album:
        album["added_at"] = datetime.now(timezone.utc).isoformat(timespec="seconds")
    sources = numbered_photos(args.source)
    descriptions = {str(item["id"]).zfill(2): item["alt"] for item in album.get("photos", [])}
    if args.alts:
        supplied = json.loads(args.alts.read_text())
        if not isinstance(supplied, dict) or not all(isinstance(v, str) for v in supplied.values()):
            raise ValueError("--alts expects a JSON object of photo numbers and description strings.")
        descriptions.update({str(k).zfill(2): v.strip() for k, v in supplied.items()})

    for field in ("title", "location", "camera"):
        if getattr(args, field):
            album[field] = getattr(args, field)
    album.setdefault("title", args.slug.replace("-", " ").title())
    if args.date:
        month = date.fromisoformat(args.date + "-01")
        album.update(date=month.isoformat(), date_label=month.strftime("%B %Y"))
    if not album.get("date_label") or not album.get("location"):
        raise ValueError("Supply --date YYYY-MM and --location for a new album.")
    cover = str(args.cover or album.get("cover") or next(iter(sources))).zfill(2)
    if cover not in sources:
        raise ValueError(f"Cover {cover} is missing from {args.source}.")
    album.update(album_id=args.slug, cover=cover, permalink=f"/photos/{args.slug}/")

    for photo_id, path in sources.items():
        if not descriptions.get(photo_id):
            descriptions[photo_id] = input(f"Describe {path.name}: ").strip()
            if not descriptions[photo_id]:
                raise ValueError(f"The description for {path.name} is empty.")

    manifest.parent.mkdir(parents=True, exist_ok=True)
    destination.mkdir(parents=True, exist_ok=True)
    # Finish conversions before updating any published path. A failed import is safe to retry.
    with tempfile.TemporaryDirectory(dir=ROOT, prefix=".album-build-") as tmp:
        stage = Path(tmp)
        album["photos"] = [
            render(path, photo_id, descriptions[photo_id], stage) for photo_id, path in sources.items()
        ]
        header = ruby_yaml("print YAML.dump(JSON.parse(STDIN.read))", json.dumps(album))
        document = stage / manifest.name
        document.write_text(header + "---\n" + body)
        for picture in stage.glob("*.webp"):
            picture.replace(destination / picture.name)
        document.replace(manifest)
    print(f"Prepared {len(sources)} photographs for {album['permalink']}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__, epilog=(
        "For a new album supply --date and --location. Pick an optional --cover by photo number. "
        "Descriptions are requested once and retained in _albums/SLUG.md on later imports. "
        "For a batch import, --alts accepts a JSON object mapping photo numbers to descriptions."
    ))
    parser.add_argument("slug", help="URL name, such as izumo")
    parser.add_argument("source", type=Path, help="folder containing JPEGs with distinct numeric suffixes")
    parser.add_argument("--title")
    parser.add_argument("--location")
    parser.add_argument("--date", help="display month, as YYYY-MM")
    parser.add_argument("--camera")
    parser.add_argument("--cover", help="number at the end of a photo filename")
    parser.add_argument("--alts", type=Path, help="JSON file with descriptions keyed by photo number")
    try:
        prepare(parser.parse_args())
    except (OSError, ValueError, EOFError, subprocess.CalledProcessError) as err:
        parser.exit(1, f"Album import failed: {err}\n")
