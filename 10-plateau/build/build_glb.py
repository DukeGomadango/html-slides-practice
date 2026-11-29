# clip.json(clip.py の出力)から建物を Blender で組み立て、GLB に書き出す。
# 使い方(リポジトリのルートで):
#   & "C:\Program Files\Blender Foundation\Blender 5.3\blender.exe" --background --factory-startup `
#     --python 10-plateau/build/build_glb.py -- <clip.json> 10-plateau/kasai.glb
# 建物1棟を1オブジェクトにし、浸水想定などの属性をカスタムプロパティ(glTF の extras)に入れる。
import sys, json
import bpy

argv = sys.argv[sys.argv.index('--') + 1:]
src, dst = argv[0], argv[1]
data = json.load(open(src, encoding='utf-8'))

# 空のシーンから始める(factory-startup の立方体などを消す)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
col = bpy.data.collections.new('buildings')
scene.collection.children.link(col)
mat = bpy.data.materials.new('building')

for i, b in enumerate(data['buildings']):
    verts, faces, index = [], [], {}
    for ring in b['polys']:
        face = []
        for p in ring:
            key = tuple(p)
            if key not in index:
                index[key] = len(verts)
                verts.append(key)
            face.append(index[key])
        # 同じ点が続く輪は詰める
        face = [v for j, v in enumerate(face) if v != face[j - 1]]
        if len(set(face)) >= 3:
            faces.append(face)
    me = bpy.data.meshes.new(f'b{i:04d}')
    me.from_pydata(verts, [], faces)
    me.validate()
    me.materials.append(mat)
    ob = bpy.data.objects.new(f'b{i:04d}', me)
    # glTF の extras になる。Three.js では userData で読める
    ob['z0'] = b['z0']
    ob['h'] = b['h']
    ob['usage'] = b['usage'] or ''
    ob['tide'] = b['tide'] if b['tide'] is not None else -1.0
    ob['river'] = b['river'] if b['river'] is not None else -1.0
    ob['floors'] = b['floors'] if b['floors'] is not None else -1.0
    if b['name']:
        ob['bname'] = b['name']
    if b['addr']:
        ob['addr'] = b['addr']
    col.objects.link(ob)

# 地面(建物の足もとの標高から補間した格子)
g = data['ground']
step, nx, ny = data['meta']['grid']['step'], data['meta']['grid']['nx'], data['meta']['grid']['ny']
hx, hy = data['meta']['size'][0] / 2, data['meta']['size'][1] / 2
gverts = [(-hx + i * step, -hy + j * step, g[j][i]) for j in range(ny) for i in range(nx)]
gfaces = [(j * nx + i, j * nx + i + 1, (j + 1) * nx + i + 1, (j + 1) * nx + i)
          for j in range(ny - 1) for i in range(nx - 1)]
gme = bpy.data.meshes.new('ground')
gme.from_pydata(gverts, [], gfaces)
gme.materials.append(bpy.data.materials.new('ground'))
gob = bpy.data.objects.new('ground', gme)
col.objects.link(gob)

# 駅の位置を空のオブジェクトで残す
st = bpy.data.objects.new('station', None)
st.location = (data['meta']['station'][0], data['meta']['station'][1], 0)
col.objects.link(st)
scene['meta'] = json.dumps(data['meta'], ensure_ascii=False)

bpy.ops.export_scene.gltf(
    filepath=dst, export_format='GLB', export_extras=True,
    export_normals=True, export_texcoords=False, export_materials='PLACEHOLDER',
    export_yup=True,
)
print('exported', len(data['buildings']), 'buildings ->', dst)
