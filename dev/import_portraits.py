"""RTG portrait importer: approved Wikimedia Commons files only.

Run from the repository root:
    python -m pip install Pillow requests
    python dev/import_portraits.py
Inspect assets/portraits/report.json and the WebP assets before publishing.
"""
from pathlib import Path
from html import unescape
from io import BytesIO
from urllib.parse import urlparse, unquote
import argparse
import hashlib
import json
import re
import time
import requests
from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / "assets" / "portraits"
INDEX = ASSETS / "index.json"
CANDIDATES = ASSETS / "commons-approved.json"
REPORT = ASSETS / "report.json"
USER_AGENT = "RoadToGloryPortraitImporter/1.1 (https://github.com/Mallino3182/Road-To-Glory)"
MAX_BYTES = 12 * 1024 * 1024
MAX_PIXELS = 25_000_000
API = "https://commons.wikimedia.org/w/api.php"

def strip_html(value):
    return " ".join(unescape(re.sub(r"<[^>]*>", " ", str(value))).split())

def meta(info, key):
    return strip_html(info.get("extmetadata", {}).get(key, {}).get("value", ""))

def exact_title(value):
    return unescape(value).replace("_", " ").casefold().strip()

def trusted_upload(url):
    p = urlparse(url)
    return p.scheme == "https" and p.hostname == "upload.wikimedia.org"

def permitted_license(name, url):
    name = name.strip().upper()
    p = urlparse(url)
    if p.scheme not in ("https", "http") or p.hostname not in ("creativecommons.org", "www.creativecommons.org"):
        return False
    if re.fullmatch(r"CC BY(?:-SA)? [234]\.0", name):
        return bool(re.fullmatch(r"/licenses/by(?:-sa)?/[234]\.0/?", p.path))
    if name in ("CC0", "CC0 1.0", "PUBLIC DOMAIN"):
        return bool(re.fullmatch(r"/publicdomain/(?:zero|mark)/1\.0/?", p.path))
    return False

def api_json(session, params):
    """Retry temporary service errors, not missing/invalid identity metadata."""
    last = None
    for attempt in range(3):
        try:
            r = session.get(API, params=params, timeout=(8, 25))
            if r.status_code in (429, 502, 503, 504):
                last = ValueError(f"Temporary HTTP {r.status_code}")
            else:
                r.raise_for_status()
                data = r.json()
                error = data.get("error")
                if not error:
                    return data
                if error.get("code") not in ("maxlag", "ratelimited", "readonly"):
                    raise ValueError("Commons API: " + str(error.get("code")))
                last = ValueError("Temporary Commons API: " + str(error.get("code")))
        except (requests.Timeout, requests.ConnectionError) as e:
            last = e
        if attempt < 2:
            time.sleep(2 ** attempt)
    raise ValueError(str(last or "Commons API unavailable"))

def lookup(session, row):
    q = {
        "action": "query", "format": "json", "formatversion": 2,
        "titles": "File:" + row["file"], "prop": "imageinfo|categories",
        "iiprop": "url|size|mime|sha1|extmetadata",
        "iiextmetadatafilter": "Artist|Credit|LicenseShortName|LicenseUrl|Restrictions|Permission",
        "cllimit": 500, "iilimit": 1,
        "maxlag": 5,
    }
    # Commons may return continuation even for a single file. Inspect every
    # category page before permitting import; fail closed on an incomplete scan.
    continuation = {}
    all_categories = []
    info = None
    seen_continuations = set()
    for _ in range(12):
        data = api_json(session, {**q, **continuation})
        pages = data.get("query", {}).get("pages", [])
        if len(pages) != 1 or pages[0].get("missing"):
            raise ValueError("File not found")
        page = pages[0]
        if exact_title(page.get("title", "")) != exact_title("File:" + row["file"]):
            raise ValueError("Unexpected file title")
        all_categories.extend(page.get("categories", []))
        if page.get("imageinfo") and info is None:
            info = page["imageinfo"][0]
        continuation = data.get("continue")
        if not continuation:
            break
        marker = json.dumps(continuation, sort_keys=True)
        if marker in seen_continuations:
            raise ValueError("Repeated Commons API continuation")
        seen_continuations.add(marker)
    else:
        raise ValueError("Category scan exceeded safe page limit")
    categories = " ".join(x.get("title", "").lower() for x in all_categories)
    flags = ("deletion request", "missing evidence", "no permission", "no source",
             "copyright violation", "license review needed", "license review failed",
             "disputed copyright", "files with no license", "questionable copyright",
             "permission pending", "license review request")
    if any(x in categories for x in flags):
        raise ValueError("Commons copyright or review warning")
    if not info:
        raise ValueError("No imageinfo")
    lic, license_url = meta(info, "LicenseShortName"), meta(info, "LicenseUrl")
    if not permitted_license(lic, license_url):
        raise ValueError("License not on allowlist: " + lic)
    author = meta(info, "Artist")
    if not author or author.lower() in ("unknown", "unknown author", "not provided"):
        raise ValueError("No usable author credit")
    restrictions = meta(info, "Restrictions")
    if restrictions and restrictions.lower() not in ("", "none"):
        raise ValueError("Additional restrictions need review: " + restrictions)
    url = info.get("url", "")
    if not trusted_upload(url):
        raise ValueError("Unexpected asset host")
    if info.get("mime") not in ("image/jpeg", "image/png", "image/webp"):
        raise ValueError("Unsupported image format")
    if info.get("size", MAX_BYTES + 1) > MAX_BYTES:
        raise ValueError("Image exceeds download limit")
    if info.get("width", 0) * info.get("height", 0) > MAX_PIXELS:
        raise ValueError("Image exceeds pixel limit")
    return info, author, lic, license_url

def download(session, url):
    with session.get(url, stream=True, timeout=(10, 40), allow_redirects=False) as r:
        r.raise_for_status()
        if r.status_code != 200:
            raise ValueError("Redirects not accepted")
        output = bytearray()
        for block in r.iter_content(64 * 1024):
            output.extend(block)
            if len(output) > MAX_BYTES:
                raise ValueError("Image too large")
        return bytes(output)

def make_webp(raw):
    Image.MAX_IMAGE_PIXELS = MAX_PIXELS
    with Image.open(BytesIO(raw)) as source:
        source.load()
        im = ImageOps.exif_transpose(source)
        im.thumbnail((320, 320), Image.Resampling.LANCZOS)
        if min(im.size) < 80:
            raise ValueError("Image too small")
        im = im.convert("RGBA" if "A" in im.getbands() else "RGB")
        out = BytesIO()
        im.save(out, "WEBP", quality=82, method=6)
        return out.getvalue(), list(im.size)

def existing_asset(row, entries):
    prefix = (row["role"], row["name"].casefold(), row["year"])
    for key, entry in entries.items():
        if key[:3] != prefix or not entry.get("local") or not entry.get("sha256"):
            continue
        expected = "./assets/portraits/" + row["role"] + "/" + row["slug"] + ".webp"
        if entry["local"] != expected:
            continue
        if exact_title(unquote(urlparse(entry.get("source") or "").path.split("/wiki/", 1)[-1])) != exact_title("File:" + row["file"]):
            continue
        path = ROOT / expected[2:]
        if path.is_file() and hashlib.sha256(path.read_bytes()).hexdigest() == entry["sha256"]:
            return entry
    return None

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--candidates", type=Path, default=CANDIDATES)
    parser.add_argument("--report", type=Path, default=REPORT)
    parser.add_argument("--allow-empty", action="store_true")
    args = parser.parse_args()
    candidates = json.loads(args.candidates.read_text(encoding="utf-8"))["entries"]
    previous = json.loads(INDEX.read_text(encoding="utf-8")) if INDEX.exists() else {"entries": []}
    entries = { (x["role"], x["name"].casefold(), x.get("year"), x.get("source")): x for x in previous["entries"] }
    session = requests.Session()
    session.headers["User-Agent"] = USER_AGENT
    report = []
    for row in candidates:
        key = row["slug"]
        try:
            if row["role"] not in ("coach", "player") or not re.fullmatch(r"[a-z0-9-]+", key):
                raise ValueError("Invalid destination")
            cached = existing_asset(row, entries)
            if cached:
                report.append({"name": row["name"], "file": row["file"], "status": "preserved", "bytes": cached["bytes"]})
                continue
            info, author, lic, license_url = lookup(session, row)
            src = info["descriptionurl"]
            if urlparse(src).scheme != "https" or urlparse(src).hostname != "commons.wikimedia.org":
                raise ValueError("Invalid source page")
            # Never use a player's exact photograph as a coach portrait, or vice versa.
            for entry in entries.values():
                if entry.get("role") != row["role"] and exact_title(unquote(urlparse(entry.get("source") or "").path)) == exact_title(unquote(urlparse(src).path)):
                    raise ValueError("Source already assigned to the other card role")
            data, size = make_webp(download(session, info["url"]))
            rel = f"assets/portraits/{row['role']}/{key}.webp"
            path = ROOT / rel
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(data)
            entry = {"role": row["role"], "name": row["name"], "year": row["year"],
                     "local": "./" + rel, "remote": info["url"],
                     "source": src, "credit": f"{author} · {lic} · WebP resized",
                     "licenseUrl": license_url,
                     "bytes": len(data), "dimensions": size,
                     "sha256": hashlib.sha256(data).hexdigest()}
            if row.get("wikidata"):
                entry["identitySource"] = row["wikidata"]
                entry["liquipedia"] = row["liquipedia"]
            for k in list(entries):
                if k[:3] == (row["role"], row["name"].casefold(), row["year"]):
                    del entries[k]
            entries[(row["role"], row["name"].casefold(), row["year"], src)] = entry
            report.append({"name": row["name"], "file": row["file"], "status": "imported", "bytes": len(data)})
        except (ValueError, OSError, KeyError, TypeError, requests.RequestException) as e:
            report.append({"name": row["name"], "file": row["file"], "status": "skipped", "reason": str(e)[:240]})
        finally:
            time.sleep(0.8)
    INDEX.write_text(json.dumps({"entries": list(entries.values())}, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    imported = sum(x["status"] == "imported" for x in report)
    preserved = sum(x["status"] == "preserved" for x in report)
    args.report.write_text(json.dumps({"imported": imported, "preserved": preserved, "total": len(report), "results": report}, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Imported {imported}; preserved {preserved}; reviewed {len(report)} source images.")
    if imported + preserved == 0 and not args.allow_empty:
        raise SystemExit("No valid images. See assets/portraits/report.json.")

if __name__ == "__main__":
    main()
