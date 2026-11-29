# 地理院タイル(全国最新写真(シームレス)、ズーム17)をつなげ、clip.py と同じ範囲に切り抜いて地面の画像にする。
# 使い方: python -I ground_photo.py <clip.json> <タイルのフォルダ(17_x_y.jpg)> <出力.jpg>
# タイルの取得元: https://cyberjapandata.gsi.go.jp/xyz/seamlessphoto/17/{x}/{y}.jpg
# 出力は 1画素 = 1m(範囲 1300m × 1220m なら 1300 × 1220 画素)。上が北。
import sys, json, math, os
from PIL import Image

meta = json.load(open(sys.argv[1], encoding='utf-8'))['meta']
tiles, dst = sys.argv[2], sys.argv[3]
Z = 17
CLat, CLon = meta['center']
W, H = meta['size']

# clip.py と同じ:GRS80 の楕円体で、1度あたりのメートル
a, f = 6378137.0, 1 / 298.257222101
e2 = f * (2 - f)
phi = math.radians(CLat)
w = math.sqrt(1 - e2 * math.sin(phi) ** 2)
MY = math.radians(1) * a * (1 - e2) / w ** 3
MX = math.radians(1) * a / w * math.cos(phi)

def tile_xy(lat, lon):
    """緯度経度 → ズーム17のタイル座標(小数つき、Webメルカトル)"""
    n = 2 ** Z
    x = (lon + 180) / 360 * n
    y = (1 - math.log(math.tan(math.radians(lat)) + 1 / math.cos(math.radians(lat))) / math.pi) / 2 * n
    return x, y

# 範囲の四隅
north, south = CLat + H / 2 / MY, CLat - H / 2 / MY
west, east = CLon - W / 2 / MX, CLon + W / 2 / MX
x0, y0 = tile_xy(north, west)
x1, y1 = tile_xy(south, east)

# 必要なタイルをつなげる
tx0, ty0, tx1, ty1 = int(x0), int(y0), int(x1), int(y1)
mosaic = Image.new('RGB', ((tx1 - tx0 + 1) * 256, (ty1 - ty0 + 1) * 256))
for tx in range(tx0, tx1 + 1):
    for ty in range(ty0, ty1 + 1):
        p = os.path.join(tiles, f'{Z}_{tx}_{ty}.jpg')
        mosaic.paste(Image.open(p).convert('RGB'), ((tx - tx0) * 256, (ty - ty0) * 256))

# 範囲どおりに切り抜き、1画素 = 1m にする(1km ほどならメルカトルのゆがみは無視できる)
box = tuple(round(v) for v in ((x0 - tx0) * 256, (y0 - ty0) * 256, (x1 - tx0) * 256, (y1 - ty0) * 256))
out = mosaic.crop(box).resize((W, H), Image.LANCZOS)
out.save(dst, quality=82, optimize=True, progressive=True)
print('saved', dst, out.size, os.path.getsize(dst), 'bytes')
