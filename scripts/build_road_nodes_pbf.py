#!/usr/bin/env python3
"""RC39: offline regional extract -> existing RC38 node bundles. Add only.
Input must be an actual OSM extract. XML support is for offline tests/local extracts.
No upload of duty data. Original OSM IDs and node ordering are preserved.
"""
import argparse, datetime, hashlib, json, math, pathlib, sys, xml.etree.ElementTree as ET
from build_road_nodes import AREAS, HIGHWAYS, LIMIT, cells, validate
SCHEMA='taxi-osm-node-bundle-v1'
SOURCE='OpenStreetMap contributors / ODbL; Geofabrik regional extract'
ORDER=['shimbashi','shinagawa','tokyo','hamamatsucho','osaki','gotanda','akasaka','shibuya','shinjuku','otemachi','ueno','shinjuku-west','toyosu','suidobashi','oshiage','haneda','kichijoji','mitaka']
assert set(ORDER)==set(AREAS)
HIGHWAY_SET=set(HIGHWAYS.split('|'))

def now():return datetime.datetime.now(datetime.timezone.utc).isoformat()
def encode(o):
    b=json.dumps(o,ensure_ascii=False,separators=(',',':'),allow_nan=False).encode('utf-8')
    if len(b)>LIMIT:raise ValueError('25MB bundle limit exceeded')
    return b

def point_ok(p):return all(type(p.get(k)) in (int,float) and math.isfinite(p[k]) and abs(p[k])<=lim for k,lim in [('lat',90),('lon',180)])
def inside(p,b):s,w,n,e=b;return s<=p['lat']<=n and w<=p['lon']<=e

def eligible(tags):
    return tags.get('highway') in HIGHWAY_SET and tags.get('area')!='yes' and (tags.get('motor_vehicle') or tags.get('vehicle') or tags.get('access')) not in ('no','private')
def named_node(tags):return bool(tags.get('name')) and (tags.get('highway') in ('traffic_signals','motorway_junction') or 'junction' in tags)

def load_area(dest,area):
    expected={c['cell']:c for c in cells(area)}; found={}
    for path in [dest/f'{area}.json',*(dest/f'{area}-{k}.json' for k in expected)]:
        if not path.exists():continue
        obj=json.loads(path.read_text(encoding='utf-8'))
        if obj.get('schema')!=SCHEMA or obj.get('area')!=area or not isinstance(obj.get('cells'),list) or not obj['cells']:raise ValueError(f'Invalid existing bundle: {path}')
        local={}
        for c in obj['cells']:
            k=c['cell']
            if k in local or k not in expected or any(c.get(f)!=v for f,v in expected[k].items()):raise ValueError(f'Invalid existing cell: {path} {k}')
            validate(c['raw'],expected[k]);local[k]=c
        if path.name!=f'{area}.json' and set(local)!={path.stem[-2:]}:raise ValueError(f'Wrong single cell: {path}')
        for k,v in local.items():
            if k in found and found[k]['raw']!=v['raw']:raise ValueError(f'Existing bundles disagree: {area}/{k}; no changes')
            found[k]=v
    return found

def pack(area,rows,stamp):return {'schema':SCHEMA,'area':area,'source':'OpenStreetMap contributors / ODbL','generatedAt':stamp,'cells':[rows[k] for k in sorted(rows)]}

class Collector:
    def __init__(self,targets):
        self.targets=[(a,c,tuple(map(float,c['bbox'].split(',')))) for a,c in targets]
        self.data={(a,c['cell']):[] for a,c,_ in self.targets}
        self.incomplete=0
    def node(self,oid,tags,p):
        if not named_node(tags) or not point_ok(p):return
        for a,c,b in self.targets:
            if inside(p,b):self.data[a,c['cell']].append({'type':'node','id':oid,**p,'tags':tags})
    def way(self,oid,tags,refs,geom):
        if not eligible(tags):return
        if len(refs)!=len(geom) or len(refs)<2 or not all(point_ok(p) for p in geom):
            self.incomplete+=1;return
        minlat=min(p['lat'] for p in geom);maxlat=max(p['lat'] for p in geom);minlon=min(p['lon'] for p in geom);maxlon=max(p['lon'] for p in geom)
        matched=[]
        for a,c,b in self.targets:
            s,w,n,e=b
            if maxlat<s or minlat>n or maxlon<w or minlon>e:continue
            if any(inside(p,b) for p in geom):matched.append((a,c['cell']))
        if matched:
            obj={'type':'way','id':oid,'nodes':refs,'geometry':geom,'tags':tags}
            for key in matched:self.data[key].append(obj)

def read_extract(path,collector):
    if path.suffix=='.osm': # small local XML input / test fixture
        nodes={}; root=ET.parse(path).getroot()
        for n in root.findall('node'):
            oid=int(n.attrib['id']);p={'lat':float(n.attrib['lat']),'lon':float(n.attrib['lon'])};nodes[oid]=p
            collector.node(oid,{t.attrib['k']:t.attrib['v'] for t in n.findall('tag')},p)
        for w in root.findall('way'):
            refs=[int(n.attrib['ref']) for n in w.findall('nd')];collector.way(int(w.attrib['id']),{t.attrib['k']:t.attrib['v'] for t in w.findall('tag')},refs,[nodes.get(i,{}) for i in refs])
    else:
        import osmium
        class Handler(osmium.SimpleHandler):
            def node(self,n):
                if n.location.valid():collector.node(n.id,dict(n.tags),{'lat':n.location.lat,'lon':n.location.lon})
            def way(self,w):
                tags=dict(w.tags)
                if not eligible(tags):return
                refs=[];geom=[]
                for n in w.nodes:
                    refs.append(n.ref)
                    geom.append({'lat':n.lat,'lon':n.lon} if n.location.valid() else {})
                collector.way(w.id,tags,refs,geom)
        Handler().apply_file(str(path),locations=True,idx='flex_mem')

def build(path,dest,areas,source_sha):
    stamp=now(); dest=pathlib.Path(dest)
    # Check ALL prior known-area bundles before changing files.
    saved={a:load_area(dest,a) for a in ORDER}
    targets=[(a,c) for a in areas for c in cells(a) if c['cell'] not in saved[a]]
    print(f'Existing selected cells: {4*len(areas)-len(targets)}; missing: {len(targets)}',flush=True)
    incoming={a:{} for a in ORDER};failures=[];incomplete=0
    if targets:
        collector=Collector(targets);read_extract(path,collector);incomplete=collector.incomplete
        for a,c in targets:
            k=c['cell'];raw={'version':0.6,'generator':'rc39 offline OSM extract','elements':collector.data[a,k]}
            try:
                n=validate(raw,c);row={**c,'raw':raw};encode(pack(a,{k:row},stamp));incoming[a][k]=row
                print(f'{a}/{k}: {n} roads validated',flush=True)
            except Exception as ex:failures.append(f'{a}/{k}: {ex}')
    outputs={};accepted=0
    for a in areas:
        if not incoming[a]:continue
        merged={**saved[a],**incoming[a]}
        try:
            staged={dest/f'{a}-{k}.json':encode(pack(a,{k:v},stamp)) for k,v in incoming[a].items()}
            staged[dest/f'{a}.json']=encode(pack(a,merged,stamp))
        except ValueError as ex:failures.append(f'{a}: {ex}');continue
        outputs.update(staged);accepted+=len(incoming[a]);saved[a]=merged
    manifest={'schema':'taxi-road-node-index-v1','generatedAt':stamp,'source':'OpenStreetMap contributors / ODbL','coverage':'18 priority areas / 72 configured cells; not full Tokyo','areas':[{'area':a,'cells':sorted(saved[a])} for a in ORDER]}
    if targets and not accepted:
        print('\n'.join(failures),file=sys.stderr);raise RuntimeError('No newly validated cells. Existing files untouched.')
    # No refresh of previously validated cells, including those generated via Overpass.
    outputs[dest/'rc39-index.json']=encode(manifest)
    if accepted:
        # Only provenance of new cells; old snapshots retain their own original metadata.
        outputs[dest/'rc39-last-build.json']=encode({'generatedAt':stamp,'source':SOURCE,'sourceSha256':source_sha,'newCells':accepted,'incompleteWaysSkipped':incomplete,'failures':failures,'copyright':'https://www.openstreetmap.org/copyright','dataSource':'https://download.geofabrik.de/asia/japan/kanto.html'})
    dest.mkdir(parents=True,exist_ok=True)
    for p,b in outputs.items():
        tmp=p.with_suffix('.tmp');tmp.write_bytes(b);tmp.replace(p)
    print(f'Added: {accepted}; total published: {sum(len(x) for x in saved.values())}/72; incomplete ways skipped: {incomplete}',flush=True)
    for f in failures:print('WARNING:',f,flush=True)
    return manifest,accepted,failures

def main():
    p=argparse.ArgumentParser();p.add_argument('--input',type=pathlib.Path);p.add_argument('--dest',type=pathlib.Path,default=pathlib.Path('data/road-nodes'));p.add_argument('--area',choices=['all',*ORDER],default='all');p.add_argument('--source-sha256',default='');p.add_argument('--check-only',action='store_true');args=p.parse_args();areas=ORDER if args.area=='all' else [args.area]
    if args.check_only:
        found=sum(len(load_area(args.dest,a)) for a in areas);print(f'{found}/{4*len(areas)} validated cells already published');return 0 if found==4*len(areas) else 3
    if not args.input or not args.input.is_file():p.error('--input is required')
    m,n,f=build(args.input,args.dest,areas,args.source_sha256)
    print('Published cells: '+str(sum(len(a['cells']) for a in m['areas']))+'/72')
    return 0
if __name__=='__main__':sys.exit(main())
