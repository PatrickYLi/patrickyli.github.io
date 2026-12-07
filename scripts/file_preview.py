"""Make the built Jekyll site browsable directly from Finder, including its directory indexes."""
import base64
import os
from pathlib import Path
import re
import shutil
import tempfile
from urllib.parse import urlsplit, urlunsplit

ROOT = Path(__file__).resolve().parents[1]
BUILD = ROOT / "_site"
PREVIEW = ROOT / "_preview"


def local_url(url, directory):
    parts = urlsplit(url)
    if parts.scheme or parts.netloc or not parts.path.startswith("/"):
        return url
    target = BUILD / parts.path.lstrip("/")
    if target.is_dir():
        target = target / "index.html"
    path = os.path.relpath(target, directory).replace(os.sep, "/")
    return urlunsplit(("", "", path, parts.query, parts.fragment))


def rewrite_page(page):
    def replace_attribute(match):
        attr, quote, value = match.groups()
        if attr == "srcset":
            candidates = []
            for candidate in value.split(","):
                url, *descriptor = candidate.strip().split()
                candidates.append(" ".join([local_url(url, page.parent), *descriptor]))
            value = ", ".join(candidates)
        else:
            value = local_url(value, page.parent)
        return attr + "=" + quote + value + quote

    return re.sub(r"""\b(href|src|srcset)=(["'])(.*?)\2""", replace_attribute, page.read_text())


def write_preview(destination):
    shutil.copytree(BUILD, destination)
    for page in BUILD.rglob("*.html"):
        (destination / page.relative_to(BUILD)).write_text(rewrite_page(page))
    # Some browsers restrict file-URL web fonts. Embed the two local typefaces in this preview.
    css = destination / "assets/css/studio/style.css"
    style = css.read_text()
    for name in ("geist", "hedvig"):
        data = (BUILD / f"assets/fonts/{name}.ttf").read_bytes()
        style = style.replace(f"../../fonts/{name}.ttf", "data:font/ttf;base64," + base64.b64encode(data).decode())
    css.write_text(style)


def main():
    if not (BUILD / "index.html").is_file():
        raise SystemExit("Build the site with Jekyll first.")
    with tempfile.TemporaryDirectory(dir=ROOT, prefix=".file-preview-") as temporary:
        stage = Path(temporary) / "new"
        previous = Path(temporary) / "previous"
        write_preview(stage)
        if PREVIEW.exists():
            PREVIEW.replace(previous)
        try:
            stage.replace(PREVIEW)
        except OSError:
            if previous.exists():
                previous.replace(PREVIEW)
            raise
    print(PREVIEW / "index.html")


if __name__ == "__main__":
    main()
