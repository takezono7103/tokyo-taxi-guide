#!/usr/bin/env python3
"""Generate one bounded area of genuine OSM node/way data for cockpit rc38.
No duty data, no credentials. No parallel requests; one alternate endpoint on transient network errors only.
"""
import argparse, datetime, json, math, pathlib, sys, time, socket, errno, urllib.request, urllib.parse, urllib.error
AREAS = {'tokyo':(35.6812,139.7671),'shimbashi':(35.6655,139.7582),'akasaka':(35.6726,139.7377),'shibuya':(35.6590,139.7016),'shinjuku':(35.6938,139.7034),'shinagawa':(35.6285,139.7388),'toyosu':(35.6502,139.7955),'suidobashi':(35.7066,139.7519),'ueno':(35.7167,139.7760),'oshiage':(35.7101,139.8107),'shinjuku-west':(35.6899,139.6917),'otemachi':(35.6814,139.7561),'haneda':(35.5494,139.7798),'kichijoji':(35.7030,139.5795),'mitaka':(35.7027,139.5609),'hamamatsucho':(35.6555,139.7567),'osaki':(35.6197,139.7286),'gotanda':(35.6264,139.7234)}
HIGHWAYS='motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street|service|road|motorway_link|trunk_link|primary_link|secondary_link|tertiary_link'
ENDPOINT='https://overpass-api.de/api/interpreter'
ALTERNATE_ENDPOINT='https://overpass.private.coffee/api/interpreter'
PREFERRED_ENDPOINT=ENDPOINT
LIMIT=25_000_000

def cells(area):
    lat,lon=AREAS[area]
    for y in range(2):
        for x in range(2):
            s=lat-.009+y*.009;w=lon-.011+x*.011
            yield {'id':f'rc24_{lat:.4f},{lon:.4f}_{y}{x}','cell':f'{y}{x}','bbox':','.join(f'{n:.6f}' for n in (s-.001,w-.001,s+.010,w+.012))}

def query(b):
    return f'[out:json][timeout:45];(way({b})[highway~"^({HIGHWAYS})$"];node({b})[highway=traffic_signals][name];node({b})[junction][name];node({b})[highway=motorway_junction][name];);out body geom;'

def validate(raw, cell):
    if not isinstance(raw,dict) or raw.get('remark') or not isinstance(raw.get('elements'),list) or not 0<len(raw['elements'])<=100000: raise ValueError('Incomplete OSM response')
    s,w,n,e=map(float,cell['bbox'].split(',')); good=0; ids=set()
    def point(p):return isinstance(p,dict) and all(type(p.get(k)) in (float,int) and math.isfinite(p[k]) and abs(p[k])<=lim for k,lim in [('lat',90),('lon',180)])
    for obj in raw['elements']:
        if not isinstance(obj,dict) or obj.get('type') not in ('way','node') or type(obj.get('id')) is not int or obj['id']<=0:raise ValueError('Invalid OSM object ID')
        key=(obj['type'],obj['id'])
        if key in ids:raise ValueError('Duplicate OSM object')
        ids.add(key)
        if obj['type']=='way':
            g=obj.get('geometry'); ns=obj.get('nodes'); tags=obj.get('tags') or {}
            if not isinstance(g,list) or not isinstance(ns,list) or len(g)!=len(ns) or len(g)<2 or not all(point(p) for p in g) or not all(type(i) is int and i>0 for i in ns):raise ValueError('Missing geometry or node IDs')
            if tags.get('highway') in HIGHWAYS.split('|') and tags.get('area')!='yes' and (tags.get('motor_vehicle') or tags.get('vehicle') or tags.get('access')) not in ('no','private') and any(s<=p['lat']<=n and w<=p['lon']<=e for p in g):good+=1
        elif not point(obj):raise ValueError('Invalid named node')
    if not good:raise ValueError('No eligible road in requested cell')
    return good

def fetch_one(cell,timeout,endpoint):
    req=urllib.request.Request(endpoint,data=urllib.parse.urlencode({'data':query(cell['bbox'])}).encode(),headers={'User-Agent':'TokyoTaxiCockpit-rc38/1.0 (manual small-area OSM export)','Content-Type':'application/x-www-form-urlencoded','Accept':'application/json'})
    with urllib.request.urlopen(req,timeout=timeout) as r:
        data=r.read(LIMIT+1)
    if len(data)>LIMIT:raise ValueError('Response too large')
    return json.loads(data)

def transient(exc):
    if isinstance(exc, urllib.error.HTTPError):
        return exc.code in (502, 503, 504) and not exc.headers.get('Retry-After') if exc.headers is not None else exc.code in (502, 503, 504)
    reason=exc.reason if isinstance(exc, urllib.error.URLError) else exc
    if isinstance(reason, socket.gaierror):
        return True
    return isinstance(reason, TimeoutError) or (isinstance(reason,OSError) and reason.errno in (errno.ENETUNREACH,errno.EHOSTUNREACH,errno.ECONNREFUSED,errno.ECONNRESET,errno.ETIMEDOUT))

def fetch(cell,timeout):
    global PREFERRED_ENDPOINT
    first=PREFERRED_ENDPOINT
    second=ALTERNATE_ENDPOINT if first==ENDPOINT else ENDPOINT
    for i,endpoint in enumerate((first,second)):
        print(f"{cell['cell']}: endpoint {endpoint}",flush=True)
        try:
            raw=fetch_one(cell,timeout,endpoint)
            PREFERRED_ENDPOINT=endpoint
            return raw
        except (urllib.error.URLError,OSError) as exc:
            print(f"{cell['cell']}: {endpoint}: {exc}",file=sys.stderr,flush=True)
            if i or not transient(exc):raise
            print('Transient connection failure; trying alternate endpoint once after 15 seconds.',flush=True)
            time.sleep(15)

def main():
    p=argparse.ArgumentParser();p.add_argument('--area',required=True,choices=AREAS);p.add_argument('--cell',default='all',choices=['all','00','01','10','11']);p.add_argument('--output',type=pathlib.Path,default=pathlib.Path('road-node-output'));p.add_argument('--timeout',type=int,default=65);p.add_argument('--input-dir',type=pathlib.Path,help='Optional local genuine Overpass raw JSON files 00.json etc.');args=p.parse_args()
    out=args.output;out.mkdir(parents=True,exist_ok=True);bundle={'schema':'taxi-osm-node-bundle-v1','area':args.area,'source':'OpenStreetMap contributors / ODbL','generatedAt':datetime.datetime.now(datetime.timezone.utc).isoformat(),'cells':[]}; failures=[]
    chosen=[c for c in cells(args.area) if args.cell=='all' or c['cell']==args.cell]
    for i,c in enumerate(chosen):
        try:
            raw=json.loads((args.input_dir/(c['cell']+'.json')).read_text()) if args.input_dir else fetch(c,args.timeout)
            n=validate(raw,c); candidate={**bundle,'cells':bundle['cells']+[{**c,'raw':raw}]}
            if len(json.dumps(candidate,ensure_ascii=False,separators=(',',':')).encode())>LIMIT:raise ValueError('Bundle exceeds 25MB; run one cell at a time')
            bundle=candidate;print(f"{c['cell']}: {n} roads validated",flush=True)
        except Exception as exc:
            failures.append(f"{c['cell']}: {exc}");print(failures[-1],file=sys.stderr,flush=True)
            if isinstance(exc,urllib.error.HTTPError) and exc.code in (403,429,502,503,504):break
            if not args.input_dir:break # do not repeatedly hit failing server
        if not args.input_dir and i<len(chosen)-1:time.sleep(5)
    suffix='' if args.cell=='all' else '-'+args.cell
    path=out/f'{args.area}{suffix}.json'
    if bundle['cells']:
        tmp=path.with_suffix('.tmp');tmp.write_text(json.dumps(bundle,ensure_ascii=False,separators=(',',':')),encoding='utf-8');tmp.replace(path)
    (out/'result.txt').write_text(f"Area: {args.area}\nValidated cells: {len(bundle['cells'])}/{len(chosen)}\n"+'\n'.join(failures)+'\nSource: OpenStreetMap contributors, ODbL https://www.openstreetmap.org/copyright\n',encoding='utf-8')
    return 0 if len(bundle['cells'])==len(chosen) else 1
if __name__=='__main__':sys.exit(main())
