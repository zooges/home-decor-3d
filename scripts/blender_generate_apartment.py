"""
栖室 (home-decor-3d) — 高精度 1:1 真实户型精装 Blender 建模与 Draco 导出脚本
依据户型图 IMG_8898.jpg（10.13m × 11.67m，毛坯层高 2.90m，单位：米）

包含全屋精装要素：
- 可替换表面（严格命名）：Wall、Floor、BedroomFloor、WetFloor、Ceiling
- 建筑细部：75mm 倒角踢脚线、双眼皮吊顶边槽 + 3000K 隐藏灯带 + 无主灯防眩射灯、实木门套与执手门扇
- 全屋定制固装：主卧/次卧1/次卧2 一门到顶通顶衣柜、L型带吊柜橱柜与鹅颈龙头、双卫台盆圆镜淋浴花洒、阳台洗烘机柜
- 精装软装氛围：客厅与主卧大幅羊毛编织地毯、南向全高褶皱落地窗帘（朝室内单面渲染，外侧鸟瞰不遮挡）、餐厅线性黄铜吊灯、大型陶盆绿植与极简装饰画

运行命令：
  /Applications/Blender.app/Contents/MacOS/Blender --background --python scripts/blender_generate_apartment.py
"""

import glob
import math
import os
import time
import bpy
import bmesh
from mathutils import Vector, Matrix, Euler

WIDTH = 10.13
DEPTH = 11.67
FULL_HEIGHT = 2.90
CUTAWAY_HEIGHT = 1.38
TILE_UNIT = 2.80

PROJECT_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MODELS_DIR = os.path.join(PROJECT_ROOT, "public", "models")
TEXTURES_DIR = os.path.join(PROJECT_ROOT, "public", "textures")
BLENDER_DIR = os.path.join(PROJECT_ROOT, "blender")
PH_DIR = os.path.join(BLENDER_DIR, "polyhaven_models")


def import_polyhaven_prop(asset_id: str, col, uniform_scale: float, bp_x: float, bp_z: float, z_base: float = 0.0, rot_z: float = 0.0):
    """导入本地 Poly Haven CC0 实拍绿植/器皿高模并定位至真实户型坐标"""
    gltfs = glob.glob(os.path.join(PH_DIR, asset_id, "*.gltf"))
    if not gltfs:
        return []
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=gltfs[0])
    new_objs = [o for o in bpy.data.objects if o not in before]
    mesh_objs = [o for o in new_objs if o.type == "MESH"]
    bpy.context.view_layer.update()
    pts = [o.matrix_world @ Vector(b) for o in mesh_objs for b in o.bound_box]
    cx = (min(p.x for p in pts) + max(p.x for p in pts)) * 0.5
    cy = (min(p.y for p in pts) + max(p.y for p in pts)) * 0.5
    min_z = min(p.z for p in pts)
    target_loc = bp_to_bl(bp_x, bp_z, z_base)
    m_norm = (
        Matrix.Translation(target_loc)
        @ Matrix.Rotation(rot_z, 4, "Z")
        @ Matrix.Diagonal((uniform_scale, uniform_scale, uniform_scale, 1.0))
        @ Matrix.Translation((-cx, -cy, -min_z))
    )
    out = []
    for obj in new_objs:
        if obj.type == "MESH":
            world_m = obj.matrix_world.copy()
            obj.parent = None
            obj.matrix_world = Matrix.Identity(4)
            obj.data = obj.data.copy()
            obj.data.transform(m_norm @ world_m)
            obj.data.update()
            for c in list(obj.users_collection):
                c.objects.unlink(obj)
            col.objects.link(obj)
            obj["is_polyhaven"] = True
            out.append(obj)
        else:
            bpy.data.objects.remove(obj, do_unlink=True)
    return out


def bp_to_bl(bp_x: float, bp_z: float, h: float = 0.0) -> Vector:
    return Vector((bp_x - WIDTH / 2.0, DEPTH / 2.0 - bp_z, h))


def srgb_to_lin(c: float) -> float:
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def setup_units():
    scene = bpy.context.scene
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.scale_length = 1.0
    scene.unit_settings.length_unit = "METERS"
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    if scene.world is None:
        scene.world = bpy.data.worlds.new("ApartmentWorld")


def ensure_collection(name: str):
    if name in bpy.data.collections:
        return bpy.data.collections[name]
    col = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(col)
    return col


def make_material(
    name: str,
    rgba,
    roughness: float = 0.75,
    metallic: float = 0.0,
    alpha: float = 1.0,
    emission=None,
    emission_strength: float = 0.0,
):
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
            lin_em = (srgb_to_lin(emission[0]), srgb_to_lin(emission[1]), srgb_to_lin(emission[2]), 1.0)
            bsdf.inputs["Emission Color"].default_value = lin_em
            bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


def add_quad_meter_uv(bm, p0, p1, p2, p3, u0, v0, u1, v1):
    uv_layer = bm.loops.layers.uv.verify()
    verts = [bm.verts.new(p) for p in (p0, p1, p2, p3)]
    face = bm.faces.new(verts)
    uvs = [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]
    for loop, uv in zip(face.loops, uvs):
        loop[uv_layer].uv = uv
    return face


def add_box_mesh(bm, x1, y1, z1, x2, y2, z2, bevel_width: float = 0.0):
    lx1, lx2 = min(x1, x2), max(x1, x2)
    ly1, ly2 = min(y1, y2), max(y1, y2)
    lz1, lz2 = min(z1, z2), max(z1, z2)
    if lx2 - lx1 < 1e-4 or ly2 - ly1 < 1e-4 or lz2 - lz1 < 1e-4:
        return

    res = bmesh.ops.create_cube(bm, size=1.0)
    verts = res["verts"]
    cx, cy, cz = (lx1 + lx2) / 2.0, (ly1 + ly2) / 2.0, (lz1 + lz2) / 2.0
    sx, sy, sz = lx2 - lx1, ly2 - ly1, lz2 - lz1
    mat = Matrix.Translation((cx, cy, cz)) @ Matrix.Diagonal((sx, sy, sz, 1.0))
    bmesh.ops.transform(bm, matrix=mat, verts=verts)

    if bevel_width > 0.0:
        edges = list({e for v in verts for e in v.link_edges})
        bmesh.ops.bevel(
            bm,
            geom=edges,
            offset=min(bevel_width, min(sx, sy, sz) * 0.42),
            segments=2,
            affect="EDGES",
            clamp_overlap=True,
        )


def apply_meter_box_uv(bm, tile_scale: float = TILE_UNIT):
    uv_layer = bm.loops.layers.uv.verify()
    bm.normal_update()
    for face in bm.faces:
        n = face.normal
        for loop in face.loops:
            co = loop.vert.co
            if abs(n.z) > 0.7:
                u, v = (co.x + WIDTH / 2.0) / tile_scale, (DEPTH / 2.0 - co.y) / tile_scale
            elif abs(n.x) > 0.7:
                u, v = (DEPTH / 2.0 - co.y) / tile_scale, co.z / tile_scale
            else:
                u, v = (co.x + WIDTH / 2.0) / tile_scale, co.z / tile_scale
            loop[uv_layer].uv = (u, v)


def finalize_bmesh_object(name, bm, material, collection, smooth: bool = False):
    bm.normal_update()
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    if smooth:
        for poly in mesh.polygons:
            poly.use_smooth = True
    obj = bpy.data.objects.new(name, mesh)
    if material:
        obj.data.materials.append(material)
    collection.objects.link(obj)
    return obj


def build_floor_object(name, zones, material, collection, z_level=0.0, flip=False):
    bm = bmesh.new()
    for x1, z1, x2, z2 in zones:
        p0 = bp_to_bl(x1, z2, z_level)
        p1 = bp_to_bl(x2, z2, z_level)
        p2 = bp_to_bl(x2, z1, z_level)
        p3 = bp_to_bl(x1, z1, z_level)
        u0, u1 = x1 / TILE_UNIT, x2 / TILE_UNIT
        v0, v1 = z2 / TILE_UNIT, z1 / TILE_UNIT
        if flip:
            face = add_quad_meter_uv(bm, p0, p3, p2, p1, u0, v0, u0, v1)
            uv_layer = bm.loops.layers.uv.verify()
            for loop in face.loops:
                co = loop.vert.co
                loop[uv_layer].uv = ((co.x + WIDTH / 2.0) / TILE_UNIT, (DEPTH / 2.0 - co.y) / TILE_UNIT)
        else:
            add_quad_meter_uv(bm, p0, p1, p2, p3, u0, v0, u1, v1)
    return finalize_bmesh_object(name, bm, material, collection)


def build_walls_and_details(wall_height: float, is_full: bool, mats, arch_col):
    bm_wall = bmesh.new()
    bm_top_cap = bmesh.new()
    bm_baseboard = bmesh.new()
    bm_win_frame = bmesh.new()
    bm_win_sill = bmesh.new()
    bm_win_glass = bmesh.new()
    bm_door_frame = bmesh.new()
    bm_door_leaf = bmesh.new()
    bm_brass = bmesh.new()
    bm_entry_door = bmesh.new()

    # 外墙统一按户型图净尺寸向室外侧偏移（内墙面严格对齐 0.00 / 10.13 / 0.00 / 2.37 / 11.67，绝不吃掉任何房间净面积！）
    # 内隔墙按标准 10cm 精装轻质隔墙建模（主卧承重墙与阳台短垛 12cm），所有拐角严丝合缝封闭
    walls_spec = [
        ("ext-west", 0.0, 0.0, 0.0, 11.67, 0.18, "ext", (1, 0), [("door", 1.98, 2.94, 0.0, 2.15, "entry")]),
        ("ext-kitchen-north", 0.0, 0.0, 2.96, 0.0, 0.18, "ext", (0, 1), [("window", 0.88, 2.08, 0.96, 2.28, "")]),
        ("ext-kitchen-east", 2.96, 0.0, 2.96, 2.37, 0.18, "ext", (-1, 0), []),
        (
            "ext-main-north",
            2.96,
            2.37,
            10.13,
            2.37,
            0.18,
            "ext",
            (0, 1),
            [
                ("window", 0.68, 2.16, 0.72, 2.44, ""),
                ("window", 3.22, 4.02, 1.12, 2.32, ""),
                ("window", 5.08, 6.60, 0.72, 2.44, ""),
            ],
        ),
        ("ext-east", 10.13, 2.37, 10.13, 11.67, 0.18, "ext", (-1, 0), [("window", 3.74, 4.50, 1.12, 2.32, "")]),
        (
            "ext-south",
            0.0,
            11.67,
            10.13,
            11.67,
            0.18,
            "ext",
            (0, -1),
            [
                ("window", 0.72, 6.62, 0.16, 2.74, "south_balcony_pano"),
                ("window", 6.84, 10.05, 0.44, 2.70, "south_master_bay"),
            ],
        ),
        # 内隔墙（严格对齐房间边界并补齐次卧 2 与主卧门洞）
        ("int-kitchen-south", 0.0, 1.89, 2.96, 1.89, 0.10, "int", (0, 0), [("arch", 0.56, 2.16, 0.0, 2.22, "")]),
        ("int-bed1-west", 2.96, 2.37, 2.96, 5.43, 0.10, "int", (0, 0), []),
        ("int-bed1-south", 2.91, 5.38, 5.88, 5.38, 0.10, "int", (0, 0), [("door", 1.80, 2.72, 0.0, 2.12, "ajar_north")]),
        ("int-bed1-east", 5.83, 2.37, 5.83, 5.43, 0.10, "int", (0, 0), []),
        ("int-gbath-south", 5.83, 4.32, 7.43, 4.32, 0.10, "int", (0, 0), [("door", 0.66, 1.42, 0.0, 2.10, "ajar_north")]),
        ("int-gbath-east", 7.38, 2.37, 7.38, 4.37, 0.10, "int", (0, 0), []),
        ("int-bed2-west-door", 7.38, 4.32, 7.38, 5.43, 0.10, "int", (0, 0), [("door", 0.08, 0.96, 0.0, 2.12, "ajar_east")]),
        ("int-bed2-south", 7.38, 5.38, 10.13, 5.38, 0.10, "int", (0, 0), []),
        ("int-mbath-west", 7.80, 5.38, 7.80, 7.66, 0.10, "int", (0, 0), [("door", 1.24, 2.06, 0.0, 2.10, "ajar_east")]),
        ("int-mbath-south", 7.75, 7.61, 10.13, 7.61, 0.10, "int", (0, 0), []),
        ("int-master-entry", 6.70, 6.45, 7.85, 6.45, 0.10, "int", (0, 0), [("door", 0.12, 1.02, 0.0, 2.12, "ajar_south")]),
        ("int-master-west", 6.70, 6.40, 6.70, 11.67, 0.12, "int", (0, 0), []),
        ("int-balcony-left", 0.0, 10.12, 0.72, 10.12, 0.12, "int", (0, 0), []),
        ("int-balcony-right", 6.26, 10.12, 6.70, 10.12, 0.12, "int", (0, 0), []),
    ]

    ext_inner_clamps = {
        "ext-west": (0.0, 11.67),
        "ext-kitchen-north": (0.0, 2.96),
        "ext-kitchen-east": (0.0, 2.37),
        "ext-main-north": (2.96, 10.13),
        "ext-east": (2.37, 11.67),
        "ext-south": (0.0, 10.13),
    }

    def add_wall_end_cap(bm, is_horiz, s_coord, c_min, c_max, h0, h1, outward_s_sign):
        """封闭室内隔墙端头与门洞立面（彻底杜绝墙端透缝）"""
        u0, u1 = c_min / TILE_UNIT, c_max / TILE_UNIT
        v0, v1 = h0 / TILE_UNIT, h1 / TILE_UNIT
        if is_horiz:
            # 墙沿 X 延伸，端头垂直于 X，跨越 bpZ=[c_min, c_max]
            p_a0 = bp_to_bl(s_coord, c_min, h0)
            p_b0 = bp_to_bl(s_coord, c_max, h0)
            p_b1 = bp_to_bl(s_coord, c_max, h1)
            p_a1 = bp_to_bl(s_coord, c_min, h1)
            if outward_s_sign > 0:
                add_quad_meter_uv(bm, p_b0, p_a0, p_a1, p_b1, u1, v0, u0, v1)
            else:
                add_quad_meter_uv(bm, p_a0, p_b0, p_b1, p_a1, u0, v0, u1, v1)
        else:
            # 墙沿 Z 延伸，端头垂直于 Z，跨越 bpX=[c_min, c_max]
            p_a0 = bp_to_bl(c_min, s_coord, h0)
            p_b0 = bp_to_bl(c_max, s_coord, h0)
            p_b1 = bp_to_bl(c_max, s_coord, h1)
            p_a1 = bp_to_bl(c_min, s_coord, h1)
            if outward_s_sign > 0:
                add_quad_meter_uv(bm, p_a0, p_b0, p_b1, p_a1, u0, v0, u1, v1)
            else:
                add_quad_meter_uv(bm, p_b0, p_a0, p_a1, p_b1, u1, v0, u0, v1)

    def add_wall_soffit(bm, is_horiz, s0, s1, c_min, c_max, h_level):
        """封闭门洞/垭口上方过梁底面，避免仰视看到墙体内部空腔"""
        u0, u1 = s0 / TILE_UNIT, s1 / TILE_UNIT
        v0, v1 = c_min / TILE_UNIT, c_max / TILE_UNIT
        if is_horiz:
            p0 = bp_to_bl(s0, c_min, h_level)
            p1 = bp_to_bl(s1, c_min, h_level)
            p2 = bp_to_bl(s1, c_max, h_level)
            p3 = bp_to_bl(s0, c_max, h_level)
            add_quad_meter_uv(bm, p0, p1, p2, p3, u0, v0, u1, v1)
        else:
            p0 = bp_to_bl(c_min, s0, h_level)
            p1 = bp_to_bl(c_max, s0, h_level)
            p2 = bp_to_bl(c_max, s1, h_level)
            p3 = bp_to_bl(c_min, s1, h_level)
            add_quad_meter_uv(bm, p0, p1, p2, p3, u0, v0, u1, v1)

    def add_vertical_face_on_wall(bm, is_horiz, fixed_coord, s0, s1, h0, h1, face_normal_sign):
        u0, u1 = s0 / TILE_UNIT, s1 / TILE_UNIT
        v0, v1 = h0 / TILE_UNIT, h1 / TILE_UNIT
        if is_horiz:
            p_a0 = bp_to_bl(s0, fixed_coord, h0)
            p_b0 = bp_to_bl(s1, fixed_coord, h0)
            p_b1 = bp_to_bl(s1, fixed_coord, h1)
            p_a1 = bp_to_bl(s0, fixed_coord, h1)
            if face_normal_sign > 0:
                add_quad_meter_uv(bm, p_a0, p_b0, p_b1, p_a1, u0, v0, u1, v1)
            else:
                add_quad_meter_uv(bm, p_b0, p_a0, p_a1, p_b1, u1, v0, u0, v1)
        else:
            p_a0 = bp_to_bl(fixed_coord, s0, h0)
            p_b0 = bp_to_bl(fixed_coord, s1, h0)
            p_b1 = bp_to_bl(fixed_coord, s1, h1)
            p_a1 = bp_to_bl(fixed_coord, s0, h1)
            if face_normal_sign > 0:
                add_quad_meter_uv(bm, p_b0, p_a0, p_a1, p_b1, u1, v0, u0, v1)
            else:
                add_quad_meter_uv(bm, p_a0, p_b0, p_b1, p_a1, u0, v0, u1, v1)

    for wall_id, x1, z1, x2, z2, thickness, kind, inward_n, openings in walls_spec:
        is_horiz = abs(z2 - z1) < 1e-4
        base_start = min(x1, x2) if is_horiz else min(z1, z2)
        length = abs(x2 - x1) if is_horiz else abs(z2 - z1)
        fixed_c = z1 if is_horiz else x1
        half_t = thickness / 2.0

        sorted_ops = sorted(openings, key=lambda o: o[1])
        pieces = []
        floor_runs = []
        cap_runs = []
        cursor = 0.0

        for op_type, op_s, op_e, op_b, op_t, tag in sorted_ops:
            if op_s - cursor > 0.01:
                pieces.append((base_start + cursor, base_start + op_s, 0.0, wall_height))
                floor_runs.append((base_start + cursor, base_start + op_s))
                cap_runs.append((base_start + cursor, base_start + op_s))
            sill_h = min(op_b, wall_height)
            if sill_h > 0.01:
                pieces.append((base_start + op_s, base_start + op_e, 0.0, sill_h))
                floor_runs.append((base_start + op_s, base_start + op_e))
            if wall_height - op_t > 0.01:
                pieces.append((base_start + op_s, base_start + op_e, op_t, wall_height))
                cap_runs.append((base_start + op_s, base_start + op_e))
            cursor = op_e

        if length - cursor > 0.01:
            pieces.append((base_start + cursor, base_start + length, 0.0, wall_height))
            floor_runs.append((base_start + cursor, base_start + length))
            cap_runs.append((base_start + cursor, base_start + length))

        if kind == "ext":
            # 外墙室内面严格落于户型净边界 fixed_c，墙厚向外延伸不侵占任何室内净面积
            sign = inward_n[1] if is_horiz else inward_n[0]
            face_c = fixed_c
            c_min, c_max = ext_inner_clamps.get(wall_id, (-1e9, 1e9))
            for s0, s1, h0, h1 in pieces:
                cs0, cs1 = max(s0, c_min), min(s1, c_max)
                if cs1 - cs0 > 0.005:
                    add_vertical_face_on_wall(bm_wall, is_horiz, face_c, cs0, cs1, h0, h1, sign)
            bb_h, bb_d = 0.075, 0.012
            for s0, s1 in floor_runs:
                cs0, cs1 = max(s0, c_min), min(s1, c_max)
                if cs1 - cs0 < 0.08:
                    continue
                if is_horiz:
                    p1 = bp_to_bl(cs0, face_c, 0.0)
                    p2 = bp_to_bl(cs1, face_c + sign * bb_d, bb_h)
                else:
                    p1 = bp_to_bl(face_c, cs0, 0.0)
                    p2 = bp_to_bl(face_c + sign * bb_d, cs1, bb_h)
                add_box_mesh(bm_baseboard, p1.x, p1.y, 0.0, p2.x, p2.y, bb_h, bevel_width=0.003)
        else:
            for s0, s1, h0, h1 in pieces:
                add_vertical_face_on_wall(bm_wall, is_horiz, fixed_c + half_t, s0, s1, h0, h1, +1)
                add_vertical_face_on_wall(bm_wall, is_horiz, fixed_c - half_t, s0, s1, h0, h1, -1)
                add_wall_end_cap(bm_wall, is_horiz, s0, fixed_c - half_t, fixed_c + half_t, h0, h1, -1)
                add_wall_end_cap(bm_wall, is_horiz, s1, fixed_c - half_t, fixed_c + half_t, h0, h1, +1)
                if h0 > 0.05:
                    add_wall_soffit(bm_wall, is_horiz, s0, s1, fixed_c - half_t, fixed_c + half_t, h0)
            for s0, s1 in cap_runs:
                if is_horiz:
                    p1 = bp_to_bl(s0, fixed_c + half_t, wall_height)
                    p2 = bp_to_bl(s1, fixed_c - half_t, wall_height + 0.008)
                else:
                    p1 = bp_to_bl(fixed_c - half_t, s1, wall_height)
                    p2 = bp_to_bl(fixed_c + half_t, s0, wall_height + 0.008)
                add_box_mesh(bm_top_cap, p1.x, p1.y, wall_height, p2.x, p2.y, wall_height + 0.008)
            bb_h, bb_d = 0.075, 0.012
            for s0, s1 in floor_runs:
                if s1 - s0 < 0.08:
                    continue
                for side_sign in (-1, +1):
                    fc = fixed_c + side_sign * half_t
                    if is_horiz:
                        p1 = bp_to_bl(s0, fc, 0.0)
                        p2 = bp_to_bl(s1, fc + side_sign * bb_d, bb_h)
                    else:
                        p1 = bp_to_bl(fc, s0, 0.0)
                        p2 = bp_to_bl(fc + side_sign * bb_d, s1, bb_h)
                    add_box_mesh(bm_baseboard, p1.x, p1.y, 0.0, p2.x, p2.y, bb_h, bevel_width=0.003)

        for op_type, op_s, op_e, op_b, op_t, tag in sorted_ops:
            abs_s, abs_e = base_start + op_s, base_start + op_e
            vis_top = min(op_t, wall_height)
            vis_bot = min(op_b, wall_height)
            if vis_top - vis_bot < 0.05:
                continue

            if op_type == "window":
                if tag in ("south_balcony_pano", "south_master_bay"):
                    # 系统断桥铝全景落地窗 / 主卧石材飘窗台（含多级型材外框、大玻璃分格竖梃、横梁、内开平开扇、金属执手与安全护栏杆）
                    is_bay = tag == "south_master_bay"
                    # 窗台/飘窗石材台面（位于 z=11.67 室内侧，微微挑出收边）
                    sill_in = fixed_c - (0.09 if is_bay else 0.04)
                    sill_out = fixed_c + 0.08
                    sill_bot = vis_bot - (0.042 if is_bay else 0.032)
                    sill_top = vis_bot + 0.012
                    p1 = bp_to_bl(abs_s - 0.02, sill_out, sill_bot)
                    p2 = bp_to_bl(abs_e + 0.02, sill_in, sill_top)
                    add_box_mesh(bm_win_sill, p1.x, p1.y, sill_bot, p2.x, p2.y, sill_top, bevel_width=0.005)

                    frame_z0 = fixed_c + 0.004
                    frame_z1 = fixed_c + 0.072
                    frame_mid = (frame_z0 + frame_z1) * 0.5
                    win_b = sill_top
                    win_t = vis_top

                    def add_south_bar(x0, x1, h0, h1, z0=frame_z0, z1=frame_z1, bm_t=bm_win_frame, bv=0.004):
                        q1 = bp_to_bl(x0, z1, h0)
                        q2 = bp_to_bl(x1, z0, h1)
                        add_box_mesh(bm_t, q1.x, q1.y, h0, q2.x, q2.y, h1, bevel_width=bv)

                    # 外周重型断桥铝主框架（上下左右 62mm 宽）
                    fw = 0.060
                    add_south_bar(abs_s, abs_e, win_b, min(win_b + fw, win_t))
                    if wall_height >= op_t - 0.02:
                        add_south_bar(abs_s, abs_e, max(win_b, win_t - fw), win_t)
                    add_south_bar(abs_s, abs_s + fw, win_b, win_t)
                    add_south_bar(abs_e - fw, abs_e, win_b, win_t)

                    # 精细室内压线台阶（形成真实双层断桥铝型材立体折面）
                    add_south_bar(abs_s + fw, abs_e - fw, win_b, min(win_b + 0.022, win_t), frame_z0 - 0.008, frame_z0 + 0.022, bv=0.002)
                    if wall_height >= op_t - 0.02:
                        add_south_bar(abs_s + fw, abs_e - fw, max(win_b, win_t - 0.022), win_t, frame_z0 - 0.008, frame_z0 + 0.022, bv=0.002)

                    if tag == "south_balcony_pano":
                        # 5.90m 宽南向全景四分格：中间 2.86m 超大无遮挡观景主玻璃 + 两侧对称内开平开窗与固定边扇
                        mullions = [1.46, 2.24, 5.10, 5.88]
                        casement_bays = [(1.46, 2.24, "left"), (5.10, 5.88, "right")]
                        guard_h = 1.12
                    else:
                        # 3.21m 宽主卧三分格宽景窗：中间 1.66m 全景固定玻璃 + 两侧 0.77m 内开平开窗
                        mullions = [7.62, 9.28]
                        casement_bays = [(abs_s + fw, 7.62, "right"), (9.28, abs_e - fw, "left")]
                        guard_h = 1.14

                    for mx in mullions:
                        add_south_bar(mx - 0.028, mx + 0.028, win_b + fw, win_t - (fw if wall_height >= op_t - 0.02 else 0.0))

                    # 两侧内开平开窗扇（腰梁横梃 + 内缩独立窗扇框 + 拉丝金属窗执手）
                    transom_h = 1.08 if not is_bay else 1.12
                    for bx0, bx1, handle_side in casement_bays:
                        if win_t > transom_h + 0.12:
                            add_south_bar(bx0 + 0.024, bx1 - 0.024, transom_h - 0.024, transom_h + 0.024)
                            sash_b = transom_h + 0.026
                            sash_t = win_t - (fw + 0.004 if wall_height >= op_t - 0.02 else 0.01)
                            if sash_t - sash_b > 0.18:
                                sw = 0.036
                                sz0, sz1 = frame_z0 - 0.012, frame_z0 + 0.036
                                add_south_bar(bx0 + 0.028, bx1 - 0.028, sash_b, sash_b + sw, sz0, sz1, bv=0.003)
                                add_south_bar(bx0 + 0.028, bx1 - 0.028, sash_t - sw, sash_t, sz0, sz1, bv=0.003)
                                add_south_bar(bx0 + 0.028, bx0 + 0.028 + sw, sash_b, sash_t, sz0, sz1, bv=0.003)
                                add_south_bar(bx1 - 0.028 - sw, bx1 - 0.028, sash_b, sash_t, sz0, sz1, bv=0.003)
                                # 精细窗执手（座底 + 竖向握把）
                                hx = bx0 + 0.048 if handle_side == "left" else bx1 - 0.048
                                hh = min(sash_t - 0.14, sash_b + 0.42)
                                add_south_bar(hx - 0.011, hx + 0.011, hh - 0.035, hh + 0.035, sz0 - 0.014, sz0, bm_t=bm_brass, bv=0.002)
                                add_south_bar(hx - 0.007, hx + 0.007, hh - 0.125, hh + 0.012, sz0 - 0.042, sz0 - 0.022, bm_t=bm_brass, bv=0.002)
                                add_south_bar(hx - 0.007, hx + 0.007, hh - 0.010, hh + 0.010, sz0 - 0.042, sz0 - 0.010, bm_t=bm_brass, bv=0.002)

                    # 建筑防坠安全护栏横杆（距室内玻璃 5.5cm + 悬臂支座）
                    if win_t > guard_h + 0.08:
                        gz0, gz1 = frame_z0 - 0.062, frame_z0 - 0.036
                        add_south_bar(abs_s + 0.04, abs_e - 0.04, guard_h - 0.014, guard_h + 0.014, gz0, gz1, bm_t=bm_win_frame, bv=0.003)
                        for bkx in [abs_s + 0.06] + mullions + [abs_e - 0.06]:
                            add_south_bar(bkx - 0.010, bkx + 0.010, guard_h - 0.012, guard_h + 0.012, gz1, frame_z0 + 0.008, bm_t=bm_win_frame, bv=0.002)

                    # 高透建筑双层中空玻璃（单面朝室内，确保鸟瞰视角从南外侧穿透清晰不糊）
                    add_vertical_face_on_wall(bm_win_glass, True, frame_mid, abs_s + fw, abs_e - fw, win_b + fw, win_t - (fw if wall_height >= op_t - 0.02 else 0.0), -1)
                else:
                    # 北向 / 东向断桥铝平开窗（含双级窗框、中梃、右侧内开窗扇与金属执手、石材窗台）
                    out_sign = -(inward_n[1] if is_horiz else inward_n[0])
                    fz0 = fixed_c + out_sign * 0.01
                    fz1 = fixed_c + out_sign * 0.085
                    fmid = (fz0 + fz1) * 0.5
                    sill_in = fixed_c - out_sign * 0.035
                    sill_out = fixed_c + out_sign * 0.10
                    if is_horiz:
                        p1 = bp_to_bl(abs_s - 0.03, max(sill_in, sill_out), vis_bot - 0.025)
                        p2 = bp_to_bl(abs_e + 0.03, min(sill_in, sill_out), vis_bot + 0.016)
                    else:
                        p1 = bp_to_bl(min(sill_in, sill_out), abs_e + 0.03, vis_bot - 0.025)
                        p2 = bp_to_bl(max(sill_in, sill_out), abs_s - 0.03, vis_bot + 0.016)
                    add_box_mesh(bm_win_sill, p1.x, p1.y, vis_bot - 0.025, p2.x, p2.y, vis_bot + 0.016, bevel_width=0.005)

                    def add_mullion(ms0, ms1, mh0, mh1, d0=fz0, d1=fz1, bm_t=bm_win_frame):
                        if is_horiz:
                            q1 = bp_to_bl(ms0, max(d0, d1), mh0)
                            q2 = bp_to_bl(ms1, min(d0, d1), mh1)
                        else:
                            q1 = bp_to_bl(min(d0, d1), ms1, mh0)
                            q2 = bp_to_bl(max(d0, d1), ms0, mh1)
                        add_box_mesh(bm_t, q1.x, q1.y, mh0, q2.x, q2.y, mh1, bevel_width=0.003)

                    wb = vis_bot + 0.016
                    add_mullion(abs_s, abs_e, wb, min(wb + 0.048, vis_top))
                    add_mullion(abs_s, abs_s + 0.048, wb, vis_top)
                    add_mullion(abs_e - 0.048, abs_e, wb, vis_top)
                    if wall_height >= op_t - 0.02:
                        add_mullion(abs_s, abs_e, vis_top - 0.048, vis_top)
                    if abs_e - abs_s > 0.95:
                        mid = (abs_s + abs_e) / 2.0
                        add_mullion(mid - 0.022, mid + 0.022, wb + 0.048, vis_top - 0.048)
                        # 右侧内开窗扇与执手
                        sd0 = fixed_c - out_sign * 0.006
                        sd1 = fixed_c + out_sign * 0.042
                        st_top = vis_top - (0.052 if wall_height >= op_t - 0.02 else 0.01)
                        if st_top - (wb + 0.052) > 0.25:
                            add_mullion(mid + 0.024, abs_e - 0.052, wb + 0.052, wb + 0.086, sd0, sd1)
                            add_mullion(mid + 0.024, abs_e - 0.052, st_top - 0.034, st_top, sd0, sd1)
                            add_mullion(mid + 0.024, mid + 0.058, wb + 0.052, st_top, sd0, sd1)
                            add_mullion(abs_e - 0.086, abs_e - 0.052, wb + 0.052, st_top, sd0, sd1)
                            hh = (wb + st_top) * 0.48
                            hd0 = fixed_c - out_sign * 0.036
                            hd1 = fixed_c - out_sign * 0.008
                            add_mullion(mid + 0.036, mid + 0.048, hh - 0.08, hh + 0.02, hd0, hd1, bm_t=bm_brass)
                    if is_horiz:
                        g1 = bp_to_bl(abs_s + 0.045, fmid + 0.006, wb + 0.04)
                        g2 = bp_to_bl(abs_e - 0.045, fmid - 0.006, vis_top - 0.04)
                    else:
                        g1 = bp_to_bl(fmid - 0.006, abs_e - 0.045, wb + 0.04)
                        g2 = bp_to_bl(fmid + 0.006, abs_s + 0.045, vis_top - 0.04)
                    add_box_mesh(bm_win_glass, g1.x, g1.y, wb + 0.04, g2.x, g2.y, vis_top - 0.04)
            else:
                jt = thickness + 0.026
                target_frame_bm = bm_entry_door if tag == "entry" else bm_door_frame

                def add_jamb(ms0, ms1, mh0, mh1):
                    if is_horiz:
                        q1 = bp_to_bl(ms0, fixed_c + jt / 2.0, mh0)
                        q2 = bp_to_bl(ms1, fixed_c - jt / 2.0, mh1)
                    else:
                        q1 = bp_to_bl(fixed_c - jt / 2.0, ms1, mh0)
                        q2 = bp_to_bl(fixed_c + jt / 2.0, ms0, mh1)
                    add_box_mesh(target_frame_bm, q1.x, q1.y, mh0, q2.x, q2.y, mh1, bevel_width=0.004)

                add_jamb(abs_s, abs_s + 0.04, 0.0, vis_top)
                add_jamb(abs_e - 0.04, abs_e, 0.0, vis_top)
                if wall_height >= op_t - 0.02:
                    add_jamb(abs_s, abs_e, vis_top - 0.04, vis_top)
                if tag == "entry":
                    add_vertical_face_on_wall(bm_entry_door, False, fixed_c + 0.008, abs_s + 0.04, abs_e - 0.04, 0.0, vis_top - 0.04, +1)
                if is_full and tag in ("ajar_north", "ajar_east", "ajar_south"):
                    door_w = (abs_e - abs_s) - 0.085
                    door_h = vis_top - 0.045
                    door_t = 0.042
                    angle = math.radians(26)
                    if tag == "ajar_north":
                        hinge = bp_to_bl(abs_s + 0.04, fixed_c, 0.0)
                        res = bmesh.ops.create_cube(bm_door_leaf, size=1.0)
                        verts = res["verts"]
                        m_local = Matrix.Translation((door_w / 2.0, door_t / 2.0, door_h / 2.0)) @ Matrix.Diagonal((door_w, door_t, door_h, 1.0))
                        bmesh.ops.transform(bm_door_leaf, matrix=Matrix.Translation(hinge) @ Matrix.Rotation(angle, 4, "Z") @ m_local, verts=verts)
                        h_pos = Matrix.Translation(hinge) @ Matrix.Rotation(angle, 4, "Z") @ Vector((door_w - 0.09, door_t + 0.03, 1.02))
                        add_box_mesh(bm_brass, h_pos.x - 0.06, h_pos.y - 0.015, h_pos.z - 0.012, h_pos.x + 0.02, h_pos.y + 0.015, h_pos.z + 0.012, bevel_width=0.003)
                    elif tag == "ajar_south":
                        hinge = bp_to_bl(abs_s + 0.04, fixed_c, 0.0)
                        res = bmesh.ops.create_cube(bm_door_leaf, size=1.0)
                        verts = res["verts"]
                        m_local = Matrix.Translation((door_w / 2.0, -door_t / 2.0, door_h / 2.0)) @ Matrix.Diagonal((door_w, door_t, door_h, 1.0))
                        bmesh.ops.transform(bm_door_leaf, matrix=Matrix.Translation(hinge) @ Matrix.Rotation(-angle, 4, "Z") @ m_local, verts=verts)
                        h_pos = Matrix.Translation(hinge) @ Matrix.Rotation(-angle, 4, "Z") @ Vector((door_w - 0.09, -(door_t + 0.03), 1.02))
                        add_box_mesh(bm_brass, h_pos.x - 0.06, h_pos.y - 0.015, h_pos.z - 0.012, h_pos.x + 0.02, h_pos.y + 0.015, h_pos.z + 0.012, bevel_width=0.003)
                    elif tag == "ajar_east":
                        hinge = bp_to_bl(fixed_c, abs_s + 0.04, 0.0)
                        res = bmesh.ops.create_cube(bm_door_leaf, size=1.0)
                        verts = res["verts"]
                        m_local = Matrix.Translation((door_t / 2.0, -door_w / 2.0, door_h / 2.0)) @ Matrix.Diagonal((door_t, door_w, door_h, 1.0))
                        bmesh.ops.transform(bm_door_leaf, matrix=Matrix.Translation(hinge) @ Matrix.Rotation(angle, 4, "Z") @ m_local, verts=verts)
                        h_pos = Matrix.Translation(hinge) @ Matrix.Rotation(angle, 4, "Z") @ Vector((door_t + 0.03, -(door_w - 0.09), 1.02))
                        add_box_mesh(bm_brass, h_pos.x - 0.015, h_pos.y - 0.02, h_pos.z - 0.012, h_pos.x + 0.015, h_pos.y + 0.06, h_pos.z + 0.012, bevel_width=0.003)

    # 厨房东外墙室外立面（面对次卧1北窗采光天井，避免透过次卧1北窗看到单面厨房内墙背面的橱柜）
    if is_full:
        kp1 = bp_to_bl(3.04, 2.37, 0.0)
        kp2 = bp_to_bl(3.12, 0.0, wall_height)
        add_box_mesh(bm_baseboard, kp1.x, kp1.y, 0.0, kp2.x, kp2.y, wall_height)

    for b in (bm_baseboard, bm_win_sill, bm_door_frame, bm_door_leaf, bm_entry_door):
        apply_meter_box_uv(b, tile_scale=1.2)

    finalize_bmesh_object("Wall", bm_wall, mats["wall"], arch_col)
    finalize_bmesh_object("WallTopCap", bm_top_cap, mats["top_cap"], arch_col)
    finalize_bmesh_object("Baseboards", bm_baseboard, mats["baseboard"], arch_col)
    finalize_bmesh_object("WindowFrames", bm_win_frame, mats["bronze"], arch_col)
    # 窗台使用哑光浅洞石质感（替代旧原木板，更贴合现代精装断桥铝系统窗与石材飘窗台）
    finalize_bmesh_object("WindowSills", bm_win_sill, mats["stone"], arch_col)
    finalize_bmesh_object("WindowGlass", bm_win_glass, mats["glass"], arch_col)
    finalize_bmesh_object("DoorFrames", bm_door_frame, mats["door_frame"], arch_col)
    finalize_bmesh_object("DoorLeaves", bm_door_leaf, mats["door_leaf"], arch_col)
    finalize_bmesh_object("EntryDoor", bm_entry_door, mats["entry_door"], arch_col)
    finalize_bmesh_object("DoorHardware", bm_brass, mats["brass"], arch_col)


def build_ceiling_lighting(mats, arch_col):
    """双眼皮石膏吊顶 + 3000K 暖光线性灯带 + 无主灯嵌入式防眩射灯 + 餐厅线性吊灯"""
    bm_cove = bmesh.new()
    bm_led = bmesh.new()
    bm_bezel = bmesh.new()
    bm_brass = bmesh.new()

    cove_strips = [
        (0.0, 1.94, 0.28, 10.06, 2.76, 2.90),
        (6.40, 6.48, 6.64, 10.06, 2.76, 2.90),
        (2.96, 5.43, 5.83, 5.66, 2.76, 2.90),
        (0.28, 1.94, 0.33, 10.06, 2.81, 2.90),
        (6.35, 6.48, 6.40, 10.06, 2.81, 2.90),
        (7.80, 7.66, 10.13, 7.90, 2.76, 2.90),
        (9.88, 7.90, 10.13, 11.67, 2.76, 2.90),
        (6.76, 7.90, 7.00, 11.67, 2.76, 2.90),
    ]
    for x1, z1, x2, z2, h0, h1 in cove_strips:
        p1 = bp_to_bl(x1, z2, h0)
        p2 = bp_to_bl(x2, z1, h1)
        add_box_mesh(bm_cove, p1.x, p1.y, h0, p2.x, p2.y, h1, bevel_width=0.004)

    # 隐藏暖光 LED 灯带（客厅东西侧 + 主卧床头侧）
    led_strips = [
        (0.33, 5.80, 0.36, 9.95, 2.825, 2.845),
        (6.32, 6.60, 6.35, 9.95, 2.825, 2.845),
        (9.84, 8.05, 9.88, 11.45, 2.825, 2.845),
    ]
    for x1, z1, x2, z2, h0, h1 in led_strips:
        p1 = bp_to_bl(x1, z2, h0)
        p2 = bp_to_bl(x2, z1, h1)
        add_box_mesh(bm_led, p1.x, p1.y, h0, p2.x, p2.y, h1)

    # 嵌入式防眩射灯点位
    downlight_pts = [
        (2.4, 6.6), (4.5, 6.6), (2.4, 9.2), (4.5, 9.2),
        (0.85, 7.2), (0.85, 8.25), (0.85, 9.3),  # 西墙电视背景墙洗墙射灯
        (1.5, 2.5), (6.4, 4.9),                  # 玄关与过道
        (8.7, 8.6), (8.7, 10.4),                 # 主卧
    ]
    for dx, dz in downlight_pts:
        c = bp_to_bl(dx, dz, 2.892)
        bmesh.ops.create_cone(bm_bezel, cap_ends=True, cap_tris=False, segments=20, radius1=0.048, radius2=0.048, depth=0.012, matrix=Matrix.Translation(c))
        bmesh.ops.create_cone(bm_led, cap_ends=True, cap_tris=False, segments=16, radius1=0.032, radius2=0.032, depth=0.006, matrix=Matrix.Translation((c.x, c.y, 2.883)))

    # 南向阳台与主卧暗藏窗帘盒（紧邻 z=11.67 断桥铝落地窗内侧）
    for cx0, cx1 in ((0.70, 6.62), (6.80, 10.10)):
        q1, q2 = bp_to_bl(cx0, 11.40, 2.76), bp_to_bl(cx1, 11.28, 2.90)
        add_box_mesh(bm_cove, q1.x, q1.y, 2.76, q2.x, q2.y, 2.90, bevel_width=0.004)

    finalize_bmesh_object("CeilingCoves", bm_cove, mats["baseboard"], arch_col)
    finalize_bmesh_object("CoveLEDs", bm_led, mats["led_warm"], arch_col)
    finalize_bmesh_object("DownlightBezels", bm_bezel, mats["dark"], arch_col, smooth=True)
    bm_brass.free()


def build_wardrobes_and_staging(is_full: bool, mats, fix_col):
    """独立拆分的全屋 14 组定制固装与软装构件（每件均可单独点击查看参数、独立换材、上传贴图或删除）"""
    wh = 2.74 if is_full else 1.32

    def build_wardrobe_unit(obj_name, handle_name, x1, z1, x2, z2, doors, handle_face):
        bm_w = bmesh.new()
        bm_h = bmesh.new()
        dz = (z2 - z1) / doors
        for i in range(doors):
            sz0 = z1 + i * dz + 0.005
            sz1 = z1 + (i + 1) * dz - 0.005
            p1, p2 = bp_to_bl(x1, sz1, 0.02), bp_to_bl(x2, sz0, wh)
            add_box_mesh(bm_w, p1.x, p1.y, 0.02, p2.x, p2.y, wh, bevel_width=0.006)
            hx = x2 + 0.008 if handle_face == "east" else x1 - 0.008
            hz = sz0 + 0.06 if i % 2 == 1 else sz1 - 0.06
            hp = bp_to_bl(hx, hz, 0.0)
            h_top = min(1.55, wh - 0.14)
            add_box_mesh(bm_h, hp.x - 0.008, hp.y - 0.008, 0.78, hp.x + 0.008, hp.y + 0.008, h_top, bevel_width=0.002)
        apply_meter_box_uv(bm_w, tile_scale=1.0)
        finalize_bmesh_object(obj_name, bm_w, mats["wardrobe"], fix_col)
        finalize_bmesh_object(handle_name, bm_h, mats["bronze"], fix_col)

    # 1. 三间卧室独立通顶定制衣柜（紧贴无缩水内墙面，精确留足宽裕走道）
    # 主卧西墙 5 门通顶衣柜（55cm 进深 x=6.76..7.31，前方留 78cm 宽裕走道！）
    build_wardrobe_unit("WardrobeMaster", "WardrobeMasterHandles", 6.76, 8.02, 7.31, 10.94, 5, "east")
    # 次卧1 东墙 3 门通顶衣柜（54cm 进深 x=5.24..5.78，紧贴北墙 z=2.38..4.32，前方留 66cm 通道！）
    build_wardrobe_unit("WardrobeBed1", "WardrobeBed1Handles", 5.24, 2.39, 5.78, 4.32, 3, "west")
    # 次卧2 西墙 3 门通顶衣柜（52cm 进深 x=7.43..7.95，紧贴北墙 z=2.39..4.26，前方留 74cm 通道！）
    build_wardrobe_unit("WardrobeBed2", "WardrobeBed2Handles", 7.43, 2.39, 7.95, 4.26, 3, "east")

    # 2. 阳台西侧高精度洗烘一体家政站（bpX: 0.01..0.65, bpZ: 10.20..11.63 — 含独立洗烘叠放机、内凹滚筒门圈、LED触控屏、旋钮、叠衣板与一体式洗衣池）
    bm_laundry = bmesh.new()
    bm_laundry_handles = bmesh.new()
    bm_washer_body = bmesh.new()
    bm_washer_panel = bmesh.new()
    bm_washer_ring = bmesh.new()
    bm_washer_glass = bmesh.new()
    bm_laundry_stone = bmesh.new()
    bm_laundry_chrome = bmesh.new()
    bm_laundry_led = bmesh.new()

    def add_hollow_porthole_ring(bm_t, center_bl, r_outer, r_inner, depth, segs=36):
        """生成真正中空倒角的滚筒拉丝金属门圈（替代扁平实心圆盘）"""
        f_out, f_in, b_out, b_in = [], [], [], []
        hx = depth * 0.5
        for i in range(segs):
            a = (i / segs) * math.pi * 2.0
            cy, cz = math.cos(a), math.sin(a)
            f_out.append(bm_t.verts.new((center_bl.x + hx, center_bl.y + cy * r_outer, center_bl.z + cz * r_outer)))
            f_in.append(bm_t.verts.new((center_bl.x + hx, center_bl.y + cy * r_inner, center_bl.z + cz * r_inner)))
            b_out.append(bm_t.verts.new((center_bl.x - hx, center_bl.y + cy * r_outer, center_bl.z + cz * r_outer)))
            b_in.append(bm_t.verts.new((center_bl.x - hx, center_bl.y + cy * r_inner, center_bl.z + cz * r_inner)))
        for i in range(segs):
            j = (i + 1) % segs
            bm_t.faces.new((f_in[i], f_out[i], f_out[j], f_in[j]))
            bm_t.faces.new((b_out[i], b_in[i], b_in[j], b_out[j]))
            bm_t.faces.new((f_out[i], b_out[i], b_out[j], f_out[j]))
            bm_t.faces.new((b_in[i], f_in[i], f_in[j], b_in[j]))

    # 2A. 定制外包框架侧板、中隔板与通顶收纳吊柜
    cab_h = wh
    # 南/北两侧立板 + 中间分隔立板（z=10.90 分隔南侧洗烘塔与北侧洗衣台盆）
    for z_pl0, z_pl1 in ((10.20, 10.23), (10.89, 10.92), (11.59, 11.62)):
        p1, p2 = bp_to_bl(0.01, z_pl1, 0.0), bp_to_bl(0.65, z_pl0, cab_h)
        add_box_mesh(bm_laundry, p1.x, p1.y, 0.0, p2.x, p2.y, cab_h, bevel_width=0.004)

    # 2B. 南侧叠放洗烘塔（z = 10.93 .. 11.58，底洗衣机 0.02..0.86m + 抽拉叠衣板 0.86..0.895m + 上热泵烘干机 0.90..1.74m）
    if cab_h > 0.90:
        # 抽拉叠衣原木托板（微露手柄前缘）
        tr1, tr2 = bp_to_bl(0.03, 11.58, 0.865), bp_to_bl(0.64, 10.93, 0.895)
        add_box_mesh(bm_laundry_stone, tr1.x, tr1.y, 0.865, tr2.x, tr2.y, 0.895, bevel_width=0.004)

    machines = [(0.02, 0.86, 0.40), (0.90, 1.74, 1.28)]
    for mz0, mz1, drum_h in machines:
        if mz1 > cab_h + 0.05:
            continue
        # 独立圆角钛白/暖银机身（内缩 3cm 形成嵌入式阴影凹槽）
        mb1, mb2 = bp_to_bl(0.03, 11.56, mz0), bp_to_bl(0.615, 10.95, mz1)
        add_box_mesh(bm_washer_body, mb1.x, mb1.y, mz0, mb2.x, mb2.y, mz1, bevel_width=0.010)
        # 顶部黑色烤漆触控面板带 + 左侧洗涤剂抽屉暗缝
        fp1, fp2 = bp_to_bl(0.605, 11.545, mz1 - 0.135), bp_to_bl(0.624, 10.965, mz1 - 0.015)
        add_box_mesh(bm_washer_panel, fp1.x, fp1.y, mz1 - 0.135, fp2.x, fp2.y, mz1 - 0.015, bevel_width=0.003)
        # 洗涤剂抽屉装饰白条与把手槽（偏北侧）
        dd1, dd2 = bp_to_bl(0.618, 11.14, mz1 - 0.125), bp_to_bl(0.630, 10.975, mz1 - 0.025)
        add_box_mesh(bm_washer_body, dd1.x, dd1.y, mz1 - 0.125, dd2.x, dd2.y, mz1 - 0.025, bevel_width=0.003)
        # 数显微光状态条（偏南侧）
        dl1, dl2 = bp_to_bl(0.622, 11.50, mz1 - 0.095), bp_to_bl(0.628, 11.36, mz1 - 0.060)
        add_box_mesh(bm_laundry_led, dl1.x, dl1.y, mz1 - 0.095, dl2.x, dl2.y, mz1 - 0.060)
        # 中央拉丝金属旋钮
        knob_c = bp_to_bl(0.632, 11.255, mz1 - 0.075)
        bmesh.ops.create_cone(
            bm_washer_ring, cap_ends=True, cap_tris=False, segments=28,
            radius1=0.028, radius2=0.026, depth=0.022,
            matrix=Matrix.Translation(knob_c) @ Matrix.Rotation(math.pi / 2.0, 4, "Y"),
        )
        # 真正 3D 中空拉丝镀铬滚筒门圈 + 深色内凹视窗玻璃 + 内部不锈钢滚筒边圈 + 门把手暗扣
        dc = bp_to_bl(0.628, 11.255, drum_h)
        add_hollow_porthole_ring(bm_washer_ring, dc, r_outer=0.225, r_inner=0.162, depth=0.032, segs=36)
        # 内圈不锈钢反射细边
        add_hollow_porthole_ring(bm_washer_ring, Vector((dc.x - 0.018, dc.y, dc.z)), r_outer=0.162, r_inner=0.146, depth=0.018, segs=32)
        # 深色弧面内凹玻璃门心（严格嵌在中空门圈内部）
        bmesh.ops.create_icosphere(
            bm_washer_glass, subdivisions=3, radius=0.160,
            matrix=Matrix.Translation((dc.x - 0.014, dc.y, dc.z)) @ Matrix.Diagonal((0.24, 1.0, 1.0, 1.0)),
        )
        # 门圈外缘开合隐藏扣手
        lh1, lh2 = bp_to_bl(0.625, 11.06, drum_h - 0.055), bp_to_bl(0.648, 11.02, drum_h + 0.055)
        add_box_mesh(bm_washer_panel, lh1.x, lh1.y, drum_h - 0.055, lh2.x, lh2.y, drum_h + 0.055, bevel_width=0.004)

    # 2C. 北侧一体式阳台洗衣台盆柜（z = 10.23 .. 10.89）
    # 黑色内缩踢脚板 + 双开下柜门 + 拉手
    tk1, tk2 = bp_to_bl(0.02, 10.89, 0.0), bp_to_bl(0.58, 10.23, 0.09)
    add_box_mesh(bm_washer_panel, tk1.x, tk1.y, 0.0, tk2.x, tk2.y, 0.09)
    for di in range(2):
        dz0 = 10.235 + di * 0.325
        dz1 = dz0 + 0.318
        d1, d2 = bp_to_bl(0.03, dz1, 0.09), bp_to_bl(0.635, dz0, 0.825)
        add_box_mesh(bm_laundry, d1.x, d1.y, 0.09, d2.x, d2.y, 0.825, bevel_width=0.005)
        hz = dz1 - 0.035 if di == 0 else dz0 + 0.035
        hp = bp_to_bl(0.644, hz, 0.0)
        add_box_mesh(bm_laundry_handles, hp.x - 0.006, hp.y - 0.006, 0.62, hp.x + 0.006, hp.y + 0.006, 0.78, bevel_width=0.002)
    # 洞石洗衣台面 + 下嵌陶瓷盆 + 抽拉式鹅颈龙头
    lt1, lt2 = bp_to_bl(0.02, 10.90, 0.825), bp_to_bl(0.655, 10.22, 0.860)
    add_box_mesh(bm_laundry_stone, lt1.x, lt1.y, 0.825, lt2.x, lt2.y, 0.860, bevel_width=0.005)
    # 陶瓷台盆内槽与边沿
    bs1, bs2 = bp_to_bl(0.16, 10.76, 0.858), bp_to_bl(0.54, 10.36, 0.872)
    add_box_mesh(bm_washer_body, bs1.x, bs1.y, 0.858, bs2.x, bs2.y, 0.872, bevel_width=0.006)
    bi1, bi2 = bp_to_bl(0.20, 10.72, 0.866), bp_to_bl(0.50, 10.40, 0.874)
    add_box_mesh(bm_laundry_chrome, bi1.x, bi1.y, 0.866, bi2.x, bi2.y, 0.874, bevel_width=0.002)
    # 鹅颈拉丝龙头（底座 + 立管 + 弯脖 + 出水口 + 侧开关）
    fc = bp_to_bl(0.10, 10.56, 0.860)
    bmesh.ops.create_cone(bm_laundry_chrome, cap_ends=True, cap_tris=False, segments=20, radius1=0.022, radius2=0.018, depth=0.035, matrix=Matrix.Translation((fc.x, fc.y, 0.878)))
    bmesh.ops.create_cone(bm_laundry_chrome, cap_ends=True, cap_tris=False, segments=18, radius1=0.011, radius2=0.011, depth=0.25, matrix=Matrix.Translation((fc.x, fc.y, 1.01)))
    add_box_mesh(bm_laundry_chrome, fc.x - 0.010, fc.y - 0.010, 1.12, fc.x + 0.16, fc.y + 0.010, 1.142, bevel_width=0.005)
    bmesh.ops.create_cone(bm_laundry_chrome, cap_ends=True, cap_tris=False, segments=16, radius1=0.012, radius2=0.010, depth=0.055, matrix=Matrix.Translation((fc.x + 0.15, fc.y, 1.105)))

    if is_full:
        # 洗衣池上方壁龛层板 + 暖光感应灯带 + 全宽 4 门通顶储物吊柜（1.77..2.74m）
        ns1, ns2 = bp_to_bl(0.03, 10.89, 1.32), bp_to_bl(0.32, 10.23, 1.348)
        add_box_mesh(bm_laundry_stone, ns1.x, ns1.y, 1.32, ns2.x, ns2.y, 1.348, bevel_width=0.003)
        nl1, nl2 = bp_to_bl(0.12, 10.85, 1.755), bp_to_bl(0.15, 10.27, 1.768)
        add_box_mesh(bm_laundry_led, nl1.x, nl1.y, 1.755, nl2.x, nl2.y, 1.768)
        # 顶柜 4 扇免拉手/短拉手通顶吊门（z = 10.23..11.59, h = 1.77..2.74m）
        for ui in range(4):
            uz0 = 10.232 + ui * 0.338
            uz1 = uz0 + 0.330
            u1, u2 = bp_to_bl(0.03, uz1, 1.77), bp_to_bl(0.645, uz0, cab_h)
            add_box_mesh(bm_laundry, u1.x, u1.y, 1.77, u2.x, u2.y, cab_h, bevel_width=0.005)
            uhz = uz1 - 0.035 if ui % 2 == 0 else uz0 + 0.035
            uhp = bp_to_bl(0.654, uhz, 0.0)
            add_box_mesh(bm_laundry_handles, uhp.x - 0.006, uhp.y - 0.006, 1.82, uhp.x + 0.006, uhp.y + 0.006, 2.02, bevel_width=0.002)

    for b in (bm_laundry, bm_washer_body, bm_laundry_stone):
        apply_meter_box_uv(b, tile_scale=1.0)
    finalize_bmesh_object("LaundryCabinet", bm_laundry, mats["wardrobe"], fix_col)
    finalize_bmesh_object("LaundryHandles", bm_laundry_handles, mats["bronze"], fix_col)
    finalize_bmesh_object("LaundryWasherBody", bm_washer_body, mats["ceramic"], fix_col, smooth=True)
    finalize_bmesh_object("LaundryWasherPanels", bm_washer_panel, mats["dark"], fix_col)
    finalize_bmesh_object("LaundryWasherRings", bm_washer_ring, mats["chrome"], fix_col, smooth=True)
    finalize_bmesh_object("LaundryWasherGlass", bm_washer_glass, mats["dark"], fix_col, smooth=True)
    finalize_bmesh_object("LaundrySinkTop", bm_laundry_stone, mats["stone"], fix_col)
    finalize_bmesh_object("LaundrySinkChrome", bm_laundry_chrome, mats["chrome"], fix_col, smooth=True)
    finalize_bmesh_object("LaundryLED", bm_laundry_led, mats["led_warm"], fix_col)

    # 3. 客厅与主卧独立羊毛编织地毯
    bm_rug_living = bmesh.new()
    bm_rug_master = bmesh.new()
    r1, r2 = bp_to_bl(0.76, 9.86, 0.002), bp_to_bl(3.60, 6.64, 0.016)
    add_box_mesh(bm_rug_living, r1.x, r1.y, 0.002, r2.x, r2.y, 0.016, bevel_width=0.005)
    mr1, mr2 = bp_to_bl(7.72, 10.92, 0.002), bp_to_bl(10.02, 8.32, 0.014)
    add_box_mesh(bm_rug_master, mr1.x, mr1.y, 0.002, mr2.x, mr2.y, 0.014, bevel_width=0.004)
    apply_meter_box_uv(bm_rug_living, tile_scale=1.0)
    apply_meter_box_uv(bm_rug_master, tile_scale=1.0)
    finalize_bmesh_object("RugLiving", bm_rug_living, mats["rug_living"], fix_col)
    finalize_bmesh_object("RugMaster", bm_rug_master, mats["rug_master"], fix_col)

    # 4. 客厅阳台与主卧独立南向落地褶皱窗帘（两侧自然拉开、中央留出开阔全景落地窗视野）
    bm_curtain_lv = bmesh.new()
    bm_sheer_lv = bmesh.new()
    bm_curtain_ms = bmesh.new()
    bm_sheer_ms = bmesh.new()
    if is_full:
        def add_pleated_curtain(bm, x_start, x_end, bp_z, h_bot, h_top, folds, amp):
            uv_layer = bm.loops.layers.uv.verify()
            steps = folds * 6
            dx = (x_end - x_start) / steps
            prev_bot = None
            prev_top = None
            for i in range(steps + 1):
                x = x_start + i * dx
                wave = math.sin((i / steps) * folds * math.pi * 2.0) * amp
                p_bot = bp_to_bl(x, bp_z + wave, h_bot)
                p_top = bp_to_bl(x, bp_z + wave, h_top)
                v_bot = bm.verts.new(p_bot)
                v_top = bm.verts.new(p_top)
                if prev_bot is not None:
                    face = bm.faces.new((v_bot, prev_bot, prev_top, v_top))
                    u0 = (i - 1) / steps * 2.0
                    u1 = i / steps * 2.0
                    for loop, uv in zip(face.loops, [(u1, 0), (u0, 0), (u0, 2.5), (u1, 2.5)]):
                        loop[uv_layer].uv = uv
                prev_bot, prev_top = v_bot, v_top

        # 客厅阳台两侧棉麻布帘 + 半开柔光白纱（中央 2.30..5.05m 清晰露出断桥铝全景落地窗与安全护栏）
        add_pleated_curtain(bm_curtain_lv, 0.72, 1.38, 11.46, 0.02, 2.76, 6, 0.045)
        add_pleated_curtain(bm_curtain_lv, 5.92, 6.60, 11.46, 0.02, 2.76, 6, 0.045)
        add_pleated_curtain(bm_sheer_lv, 1.30, 2.28, 11.52, 0.03, 2.76, 8, 0.020)
        add_pleated_curtain(bm_sheer_lv, 5.06, 6.02, 11.52, 0.03, 2.76, 8, 0.020)
        # 主卧两侧遮光布帘 + 轻盈半开纱帘（完整呈现主卧石材飘窗台与三分格宽景窗）
        add_pleated_curtain(bm_curtain_ms, 6.84, 7.36, 11.46, 0.02, 2.76, 5, 0.042)
        add_pleated_curtain(bm_curtain_ms, 9.52, 10.06, 11.46, 0.02, 2.76, 5, 0.042)
        add_pleated_curtain(bm_sheer_ms, 7.30, 7.72, 11.52, 0.03, 2.76, 4, 0.018)
        add_pleated_curtain(bm_sheer_ms, 9.18, 9.60, 11.52, 0.03, 2.76, 4, 0.018)
    finalize_bmesh_object("CurtainLivingDrapes", bm_curtain_lv, mats["curtain"], fix_col, smooth=True)
    finalize_bmesh_object("CurtainLivingSheer", bm_sheer_lv, mats["sheer"], fix_col, smooth=True)
    finalize_bmesh_object("CurtainMasterDrapes", bm_curtain_ms, mats["curtain"], fix_col, smooth=True)
    finalize_bmesh_object("CurtainMasterSheer", bm_sheer_ms, mats["sheer"], fix_col, smooth=True)

    # 5. 客厅东墙悬浮餐边水吧柜（超薄 35cm 进深 bpX: 6.28..6.63，紧贴 x=6.64 墙面）
    bm_sideboard = bmesh.new()
    bm_sideboard_top = bmesh.new()
    bm_sideboard_coffee = bmesh.new()
    for i in range(4):
        sz0 = 6.85 + i * 0.70 + 0.005
        sz1 = 6.85 + (i + 1) * 0.70 - 0.005
        s1, s2 = bp_to_bl(6.29, sz1, 0.16), bp_to_bl(6.63, sz0, 0.82)
        add_box_mesh(bm_sideboard, s1.x, s1.y, 0.16, s2.x, s2.y, 0.82, bevel_width=0.006)
    st1, st2 = bp_to_bl(6.27, 9.66, 0.82), bp_to_bl(6.64, 6.84, 0.855)
    add_box_mesh(bm_sideboard_top, st1.x, st1.y, 0.82, st2.x, st2.y, 0.855, bevel_width=0.005)
    cm1, cm2 = bp_to_bl(6.34, 7.50, 0.855), bp_to_bl(6.58, 7.20, 1.14)
    add_box_mesh(bm_sideboard_coffee, cm1.x, cm1.y, 0.855, cm2.x, cm2.y, 1.14, bevel_width=0.01)
    apply_meter_box_uv(bm_sideboard, tile_scale=1.0)
    apply_meter_box_uv(bm_sideboard_top, tile_scale=1.0)
    finalize_bmesh_object("LivingSideboard", bm_sideboard, mats["oak"], fix_col)
    finalize_bmesh_object("LivingSideboardTop", bm_sideboard_top, mats["stone"], fix_col)
    finalize_bmesh_object("LivingSideboardCoffee", bm_sideboard_coffee, mats["dark"], fix_col)
    import_polyhaven_prop("potted_plant_04", fix_col, 0.74, 6.46, 8.75, 0.855, 0.2)
    import_polyhaven_prop("ceramic_vase_01", fix_col, 0.70, 6.46, 8.20, 0.855, 0.0)

    # 6. 阳台休闲圆几 + 双实木凳（彻底独立于餐边柜，可单独编辑或删除）
    bm_bal_wood = bmesh.new()
    bm_bal_legs = bmesh.new()
    bc = bp_to_bl(4.85, 10.86, 0.0)
    bmesh.ops.create_cone(bm_bal_wood, cap_ends=True, cap_tris=False, segments=32, radius1=0.30, radius2=0.30, depth=0.032, matrix=Matrix.Translation((bc.x, bc.y, 0.56)))
    bmesh.ops.create_cone(bm_bal_legs, cap_ends=True, cap_tris=False, segments=16, radius1=0.025, radius2=0.025, depth=0.54, matrix=Matrix.Translation((bc.x, bc.y, 0.27)))
    bmesh.ops.create_cone(bm_bal_legs, cap_ends=True, cap_tris=False, segments=24, radius1=0.19, radius2=0.19, depth=0.02, matrix=Matrix.Translation((bc.x, bc.y, 0.01)))
    for sx, sz in ((4.22, 10.92), (5.38, 10.74)):
        sc_p = bp_to_bl(sx, sz, 0.0)
        bmesh.ops.create_cone(bm_bal_wood, cap_ends=True, cap_tris=False, segments=28, radius1=0.22, radius2=0.23, depth=0.045, matrix=Matrix.Translation((sc_p.x, sc_p.y, 0.43)))
        for ang_i in range(4):
            a = ang_i * math.pi * 0.5 + 0.4
            bmesh.ops.create_cone(bm_bal_legs, cap_ends=True, cap_tris=False, segments=10, radius1=0.014, radius2=0.016, depth=0.42, matrix=Matrix.Translation((sc_p.x + math.cos(a) * 0.14, sc_p.y + math.sin(a) * 0.14, 0.21)))
    apply_meter_box_uv(bm_bal_wood, tile_scale=1.0)
    finalize_bmesh_object("BalconyTableStools", bm_bal_wood, mats["oak"], fix_col, smooth=True)
    finalize_bmesh_object("BalconyTableLegs", bm_bal_legs, mats["bronze"], fix_col, smooth=True)

    # 7. 独立电视背景墙（西主墙）+ 独立主卧床头护墙板 + 独立挂画（客餐厅东墙 / 玄关西墙）
    bm_tv_slats = bmesh.new()
    bm_tv_panel = bmesh.new()
    bm_tv_led = bmesh.new()
    bm_ms_slats = bmesh.new()
    bm_ms_led = bmesh.new()
    bm_art_lv_frame = bmesh.new()
    bm_art_lv_canvas = bmesh.new()
    bm_art_fy_frame = bmesh.new()
    bm_art_fy_canvas = bmesh.new()
    bm_switches = bmesh.new()

    if is_full:
        # 紧贴西外墙 x=0.00 的电视背景墙（岩板 + 实木格栅 + 双侧灯带）
        for z_run in ((6.64, 7.14), (9.36, 9.88)):
            z_cur = z_run[0]
            while z_cur < z_run[1] - 0.02:
                sl1, sl2 = bp_to_bl(0.005, z_cur + 0.030, 0.08), bp_to_bl(0.045, z_cur, 2.75)
                add_box_mesh(bm_tv_slats, sl1.x, sl1.y, 0.08, sl2.x, sl2.y, 2.75, bevel_width=0.003)
                z_cur += 0.052
        tvp1, tvp2 = bp_to_bl(0.005, 9.32, 0.08), bp_to_bl(0.040, 7.18, 2.75)
        add_box_mesh(bm_tv_panel, tvp1.x, tvp1.y, 0.08, tvp2.x, tvp2.y, 2.75, bevel_width=0.006)
        for lz in (7.165, 9.335):
            la1, la2 = bp_to_bl(0.014, lz + 0.012, 0.16), bp_to_bl(0.032, lz - 0.012, 2.70)
            add_box_mesh(bm_tv_led, la1.x, la1.y, 0.16, la2.x, la2.y, 2.70)

        # 主卧床头东墙独立实木格栅护墙板 + 横向灯带（紧贴东外墙 x=10.13）
        z_cur = 8.00
        while z_cur < 11.24:
            ms1, ms2 = bp_to_bl(10.085, z_cur + 0.032, 0.08), bp_to_bl(10.125, z_cur, 1.24)
            add_box_mesh(bm_ms_slats, ms1.x, ms1.y, 0.08, ms2.x, ms2.y, 1.24, bevel_width=0.003)
            z_cur += 0.056
        ml1, ml2 = bp_to_bl(10.088, 11.22, 1.245), bp_to_bl(10.115, 8.02, 1.262)
        add_box_mesh(bm_ms_led, ml1.x, ml1.y, 1.245, ml2.x, ml2.y, 1.262)

        def add_artwork_pair(bm_f, bm_c, ax, az, ay, ad, aw, ah, face_dir):
            ac = bp_to_bl(ax, az, ay)
            add_box_mesh(bm_f, ac.x - ad / 2, ac.y - aw / 2, ay - ah / 2, ac.x + ad / 2, ac.y + aw / 2, ay + ah / 2, bevel_width=0.005)
            if face_dir > 0:
                add_box_mesh(bm_c, ac.x + ad / 2 - 0.006, ac.y - aw / 2 + 0.04, ay - ah / 2 + 0.04, ac.x + ad / 2 + 0.004, ac.y + aw / 2 - 0.04, ay + ah / 2 - 0.04)
            else:
                add_box_mesh(bm_c, ac.x - ad / 2 - 0.004, ac.y - aw / 2 + 0.04, ay - ah / 2 + 0.04, ac.x - ad / 2 + 0.006, ac.y + aw / 2 - 0.04, ay + ah / 2 - 0.04)

        add_artwork_pair(bm_art_fy_frame, bm_art_fy_canvas, 0.022, 4.25, 1.56, 0.032, 1.05, 0.78, +1)
        add_artwork_pair(bm_art_lv_frame, bm_art_lv_canvas, 6.622, 8.25, 1.64, 0.032, 1.62, 1.04, -1)

        switch_pts = [(4.52, 5.44), (6.63, 6.72), (0.018, 3.15)]
        for sx, sz in switch_pts:
            sc = bp_to_bl(sx, sz, 1.28)
            add_box_mesh(bm_switches, sc.x - 0.045, sc.y - 0.012, 1.23, sc.x + 0.045, sc.y + 0.012, 1.32, bevel_width=0.002)

    for b in (bm_tv_slats, bm_tv_panel, bm_ms_slats, bm_art_lv_frame, bm_art_lv_canvas, bm_art_fy_frame, bm_art_fy_canvas):
        apply_meter_box_uv(b, tile_scale=1.0)

    finalize_bmesh_object("TvFeatureSlats", bm_tv_slats, mats["slat_wood"], fix_col)
    finalize_bmesh_object("TvFeaturePanel", bm_tv_panel, mats["tv_panel"], fix_col)
    finalize_bmesh_object("TvAccentLEDs", bm_tv_led, mats["led_warm"], fix_col)
    finalize_bmesh_object("MasterHeadboardSlats", bm_ms_slats, mats["slat_wood"], fix_col)
    finalize_bmesh_object("MasterHeadboardLED", bm_ms_led, mats["led_warm"], fix_col)
    finalize_bmesh_object("ArtLivingFrame", bm_art_lv_frame, mats["oak"], fix_col)
    finalize_bmesh_object("ArtLivingCanvas", bm_art_lv_canvas, mats["art_canvas"], fix_col)
    finalize_bmesh_object("ArtFoyerFrame", bm_art_fy_frame, mats["oak"], fix_col)
    finalize_bmesh_object("ArtFoyerCanvas", bm_art_fy_canvas, mats["art_canvas"], fix_col)
    finalize_bmesh_object("WallSwitches", bm_switches, mats["baseboard"], fix_col)


def build_fixtures_and_plinth(is_full: bool, mats, fix_col):
    bm_plinth = bmesh.new()
    bm_kit_cab = bmesh.new()
    bm_kit_stone = bmesh.new()
    bm_kit_chrome = bmesh.new()
    bm_kit_dark = bmesh.new()
    bm_kit_led = bmesh.new()
    bm_entry_cab = bmesh.new()
    bm_entry_mat = bmesh.new()
    bm_bath_cab = bmesh.new()
    bm_bath_stone = bmesh.new()
    bm_bath_ceramic = bmesh.new()
    bm_bath_chrome = bmesh.new()
    bm_bath_glass = bmesh.new()
    bm_bath_mirror = bmesh.new()

    # 建筑底座
    p1, p2 = bp_to_bl(-0.14, 2.50, -0.17), bp_to_bl(3.10, -0.14, -0.006)
    add_box_mesh(bm_plinth, p1.x, p1.y, -0.17, p2.x, p2.y, -0.006, bevel_width=0.012)
    p3, p4 = bp_to_bl(-0.14, 11.81, -0.17), bp_to_bl(10.27, 2.23, -0.006)
    add_box_mesh(bm_plinth, p3.x, p3.y, -0.17, p4.x, p4.y, -0.006, bevel_width=0.012)

    # 1. 厨房 L 型精装橱柜（紧贴北外墙 z=0.00 与西外墙 x=0.00）
    k1, k2 = bp_to_bl(0.01, 0.56, 0.0), bp_to_bl(2.94, 0.01, 0.10)
    add_box_mesh(bm_kit_dark, k1.x, k1.y, 0.0, k2.x, k2.y, 0.10)
    k3, k4 = bp_to_bl(0.01, 1.74, 0.0), bp_to_bl(0.56, 0.56, 0.10)
    add_box_mesh(bm_kit_dark, k3.x, k3.y, 0.0, k4.x, k4.y, 0.10)
    for i in range(4):
        sx = 0.01 + i * 0.732
        q1, q2 = bp_to_bl(sx + 0.004, 0.61, 0.10), bp_to_bl(sx + 0.728, 0.01, 0.83)
        add_box_mesh(bm_kit_cab, q1.x, q1.y, 0.10, q2.x, q2.y, 0.83, bevel_width=0.006)
    for i in range(2):
        sz = 0.61 + i * 0.56
        q1, q2 = bp_to_bl(0.01, sz + 0.556, 0.10), bp_to_bl(0.61, sz + 0.004, 0.83)
        add_box_mesh(bm_kit_cab, q1.x, q1.y, 0.10, q2.x, q2.y, 0.83, bevel_width=0.006)
    t1, t2 = bp_to_bl(0.01, 0.63, 0.83), bp_to_bl(2.95, 0.01, 0.865)
    add_box_mesh(bm_kit_stone, t1.x, t1.y, 0.83, t2.x, t2.y, 0.865, bevel_width=0.005)
    t3, t4 = bp_to_bl(0.01, 1.76, 0.83), bp_to_bl(0.63, 0.63, 0.865)
    add_box_mesh(bm_kit_stone, t3.x, t3.y, 0.83, t4.x, t4.y, 0.865, bevel_width=0.005)
    s1, s2 = bp_to_bl(1.16, 0.52, 0.862), bp_to_bl(1.80, 0.12, 0.874)
    add_box_mesh(bm_kit_chrome, s1.x, s1.y, 0.862, s2.x, s2.y, 0.874, bevel_width=0.004)
    faucet_base = bp_to_bl(1.48, 0.08, 0.865)
    add_box_mesh(bm_kit_chrome, faucet_base.x - 0.014, faucet_base.y - 0.014, 0.865, faucet_base.x + 0.014, faucet_base.y + 0.014, 1.14, bevel_width=0.006)
    add_box_mesh(bm_kit_chrome, faucet_base.x - 0.012, faucet_base.y - 0.17, 1.11, faucet_base.x + 0.012, faucet_base.y + 0.012, 1.14, bevel_width=0.005)
    h1, h2 = bp_to_bl(0.10, 1.54, 0.864), bp_to_bl(0.52, 0.92, 0.876)
    add_box_mesh(bm_kit_dark, h1.x, h1.y, 0.864, h2.x, h2.y, 0.876, bevel_width=0.003)
    fridge_h = 1.92 if is_full else 1.32
    fr1, fr2 = bp_to_bl(2.30, 1.74, 0.0), bp_to_bl(2.94, 1.06, fridge_h)
    add_box_mesh(bm_kit_stone, fr1.x, fr1.y, 0.0, fr2.x, fr2.y, fridge_h, bevel_width=0.012)
    if is_full:
        for sx0, sx1 in ((0.01, 0.84), (2.12, 2.95)):
            u1, u2 = bp_to_bl(sx0, 0.38, 1.56), bp_to_bl(sx1, 0.01, 2.34)
            add_box_mesh(bm_kit_cab, u1.x, u1.y, 1.56, u2.x, u2.y, 2.34, bevel_width=0.006)
        rh1, rh2 = bp_to_bl(0.01, 1.56, 1.52), bp_to_bl(0.48, 0.86, 1.72)
        add_box_mesh(bm_kit_dark, rh1.x, rh1.y, 1.52, rh2.x, rh2.y, 1.72, bevel_width=0.008)
        rh3, rh4 = bp_to_bl(0.01, 1.38, 1.72), bp_to_bl(0.28, 1.04, 2.80)
        add_box_mesh(bm_kit_dark, rh3.x, rh3.y, 1.72, rh4.x, rh4.y, 2.80, bevel_width=0.005)
        for sx0, sx1 in ((0.06, 0.80), (2.16, 2.90)):
            kl1, kl2 = bp_to_bl(sx0, 0.20, 1.545), bp_to_bl(sx1, 0.16, 1.56)
            add_box_mesh(bm_kit_led, kl1.x, kl1.y, 1.545, kl2.x, kl2.y, 1.56)

    # 2. 玄关悬浮鞋柜 + 进门地垫（独立元素）
    e1, e2 = bp_to_bl(2.50, 3.12, 0.16), bp_to_bl(2.90, 2.08, 1.06)
    add_box_mesh(bm_entry_cab, e1.x, e1.y, 0.16, e2.x, e2.y, 1.06, bevel_width=0.008)
    m1, m2 = bp_to_bl(0.05, 2.90, 0.0), bp_to_bl(0.75, 2.02, 0.012)
    add_box_mesh(bm_entry_mat, m1.x, m1.y, 0.0, m2.x, m2.y, 0.012, bevel_width=0.004)

    # 3. 双卫洁具与浴室柜（客卫 3.0㎡ + 主卫 5.2㎡，独立元素）
    gv1, gv2 = bp_to_bl(6.80, 3.55, 0.24), bp_to_bl(7.29, 2.74, 0.80)
    add_box_mesh(bm_bath_cab, gv1.x, gv1.y, 0.24, gv2.x, gv2.y, 0.80, bevel_width=0.008)
    gb_c = bp_to_bl(7.04, 3.14, 0.84)
    bmesh.ops.create_icosphere(bm_bath_ceramic, subdivisions=2, radius=0.19, matrix=Matrix.Translation(gb_c) @ Matrix.Diagonal((1.0, 1.2, 0.38, 1.0)))
    if is_full:
        gm1, gm2 = bp_to_bl(7.29, 3.48, 1.08), bp_to_bl(7.31, 2.80, 1.88)
        add_box_mesh(bm_bath_mirror, gm1.x, gm1.y, 1.08, gm2.x, gm2.y, 1.88, bevel_width=0.004)
    gt_base = bp_to_bl(6.14, 3.56, 0.0)
    add_box_mesh(bm_bath_ceramic, gt_base.x - 0.22, gt_base.y - 0.19, 0.0, gt_base.x - 0.02, gt_base.y + 0.19, 0.74, bevel_width=0.025)
    bmesh.ops.create_cone(
        bm_bath_ceramic, cap_ends=True, cap_tris=False, segments=24, radius1=0.14, radius2=0.19, depth=0.41,
        matrix=Matrix.Translation((gt_base.x + 0.10, gt_base.y, 0.205)) @ Matrix.Diagonal((1.22, 0.95, 1.0, 1.0)),
    )

    mv1, mv2 = bp_to_bl(8.30, 7.50, 0.24), bp_to_bl(9.66, 6.98, 0.80)
    add_box_mesh(bm_bath_cab, mv1.x, mv1.y, 0.24, mv2.x, mv2.y, 0.80, bevel_width=0.008)
    mt1, mt2 = bp_to_bl(8.29, 7.51, 0.80), bp_to_bl(9.67, 6.97, 0.835)
    add_box_mesh(bm_bath_stone, mt1.x, mt1.y, 0.80, mt2.x, mt2.y, 0.835, bevel_width=0.005)
    for bx in (8.66, 9.30):
        bc = bp_to_bl(bx, 7.24, 0.87)
        bmesh.ops.create_icosphere(bm_bath_ceramic, subdivisions=2, radius=0.19, matrix=Matrix.Translation(bc) @ Matrix.Diagonal((1.2, 0.95, 0.36, 1.0)))
        fc = bp_to_bl(bx, 7.42, 0.92)
        add_box_mesh(bm_bath_chrome, fc.x - 0.012, fc.y - 0.012, 0.835, fc.x + 0.012, fc.y + 0.012, 0.99, bevel_width=0.004)
        if is_full:
            mc = bp_to_bl(bx, 7.51, 1.44)
            bmesh.ops.create_cone(
                bm_bath_mirror, cap_ends=True, cap_tris=False, segments=32, radius1=0.27, radius2=0.27, depth=0.018,
                matrix=Matrix.Translation(mc) @ Matrix.Rotation(math.pi / 2.0, 4, "X"),
            )
    mt_base = bp_to_bl(8.14, 6.02, 0.0)
    add_box_mesh(bm_bath_ceramic, mt_base.x - 0.22, mt_base.y - 0.19, 0.0, mt_base.x - 0.02, mt_base.y + 0.19, 0.74, bevel_width=0.025)
    bmesh.ops.create_cone(
        bm_bath_ceramic, cap_ends=True, cap_tris=False, segments=24, radius1=0.14, radius2=0.19, depth=0.41,
        matrix=Matrix.Translation((mt_base.x + 0.10, mt_base.y, 0.205)) @ Matrix.Diagonal((1.22, 0.95, 1.0, 1.0)),
    )
    sh_h = 2.08 if is_full else 1.32
    sh1, sh2 = bp_to_bl(9.00, 6.50, 0.0), bp_to_bl(9.02, 5.46, sh_h)
    add_box_mesh(bm_bath_glass, sh1.x, sh1.y, 0.0, sh2.x, sh2.y, sh_h)
    if is_full:
        sr = bp_to_bl(9.58, 5.50, 0.0)
        add_box_mesh(bm_bath_chrome, sr.x - 0.012, sr.y - 0.012, 1.05, sr.x + 0.012, sr.y + 0.012, 2.15, bevel_width=0.004)
        add_box_mesh(bm_bath_chrome, sr.x - 0.012, sr.y - 0.28, 2.13, sr.x + 0.012, sr.y + 0.012, 2.155, bevel_width=0.004)
        bmesh.ops.create_cone(bm_bath_chrome, cap_ends=True, cap_tris=False, segments=24, radius1=0.11, radius2=0.11, depth=0.016, matrix=Matrix.Translation((sr.x, sr.y - 0.27, 2.11)))

    for b in (bm_plinth, bm_kit_cab, bm_kit_stone, bm_kit_chrome, bm_kit_dark, bm_entry_cab, bm_entry_mat, bm_bath_cab, bm_bath_stone, bm_bath_ceramic, bm_bath_chrome, bm_bath_glass, bm_bath_mirror):
        apply_meter_box_uv(b)

    finalize_bmesh_object("MaquettePlinth", bm_plinth, mats["plinth"], fix_col)
    finalize_bmesh_object("KitchenCabinets", bm_kit_cab, mats["cabinet"], fix_col)
    finalize_bmesh_object("KitchenCountertops", bm_kit_stone, mats["stone"], fix_col)
    finalize_bmesh_object("KitchenChrome", bm_kit_chrome, mats["chrome"], fix_col, smooth=True)
    finalize_bmesh_object("KitchenAppliances", bm_kit_dark, mats["dark"], fix_col)
    finalize_bmesh_object("KitchenAccentLEDs", bm_kit_led, mats["led_warm"], fix_col)
    finalize_bmesh_object("EntryShoeCabinet", bm_entry_cab, mats["cabinet"], fix_col)
    finalize_bmesh_object("EntryMat", bm_entry_mat, mats["dark"], fix_col)
    finalize_bmesh_object("BathVanities", bm_bath_cab, mats["cabinet"], fix_col)
    finalize_bmesh_object("BathCountertops", bm_bath_stone, mats["stone"], fix_col)
    finalize_bmesh_object("BathCeramics", bm_bath_ceramic, mats["ceramic"], fix_col, smooth=True)
    finalize_bmesh_object("BathChrome", bm_bath_chrome, mats["chrome"], fix_col, smooth=True)
    finalize_bmesh_object("ShowerGlass", bm_bath_glass, mats["glass"], fix_col)
    finalize_bmesh_object("BathMirrors", bm_bath_mirror, mats["mirror"], fix_col, smooth=True)


def add_anchor_empties(col):
    anchors = [
        ("Anchor_sofa", 2.75, 8.28, math.pi / 2),
        ("Anchor_table", 4.35, 8.28, math.pi / 2),
        ("Anchor_chair", 4.35, 6.45, -0.55),
        ("Anchor_lamp", 2.55, 6.28, 0.95),
        ("Anchor_cabinet", 6.36, 8.28, -math.pi / 2),
        ("Anchor_dining", 1.50, 4.25, 0.0),
        ("Anchor_masterBed", 8.96, 9.65, -math.pi / 2),
        ("Anchor_guestBed1", 4.05, 3.60, math.pi / 2),
        ("Anchor_guestBed2", 9.00, 3.60, -math.pi / 2),
    ]
    for name, bx, bz, rot_y in anchors:
        empty = bpy.data.objects.new(name, None)
        empty.empty_display_type = "ARROWS"
        empty.empty_display_size = 0.45
        empty.location = bp_to_bl(bx, bz, 0.0)
        empty.rotation_euler = (0.0, 0.0, rot_y)
        col.objects.link(empty)


def build_apartment_scene(wall_height: float, is_full: bool):
    clear_scene()
    setup_units()

    arch_col = ensure_collection("Apartment_Architecture")
    fix_col = ensure_collection("BuiltIn_Fixtures")
    anchor_col = ensure_collection("Furniture_Anchors")

    mats = {
        "wall": make_material("Wall_Finish", (0.93, 0.91, 0.87, 1.0), roughness=0.86),
        "floor": make_material("Floor_Living", (0.92, 0.90, 0.86, 1.0), roughness=0.25),
        "bed_floor": make_material("Floor_Bedroom", (0.78, 0.64, 0.48, 1.0), roughness=0.46),
        "wet_floor": make_material("Floor_Wet", (0.85, 0.84, 0.81, 1.0), roughness=0.36),
        "ceiling": make_material("Ceiling_Finish", (0.96, 0.96, 0.94, 1.0), roughness=0.94),
        "top_cap": make_material("Wall_TopCap", (0.42, 0.40, 0.37, 1.0), roughness=0.85),
        "baseboard": make_material("Baseboard_White", (0.94, 0.93, 0.90, 1.0), roughness=0.62),
        "bronze": make_material("Window_Bronze", (0.24, 0.22, 0.20, 1.0), roughness=0.42, metallic=0.52),
        "oak": make_material("Trim_Oak", (0.76, 0.65, 0.52, 1.0), roughness=0.55),
        "slat_wood": make_material("Slat_Wood_Oak", (0.64, 0.49, 0.34, 1.0), roughness=0.48),
        "tv_panel": make_material("Tv_Feature_Panel", (0.86, 0.84, 0.80, 1.0), roughness=0.42),
        "door_frame": make_material("Door_Frame", (0.86, 0.83, 0.78, 1.0), roughness=0.58),
        "door_leaf": make_material("Door_Leaf_Oak", (0.83, 0.76, 0.67, 1.0), roughness=0.52),
        "entry_door": make_material("Entry_Door_Walnut", (0.36, 0.27, 0.21, 1.0), roughness=0.50),
        "brass": make_material("Hardware_Brass", (0.78, 0.64, 0.35, 1.0), roughness=0.24, metallic=0.88),
        "glass": make_material("Arch_Glass", (0.88, 0.93, 0.96, 1.0), roughness=0.06, metallic=0.10, alpha=0.22),
        "plinth": make_material("Maquette_Plinth", (0.84, 0.81, 0.77, 1.0), roughness=0.86),
        "cabinet": make_material("Cabinet_Matte", (0.93, 0.91, 0.88, 1.0), roughness=0.50),
        "wardrobe": make_material("Wardrobe_Matte", (0.88, 0.86, 0.82, 1.0), roughness=0.55),
        "stone": make_material("Stone_Top", (0.86, 0.84, 0.80, 1.0), roughness=0.30),
        "ceramic": make_material("Ceramic_White", (0.97, 0.97, 0.96, 1.0), roughness=0.16),
        "chrome": make_material("Fixture_Chrome", (0.86, 0.88, 0.90, 1.0), roughness=0.14, metallic=0.92),
        "dark": make_material("Fixture_Dark", (0.19, 0.19, 0.18, 1.0), roughness=0.36, metallic=0.25),
        "mirror": make_material("Bath_Mirror", (0.90, 0.93, 0.95, 1.0), roughness=0.06, metallic=0.94),
        "led_warm": make_material("LED_Warm", (1.0, 0.92, 0.78, 1.0), roughness=0.2, emission=(1.0, 0.86, 0.64, 1.0), emission_strength=2.6),
        "rug_living": make_material("Rug_Living_Wool", (0.83, 0.80, 0.75, 1.0), roughness=0.96),
        "rug_master": make_material("Rug_Master_Wool", (0.88, 0.85, 0.80, 1.0), roughness=0.96),
        "curtain": make_material("Curtain_Linen", (0.80, 0.77, 0.72, 1.0), roughness=0.92),
        "sheer": make_material("Curtain_Sheer", (0.98, 0.97, 0.94, 1.0), roughness=0.88, alpha=0.40, emission=(1.0, 0.96, 0.90, 1.0), emission_strength=0.14),
        "terracotta_pot": make_material("Plant_Pot", (0.76, 0.69, 0.62, 1.0), roughness=0.84),
        "leaf": make_material("Plant_Leaf", (0.28, 0.44, 0.27, 1.0), roughness=0.46),
        "art_canvas": make_material("Art_Canvas", (0.84, 0.78, 0.70, 1.0), roughness=0.88),
    }

    # 10 个独立房间地面网格（既可按大区统一换材，也可单击任意单间独立定制不同地板材质！）
    room_floor_defs = [
        ("Floor_living", [(0.0, 5.38, 6.70, 10.12), (5.83, 4.32, 7.38, 5.38), (6.70, 5.38, 7.80, 6.45)], mats["floor"]),
        ("Floor_dining", [(0.0, 3.04, 2.96, 5.38)], mats["floor"]),
        ("Floor_foyer", [(0.0, 1.89, 2.96, 3.04)], mats["floor"]),
        ("Floor_bed1", [(2.96, 2.37, 5.83, 5.38)], mats["bed_floor"]),
        ("Floor_bed2", [(7.38, 2.37, 10.13, 5.38)], mats["bed_floor"]),
        ("Floor_master", [(6.70, 7.61, 10.13, 11.67), (6.70, 6.45, 7.80, 7.61)], mats["bed_floor"]),
        ("Floor_kitchen", [(0.0, 0.0, 2.96, 1.89)], mats["wet_floor"]),
        ("Floor_guestBath", [(5.83, 2.37, 7.38, 4.32)], mats["wet_floor"]),
        ("Floor_masterBath", [(7.80, 5.38, 10.13, 7.61)], mats["wet_floor"]),
        ("Floor_balcony", [(0.0, 10.12, 6.70, 11.67)], mats["wet_floor"]),
    ]
    for fname, fzones, fmat in room_floor_defs:
        build_floor_object(fname, fzones, fmat, arch_col)
    if is_full:
        build_floor_object(
            "Ceiling",
            [(0.0, 0.0, 2.96, 2.37), (0.0, 2.37, 10.13, 11.67)],
            mats["ceiling"],
            arch_col,
            z_level=FULL_HEIGHT,
            flip=True,
        )
        build_ceiling_lighting(mats, arch_col)

    build_walls_and_details(wall_height, is_full, mats, arch_col)
    build_fixtures_and_plinth(is_full, mats, fix_col)
    build_wardrobes_and_staging(is_full, mats, fix_col)
    add_anchor_empties(anchor_col)


ROOM_FLOOR_MESH_NAMES = (
    "Floor_living", "Floor_dining", "Floor_foyer",
    "Floor_bed1", "Floor_bed2", "Floor_master",
    "Floor_kitchen", "Floor_guestBath", "Floor_masterBath", "Floor_balcony",
)


def setup_lightmap_uvs():
    """为 10 间房独立地面 + 天花 + 墙面生成零重叠第二套 UV（UVLightmap -> glTF TEXCOORD_1）：
    - 10 个房间地面精确映射至左下象限 [0.01..0.49, 0.01..0.49]
    - 天花（Ceiling）精确映射至右下象限 [0.51..0.99, 0.01..0.49]
    - 全屋墙面（Wall）自动展开并紧凑排布至上半区 [0.01..0.99, 0.51..0.99]
    """
    for name in ROOM_FLOOR_MESH_NAMES:
        obj = bpy.data.objects.get(name)
        if not obj:
            continue
        mesh = obj.data
        uv2 = mesh.uv_layers.new(name="UVLightmap")
        for poly in mesh.polygons:
            for li in poly.loop_indices:
                v = mesh.vertices[mesh.loops[li].vertex_index].co
                bp_x = v.x + WIDTH / 2.0
                bp_z = DEPTH / 2.0 - v.y
                u = 0.01 + (bp_x / WIDTH) * 0.48
                vv = 0.01 + (bp_z / DEPTH) * 0.48
                uv2.data[li].uv = (u, vv)

    ceil_obj = bpy.data.objects.get("Ceiling")
    if ceil_obj:
        mesh = ceil_obj.data
        uv2 = mesh.uv_layers.new(name="UVLightmap")
        for poly in mesh.polygons:
            for li in poly.loop_indices:
                v = mesh.vertices[mesh.loops[li].vertex_index].co
                bp_x = v.x + WIDTH / 2.0
                bp_z = DEPTH / 2.0 - v.y
                u = 0.51 + (bp_x / WIDTH) * 0.48
                vv = 0.01 + (bp_z / DEPTH) * 0.48
                uv2.data[li].uv = (u, vv)

    wall_obj = bpy.data.objects.get("Wall")
    if wall_obj:
        mesh = wall_obj.data
        uv2 = mesh.uv_layers.new(name="UVLightmap")
        mesh.uv_layers.active = uv2
        bpy.ops.object.select_all(action="DESELECT")
        wall_obj.select_set(True)
        bpy.context.view_layer.objects.active = wall_obj
        bpy.ops.object.mode_set(mode="EDIT")
        bpy.ops.mesh.select_all(action="SELECT")
        bpy.ops.uv.smart_project(angle_limit=math.radians(66.0), island_margin=0.012, scale_to_bounds=True)
        bpy.ops.object.mode_set(mode="OBJECT")
        uv2_fresh = wall_obj.data.uv_layers["UVLightmap"]
        for d in uv2_fresh.data:
            d.uv = (0.01 + d.uv.x * 0.98, 0.51 + d.uv.y * 0.48)
        wall_obj.data.uv_layers.active_index = 0


def bake_apartment_cycles_maps():
    """利用本地 Blender 5.3 Cycles 光追烘焙：
    1) PASS 1A: 2K 全屋建筑光追 AO 图 (room-ao.jpg，零可删构件残影)
    2) PASS 1B: 1.5K 全屋真实日光/天光/暖光灯槽多反弹 GI 全局照度图 (room-lightmap.jpg)
    3) PASS 2 : 固装与软装暖调顶点 AO
    """
    t0 = time.time()
    os.makedirs(TEXTURES_DIR, exist_ok=True)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.use_denoising = True
    scene.cycles.denoiser = "OPENIMAGEDENOISE"
    scene.cycles.max_bounces = 6
    scene.cycles.diffuse_bounces = 4
    scene.cycles.glossy_bounces = 2

    arch_names = list(ROOM_FLOOR_MESH_NAMES) + ["Ceiling", "Wall"]
    arch_objs = [bpy.data.objects[n] for n in arch_names if n in bpy.data.objects]

    temp_hidden = []
    for hname in ("WindowGlass", "ShowerGlass", "CurtainLivingSheer", "CurtainMasterSheer", "MaquettePlinth"):
        ho = bpy.data.objects.get(hname)
        if ho:
            ho.hide_render = True
            temp_hidden.append(ho)

    removable_decor_names = {
        "WardrobeMaster", "WardrobeMasterHandles",
        "WardrobeBed1", "WardrobeBed1Handles",
        "WardrobeBed2", "WardrobeBed2Handles",
        "LaundryCabinet", "LaundryHandles", "LaundryWasherBody", "LaundryWasherPanels",
        "LaundryWasherRings", "LaundryWasherGlass", "LaundrySinkTop", "LaundrySinkChrome", "LaundryLED",
        "EntryShoeCabinet", "EntryMat",
        "KitchenCabinets", "KitchenCountertops", "KitchenChrome", "KitchenAppliances", "KitchenAccentLEDs",
        "BathVanities", "BathCountertops", "BathCeramics", "BathChrome", "BathMirrors",
        "LivingSideboard", "LivingSideboardTop", "LivingSideboardCoffee",
        "BalconyTableStools", "BalconyTableLegs",
        "TvFeatureSlats", "TvFeaturePanel", "TvAccentLEDs",
        "MasterHeadboardSlats", "MasterHeadboardLED",
        "RugLiving", "RugMaster",
        "CurtainLivingDrapes", "CurtainMasterDrapes",
        "ArtLivingFrame", "ArtLivingCanvas", "ArtFoyerFrame", "ArtFoyerCanvas",
    }
    decor_hidden = []
    for obj in bpy.data.objects:
        if obj in temp_hidden:
            continue
        if obj.name in removable_decor_names or obj.get("is_polyhaven"):
            obj.hide_render = True
            decor_hidden.append(obj)

    for obj in arch_objs:
        uv2 = obj.data.uv_layers.get("UVLightmap")
        if uv2:
            obj.data.uv_layers.active = uv2

    saved_mats = {obj: list(obj.data.materials) for obj in arch_objs}

    # ---------- PASS 1A: 2048x2048 零噪点光追环境光遮蔽图 (room-ao.jpg) ----------
    tex_size = 2048
    ao_img = bpy.data.images.new("RoomAO", width=tex_size, height=tex_size, alpha=False)
    ao_mat = bpy.data.materials.new("_RoomAOBake")
    ao_mat.use_nodes = True
    nt = ao_mat.node_tree
    nt.nodes.clear()
    n_ao = nt.nodes.new("ShaderNodeAmbientOcclusion")
    n_ao.samples = 16
    n_ao.inputs["Distance"].default_value = 1.65
    n_mix = nt.nodes.new("ShaderNodeMix")
    n_mix.data_type = "RGBA"
    n_mix.inputs["A"].default_value = (0.14, 0.12, 0.10, 1.0)
    n_mix.inputs["B"].default_value = (1.0, 1.0, 1.0, 1.0)
    n_em = nt.nodes.new("ShaderNodeEmission")
    n_out = nt.nodes.new("ShaderNodeOutputMaterial")
    n_tex = nt.nodes.new("ShaderNodeTexImage")
    n_tex.image = ao_img
    nt.links.new(n_ao.outputs["AO"], n_mix.inputs["Factor"])
    nt.links.new(n_mix.outputs["Result"], n_em.inputs["Color"])
    nt.links.new(n_em.outputs["Emission"], n_out.inputs["Surface"])
    nt.nodes.active = n_tex

    scene.cycles.samples = 24
    scene.render.bake.target = "IMAGE_TEXTURES"
    scene.render.bake.margin = 14
    for idx, obj in enumerate(arch_objs):
        obj.data.materials.clear()
        obj.data.materials.append(ao_mat)
        bpy.ops.object.select_all(action="DESELECT")
        obj.select_set(True)
        bpy.context.view_layer.objects.active = obj
        scene.render.bake.use_clear = (idx == 0)
        bpy.ops.object.bake(type="EMIT")

    ao_path = os.path.join(TEXTURES_DIR, "room-ao.jpg")
    scene.render.image_settings.file_format = "JPEG"
    scene.render.image_settings.quality = 92
    ao_img.save_render(ao_path, scene=scene)
    print(f"  [Cycles] 已烘焙 2K 全屋光追 AO 贴图：{ao_path} ({os.path.getsize(ao_path) // 1024} KB, {time.time() - t0:.1f}s)")

    # ---------- PASS 1B: 1536x1536 Cycles 物理光追多反弹日光 GI 照度图 (room-lightmap.jpg) ----------
    t_gi = time.time()
    gi_size = 1536
    gi_img = bpy.data.images.new("RoomGI", width=gi_size, height=gi_size, alpha=False, float_buffer=True)

    # 设置真实自然天光环境 + 南偏西 35° 斜射暖太阳光（从 6.7m 阳台窗与主卧窗自然斜照室内并暖色反弹至天花）
    world = scene.world
    world.use_nodes = True
    wnt = world.node_tree
    wnt.nodes.clear()
    w_bg = wnt.nodes.new("ShaderNodeBackground")
    w_bg.inputs["Color"].default_value = (0.76, 0.85, 0.96, 1.0)
    w_bg.inputs["Strength"].default_value = 1.85
    w_out = wnt.nodes.new("ShaderNodeOutputWorld")
    wnt.links.new(w_bg.outputs["Background"], w_out.inputs["Surface"])

    sun_data = bpy.data.lights.new("_BakeSun", type="SUN")
    sun_data.energy = 3.8
    sun_data.color = (1.0, 0.92, 0.78)
    sun_data.angle = math.radians(7.5)
    sun_obj = bpy.data.objects.new("_BakeSun", sun_data)
    scene.collection.objects.link(sun_obj)
    # 光线沿 -Z_bl? Blender: 南在 -Y_bl，北在 +Y_bl；让太阳从西南 (-X, -Y, +Z) 射向东北 (+X, +Y, -Z)
    sun_obj.rotation_euler = (math.radians(52.0), math.radians(14.0), math.radians(-26.0))

    # 柔和室内灯槽与北侧过道间补面积光，避免北厨卫与玄关死黑同时保持层次对比
    fill_lights = []
    for lname, bx, bz, h, energy, sz, col_rgb in (
        ("_GiHall", 2.0, 4.2, 2.72, 24.0, 1.4, (1.0, 0.93, 0.84)),
        ("_GiBed1", 4.4, 3.9, 2.72, 18.0, 1.2, (0.95, 0.96, 1.0)),
        ("_GiBed2", 8.7, 3.9, 2.72, 18.0, 1.2, (0.95, 0.96, 1.0)),
        ("_GiKit", 1.5, 1.0, 2.72, 16.0, 1.0, (0.98, 0.97, 0.94)),
        ("_GiMBath", 8.9, 6.5, 2.72, 14.0, 0.9, (0.96, 0.97, 1.0)),
        ("_GiGBath", 6.6, 3.3, 2.72, 10.0, 0.7, (0.96, 0.97, 1.0)),
    ):
        ld = bpy.data.lights.new(lname, type="AREA")
        ld.energy = energy
        ld.size = sz
        ld.color = col_rgb
        lo = bpy.data.objects.new(lname, ld)
        lo.location = bp_to_bl(bx, bz, h)
        scene.collection.objects.link(lo)
        fill_lights.append((lo, ld))

    def make_gi_bounce_mat(name, bounce_rgb):
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        mnt = m.node_tree
        mnt.nodes.clear()
        bsdf = mnt.nodes.new("ShaderNodeBsdfPrincipled")
        bsdf.inputs["Base Color"].default_value = (*bounce_rgb, 1.0)
        bsdf.inputs["Roughness"].default_value = 0.95
        out = mnt.nodes.new("ShaderNodeOutputMaterial")
        tex = mnt.nodes.new("ShaderNodeTexImage")
        tex.image = gi_img
        mnt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
        mnt.nodes.active = tex
        return m

    gi_mats = {
        "wall": make_gi_bounce_mat("_GiWall", (0.82, 0.80, 0.76)),
        "ceiling": make_gi_bounce_mat("_GiCeiling", (0.86, 0.85, 0.83)),
        "floor_main": make_gi_bounce_mat("_GiFloorMain", (0.64, 0.58, 0.50)),
        "floor_bed": make_gi_bounce_mat("_GiFloorBed", (0.52, 0.42, 0.31)),
        "floor_wet": make_gi_bounce_mat("_GiFloorWet", (0.66, 0.64, 0.60)),
    }

    for obj in arch_objs:
        obj.data.materials.clear()
        if obj.name == "Wall":
            obj.data.materials.append(gi_mats["wall"])
        elif obj.name == "Ceiling":
            obj.data.materials.append(gi_mats["ceiling"])
        elif obj.name in ("Floor_bed1", "Floor_bed2", "Floor_master"):
            obj.data.materials.append(gi_mats["floor_bed"])
        elif obj.name in ("Floor_kitchen", "Floor_guestBath", "Floor_masterBath", "Floor_balcony"):
            obj.data.materials.append(gi_mats["floor_wet"])
        else:
            obj.data.materials.append(gi_mats["floor_main"])

    scene.cycles.samples = 40
    scene.render.bake.target = "IMAGE_TEXTURES"
    scene.render.bake.margin = 12
    scene.render.bake.use_pass_direct = True
    scene.render.bake.use_pass_indirect = True
    scene.render.bake.use_pass_color = False

    for idx, obj in enumerate(arch_objs):
        bpy.ops.object.select_all(action="DESELECT")
        obj.select_set(True)
        bpy.context.view_layer.objects.active = obj
        scene.render.bake.use_clear = (idx == 0)
        bpy.ops.object.bake(type="DIFFUSE", pass_filter={"DIRECT", "INDIRECT"})

    gi_path = os.path.join(TEXTURES_DIR, "room-lightmap.jpg")
    old_vt = scene.view_settings.view_transform
    old_exp = scene.view_settings.exposure
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.exposure = -0.35
    scene.render.image_settings.file_format = "JPEG"
    scene.render.image_settings.quality = 90
    gi_img.save_render(gi_path, scene=scene)
    scene.view_settings.view_transform = old_vt
    scene.view_settings.exposure = old_exp
    print(f"  [Cycles] 已烘焙 1.5K 全屋光追日光 GI 光照图：{gi_path} ({os.path.getsize(gi_path) // 1024} KB, {time.time() - t_gi:.1f}s)")

    # 清理临时烘焙灯光与材质
    bpy.data.objects.remove(sun_obj, do_unlink=True)
    bpy.data.lights.remove(sun_data)
    for lo, ld in fill_lights:
        bpy.data.objects.remove(lo, do_unlink=True)
        bpy.data.lights.remove(ld)
    for gm in gi_mats.values():
        bpy.data.materials.remove(gm)
    bpy.data.images.remove(gi_img)

    # 恢复原材质、恢复第 0 套 UV
    for obj, orig in saved_mats.items():
        obj.data.materials.clear()
        for m in orig:
            obj.data.materials.append(m)
        obj.data.uv_layers.active_index = 0

    for do in decor_hidden:
        do.hide_render = False

    # ---------- PASS 2: 为固装与软装烘焙暖调顶点 AO ----------
    prop_names = [
        "WardrobeMaster", "WardrobeBed1", "WardrobeBed2", "LaundryCabinet",
        "EntryShoeCabinet", "KitchenCabinets", "BathVanities",
        "LivingSideboard", "BalconyTableStools",
        "TvFeatureSlats", "MasterHeadboardSlats",
        "CurtainLivingDrapes", "CurtainMasterDrapes",
        "RugLiving", "RugMaster",
        "Baseboards", "CeilingCoves", "DoorFrames", "DoorLeaves",
    ]
    prop_objs = [bpy.data.objects[n] for n in prop_names if n in bpy.data.objects]
    prop_saved = {}
    for obj in prop_objs:
        ca = obj.data.color_attributes.new("AO", "BYTE_COLOR", "CORNER")
        obj.data.color_attributes.active_color = ca
        obj.data.color_attributes.render_color_index = 0
        prop_saved[obj] = list(obj.data.materials)
        obj.data.materials.clear()
        obj.data.materials.append(ao_mat)

    if prop_objs:
        scene.cycles.samples = 16
        scene.render.bake.target = "VERTEX_COLORS"
        bpy.ops.object.select_all(action="DESELECT")
        for obj in prop_objs:
            obj.select_set(True)
        bpy.context.view_layer.objects.active = prop_objs[0]
        bpy.ops.object.bake(type="EMIT")

    for obj, orig in prop_saved.items():
        obj.data.materials.clear()
        for m in orig:
            obj.data.materials.append(m)

    for ho in temp_hidden:
        ho.hide_render = False

    bpy.data.materials.remove(ao_mat)
    bpy.data.images.remove(ao_img)


def export_glb(filepath: str):
    os.makedirs(os.path.dirname(filepath), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=filepath,
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_normals=True,
        export_texcoords=True,
        export_materials="EXPORT",
        export_vertex_color="ACTIVE",
        export_image_format="JPEG",
        export_image_quality=82,
        export_draco_mesh_compression_enable=True,
        export_draco_mesh_compression_level=6,
    )


def main():
    os.makedirs(MODELS_DIR, exist_ok=True)
    os.makedirs(BLENDER_DIR, exist_ok=True)

    build_apartment_scene(FULL_HEIGHT, is_full=True)
    setup_lightmap_uvs()
    bake_apartment_cycles_maps()
    blend_path = os.path.join(BLENDER_DIR, "apartment-source.blend")
    bpy.ops.wm.save_as_mainfile(filepath=blend_path)
    full_glb = os.path.join(MODELS_DIR, "room.glb")
    export_glb(full_glb)

    build_apartment_scene(CUTAWAY_HEIGHT, is_full=False)
    setup_lightmap_uvs()
    cutaway_glb = os.path.join(MODELS_DIR, "room-cutaway.glb")
    export_glb(cutaway_glb)

    print(f"[home-decor-3d] 已生成精装工程：{blend_path}")
    print(f"[home-decor-3d] 完整层高模型：{full_glb} ({os.path.getsize(full_glb) // 1024} KB)")
    print(f"[home-decor-3d] 矮墙剖视模型：{cutaway_glb} ({os.path.getsize(cutaway_glb) // 1024} KB)")


if __name__ == "__main__":
    main()
