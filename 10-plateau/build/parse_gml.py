# PLATEAU CityGML(bldg)から LOD1 の建物を取り出し、JSON にする。
# 使い方: python -I parse_gml.py OUT.json IN1.gml IN2.gml ...
import sys, json
import xml.etree.ElementTree as ET

NS = {
    'gml': 'http://www.opengis.net/gml',
    'bldg': 'http://www.opengis.net/citygml/building/2.0',
    'uro': 'https://www.geospatial.jp/iur/uro/3.2',
    'core': 'http://www.opengis.net/citygml/2.0',
    'xAL': 'urn:oasis:names:tc:ciq:xsdschema:xAL:2.0',
}
B = '{%s}' % NS['bldg']

def num(el):
    try:
        return float(el.text) if el is not None and el.text else None
    except ValueError:
        return None

out = []
for path in sys.argv[2:]:
    for ev, el in ET.iterparse(path, events=('end',)):
        if el.tag != B + 'Building':
            continue
        polys = []
        for pl in el.findall('bldg:lod1Solid//gml:posList', NS):
            v = list(map(float, pl.text.split()))
            ring = [(v[i], v[i + 1], v[i + 2]) for i in range(0, len(v), 3)]
            if len(ring) > 1 and ring[0] == ring[-1]:
                ring = ring[:-1]
            polys.append(ring)
        if not polys:
            el.clear(); continue
        tide = el.find('.//uro:HighTideRiskAttribute/uro:depth', NS)
        river = el.find('.//uro:RiverFloodingRiskAttribute/uro:depth', NS)
        addr = el.find('.//xAL:LocalityName', NS)
        name = el.find('gml:name', NS)
        usage = el.find('bldg:usage', NS)
        out.append({
            'id': el.get('{%s}id' % NS['gml']),
            'name': name.text if name is not None else None,
            'addr': addr.text if addr is not None else None,
            'usage': usage.text if usage is not None else None,
            'h': num(el.find('bldg:measuredHeight', NS)),
            'floors': num(el.find('bldg:storeysAboveGround', NS)),
            'tide': num(tide),
            'river': num(river),
            'polys': polys,
        })
        el.clear()

json.dump(out, open(sys.argv[1], 'w', encoding='utf-8'), ensure_ascii=False)
print(len(out), 'buildings')
