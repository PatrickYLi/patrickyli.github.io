"""Refresh the public Music archive from the anonymous UAPI Bilibili feed."""
import argparse
import hashlib
import json
import re
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path
from tempfile import NamedTemporaryFile
from urllib.parse import urlencode, urlsplit
from urllib.request import Request, urlopen


MID = "5894810"
ARCHIVE = Path(__file__).resolve().parents[1] / "_data" / "bilibili_archive.json"
ENDPOINT = "https://uapis.cn/api/v1/social/bilibili/archives"
TOKYO_TIME = timezone(timedelta(hours=9))
PAGE_SIZE = 20


def fetch_page(number, page_size=PAGE_SIZE):
    query = urlencode({"mid": MID, "pn": number, "ps": page_size, "orderby": "pubdate"})
    request = Request(f"{ENDPOINT}?{query}", headers={
        "Accept": "application/json",
        "User-Agent": "Patrick Music Catalogue/1.0 (+https://patrickyli.github.io/music/)",
    })
    with urlopen(request, timeout=20) as response:
        page = json.load(response)
    size, total, rows = page["size"], page["total"], page["videos"]
    if (page["page"] != number or size != page_size
            or not isinstance(total, int) or total < 0 or not isinstance(rows, list)
            or len(rows) > size):
        raise ValueError(f"Invalid archive page {number}")
    return page


def public_video(row, previous):
    bvid = row["bvid"]
    title = row["title"].strip()
    cover = urlsplit(row["cover"])
    if (not re.fullmatch(r"BV[0-9A-Za-z]{10}", bvid) or not title
            or cover.scheme not in ("http", "https")
            or not re.fullmatch(r"i\d+\.hdslb\.com", cover.netloc)
            or not re.fullmatch(r"/bfs/[\w./%~-]+", cover.path)):
        raise ValueError("Invalid public video metadata")
    image = f"https://{cover.netloc}{cover.path}"
    old_image = previous.get(bvid, {}).get("cover", "")
    # Bilibili rotates CDN hosts for the same image.
    if old_image and urlsplit(old_image).path == cover.path:
        image = old_image

    seconds = row["duration"]
    stamp = row["publish_time"]
    if not isinstance(seconds, int) or seconds < 0 or not isinstance(stamp, int) or stamp <= 0:
        raise ValueError(f"Invalid date or duration for {bvid}")
    hours, remainder = divmod(seconds, 3600)
    minutes, seconds = divmod(remainder, 60)
    duration = f"{minutes:02}:{seconds:02}"
    return {"bvid": bvid, "title": title,
            "published_on": datetime.fromtimestamp(stamp, TOKYO_TIME).date().isoformat(),
            "cover": image, "duration": f"{hours:02}:{duration}" if hours else duration}


def read_pages(first):
    size = first["size"]
    rows = list(first["videos"])
    totals = {first["total"]}
    number = 1
    page = first
    while len(page["videos"]) == size:
        number += 1
        if len(rows) > max(totals):
            raise ValueError("The pages exceed the reported catalogue size")
        page = fetch_page(number, size)
        totals.add(page["total"])
        rows.extend(page["videos"])
    ids = {v["bvid"] for v in rows}
    public = [v for v in rows if v["state"] == 0]
    if len(ids) != len(rows):
        raise ValueError("The returned pages contain duplicate videos")
    if any(a["publish_time"] < b["publish_time"] for a, b in zip(public, public[1:])):
        raise ValueError("The feed changed order during pagination")

    return public, len(rows), totals


def sync(path, full=False):
    archive = json.loads(path.read_text(encoding="utf-8"))
    if archive["mid"] != MID:
        raise ValueError("The saved archive belongs to a different account")
    previous = {v["bvid"]: v for v in archive["videos"]}
    first = fetch_page(1)
    first_public = [public_video(v, previous) for v in first["videos"] if v["state"] == 0]
    if (not full and archive.get("revision")
            and first["total"] >= len(previous)
            and len(first_public) == min(PAGE_SIZE, len(previous))
            and first_public == archive["videos"][:len(first_public)]):
        print(f"Latest page unchanged ({len(previous)} public videos in archive).")
        return

    public, row_count, totals = read_pages(first)
    videos = [public_video(v, previous) for v in public]
    # A reported total can include private posts. Verify ambiguous results using
    # different page boundaries before accepting additions or removing old links.
    if not totals.intersection({row_count, len(public)}):
        other, _, other_totals = read_pages(fetch_page(1, 30))
        if [public_video(v, previous) for v in other] != videos:
            raise ValueError("Independent pagination did not reproduce the public catalogue")
        totals.update(other_totals)
        if not row_count and previous and 0 not in totals:
            raise ValueError("The feed returned no rows but still reports submissions")
    encoded = json.dumps(videos, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
    revision = hashlib.sha256(encoded.encode()).hexdigest()[:16]
    if videos == archive["videos"] and revision == archive.get("revision"):
        print(f"Verified all {len(videos)} public videos. No changes.")
        return

    # A new upload or privacy change between pages can shift an otherwise valid result.
    check = fetch_page(1)
    if (check["total"] not in totals or
            [public_video(v, previous) for v in check["videos"] if v["state"] == 0] != first_public):
        raise ValueError("First page changed while reading the archive")
    updated = {"mid": MID, "updated_on": datetime.now(TOKYO_TIME).date().isoformat(),
               "revision": revision, "videos": videos}
    with NamedTemporaryFile(mode="w", encoding="utf-8", dir=path.parent, delete=False) as temp:
        temporary = Path(temp.name)
        try:
            json.dump(updated, temp, ensure_ascii=False, indent=2)
            temp.write("\n")
            temp.flush()
            temporary.chmod(0o644)
            temporary.replace(path)
        finally:
            temporary.unlink(missing_ok=True)
    print(f"Saved {len(videos)} public videos ({revision}).")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--full", action="store_true", help="Check older titles and publication changes as well.")
    args = parser.parse_args()
    try:
        sync(ARCHIVE, full=args.full)
    except (OSError, ValueError, KeyError, TypeError, OverflowError) as error:
        sys.exit(f"Music sync failed. Kept the previous archive. {error}")
