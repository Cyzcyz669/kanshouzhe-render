#!/usr/bin/env python3
"""Fetch Poly Haven CC0 assets (blend + textures, HDRI) via api.polyhaven.com. Usage: ph_fetch.py OUTDIR asset[:res] ..."""
import json, os, sys, urllib.request
UA = {"User-Agent": "kanshouzhe-2150-film-pipeline"}  # ToS 2.4: unique UA/Referer
def get(url):
    return urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=120).read()
out = sys.argv[1]
for spec in sys.argv[2:]:
    aid, _, res = spec.partition(":"); res = res or "1k"
    files = json.loads(get(f"https://api.polyhaven.com/files/{aid}"))
    d = os.path.join(out, aid); os.makedirs(d, exist_ok=True)
    if "hdri" in files:
        f = files["hdri"][res]["hdr"]; jobs = [(f["url"], f"{aid}_{res}.hdr")]
    else:
        f = files["blend"][res]["blend"]; jobs = [(f["url"], os.path.basename(f["url"]))]
        jobs += [(v["url"], k) for k, v in f.get("include", {}).items()]
    for url, rel in jobs:
        p = os.path.join(d, rel); os.makedirs(os.path.dirname(p), exist_ok=True)
        if not os.path.exists(p): open(p, "wb").write(get(url))
    print("ok", aid, len(jobs), "files")
