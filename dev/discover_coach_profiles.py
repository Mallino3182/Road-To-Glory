"""Collect portraits from verified public creator / post-career channels.
Only exact aliases and a unique verified public channel are accepted.
No login, cookies, private API token, paywall, or access-control bypass.
"""
from pathlib import Path
from urllib.parse import urlparse
from threading import Semaphore
from concurrent.futures import ThreadPoolExecutor, as_completed
import hashlib
import json
import re
import time
import unicodedata
import requests
import pack_public_portraits as pack

ROOT=Path(__file__).resolve().parents[1]
ASSETS=ROOT/"assets"/"portraits"
HOSTS={"nng-phinf.pstatic.net","phinf.pstatic.net","ssl.pstatic.net","yt3.ggpht.com","yt3.googleusercontent.com"}
pack.HOSTS.update(HOSTS)
pack.LIMITS.update({h:Semaphore(2) for h in HOSTS})
AGENT="RoadToGlory/1.0 (public profile references; identity checked)"
def norm(s):
    return "".join(x for x in unicodedata.normalize("NFKC",str(s)).casefold() if x.isalnum())
def public_json(url,params):
    r=requests.get(url,params=params,headers={"User-Agent":AGENT,"Accept":"application/json"},timeout=(6,12))
    r.raise_for_status()
    return r.json()
def chzzk(name,aliases):
    allowed={norm(a) for a in aliases if a}
    found={}
    # Use up to two explicit aliases, not fuzzy image matching.
    for alias in aliases[:2]:
        data=public_json("https://api.chzzk.naver.com/service/v1/search/channels",{"keyword":alias,"offset":0,"size":20,"withFirstChannelContent":"false"})
        for row in (data.get("content") or {}).get("data",[]):
            c=row.get("channel",row); title=c.get("channelName",""); cid=c.get("channelId",""); img=c.get("channelImageUrl","")
            if norm(title) not in allowed or c.get("verifiedMark") is not True or not re.fullmatch(r"[a-f0-9]{32}",str(cid)) or urlparse(img).hostname not in HOSTS:
                continue
            found[cid]={"role":"coach","name":name,"url":img,"source":"https://chzzk.naver.com/"+cid,
                        "credit":"치지직 인증 개인 채널 프로필","referenceLabels":["감독 공식 프로필"],"channelTitle":title}
        if found: break
        time.sleep(.25)
    if len(found)==1: return next(iter(found.values()))
    if len(found)>1: raise ValueError("multiple verified channel identities")
    return None
def walk(obj):
    if isinstance(obj,dict):
        if "channelRenderer" in obj: yield obj["channelRenderer"]
        for x in obj.values(): yield from walk(x)
    elif isinstance(obj,list):
        for x in obj: yield from walk(x)
def yt(name,aliases):
    allowed={norm(a) for a in aliases if a}
    results={}
    for alias in aliases[:2]:
        r=requests.get("https://www.youtube.com/results",params={"search_query":alias,"sp":"EgIQAg=="},headers={"User-Agent":AGENT,"Accept-Language":"ko-KR,ko;q=0.9,en;q=0.8"},timeout=(6,12))
        r.raise_for_status()
        m=re.search(r"(?:var\s+)?ytInitialData\s*=\s*",r.text)
        if not m: continue
        data,_=json.JSONDecoder().raw_decode(r.text[m.end():])
        for c in walk(data):
            title=c.get("title",{}).get("simpleText") or "".join(x.get("text","") for x in c.get("title",{}).get("runs",[]))
            cid=c.get("channelId","")
            badges=json.dumps(c.get("badges",[]),ensure_ascii=False)
            if norm(title) not in allowed or "BADGE_STYLE_TYPE_VERIFIED" not in badges or not re.fullmatch(r"UC[a-zA-Z0-9_-]{22}",cid):
                continue
            imgs=c.get("thumbnail",{}).get("thumbnails",[])
            if not imgs: continue
            url=max(imgs,key=lambda a:int(a.get("width") or 0)).get("url","")
            if url.startswith("//"): url="https:"+url
            if urlparse(url).hostname not in HOSTS: continue
            results[cid]={"role":"coach","name":name,"url":url,"source":"https://www.youtube.com/channel/"+cid,
                          "credit":"YouTube 인증 개인 채널 프로필","referenceLabels":["감독 공식 프로필"],"channelTitle":title}
        if results: break
        time.sleep(.25)
    if len(results)==1: return next(iter(results.values()))
    if len(results)>1: raise ValueError("multiple verified YouTube channel identities")
    return None
def collect(row):
    name=row["name"]; errors=[]
    for provider in (chzzk,yt):
        try:
            item=provider(name,row["aliases"])
            if not item: continue
            a=pack.convert(item,None)
            a["channelTitle"]=item["channelTitle"]
            a["profile"]=True
            return a,{"name":name,"status":"imported","source":item["source"],"channelTitle":item["channelTitle"]}
        except (requests.RequestException,ValueError,OSError,KeyError) as e:
            errors.append({"provider":provider.__name__,"reason":str(e)[:140]})
    return None,{"name":name,"status":"unavailable","errors":errors}
def main():
    manifest=ASSETS/"index.json"
    idx=json.loads(manifest.read_text(encoding="utf-8"))
    present={x["name"].casefold() for x in idx["entries"] if x.get("role")=="coach" and x.get("local")}
    pending=[x for x in json.loads((ASSETS/"coach-profile-targets.json").read_text(encoding="utf-8"))["pending"] if x["name"].casefold() not in present]
    added=[]; report=[]
    with ThreadPoolExecutor(max_workers=4) as executor:
        futures=[executor.submit(collect,row) for row in pending]
        for n,f in enumerate(as_completed(futures),1):
            item,status=f.result()
            report.append(status)
            if item: added.append(item)
            if n%10==0: print(f"Checked {n}/{len(pending)}; imported {len(added)}",flush=True)
    # A verified channel cannot be assigned to two differently named coach identities.
    src={}
    for item in added: src.setdefault(item["source"],[]).append(item)
    accepted=[items[0] for items in src.values() if len(items)==1]
    rejected={a["name"] for a in added if a not in accepted}
    for item in added:
        if item["name"] in rejected:
            (ROOT/item["local"].removeprefix("./")).unlink(missing_ok=True)
    for r in report:
        if r["name"] in rejected: r["status"]="ambiguous_shared_channel"
    accepted.sort(key=lambda a:a["name"].casefold())
    idx["entries"].extend(accepted)
    # Never overwrite the supplied Messi override or existing season/player assets.
    for a in accepted:
        path=ROOT/a["local"].removeprefix("./")
        if not path.is_file() or hashlib.sha256(path.read_bytes()).hexdigest()!=a["sha256"]:
            raise RuntimeError("asset hash mismatch "+a["name"])
    manifest.write_text(json.dumps(idx,ensure_ascii=False,separators=(",",":"))+"\n",encoding="utf-8")
    result={"targets":len(pending),"imported":len(accepted),"totalLocal":sum(bool(x.get("local")) for x in idx["entries"]),"results":sorted(report,key=lambda a:a["name"])}
    (ASSETS/"coach-profile-report.json").write_text(json.dumps(result,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    print(json.dumps({k:v for k,v in result.items() if k!="results"},ensure_ascii=False))
if __name__=="__main__":main()
