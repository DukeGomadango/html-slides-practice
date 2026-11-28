"""build_island.py で作った浮島に、細部と動きを足す(2段目のスクリプト)。

足すもの:
  - 小屋のドアと窓(窓は少し光らせる)
  - 池と飛び石
  - 丸い木
  - 島のまわりを漂う雲と、島の下に浮かぶ岩(ゆっくり上下するアニメーション)

使い方:
  Blender で blender/island.blend を開いた状態で、このファイルを実行する。
  画面なしでまとめて作り直すときは:
    blender --background --factory-startup --python blender/build_island.py
    blender --background blender/island.blend --python blender/decorate_island.py
  最後に island.blend を保存し、03-blender/island.glb に書き出す。
"""
import math
import os
import random

import bpy

random.seed(11)
scene = bpy.context.scene
island = bpy.data.objects["Island"]

ROOT = os.path.dirname(os.path.dirname(bpy.data.filepath))
GLB_OUT = os.path.join(ROOT, "03-blender", "island.glb")


def hex_rgb(h):
    h = h.lstrip("#")
    srgb = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in srgb)


def mat(name, color, rough=0.8, emit=0.0):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    nodes = m.node_tree.nodes
    bsdf = next((n for n in nodes if n.type == "BSDF_PRINCIPLED"), None)
    if bsdf is None:   # 環境によってはノードが空のまま作られるので、自分で組む
        nodes.clear()
        bsdf = nodes.new("ShaderNodeBsdfPrincipled")
        out = nodes.new("ShaderNodeOutputMaterial")
        m.node_tree.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    bsdf.inputs["Base Color"].default_value = (*hex_rgb(color), 1.0)
    bsdf.inputs["Roughness"].default_value = rough
    if emit:
        bsdf.inputs["Emission Color"].default_value = (*hex_rgb(color), 1.0)
        bsdf.inputs["Emission Strength"].default_value = emit
    return m


M = {
    "door": mat("Door", "#6b4428"),
    "window": mat("Window", "#ffd27a", 0.4, emit=1.5),
    "water": mat("Water", "#4fa3d9", 0.08),
    "stone": mat("Stone", "#b9b2a6"),
    "leaf2": mat("LeafRound", "#9ccc5a"),
    "trunk": bpy.data.materials["Trunk"],
    "rock": bpy.data.materials["Rock"],
    "soil": bpy.data.materials["Soil"],
    "cloud": mat("Cloud", "#ffffff", 1.0),
}

# 何度実行しても重ならないよう、前回このスクリプトで足したものを消す
for o in list(bpy.data.objects):
    if o.get("decorated"):
        bpy.data.objects.remove(o, do_unlink=True)


def tag(o, name, material=None, parent=island):
    o.name = name
    o["decorated"] = True
    if material is not None:
        o.data.materials.clear()
        o.data.materials.append(material)
    o.parent = parent
    return o


def box(name, material, loc, size, parent=island):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    o = tag(bpy.context.object, name, material, parent)
    o.scale = size
    return o


def empty(name, loc, parent=island):
    e = bpy.data.objects.new(name, None)
    scene.collection.objects.link(e)
    e.location = loc
    return tag(e, name, None, parent)


# ---------- 小屋のドアと窓(手前 = -Y 側の壁) ----------
box("Door", M["door"], (0.9, -0.56, 0.38), (0.2, 0.03, 0.36))
box("WindowL", M["window"], (0.6, -0.56, 0.62), (0.15, 0.03, 0.15))
box("WindowR", M["window"], (1.2, -0.56, 0.62), (0.15, 0.03, 0.15))

# ---------- 池と飛び石 ----------
bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=0.5, depth=0.04, location=(0.3, -1.55, 0.2))
tag(bpy.context.object, "Pond", M["water"])
for i, (x, y) in enumerate([(0.95, -0.85), (1.1, -1.15), (1.3, -1.45)]):
    bpy.ops.mesh.primitive_cylinder_add(vertices=7, radius=0.13, depth=0.05, location=(x, y, 0.21))
    tag(bpy.context.object, f"Stepping{i}", M["stone"])

# ---------- 丸い木 ----------
for i, (x, y, s) in enumerate([(1.9, 1.4, 0.8), (-1.4, 2.0, 0.7), (0.1, 2.5, 0.6)]):
    bpy.ops.mesh.primitive_cylinder_add(vertices=6, radius=0.1 * s, depth=0.7 * s, location=(x, y, 0.2 + 0.35 * s))
    tag(bpy.context.object, f"RoundTrunk{i}", M["trunk"])
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=0.5 * s, location=(x, y, 0.2 + 0.95 * s))
    tag(bpy.context.object, f"RoundLeaf{i}", M["leaf2"])


# ---------- ゆっくり上下するアニメーション ----------
def bob(obj, amp):
    """1→61→121 フレームで上下し、121 で元に戻る(ループ再生で継ぎ目が出ない)。

    amp の符号を交互に変えると、上がるものと下がるものが混ざって自然に見える。
    """
    bpy.context.preferences.edit.keyframe_new_interpolation_type = "BEZIER"
    z0 = obj.location.z
    obj.keyframe_insert("location", index=2, frame=1)
    obj.location.z = z0 + amp
    obj.keyframe_insert("location", index=2, frame=61)
    obj.location.z = z0
    obj.keyframe_insert("location", index=2, frame=121)
    bpy.context.preferences.edit.keyframe_new_interpolation_type = "LINEAR"


# 雲:小さな球を3〜4個まとめて1つの雲にする
clouds = [(-3.6, 1.2, 3.0, 1.0), (3.5, -1.2, 3.7, 0.8), (1.2, 3.2, 4.4, 0.7)]
for ci, (x, y, z, s) in enumerate(clouds):
    c = empty(f"Cloud{ci}", (x, y, z))
    for pi, (dx, dz, r) in enumerate([(-0.5, 0, 0.45), (0.1, 0.15, 0.6), (0.65, 0, 0.42), (0.25, -0.15, 0.4)]):
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=r * s, location=(0, 0, 0))
        p = tag(bpy.context.object, f"Cloud{ci}Puff{pi}", M["cloud"], c)
        p.location = (dx * s, random.uniform(-0.15, 0.15), dz * s)
    bob(c, 0.25 if ci % 2 == 0 else -0.25)

# 島の下に浮かぶ岩
for ri, (x, y, z, s) in enumerate([(-2.7, -1.4, -1.4, 0.35), (2.9, 1.0, -0.9, 0.28), (1.4, -2.7, -2.1, 0.3), (-1.6, 2.4, -2.4, 0.22)]):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=s, location=(x, y, z))
    r = tag(bpy.context.object, f"FloatRock{ri}", M["rock"])
    r.rotation_euler = (random.random(), random.random(), random.random())
    bob(r, 0.18 if ri % 2 else -0.18)

result = {"objects": len(bpy.data.objects), "glb_target": GLB_OUT}
