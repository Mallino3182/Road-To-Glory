"""Fill RTG's remaining portraits from public identity-specific esports wiki pages and individual channels.
Only source-provided images, exact page/title evidence and actual decoded WebP files.
Keep source credits and role/season scope; do not bypass denied requests or copy explicit restricted material.
"""
from pathlib import Path
from urllib.parse import urlparse, unquote, quote, urljoin
from concurrent.futures import ThreadPoolExecutor, as_completed
from threading import Semaphore
from collections import defaultdict
from html.parser import HTMLParser
import hashlib, json, re, unicodedata, requests
from bs4 import BeautifulSoup
import pack_public_portraits as pack

ROOT=Path(__file__).resolve().parents[1]
ASSETS=ROOT/"assets"/"portraits"
AGENT="RoadToGlory/1.2 (public esports portrait references; attribution retained)"
FANDOM="https://lol.fandom.com/api.php"
WIKI="https://liquipedia.net/leagueoflegends/"
HOSTS={"liquipedia.net","static.wikia.nocookie.net","lol.fandom.com","upload.wikimedia.org","yt3.ggpht.com","yt3.googleusercontent.com"}
pack.HOSTS.update(HOSTS)
pack.LIMITS.update({h:Semaphore(2) for h in HOSTS})
wiki_limit=Semaphore(3)
channel_limit=Semaphore(3)
BAD=re.compile(r"logo|flag|trophy|icon|team.?photo|group.?photo|roster|lineup|collage|signature|poster|default.?image|placeholder|question.?mark|silhouette|champion|sponsor",re.I)
ROLE=re.compile(r"(?:^|[^a-z])(?:head.?coach|assistant.?coach|coach|staff|manager|caster|analyst)(?:[^a-z]|$)",re.I)
def norm(s):
    return "".join(x for x in unicodedata.normalize("NFKC",unquote(str(s))).casefold() if x.isalnum())
def get(url,params=None):
    r=requests.get(url,params=params,headers={"User-Agent":AGENT,"Accept-Language":"en-US,en;q=0.8"},timeout=(5,12))
    r.raise_for_status()
    return r
def filename(url):
    p=unquote(urlparse(url).path)
    m=re.search(r"([^/]+\.(?:png|jpe?g|webp))(?:/|$)",p,re.I)
    if m:return m.group(1)
    return p.rsplit("/",1)[-1]
def year_from(file):
    m=re.search(r"(?<!\d)(20(?:1[0-9]|2[0-9]))(?!\d)",file)
    return int(m.group()) if m else None
def matching_team(text,cards):
    n=norm(text)
    for c in cards:
        for a in c["teamAliases"]:
            if len(norm(a))>=4 and norm(a) in n:return True
            if len(a)>=2 and re.search(r"(?<![a-z0-9])"+re.escape(a)+r"(?![a-z0-9])",text,re.I):return True
    return False
def matches_identity(file,t):
    stem=filename(file)
    if BAD.search(stem):return False
    for name in [t["name"],*t["pages"]]:
        token=name.split(" (")[0]
        if len(norm(token))>=4 and norm(token) in norm(stem):return True
        if re.search(r"(?<![a-z0-9])"+re.escape(token)+r"(?![a-z0-9])",stem,re.I):return True
    return False
def scoped(t,candidate):
    # Ambiguous names require team evidence. Scope those photos to the matched roster cards.
    f=candidate["file"]; context=candidate.get("context","")
    yr=candidate.get("year")
    cards=t["cards"]
    is_team=matching_team(f,cards)
    verified_coaching_team=bool(yr and any(yr==h["year"] and matching_team(f,[h]) for h in t.get("coachHistory",[])))
    exact_verified_page=any(norm(context)==norm(p) for p in t.get("verifiedPages",[]))
    if t.get("ambiguous"):
        if t["role"]=="player" and not is_team and not matching_team(context,cards) and not exact_verified_page:return None
        if t["role"]=="coach" and not candidate.get("roleEvidence") and not verified_coaching_team:return None
    if t["role"]=="player":
        if ROLE.search(f):return None
    else:
        minyr=t.get("minYear")
        if not (ROLE.search(f) or verified_coaching_team or (candidate.get("roleEvidence") and (minyr is None or (yr and yr>=minyr))) or (is_team and yr and minyr and yr>=minyr)):
            return None
    c=dict(candidate)
    if t["role"]=="player" and t.get("ambiguous"):
        matched=[card for card in cards if exact_verified_page or matching_team(f,[card]) or matching_team(context,[card])]
        if not matched:return None
        c["cardScope"]=[{"team":x["team"],"region":x["region"],"year":x["year"]} for x in matched]
    return c
def fandom(t):
    out=[]
    for title in dict.fromkeys(t["pages"]):
        # Public wiki Cargo table links image files to the exact named person.
        q={"action":"cargoquery","format":"json","tables":"PlayerImages","fields":"FileName,Link,ImageType,SortDate","where":"Link='"+title.replace("'","''")+"' AND ImageType='Headshot'","limit":"40","order_by":"SortDate DESC"}
        with wiki_limit:data=get(FANDOM,q).json()
        rows=[x.get("title",{}) for x in data.get("cargoquery",[])]
        for r in rows:
            f=r.get("FileName","")
            if norm(r.get("Link",""))!=norm(title) or not matches_identity(f,t):continue
            f=f.removeprefix("File:").replace(" ","_")
            yr=year_from(f) or year_from(str(r.get("SortDate","")))
            h=hashlib.md5(f.encode("utf-8")).hexdigest()
            url="https://static.wikia.nocookie.net/lolesports_gamepedia_en/images/"+h[0]+"/"+h[:2]+"/"+quote(f,safe="")+"/revision/latest"
            source="https://lol.fandom.com/wiki/"+quote(title.replace(" ","_"),safe="()_")
            c=scoped(t,{"url":url,"file":f,"year":yr,"source":source,"credit":"Leaguepedia 개인 헤드샷","context":title,"roleEvidence":bool(ROLE.search(f))})
            if c:out.append(c)
        if out:break
    return out
def liquid(t):
    out=[]
    for title in dict.fromkeys(t["pages"]):
        url=WIKI+quote(title.replace(" ","_"),safe="()_")
        with wiki_limit:r=get(url)
        parsed=urlparse(r.url)
        if parsed.hostname!="liquipedia.net" or norm(parsed.path.rsplit("/",1)[-1])!=norm(title):continue
        soup=BeautifulSoup(r.text,"html.parser")
        heading=soup.select_one("#firstHeading")
        if not heading or norm(heading.get_text(" ",strip=True))!=norm(title):continue
        box=soup.select_one(".infobox-player") or soup.select_one(".infobox") or soup.select_one(".infobox-wrapper")
        if not box:continue
        context=box.get_text(" ",strip=True)
        roleEvidence=bool(re.search(r"(?:Role|Position)\s*:?\s*(?:Head\s+Coach|Assistant\s+Coach|Coach|Analyst|Caster)",context,re.I))
        for im in box.select(".infobox-image img, .infobox-image img, .infobox-header img, img"):
            src=im.get("src") or im.get("data-src") or ""
            if src.startswith("//"):src="https:"+src
            src=urljoin(r.url,src)
            if urlparse(src).hostname not in HOSTS:continue
            f=filename(src)
            if not matches_identity(f,t):continue
            if BAD.search(f):continue
            if im.get("width") and str(im["width"]).isdigit() and int(im["width"])<80:continue
            yr=year_from(f)
            c=scoped(t,{"url":src,"file":f,"year":yr,"source":r.url,"credit":"Liquipedia 개인 프로필","context":context,"roleEvidence":roleEvidence})
            if c:out.append(c)
        if out:break
    return out
def score(c,t):
    yr=c.get("year")
    distance=min((abs(yr-x["year"]) for x in t["cards"]),default=0) if yr else 100
    return (not matching_team(c["file"],t["cards"]),distance,not c.get("roleEvidence"),c["url"])

# Second independent source: the public Commons person categories, not guessed
# CDN paths. Exact category membership, named single-person image, role and
# license validation must all pass before a file may be assigned.
from PIL import Image
import import_portraits as licensed
from threading import Lock
COMMONS_LOCK=Lock()
COMMONS_CATS=None
COMMONS_PARENTS=("League of Legends players","League of Legends coaches","League of Legends commentators")
COMMONS_ALIASES={"전용준":["Jeon Yong-jun"],"illuSioN":["Illusion"],"Kkramer":["Kramer"],"Crumbz":["Crumbzz"],"CptJack":["Cpt Jack"],"IWDominate":["IWillDominate"]}
MULTI=re.compile(r"\b(?:and|with|versus|vs\.?|group|team photo|roster|lineup|collage)\b|&",re.I)
def exact_word(value,needle):
    # Do not allow Shy to match TheShy, or Cain to match a longer name.
    return bool(re.search(r"(?<![^\W_])"+re.escape(needle).replace(r"\ ",r"[\s_-]+")+r"(?![^\W_])",value,re.I))
def commons_session():
    s=requests.Session();s.headers["User-Agent"]=licensed.USER_AGENT
    return s
def category_members(session,cat,kind):
    params={"action":"query","format":"json","formatversion":2,"list":"categorymembers","cmtitle":"Category:"+cat,"cmtype":kind,"cmlimit":"500","maxlag":"5"}
    out=[]
    for _ in range(5):
        data=licensed.api_json(session,params);out.extend(data.get("query",{}).get("categorymembers",[]))
        if not data.get("continue"):return out
        params.update(data["continue"])
    raise ValueError("category scan incomplete")
def commons_categories():
    global COMMONS_CATS
    with COMMONS_LOCK:
        if COMMONS_CATS is not None:return COMMONS_CATS
        result=defaultdict(set)
        with commons_session() as session:
            for parent in COMMONS_PARENTS:
                for m in category_members(session,parent,"subcat"):
                    title=m["title"].removeprefix("Category:")
                    # Only plain identity or explicit esports occupation suffixes.
                    base=re.sub(r"\s+\((?:gamer|commentator|League of Legends player|esports player|esports coach)(?:, born \d{4})?\)$","",title,flags=re.I)
                    result[norm(base)].add(title)
        COMMONS_CATS=result
        return result
def commons_collect(t,existing_hashes,existing_urls):
    aliases=[t["name"],*COMMONS_ALIASES.get(t["name"],[]),*[p.split(" (")[0] for p in t["pages"]]]
    catset=set()
    for alias in aliases:catset.update(commons_categories().get(norm(alias),set()))
    if len(catset)!=1:return None
    cat=next(iter(catset))
    # Distinct Chinese and Argentinian Ackerman cards require explicit team
    # scope and must never share a category by case-insensitive nickname.
    if norm(t["name"])=="ackerman":return None
    other="player" if t["role"]=="coach" else "coach"
    with commons_session() as session:
        candidates=[]
        for m in category_members(session,cat,"file"):
            title=m["title"].removeprefix("File:")
            if not re.search(r"\.(?:jpe?g|png|webp)$",title,re.I) or BAD.search(title) or MULTI.search(title):continue
            if not any(exact_word(title,a) for a in aliases):continue
            yr=year_from(title)
            # For coaches who previously played, require an explicit coach /
            # commentator label or a named image from their coaching period.
            if t["role"]=="coach":
                if not (ROLE.search(title) or (yr and t.get("minYear") and yr>=t["minYear"])):continue
            elif ROLE.search(title):continue
            # Reapered was already coaching from 2015; don't use those
            # portraits for his historical playing cards.
            if t["role"]=="player" and norm(t["name"])=="reapered" and (not yr or yr>=2015):continue
            candidates.append((title,yr))
        candidates.sort(key=lambda x:(not bool(ROLE.search(x[0])) if t["role"]=="coach" else False,min((abs(x[1]-c["year"]) for c in t["cards"] if c.get("year")),default=0) if x[1] else 100,len(x[0]),x[0]))
        for title,yr in candidates[:5]:
            try:
                info,author,lic,license_url=licensed.lookup(session,{"file":title})
                if info["url"] in existing_urls.get(other,set()):continue
                # Prefer a portrait rather than a full stage/group scene.
                w,h=info["width"],info["height"]
                if w>h*1.35:continue
                raw=licensed.download(session,info["url"])
                data,size=licensed.make_webp(raw)
                sha=hashlib.sha256(data).hexdigest()
                if sha in existing_hashes.get(other,set()):continue
                slug=hashlib.sha256((t["role"]+"|"+t["name"]+"|"+title).encode()).hexdigest()[:16]
                path=ASSETS/t["role"]/("commons-"+slug+".webp")
                path.parent.mkdir(parents=True,exist_ok=True);path.write_bytes(data)
                a={"role":t["role"],"name":t["name"],"year":yr,"local":"./"+path.relative_to(ROOT).as_posix(),"remote":info["url"],"source":info["descriptionurl"],"credit":author+" · "+lic+" · WebP resized","licenseUrl":license_url,"bytes":len(data),"dimensions":size,"sha256":sha,"identityEvidence":"Exact esports person category and named individual image; license checked","identityCategory":cat}
                if t["role"]=="player" and t.get("ambiguous"):
                    a["cardScope"]=[{"team":c["team"],"region":c["region"],"year":c["year"]} for c in t["cards"]]
                return a
            except (requests.RequestException,ValueError,OSError,KeyError,TypeError):continue
    return None
def fandom_gallery(t):
    # Use the exact person page's linked image list as a separate public
    # metadata source when the Cargo table has no suitable headshot.
    out=[]
    for title in dict.fromkeys(t["pages"]):
        with wiki_limit:
            data=get(FANDOM,{"action":"query","format":"json","formatversion":"2","titles":title,"prop":"images","imlimit":"500"}).json()
        if data.get("error"):raise ValueError(str(data["error"])[:180])
        pages=data.get("query",{}).get("pages",[])
        if len(pages)!=1 or pages[0].get("missing") or norm(pages[0].get("title",""))!=norm(title):continue
        for im in pages[0].get("images",[]):
            f=im["title"].removeprefix("File:")
            if BAD.search(f) or MULTI.search(f) or not re.search(r"\.(?:png|jpe?g|webp)$",f,re.I):continue
            if not any(exact_word(f,p.split(" (")[0]) for p in [t["name"],*t["pages"]]):continue
            yr=year_from(f)
            # Require the year/team/role metadata of a roster headshot;
            # never pick unrelated logos or generic images from the page.
            if not (yr or matching_team(f,t["cards"]) or ROLE.search(f)):continue
            f=f.replace(" ","_");h=hashlib.md5(f.encode()).hexdigest()
            url="https://static.wikia.nocookie.net/lolesports_gamepedia_en/images/"+h[0]+"/"+h[:2]+"/"+quote(f,safe="")+"/revision/latest"
            source="https://lol.fandom.com/wiki/"+quote(title.replace(" ","_"),safe="()_")
            c=scoped(t,{"url":url,"file":f,"year":yr,"source":source,"credit":"Leaguepedia 개인 페이지 갤러리","context":title,"roleEvidence":bool(ROLE.search(f))})
            if c:out.append(c)
        if out:break
    return out
def audit_local(entries):
    valid=[];invalid=[]
    for a in entries:
        if not a.get("local"):continue
        try:
            p=ROOT/a["local"].removeprefix("./")
            if not p.is_file() or not p.resolve().is_relative_to(ASSETS.resolve()):raise ValueError("missing or invalid path")
            raw=p.read_bytes()
            if a.get("sha256") and hashlib.sha256(raw).hexdigest()!=a["sha256"]:raise ValueError("sha256 mismatch")
            with Image.open(p) as im:
                if im.format!="WEBP" or min(im.size)<48:raise ValueError("invalid portrait format or dimensions")
                im.load()
            valid.append(a)
        except (ValueError,OSError,KeyError) as e:
            invalid.append({"role":a.get("role"),"name":a.get("name"),"local":a.get("local"),"reason":str(e)[:180]})
    return valid,invalid


# Independently checked Riot roster pages. Match both the player's displayed
# handle and their full-name image alt text within the same individual card.
# No ambiguous nickname-only search, no guessed CDN paths, no team-logo fallback.
OFFICIAL_ROSTER={
    ("Loki","C9"):("cloud9","SANGMIN LEE"),
    ("Saint","LYON"):("lyon-gaming","SUNGIN KANG"),
    ("Ackerman","LOS"):("los","GABRIEL APARICIO"),
    ("Kyeahoo","KC"):("karmine-corp","YEAHOO KANG"),
    ("Caliste","KC"):("karmine-corp","CALISTE HENRY-HENNEBERT"),
    ("Zhuo","TES"):("top-esports","XU-ZHUO WANG"),
    ("Brance","LOUD"):("estral-esports","DIEGO AMARAL"),
    ("Ceos","LOUD"):("pain-gaming","DENILSON OLIVEIRA"),
}
RIOT_IMAGE_HOSTS={"static.lolesports.com","images.lolesports.com","cdn.lolesports.com","images.ctfassets.net"}
pack.HOSTS.update(RIOT_IMAGE_HOSTS)
for _host in RIOT_IMAGE_HOSTS:
    pack.LIMITS.setdefault(_host,Semaphore(2))
def official_image_candidates(html,source,name,full):
    soup=BeautifulSoup(html,"html.parser")
    result=[]
    for h in soup.find_all(["h2","h3","h4","h5"]):
        if norm(h.get_text(" ",strip=True))!=norm(name):continue
        for parent in list(h.parents)[:5]:
            # Stop before a multi-person card/list can match by accident.
            headings=[x for x in parent.find_all(["h2","h3","h4","h5"]) if x.get_text(strip=True)]
            if any(norm(x.get_text(" ",strip=True))!=norm(name) for x in headings):break
            matches=[im for im in parent.find_all("img") if norm(im.get("alt",""))==norm(full)]
            if not matches:continue
            for im in matches:
                for raw in [im.get("data-src"),im.get("src")]:
                    if not raw:continue
                    url=urljoin(source,raw)
                    p=urlparse(url)
                    if p.hostname in {"lolesports.com","www.lolesports.com"} and p.path=="/_next/image":
                        from urllib.parse import parse_qs
                        url=parse_qs(p.query).get("url",[""])[0];p=urlparse(url)
                    if p.scheme=="https" and p.hostname in RIOT_IMAGE_HOSTS and url not in result:
                        result.append(url)
            break
    return result
def official_roster(t,existing_hashes,existing_urls):
    if t["role"]!="player":return None
    for card in t["cards"]:
        target=OFFICIAL_ROSTER.get((t["name"],card["team"]))
        if not target:continue
        slug,full=target
        source="https://lolesports.com/en-US/teams/"+slug
        r=get(source)
        if urlparse(r.url).hostname not in {"lolesports.com","www.lolesports.com"} or not urlparse(r.url).path.endswith("/teams/"+slug):continue
        for url in official_image_candidates(r.text,r.url,t["name"],full):
            if url in existing_urls.get("coach",set()):continue
            row={"role":"player","name":t["name"],"url":url,"source":r.url,"credit":"LoL Esports / Riot Games 공식 로스터","referenceLabels":["선수 공식 프로필"]}
            a=pack.convert(row,None)
            if a["sha256"] in existing_hashes.get("coach",set()):
                (ROOT/a["local"].removeprefix("./")).unlink(missing_ok=True);continue
            # The page may display a newer season's photo. Leave capture year
            # unknown and explicitly scope the selected historical card.
            a["identityEvidence"]="Official team page: exact handle + full-name image alt"
            a["profile"]=True
            if t.get("ambiguous"):
                a["cardScope"]=[{"team":card["team"],"region":card["region"],"year":card["year"]}]
            return a
    return None
def test_official_parser():
    src="https://lolesports.com/en-US/teams/karmine-corp"
    html='<div><article><img alt="CALISTE HENRY-HENNEBERT" src="https://static.lolesports.com/test.png"><h3>Caliste</h3></article><article><img alt="YEAHOO KANG" src="https://static.lolesports.com/other.png"><h3>kyeahoo</h3></article></div>'
    assert official_image_candidates(html,src,"Caliste","CALISTE HENRY-HENNEBERT")==["https://static.lolesports.com/test.png"]
    assert official_image_candidates(html,src,"Caliste","YEAHOO KANG")==[]
    assert official_image_candidates(html,src,"Cali","CALISTE HENRY-HENNEBERT")==[]

def wiki_collect(t,existing_hashes,existing_urls):
    errors=[]; candidates=[]
    try:
        a=official_roster(t,existing_hashes,existing_urls)
        if a:return a,{"role":t["role"],"name":t["name"],"status":"imported","source":a["source"],"year":None}
    except (requests.RequestException,ValueError,OSError,KeyError,TypeError) as e:errors.append({"provider":"official_roster","reason":str(e)[:180]})
    try:
        a=commons_collect(t,existing_hashes,existing_urls)
        if a:return a,{"role":t["role"],"name":t["name"],"status":"imported","source":a["source"],"year":a.get("year")}
    except (requests.RequestException,ValueError,OSError,KeyError,TypeError) as e:errors.append({"provider":"commons","reason":str(e)[:180]})
    for provider in (fandom,fandom_gallery,liquid):
        try:candidates.extend(provider(t))
        except (requests.RequestException,ValueError,KeyError,TypeError) as e:errors.append({"provider":provider.__name__,"reason":str(e)[:180]})
        if candidates:break
    for c in sorted(candidates,key=lambda x:score(x,t))[:5]:
        if c["url"] in existing_urls.get(("coach" if t["role"]=="player" else "player"),set()):continue
        try:
            row={"role":t["role"],"name":t["name"],"url":c["url"],"source":c["source"],"credit":c["credit"],"referenceLabels":[("감독" if t["role"]=="coach" else "선수")+" 개인 프로필"]}
            a=pack.convert(row,c.get("year"))
            if a["sha256"] in existing_hashes.get(("coach" if t["role"]=="player" else "player"),set()):
                (ROOT/a["local"].removeprefix("./")).unlink(missing_ok=True)
                continue
            if c.get("cardScope"):a["cardScope"]=c["cardScope"]
            a["identityEvidence"]="exact person profile or linked headshot; role and team checked"
            return a,{"role":t["role"],"name":t["name"],"status":"imported","source":c["source"],"year":a.get("year")}
        except (requests.RequestException,ValueError,OSError) as e:errors.append({"reason":str(e)[:180],"source":c["source"]})
    return None,{"role":t["role"],"name":t["name"],"status":"unavailable","candidates":len(candidates),"errors":errors}
def channel_collect(t):
    try:
        path="/channel/"+t["channelId"] if t.get("channelId") else "/@"+t["handle"]
        with channel_limit:r=get("https://www.youtube.com"+path)
        p=urlparse(r.url)
        if p.hostname not in {"youtube.com","www.youtube.com"} or p.path.rstrip("/").casefold()!=path.casefold():raise ValueError("unexpected channel redirect")
        soup=BeautifulSoup(r.text,"html.parser")
        meta={x.get("property"):x.get("content") for x in soup.select("meta[property][content]")}
        title=meta.get("og:title",""); img=meta.get("og:image","")
        if norm(title) not in {norm(x) for x in t["expected"]}:raise ValueError("title mismatch: "+title[:80])
        if urlparse(img).hostname not in {"yt3.ggpht.com","yt3.googleusercontent.com"}:raise ValueError("no official channel image")
        if t.get("referenceOnly"):
            return {"role":"coach","name":t["name"],"year":None,"remote":img,"source":r.url,"credit":"공식 공개 프로필 · 외부 표시","profile":True},{"role":"coach","name":t["name"],"status":"linked","source":r.url}
        if t.get("candidate"):
            # Handles supplied as candidates are accepted only with a matching title
            # and the public channel verification badge. Unverified matches are not assigned.
            if not ("BADGE_STYLE_TYPE_VERIFIED" in r.text or '"isVerified":true' in r.text):raise ValueError("unverified candidate channel")
        row={"role":"coach","name":t["name"],"url":img,"source":r.url,"credit":"YouTube 개인 채널 프로필","referenceLabels":["감독 공식 프로필"]}
        a=pack.convert(row,None);a["profile"]=True;a["channelTitle"]=title
        return a,{"role":"coach","name":t["name"],"status":"imported","source":r.url}
    except (requests.RequestException,ValueError,OSError,KeyError) as e:return None,{"role":"coach","name":t["name"],"status":"unavailable","reason":str(e)[:180]}
def matches_card(a,c):
    scope=a.get("cardScope")
    return not scope or any(x["team"]==c.get("team") and x["region"]==c.get("region") and x["year"]==c.get("year") for x in scope)
def main():
    p=ASSETS/"index.json";idx=json.loads(p.read_text(encoding="utf-8"))
    config=json.loads((ASSETS/"remaining-portrait-targets.json").read_text(encoding="utf-8"))
    existing=idx["entries"]
    valid_before,invalid_before=audit_local(existing)
    present={(a["role"],a["name"].casefold()) for a in valid_before}
    hashes=defaultdict(set);urls=defaultdict(set)
    for a in existing:
        if a.get("sha256"):hashes[a["role"]].add(a["sha256"])
        if a.get("remote"):urls[a["role"]].add(a["remote"])
    tasks=[]
    for t in config["wiki"]:
        matching=[a for a in valid_before if a["role"]==t["role"] and a["name"].casefold()==t["name"].casefold()]
        if t["role"]=="player":
            missing=[c for c in t["cards"] if not any(matches_card(a,c) for a in matching)]
            if missing:tasks.append({**t,"cards":missing})
        elif not matching:tasks.append(t)
    channels=[t for t in config["channels"] if ("coach",t["name"].casefold()) not in present]
    added=[];report=[]
    with ThreadPoolExecutor(max_workers=5) as pool:
        futs=[pool.submit(wiki_collect,t,hashes,urls) for t in tasks]+[pool.submit(channel_collect,t) for t in channels]
        for n,f in enumerate(as_completed(futs),1):
            a,r=f.result();report.append(r)
            if a:added.append(a)
            if n%10==0:print(f"Checked {n}/{len(futs)}; assets {len(added)}",flush=True)
    accepted=[];seen=set(present);used_hash={k:set(v) for k,v in hashes.items()};used_hash.setdefault("player",set());used_hash.setdefault("coach",set());used_source={a["source"] for a in existing if a.get("source") and a.get("profile")}
    # Keep the first valid profile per identity and reject identical cross-role photo bytes.
    for a in sorted(added,key=lambda a:(a["role"],a["name"].casefold(),not bool(a.get("local")),not bool(a.get("profile")),a.get("source",""))):
        key=(a["role"],a["name"].casefold());other="player" if a["role"]=="coach" else "coach"
        prior=[b for b in valid_before+accepted if b.get("local") and (b["role"],b["name"].casefold())==key]
        scope=a.get("cardScope")
        covered=all(any(matches_card(b,c) for b in prior) for c in scope) if a["role"]=="player" and scope else key in seen
        if covered or (a.get("sha256") and a["sha256"] in used_hash[other]) or (a.get("profile") and a.get("source") in used_source):
            if a.get("local") and not any(b.get("local")==a["local"] for b in accepted+existing):(ROOT/a["local"].removeprefix("./")).unlink(missing_ok=True)
            continue
        if a.get("local"):
            data=(ROOT/a["local"].removeprefix("./")).read_bytes()
            if hashlib.sha256(data).hexdigest()!=a["sha256"]:raise RuntimeError("hash mismatch")
            used_hash[a["role"]].add(a["sha256"])
        if a.get("profile") and a.get("source"):used_source.add(a["source"])
        seen.add(key);accepted.append(a)
    idx["entries"].extend(accepted)
    local,invalid=audit_local(idx["entries"])
    by=defaultdict(list)
    for a in local:by[(a["role"],a["name"].casefold())].append(a)
    def player_ok(c):
        for name in [c["name"],c.get("alias")]:
            if name and any(matches_card(a,c) for a in by.get(("player",name.casefold()),[])):return True
        return False
    result={"importedLocal":len(local),"newLocal":sum(bool(a.get("local")) for a in accepted),"newRemote":sum(not a.get("local") for a in accepted),"localBytes":sum(a["bytes"] for a in local),"playerCards":len(config["playerCards"]),"playerCardsWithLocal":sum(player_ok(c) for c in config["playerCards"]),"coachCards":len(config["coachCards"]),"coachCardsWithLocal":sum(c["name"]=="Mallino" or bool(by.get(("coach",c["name"].casefold()))) for c in config["coachCards"]),"linkedProfiles":sum(not a.get("local") and bool(a.get("remote")) for a in idx["entries"])}
    result["invalidLocal"]=len(invalid)
    result["invalidFiles"]=invalid
    result["remainingPlayerCards"]=[c for c in config["playerCards"] if not player_ok(c)]
    result["remainingCoachCards"]=[c for c in config["coachCards"] if c["name"]!="Mallino" and not by.get(("coach",c["name"].casefold()))]
    linked={a["name"].casefold() for a in idx["entries"] if a["role"]=="coach" and not a.get("local") and a.get("remote")}
    result["fictionalCoachCards"]=[c for c in result["remainingCoachCards"] if c.get("kind")=="fictional"]
    result["remoteOnlyCoachCards"]=[c for c in result["remainingCoachCards"] if c["name"].casefold() in linked and c.get("kind")!="fictional"]
    result["unlinkedRealCoachCards"]=[c for c in result["remainingCoachCards"] if c.get("kind")!="fictional" and c["name"].casefold() not in linked]
    p.write_text(json.dumps(idx,ensure_ascii=False,separators=(",",":"))+"\n",encoding="utf-8")
    (ASSETS/"coverage-report.json").write_text(json.dumps(result,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    (ASSETS/"remaining-portrait-report.json").write_text(json.dumps({**result,"accepted":[{"role":a["role"],"name":a["name"],"source":a.get("source"),"local":a.get("local")} for a in accepted],"results":sorted(report,key=lambda r:(r["role"],r["name"].casefold()))},ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    print(json.dumps(result,ensure_ascii=False))
if __name__=="__main__":
    test_official_parser()
    main()
