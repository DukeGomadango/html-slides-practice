"""浮島(風車つき)のローポリモデルを作り、.blend と .glb を書き出す。

使い方(リポジトリのルートで):
  "C:\\Program Files\\Blender Foundation\\Blender 5.3\\blender.exe" --background --factory-startup --python blender/build_island.py

出力:
  blender/island.blend      … Blender で開いて手直しできる元データ
  03-blender/island.glb     … スライドで読み込むファイル
"""
import math
import os
import random

import bpy

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BLEND_OUT = os.path.join(ROOT, "blender", "island.blend")
GLB_OUT = os.path.join(ROOT, "03-blender", "island.glb")

random.seed(7)

# ---------- 空のシーンから始める ----------
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.frame_start = 1
scene.frame_end = 120
# 風車が一定の速さで回るよう、キーフレームの補間を直線にしておく
bpy.context.preferences.edit.keyframe_new_interpolation_type = "LINEAR"


def mat(name, color, rough=0.8):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Roughness"].default_value = rough
    return m


def hex_rgb(h):
    """'#rrggbb' を Blender 用のリニア色に変換する。"""
    h = h.lstrip("#")
    srgb = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in srgb)


M = {
    "grass": mat("Grass", hex_rgb("#7bbf5a")),
    "soil": mat("Soil", hex_rgb("#8a5a3b")),
    "rock": mat("Rock", hex_rgb("#6b6f7a")),
    "leaf": mat("Leaf", hex_rgb("#3f8f4f")),
    "trunk": mat("Trunk", hex_rgb("#6b4428")),
    "wall": mat("Wall", hex_rgb("#f2eadf")),
    "roof": mat("Roof", hex_rgb("#c8553d")),
    "blade": mat("Blade", hex_rgb("#ffb454"), 0.5),
}


def add(obj, material, name, parent=None):
    obj.name = name
    obj.data.materials.append(material)
    if parent:
        obj.parent = parent
    return obj


island = bpy.data.objects.new("Island", None)   # 全体をまとめる空のオブジェクト
scene.collection.objects.link(island)

# ---------- 島:芝の円盤と、下に伸びる岩 ----------
bpy.ops.mesh.primitive_cylinder_add(vertices=10, radius=3, depth=0.4, location=(0, 0, 0))
add(bpy.context.object, M["grass"], "Grass", island)

bpy.ops.mesh.primitive_cone_add(vertices=10, radius1=3, radius2=0, depth=3.2, location=(0, 0, -1.8))
cone = add(bpy.context.object, M["soil"], "Soil", island)
cone.rotation_euler = (math.pi, 0, 0)

# 岩肌を少しでこぼこにする
for v in cone.data.vertices:
    if v.co.z < 1.5:
        v.co.x *= random.uniform(0.85, 1.1)
        v.co.y *= random.uniform(0.85, 1.1)

# ---------- 木 ----------
for i, (x, y, s) in enumerate([(-1.8, 0.8, 1.0), (-1.2, -1.5, 0.8), (1.9, -1.2, 0.9), (-2.2, -0.4, 0.7)]):
    bpy.ops.mesh.primitive_cylinder_add(vertices=6, radius=0.12 * s, depth=0.6 * s, location=(x, y, 0.2 + 0.3 * s))
    add(bpy.context.object, M["trunk"], f"Trunk{i}", island)
    bpy.ops.mesh.primitive_cone_add(vertices=7, radius1=0.55 * s, depth=1.4 * s, location=(x, y, 0.2 + 0.6 * s + 0.6 * s))
    add(bpy.context.object, M["leaf"], f"Leaf{i}", island)

# ---------- 岩 ----------
for i, (x, y, s) in enumerate([(1.0, 1.9, 0.35), (2.3, 0.6, 0.25), (-0.4, -2.3, 0.3)]):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=s, location=(x, y, 0.25))
    add(bpy.context.object, M["rock"], f"Rock{i}", island)

# ---------- 小屋 ----------
bpy.ops.mesh.primitive_cube_add(size=1, location=(0.9, -0.2, 0.55))
house = add(bpy.context.object, M["wall"], "House", island)
house.scale = (0.9, 0.7, 0.7)
bpy.ops.mesh.primitive_cylinder_add(vertices=3, radius=0.62, depth=1.0, location=(0.9, -0.2, 1.08))
roof = add(bpy.context.object, M["roof"], "Roof", island)
roof.rotation_euler = (0, math.pi / 2, 0)
roof.scale = (0.6, 1.0, 0.95)

# ---------- 風車(羽根を回すアニメーション付き) ----------
bpy.ops.mesh.primitive_cone_add(vertices=8, radius1=0.35, radius2=0.18, depth=2.4, location=(-0.3, 0.9, 1.4))
add(bpy.context.object, M["wall"], "Tower", island)

hub = bpy.data.objects.new("Hub", None)          # 羽根の回転軸
scene.collection.objects.link(hub)
hub.parent = island
hub.location = (-0.3, 0.55, 2.5)

for i in range(4):
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, 0))
    blade = add(bpy.context.object, M["blade"], f"Blade{i}", hub)
    blade.scale = (0.14, 0.04, 0.9)
    blade.location = (0.9 * math.sin(i * math.pi / 2) * 0.55, 0, 0.9 * math.cos(i * math.pi / 2) * 0.55)
    blade.rotation_euler = (0, i * math.pi / 2, 0)

# 1〜120 フレームで1回転(Y 軸まわり。glTF では Z 軸まわりに変換される)
hub.rotation_euler = (0, 0, 0)
hub.keyframe_insert("rotation_euler", frame=1)
hub.rotation_euler = (0, 2 * math.pi, 0)
hub.keyframe_insert("rotation_euler", frame=121)

# ---------- 保存と書き出し ----------
os.makedirs(os.path.dirname(GLB_OUT), exist_ok=True)
bpy.ops.wm.save_as_mainfile(filepath=BLEND_OUT)
bpy.ops.export_scene.gltf(
    filepath=GLB_OUT,
    export_format="GLB",
    export_apply=True,
    export_animations=True,
    export_yup=True,
)
print("EXPORTED", GLB_OUT, os.path.getsize(GLB_OUT), "bytes")
