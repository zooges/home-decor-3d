"""
栖室 (home-decor-3d) — 15 件高精度细分曲面雕刻家具 Blender 生成与 Draco 导出脚本

运行命令：
  /Applications/Blender.app/Contents/MacOS/Blender --background --python scripts/blender_generate_furniture.py

约定：
- 单位：米，底部接触地面中心位于 (0, 0, 0)
- 正面朝向 Blender -Y（glTF +Y Up 导出后对应 Three.js +Z）
- 可替换贴图材质严格命名：Fabric、Wood、Body；特殊装饰材质命名：Metal、Glass、Chrome
"""

import math
import os
import bpy
import bmesh
from mathutils import Vector, Matrix, Euler

PROJECT_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MODELS_DIR = os.path.join(PROJECT_ROOT, "public", "models")
BLENDER_DIR = os.path.join(PROJECT_ROOT, "blender")


def clear_scene():
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    for col in list(bpy.data.collections):
        bpy.data.collections.remove(col)
    for block in (bpy.data.meshes, bpy.data.materials, bpy.data.curves):
        for item in list(block):
            block.remove(item)


def setup_units():
    scene = bpy.context.scene
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.scale_length = 1.0
    scene.unit_settings.length_unit = "METERS"


def srgb_to_lin(c: float) -> float:
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def make_mat(name: str, rgba, roughness=0.7, metallic=0.0, alpha=1.0, emission=None, emission_strength=0.0):
    mat = bpy.data.materials.new(name=name)
    if mat.node_tree is None:
        mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        lin_rgba = (srgb_to_lin(rgba[0]), srgb_to_lin(rgba[1]), srgb_to_lin(rgba[2]), rgba[3])
        bsdf.inputs["Base Color"].default_value = lin_rgba
        bsdf.inputs["Roughness"].default_value = roughness
        bsdf.inputs["Metallic"].default_value = metallic
        if alpha < 1.0:
            bsdf.inputs["Alpha"].default_value = alpha
            if hasattr(mat, "blend_method"):
                mat.blend_method = "BLEND"
        if emission is not None and "Emission Color" in bsdf.inputs:
            bsdf.inputs["Emission Color"].default_value = emission
            bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


def apply_cubic_uv(bm, scale=0.8):
    uv_layer = bm.loops.layers.uv.verify()
    bm.normal_update()
    for face in bm.faces:
        n = face.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for loop in face.loops:
            co = loop.vert.co
            if az >= ax and az >= ay:
                u, v = co.x / scale, co.y / scale
            elif ax >= ay and ax >= az:
                u, v = co.y / scale, co.z / scale
            else:
                u, v = co.x / scale, co.z / scale
            loop[uv_layer].uv = (u + 0.5, v + 0.5)


def create_obj_from_bm(name, bm, mat, col, smooth=True, subsurf_levels=0):
    apply_cubic_uv(bm)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    if smooth:
        for p in mesh.polygons:
            p.use_smooth = True
    obj = bpy.data.objects.new(name, mesh)
    obj.data.materials.append(mat)
    col.objects.link(obj)
    if subsurf_levels > 0:
        mod = obj.modifiers.new(name="Subsurf", type="SUBSURF")
        mod.levels = subsurf_levels
        mod.render_levels = subsurf_levels
    return obj


def add_bevel_box(name, size, loc, rot=(0, 0, 0), bevel=0.015, segments=3, mat=None, col=None, subsurf=0, puff=0.0):
    """创建高精度倒角或饱满软包立方体（puff > 0 可产生沙发靠垫自然鼓包弧度）"""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=Vector(size), verts=bm.verts)
    if bevel > 0:
        bmesh.ops.bevel(
            bm,
            geom=list(bm.edges),
            offset=min(bevel, min(size) * 0.45),
            segments=segments,
            affect="EDGES",
            clamp_overlap=True,
        )
    if puff > 0:
        bmesh.ops.subdivide_edges(bm, edges=list(bm.edges), cuts=2, use_grid_fill=True)
        sx, sy, sz = size
        for v in bm.verts:
            nx = v.co.x / (sx / 2.0 + 1e-5)
            ny = v.co.y / (sy / 2.0 + 1e-5)
            nz = v.co.z / (sz / 2.0 + 1e-5)
            r2 = nx * nx + ny * ny + nz * nz
            bulge = max(0.0, 1.0 - r2 * 0.35) * puff
            v.co.z += (1.0 if v.co.z >= 0 else -0.45) * bulge
            v.co.y += (0.5 if v.co.y >= 0 else -0.5) * bulge * 0.5

    m = Matrix.Translation(loc) @ Euler(rot, "XYZ").to_matrix().to_4x4()
    bmesh.ops.transform(bm, matrix=m, verts=bm.verts)
    return create_obj_from_bm(name, bm, mat, col, smooth=True, subsurf_levels=subsurf)


def add_cylinder(name, r_bottom, r_top, depth, loc, rot=(0, 0, 0), segs=28, scale=(1, 1, 1), bevel=0.0, mat=None, col=None):
    bm = bmesh.new()
    bmesh.ops.create_cone(
        bm,
        cap_ends=True,
        cap_tris=False,
        segments=segs,
        radius1=r_bottom,
        radius2=r_top,
        depth=depth,
    )
    if bevel > 0:
        cap_edges = [e for e in bm.edges if abs(e.verts[0].co.z) > depth * 0.45 and abs(e.verts[1].co.z) > depth * 0.45]
        if cap_edges:
            bmesh.ops.bevel(bm, geom=cap_edges, offset=bevel, segments=3, affect="EDGES", clamp_overlap=True)
    m = (
        Matrix.Translation(loc)
        @ Euler(rot, "XYZ").to_matrix().to_4x4()
        @ Matrix.Diagonal((scale[0], scale[1], scale[2], 1.0))
    )
    bmesh.ops.transform(bm, matrix=m, verts=bm.verts)
    return create_obj_from_bm(name, bm, mat, col, smooth=True)


def add_tube_curve(name, points, radius, mat, col, bevel_res=8):
    curve_data = bpy.data.curves.new(name=f"{name}_Curve", type="CURVE")
    curve_data.dimensions = "3D"
    curve_data.bevel_depth = radius
    curve_data.bevel_resolution = bevel_res
    curve_data.use_fill_caps = True
    spline = curve_data.splines.new(type="NURBS")
    spline.points.add(len(points) - 1)
    for i, pt in enumerate(points):
        spline.points[i].co = (pt[0], pt[1], pt[2], 1.0)
    spline.use_endpoint_u = True
    spline.order_u = min(4, len(points))
    obj = bpy.data.objects.new(name, curve_data)
    obj.data.materials.append(mat)
    col.objects.link(obj)
    return obj


# ================== 15 件高精度雕刻家具构造器 ==================
# 提醒：在 Blender 坐标系中，正面朝向 -Y，背面朝向 +Y，向上为 +Z

def build_sofa_nordic_linen(col):
    m_wood = make_mat("Wood", (0.69, 0.53, 0.36, 1.0), roughness=0.52)
    m_fab = make_mat("Fabric", (0.83, 0.79, 0.72, 1.0), roughness=0.88)
    m_fab_accent = make_mat("Fabric_Pillow", (0.71, 0.46, 0.34, 1.0), roughness=0.85)
    m_fab_sage = make_mat("Fabric_Pillow2", (0.54, 0.61, 0.55, 1.0), roughness=0.85)

    # 倒角白橡实木底框与微斜锥形腿
    add_bevel_box("BaseRail", (2.22, 0.84, 0.08), (0, 0, 0.20), bevel=0.014, mat=m_wood, col=col)
    for lx, ly, rx, ry in (
        (-0.96, -0.31, -0.09, -0.08),
        (0.96, -0.31, -0.09, 0.08),
        (-0.96, 0.31, 0.09, -0.08),
        (0.96, 0.31, 0.09, 0.08),
    ):
        add_cylinder("Leg", 0.015, 0.025, 0.18, (lx, ly, 0.085), rot=(rx, ry, 0), mat=m_wood, col=col)

    # 三块饱满 Subsurf 软包坐垫
    for x in (-0.67, 0.0, 0.67):
        add_bevel_box("SeatCushion", (0.65, 0.79, 0.18), (x, -0.03, 0.32), bevel=0.045, segments=3, mat=m_fab, col=col, subsurf=1, puff=0.022)
        add_bevel_box("BackCushion", (0.63, 0.18, 0.40), (x, 0.24, 0.58), rot=(0.16, 0, 0), bevel=0.05, segments=3, mat=m_fab, col=col, subsurf=1, puff=0.024)

    # 靠背围框与纤细弧边扶手
    add_bevel_box("BackShell", (2.24, 0.14, 0.44), (0, 0.36, 0.49), bevel=0.035, mat=m_fab, col=col)
    for x in (-1.06, 1.06):
        add_bevel_box("Armrest", (0.15, 0.86, 0.40), (x, 0, 0.43), bevel=0.04, segments=3, mat=m_fab, col=col, subsurf=1)

    # 两只饱满斜靠抱枕
    add_bevel_box("Pillow1", (0.34, 0.12, 0.34), (-0.82, 0.09, 0.53), rot=(0.20, 0.08, -0.38), bevel=0.04, mat=m_fab_accent, col=col, subsurf=1, puff=0.035)
    add_bevel_box("Pillow2", (0.30, 0.11, 0.30), (0.83, 0.07, 0.52), rot=(0.18, -0.08, 0.34), bevel=0.04, mat=m_fab_sage, col=col, subsurf=1, puff=0.03)


def build_sofa_modular_boucle(col):
    m_body = make_mat("Body", (0.28, 0.26, 0.24, 1.0), roughness=0.78)
    m_fab = make_mat("Fabric", (0.91, 0.89, 0.85, 1.0), roughness=0.94)
    m_fab2 = make_mat("Fabric_Bolster", (0.78, 0.72, 0.64, 1.0), roughness=0.92)

    add_bevel_box("Plinth", (2.28, 0.86, 0.07), (0, 0, 0.035), bevel=0.015, mat=m_body, col=col)
    for x in (-0.56, 0.56):
        add_bevel_box("CloudSeat", (1.09, 0.96, 0.30), (x, -0.02, 0.22), bevel=0.10, segments=4, mat=m_fab, col=col, subsurf=2, puff=0.032)
        add_bevel_box("CloudBack", (1.07, 0.30, 0.38), (x, 0.33, 0.50), rot=(0.10, 0, 0), bevel=0.10, segments=4, mat=m_fab, col=col, subsurf=2, puff=0.028)
    for x in (-1.13, 1.13):
        add_bevel_box("CloudArm", (0.27, 0.95, 0.45), (x, 0.0, 0.31), bevel=0.10, segments=4, mat=m_fab, col=col, subsurf=2, puff=0.02)
    add_bevel_box("LumbarPillow", (0.54, 0.15, 0.23), (-0.54, 0.11, 0.46), rot=(0.22, 0, -0.10), bevel=0.055, mat=m_fab2, col=col, subsurf=1, puff=0.03)


def build_sofa_midcentury_leather(col):
    m_wood = make_mat("Wood", (0.35, 0.23, 0.16, 1.0), roughness=0.42)
    m_fab = make_mat("Fabric", (0.61, 0.34, 0.22, 1.0), roughness=0.44, metallic=0.04)
    m_metal = make_mat("Metal", (0.78, 0.64, 0.35, 1.0), roughness=0.25, metallic=0.88)

    add_bevel_box("WalnutDeck", (2.04, 0.82, 0.07), (0, 0, 0.21), bevel=0.012, mat=m_wood, col=col)
    for x in (-1.02, 1.02):
        add_bevel_box("SidePanel", (0.055, 0.82, 0.43), (x, 0, 0.42), bevel=0.012, mat=m_wood, col=col)
        add_cylinder("LegF", 0.014, 0.023, 0.22, (x, -0.33, 0.105), rot=(-0.08, 0, 0), mat=m_wood, col=col)
        add_cylinder("LegB", 0.014, 0.023, 0.22, (x, 0.33, 0.105), rot=(0.08, 0, 0), mat=m_wood, col=col)
        add_cylinder("CapF", 0.014, 0.017, 0.045, (x, -0.338, 0.022), mat=m_metal, col=col)
        add_cylinder("CapB", 0.014, 0.017, 0.045, (x, 0.338, 0.022), mat=m_metal, col=col)

    for x in (-0.48, 0.48):
        add_bevel_box("LeatherSeat", (0.94, 0.78, 0.19), (x, -0.03, 0.34), bevel=0.048, segments=3, mat=m_fab, col=col, subsurf=1, puff=0.022)
        add_bevel_box("LeatherBack", (0.93, 0.18, 0.41), (x, 0.26, 0.60), rot=(0.16, 0, 0), bevel=0.05, segments=3, mat=m_fab, col=col, subsurf=1, puff=0.025)
    for x in (-0.91, 0.91):
        add_cylinder("Bolster", 0.078, 0.078, 0.68, (x, -0.02, 0.50), rot=(math.pi / 2.0, 0, 0), bevel=0.02, mat=m_fab, col=col)


def build_table_oak_oval(col):
    m_wood = make_mat("Wood", (0.76, 0.61, 0.44, 1.0), roughness=0.46)
    m_metal = make_mat("Metal", (0.17, 0.16, 0.16, 1.0), roughness=0.38, metallic=0.72)

    add_cylinder("TopOval", 0.49, 0.51, 0.042, (0, 0, 0.38), segs=56, scale=(1.28, 0.70, 1.0), bevel=0.01, mat=m_wood, col=col)
    add_cylinder("SubApron", 0.44, 0.44, 0.034, (0, 0, 0.342), segs=40, scale=(1.04, 0.52, 1.0), mat=m_wood, col=col)
    for lx, ly, rx, ry in (
        (-0.36, -0.18, -0.10, -0.12),
        (0.36, -0.18, -0.10, 0.12),
        (-0.36, 0.18, 0.10, -0.12),
        (0.36, 0.18, 0.10, 0.12),
    ):
        add_cylinder("Leg", 0.012, 0.016, 0.37, (lx, ly, 0.18), rot=(rx, ry, 0), mat=m_metal, col=col)
    add_cylinder("Stretcher", 0.010, 0.010, 0.72, (0, 0, 0.12), rot=(0, math.pi / 2.0, 0), mat=m_metal, col=col)


def build_table_walnut_slab(col):
    m_wood = make_mat("Wood", (0.42, 0.29, 0.20, 1.0), roughness=0.42)
    m_body = make_mat("Body", (0.30, 0.21, 0.15, 1.0), roughness=0.52)

    add_bevel_box("WalnutTop", (1.14, 0.74, 0.06), (0, 0, 0.34), bevel=0.015, segments=3, mat=m_wood, col=col)
    add_bevel_box("LowerShelf", (0.92, 0.62, 0.032), (0, 0, 0.12), bevel=0.008, mat=m_body, col=col)
    for x in (-0.45, 0.45):
        add_bevel_box("SlabLeg", (0.055, 0.64, 0.33), (x, 0, 0.165), bevel=0.01, mat=m_wood, col=col)


def build_table_glass_chrome(col):
    """严格仅含 Glass 与 Chrome 材质，保持 1.2m 图片板兜底验收能力"""
    m_glass = make_mat("Glass", (0.85, 0.90, 0.91, 1.0), roughness=0.06, metallic=0.10, alpha=0.42)
    m_chrome = make_mat("Chrome", (0.88, 0.90, 0.92, 1.0), roughness=0.10, metallic=0.95)

    add_bevel_box("GlassTop", (1.18, 0.66, 0.020), (0, 0, 0.39), bevel=0.006, segments=2, mat=m_glass, col=col)
    add_bevel_box("GlassShelf", (0.96, 0.50, 0.015), (0, 0, 0.14), bevel=0.004, segments=2, mat=m_glass, col=col)

    # 包豪斯连续弯管镀铬框架
    for x in (-0.50, 0.50):
        add_tube_curve(
            f"ChromeFrame_{x}",
            [
                (x, -0.30, 0.37),
                (x, -0.30, 0.016),
                (x, 0.30, 0.016),
                (x, 0.30, 0.37),
                (x, -0.30, 0.37),
            ],
            radius=0.014,
            mat=m_chrome,
            col=col,
        )
    for y in (-0.23, 0.23):
        add_cylinder("TieBar", 0.010, 0.010, 1.0, (0, y, 0.132), rot=(0, math.pi / 2.0, 0), mat=m_chrome, col=col)


def build_table_dining_oak(col):
    m_wood = make_mat("Wood", (0.75, 0.60, 0.43, 1.0), roughness=0.48)
    m_fab = make_mat("Fabric", (0.85, 0.82, 0.76, 1.0), roughness=0.86)

    add_bevel_box("DiningTop", (1.42, 0.85, 0.044), (0, 0, 0.74), bevel=0.014, segments=3, mat=m_wood, col=col)
    for lx, ly in ((-0.59, -0.33), (0.59, -0.33), (-0.59, 0.33), (0.59, 0.33)):
        add_cylinder("TableLeg", 0.017, 0.025, 0.72, (lx, ly, 0.36), mat=m_wood, col=col)

    # 四把北欧弯背软包餐椅
    for cx, cy, rz in ((-0.36, 0.52, 0), (0.36, 0.52, 0), (-0.36, -0.52, math.pi), (0.36, -0.52, math.pi)):
        m_chair = Matrix.Translation((cx, cy, 0)) @ Matrix.Rotation(rz, 4, "Z")
        # 软包坐垫
        p_seat = m_chair @ Vector((0, 0, 0.45))
        add_bevel_box("ChairSeat", (0.43, 0.41, 0.055), p_seat, rot=(0, 0, rz), bevel=0.02, mat=m_fab, col=col, subsurf=1)
        # 弧形实木靠背
        pts = [
            m_chair @ Vector((-0.20, 0.04, 0.74)),
            m_chair @ Vector((-0.16, 0.19, 0.77)),
            m_chair @ Vector((0.0, 0.22, 0.78)),
            m_chair @ Vector((0.16, 0.19, 0.77)),
            m_chair @ Vector((0.20, 0.04, 0.74)),
        ]
        add_tube_curve("ChairBack", pts, radius=0.018, mat=m_wood, col=col)
        for lx, ly, lh in ((-0.17, -0.16, 0.43), (0.17, -0.16, 0.43), (-0.17, 0.17, 0.74), (0.17, 0.17, 0.74)):
            p_leg = m_chair @ Vector((lx, ly, lh / 2.0))
            add_cylinder("ChairLeg", 0.011, 0.015, lh, p_leg, mat=m_wood, col=col)


def build_chair_lounge_cognac(col):
    m_wood = make_mat("Wood", (0.49, 0.33, 0.22, 1.0), roughness=0.45)
    m_fab = make_mat("Fabric", (0.67, 0.39, 0.27, 1.0), roughness=0.68)

    for x in (-0.34, 0.34):
        add_cylinder("LegF", 0.016, 0.021, 0.56, (x, -0.24, 0.27), rot=(0.14, 0, 0), mat=m_wood, col=col)
        add_cylinder("LegB", 0.016, 0.021, 0.55, (x, 0.24, 0.26), rot=(-0.20, 0, 0), mat=m_wood, col=col)
        add_bevel_box("Arm", (0.056, 0.64, 0.036), (x, 0.01, 0.55), bevel=0.013, segments=3, mat=m_wood, col=col)
    add_cylinder("CrossF", 0.016, 0.016, 0.68, (0, -0.18, 0.27), rot=(0, math.pi / 2.0, 0), mat=m_wood, col=col)
    add_cylinder("CrossB", 0.016, 0.016, 0.68, (0, 0.18, 0.22), rot=(0, math.pi / 2.0, 0), mat=m_wood, col=col)

    add_bevel_box("LoungeSeat", (0.62, 0.60, 0.13), (0, -0.03, 0.35), rot=(0.12, 0, 0), bevel=0.04, mat=m_fab, col=col, subsurf=1, puff=0.02)
    add_bevel_box("LoungeBack", (0.60, 0.13, 0.43), (0, 0.22, 0.60), rot=(0.28, 0, 0), bevel=0.04, mat=m_fab, col=col, subsurf=1, puff=0.022)


def build_chair_sculpted_barrel(col):
    m_body = make_mat("Body", (0.25, 0.27, 0.25, 1.0), roughness=0.75)
    m_fab = make_mat("Fabric", (0.43, 0.50, 0.45, 1.0), roughness=0.90)

    add_cylinder("BasePlinth", 0.33, 0.32, 0.09, (0, 0, 0.045), segs=40, bevel=0.01, mat=m_body, col=col)
    add_cylinder("PlushSeat", 0.34, 0.35, 0.31, (0, -0.02, 0.24), segs=44, bevel=0.04, mat=m_fab, col=col)

    # 220° 连续弧形厚实包覆靠背
    bm = bmesh.new()
    segs = 32
    r_in, r_out = 0.31, 0.39
    z_bot, z_top = 0.24, 0.74
    a_start = math.radians(-20)
    a_end = math.radians(200)
    ring_bot_in, ring_bot_out, ring_top_in, ring_top_out = [], [], [], []
    for i in range(segs + 1):
        a = a_start + (a_end - a_start) * (i / segs)
        ca, sa = math.cos(a), math.sin(a)
        ring_bot_in.append(bm.verts.new((ca * r_in, sa * r_in, z_bot)))
        ring_bot_out.append(bm.verts.new((ca * r_out, sa * r_out, z_bot)))
        ring_top_in.append(bm.verts.new((ca * r_in, sa * r_in, z_top)))
        ring_top_out.append(bm.verts.new((ca * r_out, sa * r_out, z_top)))
    for i in range(segs):
        bm.faces.new((ring_bot_out[i], ring_bot_out[i + 1], ring_top_out[i + 1], ring_top_out[i]))
        bm.faces.new((ring_bot_in[i + 1], ring_bot_in[i], ring_top_in[i], ring_top_in[i + 1]))
        bm.faces.new((ring_top_out[i], ring_top_out[i + 1], ring_top_in[i + 1], ring_top_in[i]))
        bm.faces.new((ring_bot_in[i], ring_bot_in[i + 1], ring_bot_out[i + 1], ring_bot_out[i]))
    bm.faces.new((ring_bot_in[0], ring_bot_out[0], ring_top_out[0], ring_top_in[0]))
    bm.faces.new((ring_bot_out[-1], ring_bot_in[-1], ring_top_in[-1], ring_top_out[-1]))
    bmesh.ops.bevel(bm, geom=list(bm.edges), offset=0.025, segments=3, affect="EDGES", clamp_overlap=True)
    create_obj_from_bm("BarrelBack", bm, m_fab, col, smooth=True, subsurf_levels=1)


def build_lamp_arch_brass(col):
    m_body = make_mat("Body", (0.85, 0.82, 0.76, 1.0), roughness=0.72)
    m_metal = make_mat("Metal", (0.80, 0.66, 0.36, 1.0), roughness=0.24, metallic=0.88)
    m_fab = make_mat("Fabric", (0.96, 0.93, 0.88, 1.0), roughness=0.85, emission=(1.0, 0.88, 0.68, 1.0), emission_strength=0.22)
    m_bulb = make_mat("Metal_Bulb", (1.0, 0.95, 0.84, 1.0), roughness=0.2, emission=(1.0, 0.94, 0.82, 1.0), emission_strength=1.5)

    add_cylinder("StoneBase", 0.20, 0.19, 0.10, (0, 0, 0.05), segs=40, bevel=0.012, mat=m_body, col=col)
    add_tube_curve(
        "BrassArc",
        [
            (0, 0.0, 0.09),
            (0, 0.02, 1.15),
            (0, -0.08, 1.88),
            (0, -0.40, 1.92),
            (0, -0.58, 1.67),
        ],
        radius=0.012,
        mat=m_metal,
        col=col,
    )
    # 薄壁圆锥织物灯罩
    bm = bmesh.new()
    segs = 36
    r_top, r_bot, h_top, h_bot, t = 0.14, 0.20, 1.66, 1.42, 0.006
    cy = -0.58
    t_out, b_out, t_in, b_in = [], [], [], []
    for i in range(segs):
        a = (i / segs) * math.pi * 2.0
        ca, sa = math.cos(a), math.sin(a)
        t_out.append(bm.verts.new((ca * r_top, cy + sa * r_top, h_top)))
        b_out.append(bm.verts.new((ca * r_bot, cy + sa * r_bot, h_bot)))
        t_in.append(bm.verts.new((ca * (r_top - t), cy + sa * (r_top - t), h_top)))
        b_in.append(bm.verts.new((ca * (r_bot - t), cy + sa * (r_bot - t), h_bot)))
    for i in range(segs):
        j = (i + 1) % segs
        bm.faces.new((b_out[i], b_out[j], t_out[j], t_out[i]))
        bm.faces.new((t_in[i], t_in[j], b_in[j], b_in[i]))
        bm.faces.new((t_out[i], t_out[j], t_in[j], t_in[i]))
        bm.faces.new((b_in[i], b_in[j], b_out[j], b_out[i]))
    create_obj_from_bm("DrumShade", bm, m_fab, col, smooth=True)
    # 灯泡
    bm_b = bmesh.new()
    bmesh.ops.create_icosphere(bm_b, subdivisions=2, radius=0.042, matrix=Matrix.Translation((0, cy, 1.56)))
    create_obj_from_bm("Bulb", bm_b, m_bulb, col, smooth=True)


def build_lamp_cylinder_paper(col):
    m_wood = make_mat("Wood", (0.41, 0.28, 0.20, 1.0), roughness=0.48)
    m_fab = make_mat("Fabric", (0.95, 0.92, 0.86, 1.0), roughness=0.92, emission=(1.0, 0.89, 0.72, 1.0), emission_strength=0.28)

    add_bevel_box("Base", (0.34, 0.34, 0.045), (0, 0, 0.022), bevel=0.008, mat=m_wood, col=col)
    add_bevel_box("Cap", (0.30, 0.30, 0.028), (0, 0, 1.54), bevel=0.006, mat=m_wood, col=col)
    for lx, ly in ((-0.135, -0.135), (0.135, -0.135), (-0.135, 0.135), (0.135, 0.135)):
        add_cylinder("Dowel", 0.011, 0.011, 1.52, (lx, ly, 0.78), mat=m_wood, col=col)
    add_cylinder("PaperTube", 0.125, 0.125, 1.44, (0, 0, 0.78), segs=36, bevel=0.012, mat=m_fab, col=col)


def build_cabinet_oak_media(col):
    m_wood = make_mat("Wood", (0.75, 0.59, 0.42, 1.0), roughness=0.48)
    m_body = make_mat("Body", (0.28, 0.26, 0.24, 1.0), roughness=0.60)
    m_metal = make_mat("Metal", (0.14, 0.14, 0.15, 1.0), roughness=0.32, metallic=0.68)
    m_screen = make_mat("Metal_Screen", (0.09, 0.09, 0.11, 1.0), roughness=0.14, metallic=0.35)

    add_bevel_box("CabinetCarcass", (2.08, 0.42, 0.34), (0, 0, 0.32), bevel=0.014, mat=m_wood, col=col)
    # 两侧真实 3D 橡木竖向格栅条 + 中部深色哑光抽屉
    add_bevel_box("CenterDrawer", (0.68, 0.024, 0.26), (0, -0.21, 0.32), bevel=0.006, mat=m_body, col=col)
    for side in (-1, 1):
        for i in range(11):
            sx = side * (0.40 + i * 0.058)
            add_bevel_box("Slat", (0.032, 0.022, 0.27), (sx, -0.212, 0.32), bevel=0.004, mat=m_wood, col=col)
    for lx, ly in ((-0.88, -0.15), (0.88, -0.15), (-0.88, 0.15), (0.88, 0.15)):
        add_cylinder("Leg", 0.012, 0.015, 0.16, (lx, ly, 0.08), mat=m_metal, col=col)
    # 超薄 OLED 电视与支架
    add_bevel_box("TvBezel", (1.44, 0.032, 0.82), (0, 0.04, 1.03), bevel=0.008, mat=m_screen, col=col)
    add_bevel_box("TvStand", (0.28, 0.08, 0.16), (0, 0.04, 0.56), bevel=0.006, mat=m_metal, col=col)


def build_cabinet_walnut_credenza(col):
    m_wood = make_mat("Wood", (0.40, 0.27, 0.19, 1.0), roughness=0.44)
    m_body = make_mat("Body", (0.33, 0.22, 0.15, 1.0), roughness=0.50)
    m_brass = make_mat("Metal", (0.79, 0.65, 0.36, 1.0), roughness=0.24, metallic=0.88)
    m_screen = make_mat("Metal_Screen", (0.09, 0.09, 0.11, 1.0), roughness=0.14, metallic=0.35)

    add_bevel_box("WalnutBody", (2.04, 0.44, 0.38), (0, 0, 0.35), bevel=0.016, mat=m_wood, col=col)
    for x in (-0.64, 0.0, 0.64):
        add_bevel_box("Door", (0.60, 0.02, 0.30), (x, -0.222, 0.35), bevel=0.006, mat=m_body, col=col)
        add_cylinder("Pull", 0.008, 0.008, 0.13, (x, -0.24, 0.40), rot=(0, math.pi / 2.0, 0), mat=m_brass, col=col)
    for lx, ly in ((-0.86, -0.16), (0.86, -0.16), (-0.86, 0.16), (0.86, 0.16)):
        add_cylinder("Leg", 0.012, 0.019, 0.17, (lx, ly, 0.085), mat=m_wood, col=col)
    add_bevel_box("TvBezel", (1.44, 0.032, 0.82), (0, 0.05, 1.06), bevel=0.008, mat=m_screen, col=col)


def build_bed_nordic_oak(col, compact=False):
    w = 1.52 if compact else 1.84
    l = 1.98 if compact else 2.06
    m_wood = make_mat("Wood", (0.72, 0.56, 0.39, 1.0), roughness=0.50)
    m_fab_sheet = make_mat("Fabric", (0.94, 0.92, 0.88, 1.0), roughness=0.90)
    m_fab_duvet = make_mat("Fabric_Duvet", (0.84, 0.80, 0.74, 1.0), roughness=0.88)
    m_fab_head = make_mat("Fabric_Head", (0.85, 0.82, 0.76, 1.0), roughness=0.86)

    # 倒角实木床架 + 四根锥形床腿 + 实木床头板
    add_bevel_box("BedFrame", (w, l, 0.18), (0, 0, 0.22), bevel=0.02, mat=m_wood, col=col)
    for lx, ly in ((-w / 2 + 0.08, -l / 2 + 0.08), (w / 2 - 0.08, -l / 2 + 0.08), (-w / 2 + 0.08, l / 2 - 0.08), (w / 2 - 0.08, l / 2 - 0.08)):
        add_cylinder("Leg", 0.018, 0.027, 0.15, (lx, ly, 0.075), mat=m_wood, col=col)
    add_bevel_box("HeadboardWood", (w + 0.06, 0.065, 0.74), (0, l / 2 - 0.03, 0.63), bevel=0.015, mat=m_wood, col=col)
    add_bevel_box("HeadboardPad", (w - 0.12, 0.095, 0.44), (0, l / 2 - 0.10, 0.68), bevel=0.035, mat=m_fab_head, col=col, subsurf=1, puff=0.02)

    # 软包床垫 + 饱满褶皱感 Subsurf 被褥 + 两只饱满枕头
    add_bevel_box("Mattress", (w - 0.08, l - 0.14, 0.20), (0, -0.02, 0.40), bevel=0.045, mat=m_fab_sheet, col=col, subsurf=1)
    add_bevel_box("Duvet", (w - 0.02, l * 0.64, 0.13), (0, -l * 0.14, 0.48), bevel=0.055, mat=m_fab_duvet, col=col, subsurf=2, puff=0.03)
    for px in (-w * 0.22, w * 0.22):
        add_bevel_box("Pillow", (w * 0.36, 0.36, 0.11), (px, l / 2 - 0.36, 0.54), rot=(-0.16, 0, 0), bevel=0.04, mat=m_fab_sheet, col=col, subsurf=2, puff=0.032)


def build_bed_cloud_fabric(col, compact=False):
    w = 1.52 if compact else 1.84
    l = 1.98 if compact else 2.08
    m_body = make_mat("Body", (0.28, 0.26, 0.24, 1.0), roughness=0.78)
    m_fab = make_mat("Fabric", (0.90, 0.87, 0.83, 1.0), roughness=0.92)
    m_fab_blue = make_mat("Fabric_Duvet", (0.55, 0.61, 0.64, 1.0), roughness=0.88)
    m_fab_sheet = make_mat("Fabric_Sheet", (0.95, 0.94, 0.91, 1.0), roughness=0.90)

    add_bevel_box("FloatBase", (w - 0.28, l - 0.28, 0.11), (0, 0, 0.055), bevel=0.015, mat=m_body, col=col)
    add_bevel_box("UpholsteredFrame", (w, l, 0.25), (0, 0, 0.24), bevel=0.075, segments=4, mat=m_fab, col=col, subsurf=1)
    for px in (-w * 0.24, w * 0.24):
        add_bevel_box("CloudHeadboard", (w * 0.48, 0.19, 0.68), (px, l / 2 - 0.08, 0.62), bevel=0.07, segments=4, mat=m_fab, col=col, subsurf=2, puff=0.025)
    add_bevel_box("Mattress", (w - 0.12, l - 0.24, 0.19), (0, -0.06, 0.42), bevel=0.045, mat=m_fab_sheet, col=col, subsurf=1)
    add_bevel_box("DuvetBlue", (w - 0.06, l * 0.58, 0.13), (0, -l * 0.17, 0.49), bevel=0.055, mat=m_fab_blue, col=col, subsurf=2, puff=0.03)
    for px in (-w * 0.21, w * 0.21):
        add_bevel_box("Pillow", (w * 0.35, 0.34, 0.11), (px, l / 2 - 0.39, 0.55), rot=(-0.18, 0, 0), bevel=0.04, mat=m_fab_sheet, col=col, subsurf=2, puff=0.03)


FURNITURE_BUILDERS = [
    ("sofa-nordic-linen", build_sofa_nordic_linen),
    ("sofa-modular-boucle", build_sofa_modular_boucle),
    ("sofa-midcentury-leather", build_sofa_midcentury_leather),
    ("table-oak-oval", build_table_oak_oval),
    ("table-walnut-slab", build_table_walnut_slab),
    ("table-glass-chrome", build_table_glass_chrome),
    ("table-dining-oak", build_table_dining_oak),
    ("chair-lounge-cognac", build_chair_lounge_cognac),
    ("chair-sculpted-barrel", build_chair_sculpted_barrel),
    ("lamp-arch-brass", build_lamp_arch_brass),
    ("lamp-cylinder-paper", build_lamp_cylinder_paper),
    ("cabinet-oak-media", build_cabinet_oak_media),
    ("cabinet-walnut-credenza", build_cabinet_walnut_credenza),
    ("bed-nordic-oak", lambda col: build_bed_nordic_oak(col, compact=False)),
    ("bed-cloud-fabric", lambda col: build_bed_cloud_fabric(col, compact=False)),
]


def export_glb(filepath: str):
    bpy.ops.export_scene.gltf(
        filepath=filepath,
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_normals=True,
        export_materials="EXPORT",
        export_draco_mesh_compression_enable=True,
        export_draco_mesh_compression_level=6,
    )


def main():
    os.makedirs(MODELS_DIR, exist_ok=True)
    os.makedirs(BLENDER_DIR, exist_ok=True)
    total_kb = 0

    for item_id, builder in FURNITURE_BUILDERS:
        clear_scene()
        setup_units()
        col = bpy.data.collections.new(item_id)
        bpy.context.scene.collection.children.link(col)
        builder(col)
        out_path = os.path.join(MODELS_DIR, f"{item_id}.glb")
        export_glb(out_path)
        kb = os.path.getsize(out_path) // 1024
        total_kb += kb
        print(f"  [OK] {item_id}.glb ({kb} KB)")

    # 额外拼装一份包含全部 15 件家具的展厅工程 blender/furniture-library.blend 方便二次编辑
    clear_scene()
    setup_units()
    for idx, (item_id, builder) in enumerate(FURNITURE_BUILDERS):
        col = bpy.data.collections.new(item_id)
        bpy.context.scene.collection.children.link(col)
        builder(col)
        gx = (idx % 5) * 3.2 - 6.4
        gy = -(idx // 5) * 3.2 + 3.2
        for obj in col.objects:
            obj.location.x += gx
            obj.location.y += gy

    lib_blend = os.path.join(BLENDER_DIR, "furniture-library.blend")
    bpy.ops.wm.save_as_mainfile(filepath=lib_blend)
    print(f"[home-decor-3d] 已完成 15 件高精度雕刻家具 Draco 导出（总计 {total_kb} KB）并保存 {lib_blend}")


if __name__ == "__main__":
    main()
