#!/usr/bin/env python3
"""Fetch Poly Haven CC0 assets listed in a file (lines: 'tex|model|hdri <id>'). tex: 2k diff/rough/disp jpg; model: 1k .blend + includes; hdri: 2k .hdr"""
import json, os, sys, urllib.request, time
UA = {"User-Agent": "kanshouzhe-ci/1.0"}
def get(url):
    for k in range(4):
        try: return urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=180).read()
        except Exception as e: print('retry', url, e); time.sleep(3)
    raise SystemExit('failed ' + url)
out, lst = sys.argv[1], sys.argv[2]; t0 = time.time()
for line in open(lst):
    if not line.strip(): continue
    kind, aid = line.split()
    d = os.path.join(out, aid); os.makedirs(d, exist_ok=True)
    if os.path.exists(os.path.join(d, '.done')): continue
    f = json.loads(get(f"https://api.polyhaven.com/files/{aid}"))
    if kind == 'hdri': jobs = [(f['hdri']['2k']['hdr']['url'], f'{aid}_2k.hdr')]
    elif kind == 'tex':
        jobs = [(f[k]['2k']['jpg']['url'], f'{aid}_{s}_2k.jpg') for k, s in (('Diffuse', 'diff'), ('Rough', 'rough'), ('Displacement', 'disp'))]
    else:
        b = f['blend']['1k']['blend']; jobs = [(b['url'], os.path.basename(b['url']))] + [(v['url'], k) for k, v in b.get('include', {}).items()]
    for url, rel in jobs:
        p = os.path.join(d, rel); os.makedirs(os.path.dirname(p), exist_ok=True)
        open(p, 'wb').write(get(url))
    open(os.path.join(d, '.done'), 'w').write('ok'); print('ok', kind, aid, len(jobs))
print('PH_FETCH_S %.1f' % (time.time() - t0))
