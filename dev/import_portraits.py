"""RTG portrait importer: approved Wikimedia Commons files only.

Run from the repository root:
    python -m pip install Pillow requests
    python dev/import_portraits.py
Inspect assets/portraits/report.json and the WebP assets before publishing.
"""
from pathlib import Path
from html import unescape
from io import BytesIO
from urllib.parse import urlparse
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
USER_AGENT = "RoadToGloryPortraitImporter/1.0 (https://github.com/Mallino3182/Road-To-Glory)"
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

def lookup(session, row):
    q = {
        "action": "query", "format": "json", "formatversion": 2,
        "titles": "File:" + row["file"], "prop": "imageinfo|categories",
        "iiprop": "url|size|mime|sha1|extmetadata",
        "iiextmetadatafilter": "Artist|Credit|LicenseShortName|LicenseUrl|Restrictions|Permission",
        "cllimit": 500,
        "maxlag": 5,
    }
    r = session.get(API, params=q, timeout=(10, 35))
    r.raise_for_status()
    data = r.json()
    if data.get("error") or data.get("continue"):
        raise ValueError("Commons API returned incomplete data")
    pages = data.get("query", {}).get("pages", [])
    if len(pages) != 1 or pages[0].get("missing"):
        raise ValueError("File not found")
    page = pages[0]
    if exact_title(page.get("title", "")) != exact_title("File:" + row["file"]):
        raise ValueError("Unexpected file title")
    categories = " ".join(x.get("title", "").lower() for x in page.get("categories", []))
    flags = ("deletion request", "missing evidence", "no permission", "no source",
             "copyright violation", "license review needed", "license review failed",
             "disputed copyright", "files with no license", "questionable copyright",
             "permission pending", "license review request")
    if any(x in categories for x in flags):
        raise ValueError("Commons copyright or review warning")
    info = page.get("imageinfo", [None])[0]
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

def main():
    candidates = json.loads(CANDIDATES.read_text(encoding="utf-8"))["entries"]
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
            info, author, lic, license_url = lookup(session, row)
            data, size = make_webp(download(session, info["url"]))
            rel = f"assets/portraits/{row['role']}/{key}.webp"
            path = ROOT / rel
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(data)
            src = info["descriptionurl"]
            if urlparse(src).hostname != "commons.wikimedia.org":
                path.unlink(missing_ok=True)
                raise ValueError("Invalid source page")
            entry = {"role": row["role"], "name": row["name"], "year": row["year"],
                     "local": "./" + rel, "remote": info["url"],
                     "source": src, "credit": f"{author} · {lic} · WebP resized",
                     "licenseUrl": license_url,
                     "bytes": len(data), "dimensions": size,
                     "sha256": hashlib.sha256(data).hexdigest()}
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
    REPORT.write_text(json.dumps({"imported": imported, "total": len(report), "results": report}, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Imported {imported}/{len(report)} reviewed source images.")
    if imported == 0:
        raise SystemExit("No images imported. See assets/portraits/report.json.")

if __name__ == "__main__":
    main()
