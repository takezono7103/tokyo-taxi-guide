#!/usr/bin/env python3
"""RC42 separate grid from a regional OSM extract. Never modifies priority/duty DBs.
Complete ways (with original node order) are copied to each intersecting buffered tile.
The rectangle is deliberately broader than the target municipalities; no municipal clipping.
"""
import argparse, datetime, hashlib, json, math, pathlib, re, sys
from build_road_nodes_pbf import eligible, named_node, point_ok, read_extract
S,W,STEP,NY,NX,HALO=35.48,139.48,.02,19,24,.004
MAX=12_000_000
TOTAL_MAX=350_000_000
GRID='tokyo-bbox-002-v1'
def cell(y,x):
    s,w=S+y*STEP,W+x*STEP
    return dict(id=f'g{y:02d}_{x:02d}',y=y,x=x,bbox=','.join(f'{v:.6f}' for v in (s-HALO,w-HALO,s+STEP+HALO,w+STEP+HALO)))
CELLS={(y,x):cell(y,x) for y in range(NY) for x in range(NX)}
def bins(a,b):
    # Conservative segment-bounding-box overlap; deliberately includes some extra ways.
    y0=max(0,math.floor((min(a['lat'],b['lat'])-S-HALO)/STEP));y1=min(NY-1,math.floor((max(a['lat'],b['lat'])-S+HALO)/STEP))
    x0=max(0,math.floor((min(a['lon'],b['lon'])-W-HALO)/STEP));x1=min(NX-1,math.floor((max(a['lon'],b['lon'])-W+HALO)/STEP))
    return ((y,x) for y in range(y0,y1+1) for x in range(x0,x1+1))
class GridCollector:
    def __init__(self):self.data={k:[] for k in CELLS};self.incomplete=0
    def node(self,oid,tags,p):
        if named_node(tags) and point_ok(p):
            obj={'type':'node','id':oid,**p,'tags':{k:v for k,v in tags.items() if k in ('name','name:ja','highway','junction')}}
            for k in bins(p,p):self.data[k].append(obj)
    def way(self,oid,tags,refs,geom):
        if not eligible(tags):return
        if len(refs)!=len(geom) or len(refs)<2 or not all(point_ok(p) for p in geom) or not all(type(r) is int and r>0 for r in refs):self.incomplete+=1;return
        keys=set()
        for a,b in zip(geom,geom[1:]):keys.update(bins(a,b))
        if not keys:return
        obj={'type':'way','id':oid,'nodes':refs,'geometry':geom,'tags':{k:v for k,v in tags.items() if k in ('name','name:ja','ref','highway','oneway','layer','bridge','tunnel','junction','area','access','vehicle','motor_vehicle')}}
        for k in keys:self.data[k].append(obj)
def encode(d):return json.dumps(d,ensure_ascii=False,separators=(',',':'),allow_nan=False).encode('utf-8')
def digest(b):return hashlib.sha256(b).hexdigest()
def validate_elements(rows):
    ids=set();ways=0
    for e in rows:
        k=e['type'],e['id']
        if k in ids or type(e['id']) is not int or e['id']<=0:raise ValueError('duplicate or invalid OSM ID')
        ids.add(k)
        if e['type']=='way':
            if len(e['nodes'])!=len(e['geometry']) or len(e['nodes'])<2 or not all(point_ok(p) for p in e['geometry']):raise ValueError('bad geometry')
            ways+=1
        elif e['type']!='node' or not point_ok(e):raise ValueError('bad node')
    return ways

def build(path,dest,sha):
    if not re.fullmatch('[a-f0-9]{64}',sha):raise ValueError('source SHA256 required')
    if dest.exists() and any(dest.iterdir()):raise ValueError('output must be a new staging directory')
    collector=GridCollector();read_extract(path,collector)
    if collector.incomplete:raise ValueError(f'{collector.incomplete} eligible ways lack complete geometry; reject snapshot')
    dest.mkdir(parents=True,exist_ok=True);manifest=[];total=0
    for k,c in CELLS.items():
        rows=collector.data[k];n=validate_elements(rows)
        if not n:manifest.append({**c,'status':'empty','ways':0});continue
        payload={'schema':'taxi-road-grid-cell-v1','id':c['id'],'bbox':c['bbox'],'sourceSha256':sha,'raw':{'version':0.6,'elements':rows}}
        b=encode(payload)
        if len(rows)>100000 or len(b)>MAX:manifest.append({**c,'status':'failed','reason':'size limit','ways':n});continue
        total+=len(b)
        if total>TOTAL_MAX:raise ValueError('grid exceeds 350 MB publication budget; no commit')
        (dest/(c['id']+'.json')).write_bytes(b)
        manifest.append({**c,'status':'published','ways':n,'bytes':len(b),'sha256':digest(b)})
    count=sum(c['status']=='published' for c in manifest)
    if not count:raise ValueError('no roads extracted')
    index={'schema':'taxi-road-grid-index-v1','grid':GRID,'generatedAt':datetime.datetime.now(datetime.timezone.utc).isoformat(),'sourceSha256':sha,'source':'OpenStreetMap contributors / ODbL; Geofabrik Kanto','coverage':'bounding rectangle, NOT exact municipal boundary or completeness guarantee','cells':manifest}
    (dest/'index.json').write_bytes(encode(index))
    print(f'Grid {len(manifest)} cells: {count} published, {sum(c["status"]=="empty" for c in manifest)} empty, {sum(c["status"]=="failed" for c in manifest)} failed; {total/1e6:.1f} MB',flush=True)
    return index

def main():
    p=argparse.ArgumentParser();p.add_argument('--input',type=pathlib.Path,required=True);p.add_argument('--output',type=pathlib.Path,required=True);p.add_argument('--source-sha256',required=True);a=p.parse_args();build(a.input,a.output,a.source_sha256)
if __name__=='__main__':main()
