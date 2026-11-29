"""エアコンの室外機を簡略化した模式図(分解図用)を作り、.blend と .glb を書き出す。
実製品の形を写したものではない。箱と円柱で「どこに何があるか」だけを表す。

使い方(リポジトリのルートで):
  "C:\\Program Files\\Blender Foundation\\Blender 5.3\\blender.exe" --background --factory-startup --python 15-explode/build_unit.py

出力(どちらもこのフォルダ):
  outdoor_unit.blend … Blender で開いて確かめる用
  outdoor_unit.glb   … スライドで読み込むファイル

分解図のための決まり:
  - 部品ごとに1つのオブジェクトにまとめる(join)。スライド側は名前で取り出す
  - 回転・拡大は形に焼き込み(transform_apply)、原点は部品の外形の中心に置く
  - Blender は Z が上・手前が -Y。glTF(Three.js)では Y が上・手前が +Z になる
"""
import math
import os

import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
BLEND_OUT = os.path.join(HERE, "outdoor_unit.blend")
GLB_OUT = os.path.join(HERE, "outdoor_unit.glb")

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


def hex_rgb(h):
    """'#rrggbb' を Blender 用のリニア色に変換する。"""
    h = h.lstrip("#")
    srgb = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in srgb)


def mat(name, color, rough=0.6, metal=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (*hex_rgb(color), 1.0)
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metal
    return m


M = {
    "casing": mat("Casing", "#e8e4dc", 0.5),
    "base": mat("BaseMetal", "#8f969d", 0.6),
    "grille": mat("Grille", "#5b6670", 0.5),
    "fan": mat("FanBlade", "#41505e", 0.45),
    "motor": mat("Motor", "#2a3038", 0.5),
    "fin": mat("Fin", "#d4dce3", 0.4),
    "copper": mat("Copper", "#c27a45", 0.35, 0.8),
    "comp": mat("CompressorShell", "#2b2f36", 0.4, 0.3),
    "box": mat("ControlBox", "#9aa5b1", 0.5),
    "pcb": mat("Board", "#2f8f5b", 0.6),
    "chip": mat("Chip", "#1c1f24", 0.4),
    "plate": mat("Partition", "#b3bac1", 0.55),
}


def finish(obj, material):
    obj.data.materials.append(material)
    return obj


def box(name, size, loc, material, rot=(0, 0, 0)):
    """size は (幅X, 奥行きY, 高さZ) の全長。"""
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot)
    o = bpy.context.object
    o.name = name
    o.scale = size
    return finish(o, material)


def cyl(name, r, depth, loc, material, rot=(0, 0, 0), verts=24):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=depth, location=loc, rotation=rot)
    o = bpy.context.object
    o.name = name
    return finish(o, material)


def part(name, objs):
    """複数のオブジェクトを1つの部品にまとめ、変形を焼き込み、原点を外形の中心に置く。"""
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1:
        bpy.ops.object.join()
    o = bpy.context.object
    o.name = name
    o.data.name = name
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    bpy.ops.object.origin_set(type="ORIGIN_GEOMETRY", center="BOUNDS")
    bpy.ops.object.shade_flat()
    return o


# 外形: 幅 2.0(X: -1〜1)× 奥行き 0.8(Y: -0.4〜0.4)× 高さ 1.6(Z: 0〜1.6)
W, D, H = 2.0, 0.8, 1.6
FAN_X, FAN_Z, FAN_R = -0.42, 0.82, 0.56   # ファン室の吹き出し口(左側)
PART_X = 0.28                               # 仕切り板の位置(右が機械室)

# ---------- 底板(動かさない) ----------
part("Base", [box("Base", (W, D, 0.06), (0, 0, 0.03), M["base"]),
              box("FootL", (0.12, D * 0.9, 0.08), (-0.8, 0, -0.04), M["base"]),
              box("FootR", (0.12, D * 0.9, 0.08), (0.8, 0, -0.04), M["base"])])

# ---------- 天板 ----------
part("TopPanel", [box("TopPanel", (W + 0.04, D + 0.04, 0.04), (0, 0, H + 0.02), M["casing"])])

# ---------- 前面パネル(吹き出し口の穴 + 格子) ----------
front = box("FrontPanel", (W + 0.04, 0.03, H - 0.06), (0, -D / 2 - 0.015, H / 2 + 0.03), M["casing"])
hole = cyl("Hole", FAN_R, 0.3, (FAN_X, -D / 2, FAN_Z), M["casing"], rot=(math.pi / 2, 0, 0), verts=48)
mod = front.modifiers.new("hole", "BOOLEAN")
mod.operation = "DIFFERENCE"
mod.object = hole
bpy.context.view_layer.objects.active = front
bpy.ops.object.modifier_apply(modifier="hole")
bpy.data.objects.remove(hole, do_unlink=True)

grille = []
for i, r in enumerate([0.16, 0.32, 0.48]):
    bpy.ops.mesh.primitive_torus_add(major_radius=r, minor_radius=0.012, major_segments=40, minor_segments=6,
                                     location=(FAN_X, -D / 2 - 0.03, FAN_Z), rotation=(math.pi / 2, 0, 0))
    t = bpy.context.object
    t.name = f"Ring{i}"
    grille.append(finish(t, M["grille"]))
grille.append(box("BarH", (FAN_R * 2, 0.02, 0.025), (FAN_X, -D / 2 - 0.03, FAN_Z), M["grille"]))
grille.append(box("BarV", (0.025, 0.02, FAN_R * 2), (FAN_X, -D / 2 - 0.03, FAN_Z), M["grille"]))
part("FrontPanel", [front] + grille)

# ---------- 右の側板 ----------
part("SidePanel", [box("SidePanel", (0.03, D + 0.04, H - 0.06), (W / 2 + 0.015, 0, H / 2 + 0.03), M["casing"])])

# ---------- 仕切り板(ファン室と機械室を分ける。動かさない) ----------
part("Partition", [box("Partition", (0.02, D - 0.12, H - 0.1), (PART_X, -0.04, H / 2), M["plate"])])

# ---------- ファン(羽根3枚 + モーター) ----------
FAN_Y = -0.24
fan = [cyl("Hub", 0.09, 0.12, (FAN_X, FAN_Y, FAN_Z), M["motor"], rot=(math.pi / 2, 0, 0)),
       cyl("Motor", 0.12, 0.14, (FAN_X, FAN_Y + 0.13, FAN_Z), M["motor"], rot=(math.pi / 2, 0, 0))]
for i in range(3):
    a = i * 2 * math.pi / 3
    fan.append(box(f"Blade{i}", (0.42, 0.02, 0.2),
                   (FAN_X + 0.29 * math.cos(a), FAN_Y, FAN_Z + 0.29 * math.sin(a)),
                   M["fan"], rot=(math.radians(28), -a, 0)))
part("Fan", fan)

# ---------- 熱交換器(背面と左面を囲む L 字。フィン + 銅管) ----------
hx = []
BACK_Y = D / 2 - 0.05
LEFT_X = -W / 2 + 0.05
for i in range(44):                          # 背面のフィン
    x = -W / 2 + 0.08 + i * (W - 0.16) / 43
    hx.append(box(f"FinB{i}", (0.012, 0.07, H - 0.2), (x, BACK_Y, H / 2), M["fin"]))
for i in range(14):                          # 左面のフィン
    y = -D / 2 + 0.08 + i * (D - 0.18) / 13
    hx.append(box(f"FinL{i}", (0.07, 0.012, H - 0.2), (LEFT_X, y, H / 2), M["fin"]))
for j in range(6):                           # 銅管(横に通る)
    z = 0.25 + j * (H - 0.5) / 5
    hx.append(cyl(f"TubeB{j}", 0.018, W - 0.1, (0, BACK_Y, z), M["copper"], rot=(0, math.pi / 2, 0), verts=10))
    hx.append(cyl(f"TubeL{j}", 0.018, D - 0.12, (LEFT_X, -0.01, z), M["copper"], rot=(math.pi / 2, 0, 0), verts=10))
part("HeatExchanger", hx)

# ---------- 圧縮機(機械室の下。縦長の円筒 + 横の容器 + 配管) ----------
CX, CY = 0.66, -0.02
bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=12, radius=0.19, location=(CX, CY, 0.66))
dome = bpy.context.object
dome.scale = (1, 1, 0.45)
finish(dome, M["comp"])
comp = [cyl("Shell", 0.19, 0.56, (CX, CY, 0.38), M["comp"]), dome,
        cyl("Accum", 0.07, 0.36, (CX + 0.27, CY + 0.06, 0.4), M["comp"], verts=16),
        cyl("PipeUp", 0.018, 0.34, (CX, CY, 0.86), M["copper"], verts=10),
        cyl("PipeOver", 0.018, 0.26, (CX + 0.13, CY, 1.02), M["copper"], rot=(0, math.pi / 2, 0), verts=10),
        cyl("PipeAcc", 0.018, 0.12, (CX + 0.2, CY + 0.06, 0.12), M["copper"], rot=(0, math.pi / 2, 0), verts=10)]
part("Compressor", comp)

# ---------- 電装品箱(機械室の上。箱 + 基板) ----------
ctrl = [box("CtrlBox", (0.56, 0.44, 0.32), (0.64, -0.02, 1.34), M["box"]),
        box("Board", (0.48, 0.015, 0.24), (0.64, -0.25, 1.34), M["pcb"])]
for i, (x, z, s) in enumerate([(0.5, 1.4, 0.07), (0.66, 1.3, 0.05), (0.78, 1.4, 0.08), (0.58, 1.28, 0.04)]):
    ctrl.append(box(f"Chip{i}", (s, 0.02, s), (x, -0.265, z), M["chip"]))
part("ControlBox", ctrl)

# ---------- 保存と書き出し ----------
names = sorted(o.name for o in scene.objects)
print("OBJECTS", names)
bpy.ops.wm.save_as_mainfile(filepath=BLEND_OUT)
bpy.ops.export_scene.gltf(
    filepath=GLB_OUT,
    export_format="GLB",
    export_apply=True,
    export_animations=False,
    export_yup=True,
)
print("EXPORTED", GLB_OUT, os.path.getsize(GLB_OUT), "bytes")
