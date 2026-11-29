# all.json(parse_gml.py の出力)から範囲を切り出し、緯度経度をメートル(原点=範囲の中心)に直す。
# 使い方: python -I clip.py IN.json OUT.json
# 座標: x=東, y=北, z=上(Blender の向き)。z は PLATEAU のまま標高(東京湾平均海面 T.P. からの m)。
# 地形データ(dem)は大きい(1km四方で約220MB)ので使わず、建物の足もとの標高から地面を補間して作る。
import sys, json, math, statistics

STATION = (35.64428, 139.86167)   # 葛西臨海公園駅の建物(PLATEAU の gml:name)の中心
# 範囲(駅からのメートル):西 -200 / 東 +1100 / 南 -600 / 北 +620
X0, X1, Y0, Y1 = -200, 1100, -600, 620
GRID = 20                          # 地面のメッシュの間隔(m)

# JGD2011 の楕円体(GRS80)で、この緯度の1度あたりのメートル
a, f = 6378137.0, 1 / 298.257222101
e2 = f * (2 - f)
phi = math.radians(STATION[0])
w = math.sqrt(1 - e2 * math.sin(phi) ** 2)
M = a * (1 - e2) / w ** 3            # 子午線曲率半径
N = a / w                            # 卯酉線曲率半径
MY = math.radians(1) * M             # 緯度1度の長さ
MX = math.radians(1) * N * math.cos(phi)

# 範囲の中心(緯度経度)
CLat = STATION[0] + (Y0 + Y1) / 2 / MY
CLon = STATION[1] + (X0 + X1) / 2 / MX

def to_xy(lat, lon):
    return ((lon - CLon) * MX, (lat - CLat) * MY)

src = json.load(open(sys.argv[1], encoding='utf-8'))
half_x, half_y = (X1 - X0) / 2, (Y1 - Y0) / 2
out, bases_all = [], []
for b in src:
    pts = [p for r in b['polys'] for p in r]
    cx, cy = to_xy(sum(p[0] for p in pts) / len(pts), sum(p[1] for p in pts) / len(pts))
    zmin = min(p[2] for p in pts)
    # 地面の補間には、範囲の少し外の建物も使う(縁で値が飛ばないように)
    if abs(cx) < half_x + 150 and abs(cy) < half_y + 150:
        bases_all.append((cx, cy, zmin))
    if abs(cx) > half_x or abs(cy) > half_y:
        continue
    polys = [[[round(v, 2) for v in (*to_xy(p[0], p[1]), p[2])] for p in r] for r in b['polys']]
    out.append({
        'name': b['name'], 'addr': b['addr'], 'usage': b['usage'],
        'z0': round(zmin, 2), 'h': round(max(p[2] for p in pts) - zmin, 2),
        'floors': b['floors'], 'tide': b['tide'], 'river': b['river'],
        'polys': polys,
    })

# 地面:格子点ごとに、近い建物8棟の足もとの標高の中央値(高架の建物などの外れ値に強い)
nx, ny = int((X1 - X0) / GRID) + 1, int((Y1 - Y0) / GRID) + 1
ground = []
for j in range(ny):
    row = []
    for i in range(nx):
        x, y = -half_x + i * GRID, -half_y + j * GRID
        near = sorted(bases_all, key=lambda p: (p[0] - x) ** 2 + (p[1] - y) ** 2)[:8]
        row.append(round(statistics.median(p[2] for p in near), 2))
    ground.append(row)

# 想定の高潮の水面の標高(足もとの標高 + 想定浸水深)の中央値
surf = [b['z0'] + b['tide'] for b in out if b['tide']]
sx, sy = to_xy(*STATION)
meta = {
    'center': [CLat, CLon], 'size': [X1 - X0, Y1 - Y0],
    'station': [round(sx, 1), round(sy, 1)], 'count': len(out),
    'tideCount': len(surf), 'riverCount': sum(1 for b in out if b['river']),
    'tideSurfaceMedian': round(statistics.median(surf), 2),
    'grid': {'step': GRID, 'nx': nx, 'ny': ny},
}
json.dump({'meta': meta, 'buildings': out, 'ground': ground},
          open(sys.argv[2], 'w', encoding='utf-8'), ensure_ascii=False)
print(json.dumps(meta, ensure_ascii=False))
