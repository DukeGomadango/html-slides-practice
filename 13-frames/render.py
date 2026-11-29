"""03 の島(island.glb)を一周回すターンテーブルを、連番 PNG で書き出す。

開いている Blender の画面やファイル(blender/island.blend)には触らない。
空のシーンから始めて GLB を読み込むだけなので、バックグラウンドで実行する:

  "C:\\Program Files\\Blender Foundation\\Blender 5.3\\blender.exe" -b --factory-startup ^
      --python 13-frames/render.py -- <出力フォルダ> [枚数] [一辺のピクセル数]

出力: <出力フォルダ>/0001.png … (背景は透明)。WebP への変換は encode.py。
"""
import math
import os
import sys

import bpy
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
GLB = os.path.join(HERE, "..", "03-blender", "island.glb")

args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
OUT = os.path.abspath(args[0]) if args else os.path.join(HERE, "_png")
N = int(args[1]) if len(args) > 1 else 120          # 一周のコマ数
SIZE = int(args[2]) if len(args) > 2 else 1080       # 正方形の一辺

# ---------- 空のシーンに GLB を読み込む ----------
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
bpy.ops.import_scene.gltf(filepath=GLB)

# 全体の大きさを測って、カメラの距離と高さを決める
pts = [o.matrix_world @ Vector(c) for o in scene.objects if o.type == "MESH" for c in o.bound_box]
lo = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
hi = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
center = (lo + hi) / 2
radius = (hi - lo).length / 2
print("bounds", tuple(lo), tuple(hi), "radius", radius)

# ---------- カメラ: 中心に置いた空の親を回す ----------
pivot = bpy.data.objects.new("Pivot", None)
pivot.location = center
scene.collection.objects.link(pivot)

cam_data = bpy.data.cameras.new("Cam")
cam_data.lens = 50
cam = bpy.data.objects.new("Cam", cam_data)
scene.collection.objects.link(cam)
cam.parent = pivot
dist = radius * 2.3
elev = math.radians(20)                               # 少し上から見下ろす
cam.location = (0, -dist * math.cos(elev), dist * math.sin(elev))
track = cam.constraints.new("TRACK_TO")
track.target = pivot
track.track_axis = "TRACK_NEGATIVE_Z"
track.up_axis = "UP_Y"
scene.camera = cam

# 一周を N コマに。最後のコマの次が最初のコマにつながるよう、N+1 コマ目で 360°
scene.frame_start, scene.frame_end = 1, N
pivot.rotation_euler = (0, 0, 0)
pivot.keyframe_insert("rotation_euler", index=2, frame=1)
pivot.rotation_euler = (0, 0, math.radians(360))
pivot.keyframe_insert("rotation_euler", index=2, frame=N + 1)
for fc in pivot.animation_data.action.fcurves if hasattr(pivot.animation_data.action, "fcurves") else []:
    for k in fc.keyframe_points:
        k.interpolation = "LINEAR"
# Blender 5 系はアクションがレイヤー構造なので、こちらでも直線にする
try:
    for layer in pivot.animation_data.action.layers:
        for strip in layer.strips:
            for bag in strip.channelbags:
                for fc in bag.fcurves:
                    for k in fc.keyframe_points:
                        k.interpolation = "LINEAR"
except AttributeError:
    pass

# ---------- 光と背景 ----------
sun_data = bpy.data.lights.new("Sun", "SUN")
sun_data.energy = 3.2
sun_data.angle = math.radians(8)
sun = bpy.data.objects.new("Sun", sun_data)
sun.rotation_euler = (math.radians(50), 0, math.radians(35))   # 光は回さない(島に固定した太陽)
scene.collection.objects.link(sun)

world = bpy.data.worlds.new("World")
world.use_nodes = True
bg = world.node_tree.nodes["Background"]
bg.inputs["Color"].default_value = (0.42, 0.5, 0.6, 1)       # 空の色の環境光
bg.inputs["Strength"].default_value = 0.9
scene.world = world

# ---------- レンダー設定 ----------
engines = {e.identifier for e in bpy.types.RenderSettings.bl_rna.properties["engine"].enum_items}
scene.render.engine = "BLENDER_EEVEE_NEXT" if "BLENDER_EEVEE_NEXT" in engines else "BLENDER_EEVEE"
try:
    scene.eevee.taa_render_samples = 32
except AttributeError:
    pass
scene.render.resolution_x = SIZE
scene.render.resolution_y = SIZE
scene.render.resolution_percentage = 100
scene.render.film_transparent = True                  # 背景はページの CSS に任せる
scene.render.image_settings.file_format = "PNG"
scene.render.image_settings.color_mode = "RGBA"
scene.view_settings.view_transform = "Standard"       # 色をそのまま(Web の 16 進の色に近づける)
scene.view_settings.look = "None"
scene.render.filepath = os.path.join(OUT, "####")

os.makedirs(OUT, exist_ok=True)
print("render", scene.render.engine, N, "frames", SIZE, "px ->", OUT)
bpy.ops.render.render(animation=True)
