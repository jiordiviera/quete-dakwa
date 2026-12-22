import json,collections
from pyproj import Transformer
t=Transformer.from_crs(4326,32632,always_xy=True)
d=json.load(open('data/raw/overpass_akwa_wide.json'))
cells=collections.defaultdict(lambda:collections.Counter())
for e in d['elements']:
    tg=e.get('tags',{})
    if e['type']=='node': lon,lat=e['lon'],e['lat']
    elif 'geometry' in e and e['geometry']:
        g=e['geometry'];lon=sum(p['lon'] for p in g)/len(g);lat=sum(p['lat'] for p in g)/len(g)
    elif 'bounds' in e: lon=(e['bounds']['minlon']+e['bounds']['maxlon'])/2;lat=(e['bounds']['minlat']+e['bounds']['maxlat'])/2
    else: continue
    x,y=t.transform(lon,lat)
    k=(int(x//500),int(y//500))
    c=cells[k]
    if 'building' in tg: c['bld']+=1
    if 'highway' in tg and e['type']=='way': c['road']+=1
    if 'shop' in tg or 'amenity' in tg: c['poi']+=1
    if tg.get('highway')=='traffic_signals': c['sig']+=1
for k,c in sorted(cells.items(),key=lambda kv:-(kv[1]['bld']+kv[1]['road']*3+kv[1]['poi']*2))[:8]:
    x,y=k[0]*500+250,k[1]*500+250
    lon,lat=Transformer.from_crs(32632,4326,always_xy=True).transform(x,y)
    print(k,dict(c),round(lat,5),round(lon,5))
