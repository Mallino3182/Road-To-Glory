"""Resolve identity-specific public channel avatar URLs; never rehost third-party avatar bytes."""
from pathlib import Path
from html.parser import HTMLParser
from urllib.parse import urlparse
import json
import re
import time
import requests

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / "assets" / "portraits"
class PageMeta(HTMLParser):
    def __init__(self):
        super().__init__()
        self.meta = {}
    def handle_starttag(self, tag, attrs):
        if tag == "meta":
            a = dict(attrs)
            key = a.get("property") or a.get("name")
            if key and a.get("content") and key not in self.meta:
                self.meta[key] = a["content"]

def resolve(session, row):
    if row.get("channelId"):
        if not re.fullmatch(r"UC[a-zA-Z0-9_-]{22}", row["channelId"]):
            raise ValueError("Invalid channel ID")
        path = "/channel/" + row["channelId"]
    else:
        handle = row.get("handle", "")
        if not re.fullmatch(r"[a-zA-Z0-9_.-]+", handle):
            raise ValueError("Invalid handle")
        path = "/@" + handle
    url = "https://www.youtube.com" + path
    r = session.get(url, timeout=(8, 12), allow_redirects=True)
    r.raise_for_status()
    final = urlparse(r.url)
    if final.scheme != "https" or final.hostname not in ("www.youtube.com", "youtube.com") or final.path.rstrip("/").casefold() != path.casefold():
        raise ValueError("Channel redirected to a different identity")
    meta = PageMeta()
    meta.feed(r.text)
    title = meta.meta.get("og:title", "")
    image = meta.meta.get("og:image", "")
    expected = row["expected"]
    if not expected or expected.casefold() not in title.casefold():
        raise ValueError("Channel title identity mismatch: " + title[:80])
    parsed = urlparse(image)
    if parsed.scheme != "https" or parsed.hostname not in ("yt3.ggpht.com", "yt3.googleusercontent.com"):
        raise ValueError("No identity-specific channel avatar")
    return {"role": "coach", "name": row["name"], "year": None, "remote": image,
            "source": url, "credit": "공개 개인 채널 프로필 · 외부 표시용", "profile": True}

def main():
    rows = json.loads((ASSETS / "sources.json").read_text(encoding="utf-8"))["channels"]
    index_path = ASSETS / "index.json"
    index = json.loads(index_path.read_text(encoding="utf-8"))
    session = requests.Session()
    session.headers["User-Agent"] = "RoadToGloryPortraitImporter/1.1 (public profile metadata)"
    report = []
    for row in rows:
        try:
            item = resolve(session, row)
            index["entries"] = [x for x in index["entries"] if not (x.get("profile") and x.get("role") == "coach" and x.get("name") == item["name"])]
            index["entries"].append(item)
            report.append({"name": row["name"], "status": "linked"})
        except (ValueError, OSError, KeyError, requests.RequestException) as e:
            report.append({"name": row["name"], "status": "skipped", "reason": str(e)[:160]})
        time.sleep(.35)
    index_path.write_text(json.dumps(index, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    (ASSETS / "channel-report.json").write_text(json.dumps({"linked": sum(x["status"] == "linked" for x in report), "total": len(report), "results": report}, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
if __name__ == "__main__":
    main()
