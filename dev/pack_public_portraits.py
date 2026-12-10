"""Collect public, already mapped RTG portraits into optimized, attributed WebP files.
No login, paywall, blocked request or access-control bypass. Source URLs and rights status remain recorded.
Existing verified assets are never overwritten. Run on a review branch, then publish only reviewed results.
"""
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor, as_completed
from urllib.parse import urlparse
from collections import defaultdict
from threading import Semaphore
from io import BytesIO
import hashlib
import json
import re
import time
import requests
from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / "assets" / "portraits"
INDEX = ASSETS / "index.json"
CATALOG = ASSETS / "external-catalog.json"
REPORT = ASSETS / "public-reference-report.json"
HOSTS = {
    "images.loldle.net", "static.wikia.nocookie.net", "lol.fandom.com",
    "static.lolesports.com", "static.inven.co.kr", "static.gosugamers.net",
    "images.squarespace-cdn.com", "moegirl.uk", "static.invenglobal.com",
    "cdn.oneesports.vn", "news.nateimg.co.kr", "liquipedia.net",
    "image.ajunews.com", "image.xportsnews.com", "kprofiles.com",
    "upload.wikimedia.org", "yt3.googleusercontent.com", "yt3.ggpht.com",
}
MAX_BYTES = 10 * 1024 * 1024
Image.MAX_IMAGE_PIXELS = 28_000_000
LIMITS = {host: Semaphore(3) for host in HOSTS}

def host(url):
    try:
        p = urlparse(url)
        return p.hostname if p.scheme == "https" and p.hostname in HOSTS else None
    except Exception:
        return None

def identity(row):
    return row["role"], str(row["name"]).strip().casefold()

def photo_year(row):
    years = set()
    for label in row.get("referenceLabels", []):
        m = re.search(r"(?<!\d)(20\d{2})년(?: 공개)?(?: 참고)? 사진", str(label))
        if m:
            years.add(int(m.group(1)))
    return next(iter(years)) if len(years) == 1 else None

def priority(row):
    h = host(row["url"])
    return (
        0 if row.get("source") else 1,
        0 if h == "images.loldle.net" else 1 if h == "static.wikia.nocookie.net" else 3 if h == "lol.fandom.com" else 2,
        row["url"],
    )

def safe_filename(name):
    safe = re.sub(r"[^a-z0-9]+", "-", name.casefold()).strip("-")[:35]
    return safe or "profile"

def request_image(url):
    initial = host(url)
    if not initial:
        raise ValueError("unapproved or non-HTTPS source")
    with LIMITS[initial]:
        current = url
        # Follow public HTTP redirects only to existing source hosts.
        for _ in range(4):
            with requests.get(current, headers={"User-Agent": "RoadToGlory/1.0 (public image references; source attribution retained)", "Accept": "image/*"}, timeout=(5, 9), stream=True, allow_redirects=False) as r:
                if r.is_redirect:
                    from urllib.parse import urljoin
                    current = urljoin(current, r.headers.get("Location", ""))
                    if not host(current):
                        raise ValueError("redirect outside source hosts")
                    continue
                r.raise_for_status()
                if not r.headers.get("Content-Type", "").lower().startswith("image/"):
                    raise ValueError("not an image response")
                if int(r.headers.get("Content-Length", "0") or 0) > MAX_BYTES:
                    raise ValueError("image exceeds size limit")
                data = bytearray()
                for chunk in r.iter_content(65536):
                    data.extend(chunk)
                    if len(data) > MAX_BYTES:
                        raise ValueError("image exceeds size limit")
                return bytes(data)
    raise ValueError("too many redirects")

def convert(row, year):
    raw_url = row["url"]
    h = host(raw_url)
    if not h:
        raise ValueError("invalid source")
    # Public thumbnail variant, not an access-control workaround.
    url = re.sub(r"=s\d+(?=-|$)", "=s320", raw_url) if h in {"yt3.ggpht.com", "yt3.googleusercontent.com"} else raw_url
    raw = request_image(url)
    with Image.open(BytesIO(raw)) as im:
        im = ImageOps.exif_transpose(im)
        if min(im.size) < 48:
            raise ValueError("image too small")
        im.thumbnail((320, 320), Image.Resampling.LANCZOS)
        im = im.convert("RGBA" if "A" in im.getbands() else "RGB")
        out = BytesIO()
        im.save(out, "WEBP", quality=81, method=4)
        size = list(im.size)
    data = out.getvalue()
    sha = hashlib.sha256(data).hexdigest()
    role, name_key = identity(row)
    source_hash = hashlib.sha256((role + "|" + name_key + "|" + str(year) + "|" + raw_url).encode()).hexdigest()[:12]
    path = ASSETS / role / ("ref-" + safe_filename(name_key) + "-" + str(year or "profile") + "-" + source_hash + ".webp")
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(data)
    return {
        "role": role, "name": row["name"], "year": year,
        "local": "./" + path.relative_to(ROOT).as_posix(), "remote": raw_url,
        "source": row.get("source") or raw_url,
        "credit": (row.get("credit") or h) + " · 공개 참조 이미지 / WebP 축소 · 재사용 권리 미확인",
        "reuse": "unverified", "bytes": len(data), "dimensions": size, "sha256": sha,
        "referenceLabels": row.get("referenceLabels", []), "publicReference": True,
    }

def collect(group, choices):
    role, name_key, year = group
    errors = []
    for row in sorted(choices, key=priority)[:3]:
        try:
            return convert(row, year), {"role": role, "name": row["name"], "year": year, "status": "imported"}
        except (requests.RequestException, OSError, ValueError, Image.DecompressionBombError) as e:
            errors.append({"url": row["url"], "reason": str(e)[:140]})
    return None, {"role": role, "name": choices[0]["name"], "year": year, "status": "unavailable", "errors": errors}

def main():
    index = json.loads(INDEX.read_text(encoding="utf-8"))
    entries = index["entries"]
    existing = {(a["role"], a["name"].strip().casefold(), a.get("year")) for a in entries if a.get("local") and (ROOT / a["local"].removeprefix("./")).is_file()}
    groups = defaultdict(list)
    seen = set()
    for row in json.loads(CATALOG.read_text(encoding="utf-8"))["entries"]:
        if row.get("role") not in {"coach", "player"} or not row.get("name") or not host(row.get("url", "")):
            continue
        key = (*identity(row), photo_year(row))
        # Existing role-specific local portrait for that year already wins. Never replace it.
        if key in existing or (key[0] == "coach" and any(x[:2] == key[:2] for x in existing)):
            continue
        if (key, row["url"]) in seen:
            continue
        seen.add((key, row["url"]))
        groups[key].append(row)
    imported, report = [], []
    # Bounded concurrency and no retry on access denial.
    order = sorted(groups.items(), key=lambda item: (item[0][0] != "coach", item[0][1], item[0][2] or 0))
    with ThreadPoolExecutor(max_workers=12) as pool:
        futures = [pool.submit(collect, key, rows) for key, rows in order]
        for n, f in enumerate(as_completed(futures), 1):
            item, status = f.result()
            report.append(status)
            if item:
                imported.append(item)
            if n % 40 == 0:
                print(f"Processed {n}/{len(futures)} groups; {len(imported)} valid WebP", flush=True)
    imported.sort(key=lambda a: (a["role"], a["name"].casefold(), a.get("year") or 0))
    entries.extend(imported)
    INDEX.write_text(json.dumps(index, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    report.sort(key=lambda a: (a["role"], a["name"].casefold(), a.get("year") or 0))
    summary = {"groups": len(groups), "imported": len(imported), "unavailable": len(groups)-len(imported),
               "localTotal": sum(bool(a.get("local")) for a in entries), "newBytes": sum(a["bytes"] for a in imported),
               "notes": "Public reference copies; reuse rights not assumed; blocked sources skipped. Source and rights status preserved.",
               "results": report}
    REPORT.write_text(json.dumps(summary, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({k:v for k,v in summary.items() if k != "results"}, ensure_ascii=False))
if __name__ == "__main__":
    main()
