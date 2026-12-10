"""Discover licensed reference portraits for RTG roster identities.

Exact Wikidata Liquipedia IDs (P10918), human identities (P31=Q5), and
P18 media titles are matched to the current game roster, then the existing
Commons license/author/review checks are applied by import_portraits.py.
No guessed faces, cross-role copies or invented capture years.
"""
from collections import defaultdict
from pathlib import Path
from urllib.parse import unquote, urlparse
import hashlib
import json
import re
import unicodedata
import requests
from import_portraits import ROOT, ASSETS, USER_AGENT, exact_title

CATALOG = ASSETS / "bulk-approved.json"
REPORT = ASSETS / "bulk-discovery-report.json"
QUERY = """
SELECT DISTINCT ?person ?id ?image ?label WHERE {
  ?person wdt:P31 wd:Q5; wdt:P10918 ?id; wdt:P18 ?image .
  FILTER(STRSTARTS(LCASE(STR(?id)), "leagueoflegends/"))
  OPTIONAL { ?person rdfs:label ?label . FILTER(LANG(?label)="en") }
}
"""
AMBIGUOUS = {"ackerman", "shadow", "saint", "jojo", "cloud", "kim", "zero", "move", "fly"}
EXCLUDE = re.compile(r"\b(team photo|group photo|team roster|lineup|line up|group stage team|coach|coaching|staff|collage|logo|trophy|poster|signature|autograph)\b|단체|단체사진|감독|코치|팀사진", re.I)

def norm(value):
    return unicodedata.normalize("NFKC", unquote(str(value))).replace("_", " ").strip().casefold()

def words(value):
    return " ".join(re.findall(r"[^\W_]+", norm(value), flags=re.UNICODE))

def title_has_identity(title, name, label):
    if EXCLUDE.search(title.replace("_", " ")):
        return False
    haystack = " " + words(title) + " "
    for value in (name, label):
        phrase = words(value)
        if len(phrase) >= 4 and (" " + phrase + " ") in haystack:
            return True
    return False

def roster_names(html):
    m = re.search(r"const RAW=`([\s\S]*?)`;", html)
    if not m:
        raise ValueError("Roster data not found")
    names = {}
    for line in m.group(1).splitlines():
        parts = line.split("|")
        if len(parts) < 5 or not parts[0].isdigit():
            continue
        for name in parts[3].split(","):
            names.setdefault(norm(name), name)
    m = re.search(r"const RESERVES=(\[[^\n]*?\]);RTGSynergy08", html)
    if m:
        for row in json.loads(m.group(1)):
            names.setdefault(norm(row["name"]), row["name"])
    return names

def image_title(url):
    p = urlparse(url)
    if p.hostname != "commons.wikimedia.org":
        return ""
    marker = "/Special:FilePath/"
    if marker not in p.path:
        return ""
    return unquote(p.path.split(marker, 1)[1]).replace("_", " ")

def source_title(url):
    path = unquote(urlparse(url or "").path)
    return exact_title(path.rsplit("/wiki/File:", 1)[-1])

def plan(names, rows, existing):
    have = {norm(x["name"]) for x in existing if x.get("role") == "player" and x.get("local")}
    used = {source_title(x.get("source")) for x in existing if x.get("local")}
    records = defaultdict(lambda: defaultdict(list))
    for row in rows:
        ident = row.get("id", {}).get("value", "")
        if not ident.casefold().startswith("leagueoflegends/"):
            continue
        name = norm(ident.split("/", 1)[1])
        if name not in names or name in have or name in AMBIGUOUS or len(name) < 4:
            continue
        entity = row.get("person", {}).get("value", "")
        if not re.fullmatch(r"https?://www.wikidata.org/entity/Q\d+", entity):
            continue
        title = image_title(row.get("image", {}).get("value", ""))
        label = row.get("label", {}).get("value", "")
        if not title or not re.search(r"\.(?:jpe?g|png|webp)$", title, re.I):
            continue
        # Retain all distinct matching entities before checking file names.
        records[name][entity].append((title, label, ident))
    out, skipped = [], []
    for name, entities in sorted(records.items()):
        if len(entities) != 1:
            skipped.append({"name": names[name], "reason": "ambiguous identity"})
            continue
        qid, variants = next(iter(entities.items()))
        eligible = sorted({(t, lab, ident) for t, lab, ident in variants if exact_title(t) not in used and title_has_identity(t, names[name], lab)}, key=lambda v: (len(v[0]), v[0].casefold()))
        if not eligible:
            skipped.append({"name": names[name], "reason": "no identity-specific eligible title"})
            continue
        title, label, ident = eligible[0]
        slug = "wd-" + re.sub(r"[^a-z0-9]+", "-", name).strip("-")[:40] + "-" + hashlib.sha256(name.encode()).hexdigest()[:8]
        out.append({"role": "player", "name": names[name], "slug": slug, "file": title, "year": None, "wikidata": qid, "liquipedia": ident})
        used.add(exact_title(title))
    return out, skipped

def main():
    html = (ROOT / "synergy-preview.html").read_text(encoding="utf-8")
    names = roster_names(html)
    existing = json.loads((ASSETS / "index.json").read_text(encoding="utf-8"))["entries"]
    session = requests.Session()
    session.headers.update({"User-Agent": USER_AGENT, "Accept": "application/sparql-results+json"})
    try:
        r = session.get("https://query.wikidata.org/sparql", params={"query": QUERY, "format": "json"}, timeout=(10, 55))
        r.raise_for_status()
        rows = r.json()["results"]["bindings"]
        candidates, skipped = plan(names, rows, existing)
        result = {"status": "ok", "roster_names": len(names), "structured_matches": len(candidates), "skipped": skipped}
    except (ValueError, KeyError, requests.RequestException) as e:
        candidates = []
        result = {"status": "unavailable", "roster_names": len(names), "structured_matches": 0, "reason": str(e)[:200]}
    CATALOG.write_text(json.dumps({"entries": candidates}, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    REPORT.write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(result["status"], "roster identities:", len(names), "candidate files:", len(candidates))

if __name__ == "__main__":
    main()
