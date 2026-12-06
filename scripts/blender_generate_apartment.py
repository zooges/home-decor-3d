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

    walls_spec = [
        ("ext-west", 0.0, 0.0, 0.0, 11.67, 0.18, "ext", (1, 0), [("door", 1.98, 2.94, 0.0, 2.15, "entry")]),
        ("ext-kitchen-north", 0.0, 0.0, 2.96, 0.0, 0.18, "ext", (0, 1), [("window", 0.88, 2.08, 0.96, 2.24, "")]),
        ("ext-kitchen-east", 2.96, 0.0, 2.96, 2.46, 0.18, "ext", (-1, 0), []),
        (
            "ext-main-north",
            2.87,
            2.37,
            10.13,
            2.37,
            0.18,
            "ext",
            (0, 1),
            [
                ("window", 0.77, 2.25, 0.72, 2.40, ""),
                ("window", 3.31, 4.11, 1.15, 2.30, ""),
                ("window", 5.11, 6.63, 0.72, 2.40, ""),
            ],
        ),
        ("ext-east", 10.13, 2.37, 10.13, 11.67, 0.18, "ext", (-1, 0), [("window", 3.74, 4.50, 1.15, 2.30, "")]),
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
                ("window", 0.78, 6.56, 0.35, 2.62, "south_pano"),
                ("window", 6.92, 9.88, 0.45, 2.58, "south_pano"),
            ],
        ),
        # 内隔墙（所有拐角按半墙厚精确包角严丝合缝，消除墙与墙之间缝隙）
        ("int-kitchen-south", 0.09, 1.89, 2.87, 1.89, 0.12, "int", (0, 0), [("arch", 0.53, 2.13, 0.0, 2.20, "")]),
        ("int-bed1-west", 2.96, 2.46, 2.96, 5.44, 0.12, "int", (0, 0), []),
        ("int-bed1-south", 2.90, 5.38, 5.89, 5.38, 0.12, "int", (0, 0), [("door", 1.82, 2.74, 0.0, 2.12, "ajar_north")]),
        ("int-bed1-east", 5.83, 2.46, 5.83, 5.44, 0.12, "int", (0, 0), []),
        ("int-gbath-south", 5.83, 4.32, 7.44, 4.32, 0.12, "int", (0, 0), [("door", 0.66, 1.42, 0.0, 2.10, "ajar_north")]),
        ("int-gbath-east", 7.38, 2.46, 7.38, 4.38, 0.12, "int", (0, 0), []),
        ("int-bed2-south", 7.38, 5.38, 10.04, 5.38, 0.12, "int", (0, 0), []),
        ("int-mbath-west", 7.80, 5.38, 7.80, 7.67, 0.12, "int", (0, 0), [("door", 1.24, 2.06, 0.0, 2.10, "ajar_east")]),
        ("int-mbath-south", 7.74, 7.61, 10.04, 7.61, 0.12, "int", (0, 0), []),
        ("int-master-west", 6.70, 6.45, 6.70, 11.58, 0.14, "int", (0, 0), []),
        ("int-balcony-left", 0.09, 10.12, 0.86, 10.12, 0.14, "int", (0, 0), []),
        ("int-balcony-right", 6.24, 10.12, 6.70, 10.12, 0.14, "int", (0, 0), []),
    ]

    ext_inner_clamps = {
        "ext-west": (0.09, 11.58),
        "ext-kitchen-north": (0.09, 2.87),
        "ext-kitchen-east": (0.09, 2.46),
        "ext-main-north": (2.87, 10.04),
        "ext-east": (2.46, 11.58),
        "ext-south": (0.09, 10.04),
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
            sign = inward_n[1] if is_horiz else inward_n[0]
            face_c = fixed_c + sign * half_t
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
                if tag == "south_pano":
                    sill_c = fixed_c - half_t
                    p1 = bp_to_bl(abs_s - 0.02, sill_c - 0.05, vis_bot - 0.03)
                    p2 = bp_to_bl(abs_e + 0.02, sill_c + 0.04, vis_bot + 0.015)
                    add_box_mesh(bm_win_sill, p1.x, p1.y, vis_bot - 0.03, p2.x, p2.y, vis_bot + 0.015, bevel_width=0.004)
                    add_vertical_face_on_wall(bm_win_glass, True, sill_c + 0.02, abs_s, abs_e, vis_bot + 0.015, vis_top, -1)
                else:
                    ft = thickness * 0.55
                    if is_horiz:
                        p1 = bp_to_bl(abs_s - 0.03, fixed_c + half_t + 0.03, vis_bot - 0.02)
                        p2 = bp_to_bl(abs_e + 0.03, fixed_c - half_t - 0.01, vis_bot + 0.02)
                    else:
                        p1 = bp_to_bl(fixed_c - half_t - 0.03, abs_e + 0.03, vis_bot - 0.02)
                        p2 = bp_to_bl(fixed_c + half_t + 0.01, abs_s - 0.03, vis_bot + 0.02)
                    add_box_mesh(bm_win_sill, p1.x, p1.y, vis_bot - 0.02, p2.x, p2.y, vis_bot + 0.02, bevel_width=0.005)

                    def add_mullion(ms0, ms1, mh0, mh1):
                        if is_horiz:
                            q1 = bp_to_bl(ms0, fixed_c + ft / 2.0, mh0)
                            q2 = bp_to_bl(ms1, fixed_c - ft / 2.0, mh1)
                        else:
                            q1 = bp_to_bl(fixed_c - ft / 2.0, ms1, mh0)
                            q2 = bp_to_bl(fixed_c + ft / 2.0, ms0, mh1)
                        add_box_mesh(bm_win_frame, q1.x, q1.y, mh0, q2.x, q2.y, mh1, bevel_width=0.004)

                    add_mullion(abs_s, abs_s + 0.045, vis_bot + 0.02, vis_top)
                    add_mullion(abs_e - 0.045, abs_e, vis_bot + 0.02, vis_top)
                    if wall_height >= op_t - 0.02:
                        add_mullion(abs_s, abs_e, vis_top - 0.045, vis_top)
                    if abs_e - abs_s > 1.1:
                        mid = (abs_s + abs_e) / 2.0
                        add_mullion(mid - 0.016, mid + 0.016, vis_bot + 0.02, vis_top)
                    if is_horiz:
                        g1 = bp_to_bl(abs_s + 0.04, fixed_c + 0.006, vis_bot + 0.02)
                        g2 = bp_to_bl(abs_e - 0.04, fixed_c - 0.006, vis_top - 0.02)
                    else:
                        g1 = bp_to_bl(fixed_c - 0.006, abs_e - 0.04, vis_bot + 0.02)
                        g2 = bp_to_bl(fixed_c + 0.006, abs_s + 0.04, vis_top - 0.02)
                    add_box_mesh(bm_win_glass, g1.x, g1.y, vis_bot + 0.02, g2.x, g2.y, vis_top - 0.02)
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
                    add_vertical_face_on_wall(bm_entry_door, False, fixed_c + half_t - 0.01, abs_s + 0.04, abs_e - 0.04, 0.0, vis_top - 0.04, +1)
                if is_full and tag in ("ajar_north", "ajar_east"):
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
                    elif tag == "ajar_east":
                        hinge = bp_to_bl(fixed_c, abs_s + 0.04, 0.0)
                        res = bmesh.ops.create_cube(bm_door_leaf, size=1.0)
                        verts = res["verts"]
                        m_local = Matrix.Translation((door_t / 2.0, -door_w / 2.0, door_h / 2.0)) @ Matrix.Diagonal((door_t, door_w, door_h, 1.0))
                        bmesh.ops.transform(bm_door_leaf, matrix=Matrix.Translation(hinge) @ Matrix.Rotation(angle, 4, "Z") @ m_local, verts=verts)
                        h_pos = Matrix.Translation(hinge) @ Matrix.Rotation(angle, 4, "Z") @ Vector((door_t + 0.03, -(door_w - 0.09), 1.02))
                        add_box_mesh(bm_brass, h_pos.x - 0.015, h_pos.y - 0.02, h_pos.z - 0.012, h_pos.x + 0.015, h_pos.y + 0.06, h_pos.z + 0.012, bevel_width=0.003)

    for b in (bm_baseboard, bm_win_sill, bm_door_frame, bm_door_leaf, bm_entry_door):
        apply_meter_box_uv(b, tile_scale=1.2)

    finalize_bmesh_object("Wall", bm_wall, mats["wall"], arch_col)
    finalize_bmesh_object("WallTopCap", bm_top_cap, mats["top_cap"], arch_col)
    finalize_bmesh_object("Baseboards", bm_baseboard, mats["baseboard"], arch_col)
    finalize_bmesh_object("WindowFrames", bm_win_frame, mats["bronze"], arch_col)
    finalize_bmesh_object("WindowSills", bm_win_sill, mats["oak"], arch_col)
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
        (0.09, 1.96, 0.34, 10.12, 2.76, 2.90),
        (6.38, 6.48, 6.62, 10.12, 2.76, 2.90),
        (2.96, 5.44, 5.83, 5.68, 2.76, 2.90),
        (0.34, 1.96, 0.39, 10.12, 2.81, 2.90),
        (6.33, 6.48, 6.38, 10.12, 2.81, 2.90),
        (7.80, 7.68, 10.04, 7.92, 2.76, 2.90),
        (9.80, 7.92, 10.04, 11.58, 2.76, 2.90),
        (6.77, 7.92, 7.01, 11.58, 2.76, 2.90),
    ]
    for x1, z1, x2, z2, h0, h1 in cove_strips:
        p1 = bp_to_bl(x1, z2, h0)
        p2 = bp_to_bl(x2, z1, h1)
        add_box_mesh(bm_cove, p1.x, p1.y, h0, p2.x, p2.y, h1, bevel_width=0.004)

    # 隐藏暖光 LED 灯带（客厅东西侧 + 主卧床头侧）
    led_strips = [
        (0.39, 5.80, 0.42, 9.95, 2.825, 2.845),
        (6.30, 6.60, 6.33, 9.95, 2.825, 2.845),
        (9.76, 8.05, 9.80, 11.40, 2.825, 2.845),
    ]
    for x1, z1, x2, z2, h0, h1 in led_strips:
        p1 = bp_to_bl(x1, z2, h0)
        p2 = bp_to_bl(x2, z1, h1)
        add_box_mesh(bm_led, p1.x, p1.y, h0, p2.x, p2.y, h1)

    # 嵌入式防眩射灯点位
    downlight_pts = [
        (2.4, 6.6), (4.5, 6.6), (2.4, 9.2), (4.5, 9.2),
        (5.9, 7.2), (5.9, 8.4), (5.9, 9.5),  # 电视墙洗墙射灯
        (1.5, 2.5), (6.4, 4.9),              # 玄关与过道
        (8.6, 8.6), (8.6, 10.4),             # 主卧
    ]
    for dx, dz in downlight_pts:
        c = bp_to_bl(dx, dz, 2.892)
        bmesh.ops.create_cone(bm_bezel, cap_ends=True, cap_tris=False, segments=20, radius1=0.048, radius2=0.048, depth=0.012, matrix=Matrix.Translation(c))
        bmesh.ops.create_cone(bm_led, cap_ends=True, cap_tris=False, segments=16, radius1=0.032, radius2=0.032, depth=0.006, matrix=Matrix.Translation((c.x, c.y, 2.883)))

    # 南向阳台与主卧暗藏窗帘盒（遮蔽窗帘轨，提升真实精装细节）
    for cx0, cx1 in ((0.76, 6.58), (6.82, 9.98)):
        q1, q2 = bp_to_bl(cx0, 11.30, 2.76), bp_to_bl(cx1, 11.18, 2.90)
        add_box_mesh(bm_cove, q1.x, q1.y, 2.76, q2.x, q2.y, 2.90, bevel_width=0.004)

    finalize_bmesh_object("CeilingCoves", bm_cove, mats["baseboard"], arch_col)
    finalize_bmesh_object("CoveLEDs", bm_led, mats["led_warm"], arch_col)
    finalize_bmesh_object("DownlightBezels", bm_bezel, mats["dark"], arch_col, smooth=True)
    bm_brass.free()


def build_wardrobes_and_staging(is_full: bool, mats, fix_col):
    """通顶定制衣柜、阳台洗烘柜、大幅羊毛地毯、南向褶皱落地窗帘、大型室内绿植与极简挂画"""
    bm_wardrobe = bmesh.new()
    bm_handle = bmesh.new()
    bm_rug_living = bmesh.new()
    bm_rug_master = bmesh.new()
    bm_curtain = bmesh.new()
    bm_sheer = bmesh.new()
    bm_pot = bmesh.new()
    bm_trunk = bmesh.new()
    bm_leaf = bmesh.new()
    bm_frame = bmesh.new()
    bm_art = bmesh.new()
    bm_washer = bmesh.new()
    bm_washer_glass = bmesh.new()

    wh = 2.74 if is_full else 1.32

    # 1. 全屋三间卧室一门到顶通顶定制衣柜（含精致门缝与长条拉手）
    def add_wardrobe_run(x1, z1, x2, z2, doors, handle_face):
        # handle_face: 'east' (+bpX), 'west' (-bpX)
        dz = (z2 - z1) / doors
        for i in range(doors):
            sz0 = z1 + i * dz + 0.005
            sz1 = z1 + (i + 1) * dz - 0.005
            p1, p2 = bp_to_bl(x1, sz1, 0.02), bp_to_bl(x2, sz0, wh)
            add_box_mesh(bm_wardrobe, p1.x, p1.y, 0.02, p2.x, p2.y, wh, bevel_width=0.006)
            # 极简金属长拉手
            hx = x2 + 0.008 if handle_face == "east" else x1 - 0.008
            hz = sz0 + 0.06 if i % 2 == 1 else sz1 - 0.06
            hp = bp_to_bl(hx, hz, 0.0)
            h_top = min(1.55, wh - 0.14)
            add_box_mesh(bm_handle, hp.x - 0.008, hp.y - 0.008, 0.78, hp.x + 0.008, hp.y + 0.008, h_top, bevel_width=0.002)

    # 主卧西墙通顶衣柜（5 门，2.90m 宽）
    add_wardrobe_run(6.77, 8.05, 7.33, 10.95, 5, "east")
    # 次卧1 东墙通顶衣柜（3 门，1.85m 宽）
    add_wardrobe_run(5.22, 2.52, 5.76, 4.38, 3, "west")
    # 次卧2 西墙通顶衣柜（3 门，1.65m 宽）
    add_wardrobe_run(7.45, 2.52, 7.97, 4.18, 3, "east")

    # 2. 阳台西侧洗烘一体机柜（bpX: 0.12..0.82, bpZ: 10.22..11.48）
    w1, w2 = bp_to_bl(0.12, 11.46, 0.0), bp_to_bl(0.80, 10.22, min(2.32, wh))
    add_box_mesh(bm_wardrobe, w1.x, w1.y, 0.0, w2.x, w2.y, min(2.32, wh), bevel_width=0.008)
    # 洗衣机/烘干机深色圆形视窗
    for wz in (0.48, 1.24):
        if wz + 0.25 > wh:
            continue
        wc = bp_to_bl(0.81, 10.84, wz)
        bmesh.ops.create_cone(
            bm_washer_glass,
            cap_ends=True,
            cap_tris=False,
            segments=28,
            radius1=0.22,
            radius2=0.22,
            depth=0.03,
            matrix=Matrix.Translation(wc) @ Matrix.Rotation(math.pi / 2.0, 4, "Y"),
        )
        bmesh.ops.create_cone(
            bm_washer,
            cap_ends=True,
            cap_tris=False,
            segments=28,
            radius1=0.245,
            radius2=0.245,
            depth=0.018,
            matrix=Matrix.Translation((wc.x - 0.006, wc.y, wc.z)) @ Matrix.Rotation(math.pi / 2.0, 4, "Y"),
        )

    # 3. 客厅大幅羊毛编织地毯（2.80m × 3.30m，位于西侧电视会客区）+ 主卧床底编织地毯
    r1, r2 = bp_to_bl(0.88, 9.90, 0.002), bp_to_bl(3.68, 6.60, 0.016)
    add_box_mesh(bm_rug_living, r1.x, r1.y, 0.002, r2.x, r2.y, 0.016, bevel_width=0.005)
    mr1, mr2 = bp_to_bl(7.65, 10.95, 0.002), bp_to_bl(9.95, 8.35, 0.014)
    add_box_mesh(bm_rug_master, mr1.x, mr1.y, 0.002, mr2.x, mr2.y, 0.014, bevel_width=0.004)

    # 4. 南向落地全高褶皱窗帘（仅完整层高，单面朝室内免遮挡南向鸟瞰）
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
                    # 绕序朝向室内北侧 (+Y_bl)，从南外侧看自动背面剔除
                    face = bm.faces.new((v_bot, prev_bot, prev_top, v_top))
                    u0 = (i - 1) / steps * 2.0
                    u1 = i / steps * 2.0
                    for loop, uv in zip(face.loops, [(u1, 0), (u0, 0), (u0, 2.5), (u1, 2.5)]):
                        loop[uv_layer].uv = uv
                prev_bot, prev_top = v_bot, v_top

        # 阳台两侧棉麻布帘 + 居中柔光透光纱帘（齐平 2.76m 窗帘盒底）
        add_pleated_curtain(bm_curtain, 0.80, 1.55, 11.40, 0.02, 2.76, 7, 0.048)
        add_pleated_curtain(bm_curtain, 5.75, 6.52, 11.40, 0.02, 2.76, 7, 0.048)
        add_pleated_curtain(bm_sheer, 1.48, 5.82, 11.48, 0.03, 2.76, 22, 0.022)
        # 主卧两侧暖灰遮光布帘 + 居中白纱帘
        add_pleated_curtain(bm_curtain, 6.86, 7.42, 11.40, 0.02, 2.76, 5, 0.045)
        add_pleated_curtain(bm_curtain, 9.38, 9.94, 11.40, 0.02, 2.76, 5, 0.045)
        add_pleated_curtain(bm_sheer, 7.38, 9.42, 11.48, 0.03, 2.76, 12, 0.02)

    # 5. 东墙餐边水吧柜面实拍花艺摆件（落地大型盆栽为独立可拖拽/换款/删除的 3D 家具锚点）
    import_polyhaven_prop("potted_plant_04", fix_col, 0.80, 6.41, 8.75, 0.855, 0.2)
    import_polyhaven_prop("ceramic_vase_01", fix_col, 0.74, 6.41, 8.20, 0.855, 0.0)

    # 6. 极简实木框装饰画 + 客厅东墙悬浮餐边水吧柜（紧邻沙发后餐桌）+ 西墙独立可编辑电视背景墙 + 阳台休闲桌椅
    bm_sideboard = bmesh.new()
    bm_sideboard_top = bmesh.new()
    bm_switches = bmesh.new()
    bm_feature_slats = bmesh.new()
    bm_tv_panel = bmesh.new()
    bm_accent_led = bmesh.new()

    # 客厅东墙悬浮餐边水吧柜（餐桌移至沙发后方，水吧边柜靠东墙 bpX: 6.20..6.61, bpZ: 6.85..9.65）
    for i in range(4):
        sz0 = 6.85 + i * 0.70 + 0.005
        sz1 = 6.85 + (i + 1) * 0.70 - 0.005
        s1, s2 = bp_to_bl(6.22, sz1, 0.16), bp_to_bl(6.60, sz0, 0.82)
        add_box_mesh(bm_sideboard, s1.x, s1.y, 0.16, s2.x, s2.y, 0.82, bevel_width=0.006)
    st1, st2 = bp_to_bl(6.20, 9.66, 0.82), bp_to_bl(6.62, 6.84, 0.855)
    add_box_mesh(bm_sideboard_top, st1.x, st1.y, 0.82, st2.x, st2.y, 0.855, bevel_width=0.005)
    cm1, cm2 = bp_to_bl(6.28, 7.52, 0.855), bp_to_bl(6.54, 7.20, 1.15)
    add_box_mesh(bm_washer_glass, cm1.x, cm1.y, 0.855, cm2.x, cm2.y, 1.15, bevel_width=0.01)

    # 阳台休闲区圆几 + 2 把圆弧实木阳台休闲凳
    bc = bp_to_bl(4.85, 10.86, 0.0)
    bmesh.ops.create_cone(bm_sideboard, cap_ends=True, cap_tris=False, segments=32, radius1=0.30, radius2=0.30, depth=0.032, matrix=Matrix.Translation((bc.x, bc.y, 0.56)))
    bmesh.ops.create_cone(bm_handle, cap_ends=True, cap_tris=False, segments=16, radius1=0.025, radius2=0.025, depth=0.54, matrix=Matrix.Translation((bc.x, bc.y, 0.27)))
    bmesh.ops.create_cone(bm_handle, cap_ends=True, cap_tris=False, segments=24, radius1=0.19, radius2=0.19, depth=0.02, matrix=Matrix.Translation((bc.x, bc.y, 0.01)))
    for sx, sz in ((4.22, 10.92), (5.38, 10.74)):
        sc_p = bp_to_bl(sx, sz, 0.0)
        bmesh.ops.create_cone(bm_sideboard, cap_ends=True, cap_tris=False, segments=28, radius1=0.22, radius2=0.23, depth=0.045, matrix=Matrix.Translation((sc_p.x, sc_p.y, 0.43)))
        for ang_i in range(4):
            a = ang_i * math.pi * 0.5 + 0.4
            bmesh.ops.create_cone(bm_handle, cap_ends=True, cap_tris=False, segments=10, radius1=0.014, radius2=0.016, depth=0.42, matrix=Matrix.Translation((sc_p.x + math.cos(a) * 0.14, sc_p.y + math.sin(a) * 0.14, 0.21)))

    if is_full:
        # 客厅西主墙电视背景墙（与参考图横厅布局一致：西墙电视 -> 中区沙发 -> 东区沙发后餐桌，适配 2.90m 毛坯层高）
        for z_run in ((6.64, 7.14), (9.36, 9.88)):
            z_cur = z_run[0]
            while z_cur < z_run[1] - 0.02:
                sl1, sl2 = bp_to_bl(0.095, z_cur + 0.030, 0.08), bp_to_bl(0.135, z_cur, 2.75)
                add_box_mesh(bm_feature_slats, sl1.x, sl1.y, 0.08, sl2.x, sl2.y, 2.75, bevel_width=0.003)
                z_cur += 0.052
        # 电视背景墙居中独立岩板/饰面板（位于西主墙 bpX ≈ 0.11，可在网页中点击查看尺寸、独立换材、上传贴图或删除）
        tvp1, tvp2 = bp_to_bl(0.095, 9.32, 0.08), bp_to_bl(0.130, 7.18, 2.75)
        add_box_mesh(bm_tv_panel, tvp1.x, tvp1.y, 0.08, tvp2.x, tvp2.y, 2.75, bevel_width=0.006)
        for lz in (7.165, 9.335):
            la1, la2 = bp_to_bl(0.105, lz + 0.012, 0.16), bp_to_bl(0.122, lz - 0.012, 2.70)
            add_box_mesh(bm_accent_led, la1.x, la1.y, 0.16, la2.x, la2.y, 2.70)

        # 主卧床头东墙半高实木格栅护墙板 + 顶槽横向隐藏暖光灯带 (bpX ≈ 9.99)
        z_cur = 8.02
        while z_cur < 11.24:
            ms1, ms2 = bp_to_bl(9.995, z_cur + 0.032, 0.08), bp_to_bl(10.035, z_cur, 1.24)
            add_box_mesh(bm_feature_slats, ms1.x, ms1.y, 0.08, ms2.x, ms2.y, 1.24, bevel_width=0.003)
            z_cur += 0.056
        ml1, ml2 = bp_to_bl(9.998, 11.22, 1.245), bp_to_bl(10.025, 8.04, 1.262)
        add_box_mesh(bm_accent_led, ml1.x, ml1.y, 1.245, ml2.x, ml2.y, 1.262)

        # 厨房西墙灶台上抽油烟机 + 吊柜底面暖光操作灯带
        rh1, rh2 = bp_to_bl(0.10, 1.56, 1.52), bp_to_bl(0.56, 0.86, 1.72)
        add_box_mesh(bm_washer_glass, rh1.x, rh1.y, 1.52, rh2.x, rh2.y, 1.72, bevel_width=0.008)
        rh3, rh4 = bp_to_bl(0.10, 1.38, 1.72), bp_to_bl(0.36, 1.04, 2.90)
        add_box_mesh(bm_washer_glass, rh3.x, rh3.y, 1.72, rh4.x, rh4.y, 2.90, bevel_width=0.005)
        for sx0, sx1 in ((0.14, 0.80), (2.16, 2.80)):
            kl1, kl2 = bp_to_bl(sx0, 0.28, 1.545), bp_to_bl(sx1, 0.24, 1.56)
            add_box_mesh(bm_accent_led, kl1.x, kl1.y, 1.545, kl2.x, kl2.y, 1.56)

        # 玄关西墙挂画（朝东 +X）+ 沙发后餐区东墙大幅画（朝西 -X）
        artworks = [
            (0.115, 4.25, 1.56, 0.032, 1.05, 0.78, +1),
            (6.605, 8.25, 1.64, 0.032, 1.62, 1.04, -1),
        ]
        for ax, az, ay, ad, aw, ah, face_dir in artworks:
            ac = bp_to_bl(ax, az, ay)
            add_box_mesh(bm_frame, ac.x - ad / 2, ac.y - aw / 2, ay - ah / 2, ac.x + ad / 2, ac.y + aw / 2, ay + ah / 2, bevel_width=0.005)
            if face_dir > 0:
                add_box_mesh(bm_art, ac.x + ad / 2 - 0.006, ac.y - aw / 2 + 0.04, ay - ah / 2 + 0.04, ac.x + ad / 2 + 0.004, ac.y + aw / 2 - 0.04, ay + ah / 2 - 0.04)
            else:
                add_box_mesh(bm_art, ac.x - ad / 2 - 0.004, ac.y - aw / 2 + 0.04, ay - ah / 2 + 0.04, ac.x - ad / 2 + 0.006, ac.y + aw / 2 - 0.04, ay + ah / 2 - 0.04)

        # 门旁极简哑光双联开关面板（y = 1.28m）
        switch_pts = [(4.52, 5.45), (6.62, 6.72), (0.11, 3.15)]
        for sx, sz in switch_pts:
            sc = bp_to_bl(sx, sz, 1.28)
            add_box_mesh(bm_switches, sc.x - 0.045, sc.y - 0.012, 1.23, sc.x + 0.045, sc.y + 0.012, 1.32, bevel_width=0.002)

    for b in (bm_wardrobe, bm_rug_living, bm_rug_master, bm_pot, bm_frame, bm_art, bm_sideboard, bm_sideboard_top, bm_feature_slats, bm_tv_panel):
        apply_meter_box_uv(b, tile_scale=1.0)

    finalize_bmesh_object("BuiltInWardrobes", bm_wardrobe, mats["wardrobe"], fix_col)
    finalize_bmesh_object("WardrobeHandles", bm_handle, mats["bronze"], fix_col)
    finalize_bmesh_object("LivingSideboard", bm_sideboard, mats["oak"], fix_col)
    finalize_bmesh_object("LivingSideboardTop", bm_sideboard_top, mats["stone"], fix_col)
    finalize_bmesh_object("FeatureWallSlats", bm_feature_slats, mats["slat_wood"], fix_col)
    finalize_bmesh_object("TvFeaturePanel", bm_tv_panel, mats["tv_panel"], fix_col)
    finalize_bmesh_object("AccentLEDs", bm_accent_led, mats["led_warm"], fix_col)
    finalize_bmesh_object("WallSwitches", bm_switches, mats["baseboard"], fix_col)
    finalize_bmesh_object("RugLiving", bm_rug_living, mats["rug_living"], fix_col)
    finalize_bmesh_object("RugMaster", bm_rug_master, mats["rug_master"], fix_col)
    finalize_bmesh_object("CurtainDrapes", bm_curtain, mats["curtain"], fix_col, smooth=True)
    finalize_bmesh_object("CurtainSheer", bm_sheer, mats["sheer"], fix_col, smooth=True)
    bm_pot.free()
    bm_trunk.free()
    bm_leaf.free()
    finalize_bmesh_object("ArtFrames", bm_frame, mats["oak"], fix_col)
    finalize_bmesh_object("ArtCanvases", bm_art, mats["art_canvas"], fix_col)
    finalize_bmesh_object("WasherRings", bm_washer, mats["chrome"], fix_col, smooth=True)
    finalize_bmesh_object("WasherGlass", bm_washer_glass, mats["dark"], fix_col, smooth=True)


def build_fixtures_and_plinth(is_full: bool, mats, fix_col):
    bm_plinth = bmesh.new()
    bm_cab = bmesh.new()
    bm_stone = bmesh.new()
    bm_ceramic = bmesh.new()
    bm_chrome = bmesh.new()
    bm_dark = bmesh.new()
    bm_glass = bmesh.new()
    bm_mirror = bmesh.new()

    # 建筑底座
    p1, p2 = bp_to_bl(-0.14, 2.50, -0.17), bp_to_bl(3.10, -0.14, -0.006)
    add_box_mesh(bm_plinth, p1.x, p1.y, -0.17, p2.x, p2.y, -0.006, bevel_width=0.012)
    p3, p4 = bp_to_bl(-0.14, 11.81, -0.17), bp_to_bl(10.27, 2.23, -0.006)
    add_box_mesh(bm_plinth, p3.x, p3.y, -0.17, p4.x, p4.y, -0.006, bevel_width=0.012)

    # 厨房 L 型精装橱柜
    k1, k2 = bp_to_bl(0.10, 0.63, 0.0), bp_to_bl(2.84, 0.11, 0.10)
    add_box_mesh(bm_dark, k1.x, k1.y, 0.0, k2.x, k2.y, 0.10)
    k3, k4 = bp_to_bl(0.11, 1.72, 0.0), bp_to_bl(0.63, 0.63, 0.10)
    add_box_mesh(bm_dark, k3.x, k3.y, 0.0, k4.x, k4.y, 0.10)
    for i in range(4):
        sx = 0.10 + i * 0.685
        q1, q2 = bp_to_bl(sx + 0.004, 0.68, 0.10), bp_to_bl(sx + 0.681, 0.10, 0.83)
        add_box_mesh(bm_cab, q1.x, q1.y, 0.10, q2.x, q2.y, 0.83, bevel_width=0.006)
    for i in range(2):
        sz = 0.68 + i * 0.52
        q1, q2 = bp_to_bl(0.10, sz + 0.516, 0.10), bp_to_bl(0.68, sz + 0.004, 0.83)
        add_box_mesh(bm_cab, q1.x, q1.y, 0.10, q2.x, q2.y, 0.83, bevel_width=0.006)
    t1, t2 = bp_to_bl(0.09, 0.70, 0.83), bp_to_bl(2.86, 0.10, 0.865)
    add_box_mesh(bm_stone, t1.x, t1.y, 0.83, t2.x, t2.y, 0.865, bevel_width=0.005)
    t3, t4 = bp_to_bl(0.10, 1.74, 0.83), bp_to_bl(0.70, 0.70, 0.865)
    add_box_mesh(bm_stone, t3.x, t3.y, 0.83, t4.x, t4.y, 0.865, bevel_width=0.005)
    s1, s2 = bp_to_bl(1.16, 0.59, 0.862), bp_to_bl(1.80, 0.19, 0.874)
    add_box_mesh(bm_chrome, s1.x, s1.y, 0.862, s2.x, s2.y, 0.874, bevel_width=0.004)
    faucet_base = bp_to_bl(1.48, 0.15, 0.865)
    add_box_mesh(bm_chrome, faucet_base.x - 0.014, faucet_base.y - 0.014, 0.865, faucet_base.x + 0.014, faucet_base.y + 0.014, 1.14, bevel_width=0.006)
    add_box_mesh(bm_chrome, faucet_base.x - 0.012, faucet_base.y - 0.17, 1.11, faucet_base.x + 0.012, faucet_base.y + 0.012, 1.14, bevel_width=0.005)
    h1, h2 = bp_to_bl(0.18, 1.54, 0.864), bp_to_bl(0.60, 0.92, 0.876)
    add_box_mesh(bm_dark, h1.x, h1.y, 0.864, h2.x, h2.y, 0.876, bevel_width=0.003)
    fridge_h = 1.92 if is_full else 1.32
    fr1, fr2 = bp_to_bl(2.22, 1.72, 0.0), bp_to_bl(2.84, 1.06, fridge_h)
    add_box_mesh(bm_stone, fr1.x, fr1.y, 0.0, fr2.x, fr2.y, fridge_h, bevel_width=0.012)
    if is_full:
        for sx0, sx1 in ((0.10, 0.84), (2.12, 2.85)):
            u1, u2 = bp_to_bl(sx0, 0.44, 1.56), bp_to_bl(sx1, 0.10, 2.34)
            add_box_mesh(bm_cab, u1.x, u1.y, 1.56, u2.x, u2.y, 2.34, bevel_width=0.006)

    # 玄关悬浮鞋柜 + 进门地垫
    e1, e2 = bp_to_bl(2.48, 3.12, 0.16), bp_to_bl(2.88, 2.08, 1.06)
    add_box_mesh(bm_cab, e1.x, e1.y, 0.16, e2.x, e2.y, 1.06, bevel_width=0.008)
    m1, m2 = bp_to_bl(0.14, 2.90, 0.0), bp_to_bl(0.84, 2.02, 0.012)
    add_box_mesh(bm_dark, m1.x, m1.y, 0.0, m2.x, m2.y, 0.012, bevel_width=0.004)

    # 客卫 3.0㎡
    gv1, gv2 = bp_to_bl(6.80, 3.55, 0.24), bp_to_bl(7.29, 2.74, 0.80)
    add_box_mesh(bm_cab, gv1.x, gv1.y, 0.24, gv2.x, gv2.y, 0.80, bevel_width=0.008)
    gb_c = bp_to_bl(7.04, 3.14, 0.84)
    bmesh.ops.create_icosphere(bm_ceramic, subdivisions=2, radius=0.19, matrix=Matrix.Translation(gb_c) @ Matrix.Diagonal((1.0, 1.2, 0.38, 1.0)))
    if is_full:
        gm1, gm2 = bp_to_bl(7.29, 3.48, 1.08), bp_to_bl(7.31, 2.80, 1.88)
        add_box_mesh(bm_mirror, gm1.x, gm1.y, 1.08, gm2.x, gm2.y, 1.88, bevel_width=0.004)
    gt_base = bp_to_bl(6.14, 3.56, 0.0)
    add_box_mesh(bm_ceramic, gt_base.x - 0.22, gt_base.y - 0.19, 0.0, gt_base.x - 0.02, gt_base.y + 0.19, 0.74, bevel_width=0.025)
    bmesh.ops.create_cone(
        bm_ceramic, cap_ends=True, cap_tris=False, segments=24, radius1=0.14, radius2=0.19, depth=0.41,
        matrix=Matrix.Translation((gt_base.x + 0.10, gt_base.y, 0.205)) @ Matrix.Diagonal((1.22, 0.95, 1.0, 1.0)),
    )

    # 主卫 5.2㎡
    mv1, mv2 = bp_to_bl(8.30, 7.50, 0.24), bp_to_bl(9.66, 6.98, 0.80)
    add_box_mesh(bm_cab, mv1.x, mv1.y, 0.24, mv2.x, mv2.y, 0.80, bevel_width=0.008)
    mt1, mt2 = bp_to_bl(8.29, 7.51, 0.80), bp_to_bl(9.67, 6.97, 0.835)
    add_box_mesh(bm_stone, mt1.x, mt1.y, 0.80, mt2.x, mt2.y, 0.835, bevel_width=0.005)
    for bx in (8.66, 9.30):
        bc = bp_to_bl(bx, 7.24, 0.87)
        bmesh.ops.create_icosphere(bm_ceramic, subdivisions=2, radius=0.19, matrix=Matrix.Translation(bc) @ Matrix.Diagonal((1.2, 0.95, 0.36, 1.0)))
        fc = bp_to_bl(bx, 7.42, 0.92)
        add_box_mesh(bm_chrome, fc.x - 0.012, fc.y - 0.012, 0.835, fc.x + 0.012, fc.y + 0.012, 0.99, bevel_width=0.004)
        if is_full:
            mc = bp_to_bl(bx, 7.51, 1.44)
            bmesh.ops.create_cone(
                bm_mirror, cap_ends=True, cap_tris=False, segments=32, radius1=0.27, radius2=0.27, depth=0.018,
                matrix=Matrix.Translation(mc) @ Matrix.Rotation(math.pi / 2.0, 4, "X"),
            )
    mt_base = bp_to_bl(8.14, 6.02, 0.0)
    add_box_mesh(bm_ceramic, mt_base.x - 0.22, mt_base.y - 0.19, 0.0, mt_base.x - 0.02, mt_base.y + 0.19, 0.74, bevel_width=0.025)
    bmesh.ops.create_cone(
        bm_ceramic, cap_ends=True, cap_tris=False, segments=24, radius1=0.14, radius2=0.19, depth=0.41,
        matrix=Matrix.Translation((mt_base.x + 0.10, mt_base.y, 0.205)) @ Matrix.Diagonal((1.22, 0.95, 1.0, 1.0)),
    )
    sh_h = 2.08 if is_full else 1.32
    sh1, sh2 = bp_to_bl(9.00, 6.50, 0.0), bp_to_bl(9.02, 5.46, sh_h)
    add_box_mesh(bm_glass, sh1.x, sh1.y, 0.0, sh2.x, sh2.y, sh_h)
    if is_full:
        sr = bp_to_bl(9.58, 5.50, 0.0)
        add_box_mesh(bm_chrome, sr.x - 0.012, sr.y - 0.012, 1.05, sr.x + 0.012, sr.y + 0.012, 2.15, bevel_width=0.004)
        add_box_mesh(bm_chrome, sr.x - 0.012, sr.y - 0.28, 2.13, sr.x + 0.012, sr.y + 0.012, 2.155, bevel_width=0.004)
        bmesh.ops.create_cone(bm_chrome, cap_ends=True, cap_tris=False, segments=24, radius1=0.11, radius2=0.11, depth=0.016, matrix=Matrix.Translation((sr.x, sr.y - 0.27, 2.11)))

    for b in (bm_plinth, bm_cab, bm_stone, bm_ceramic, bm_chrome, bm_dark, bm_glass, bm_mirror):
        apply_meter_box_uv(b)

    finalize_bmesh_object("MaquettePlinth", bm_plinth, mats["plinth"], fix_col)
    finalize_bmesh_object("KitchenBathCabinets", bm_cab, mats["cabinet"], fix_col)
    finalize_bmesh_object("Countertops", bm_stone, mats["stone"], fix_col)
    finalize_bmesh_object("Ceramics", bm_ceramic, mats["ceramic"], fix_col, smooth=True)
    finalize_bmesh_object("PlumbingChrome", bm_chrome, mats["chrome"], fix_col, smooth=True)
    finalize_bmesh_object("AppliancesDark", bm_dark, mats["dark"], fix_col)
    finalize_bmesh_object("ShowerGlass", bm_glass, mats["glass"], fix_col)
    finalize_bmesh_object("BathMirrors", bm_mirror, mats["mirror"], fix_col, smooth=True)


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
        "glass": make_material("Arch_Glass", (0.86, 0.91, 0.93, 1.0), roughness=0.08, metallic=0.08, alpha=0.32),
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
        "sheer": make_material("Curtain_Sheer", (0.98, 0.97, 0.94, 1.0), roughness=0.85, alpha=0.58, emission=(1.0, 0.96, 0.90, 1.0), emission_strength=0.18),
        "terracotta_pot": make_material("Plant_Pot", (0.76, 0.69, 0.62, 1.0), roughness=0.84),
        "leaf": make_material("Plant_Leaf", (0.28, 0.44, 0.27, 1.0), roughness=0.46),
        "art_canvas": make_material("Art_Canvas", (0.84, 0.78, 0.70, 1.0), roughness=0.88),
    }

    build_floor_object(
        "Floor",
        [
            (0.0, 1.89, 2.96, 3.04),
            (0.0, 3.04, 2.96, 5.38),
            (0.0, 5.38, 6.70, 10.12),
            (5.83, 4.32, 7.38, 5.38),
            (6.70, 5.38, 7.80, 6.45),
        ],
        mats["floor"],
        arch_col,
    )
    build_floor_object(
        "BedroomFloor",
        [
            (2.96, 2.37, 5.83, 5.38),
            (7.38, 2.37, 10.13, 5.38),
            (6.70, 7.61, 10.13, 11.67),
            (6.70, 6.45, 7.80, 7.61),
        ],
        mats["bed_floor"],
        arch_col,
    )
    build_floor_object(
        "WetFloor",
        [
            (0.0, 0.0, 2.96, 1.89),
            (5.83, 2.37, 7.38, 4.32),
            (7.80, 5.38, 10.13, 7.61),
            (0.0, 10.12, 6.70, 11.67),
        ],
        mats["wet_floor"],
        arch_col,
    )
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


def setup_lightmap_uvs():
    """为 5 个可换材建筑面生成零重叠第二套 UV（UVLightmap -> glTF TEXCOORD_1）：
    - 地面三区（Floor / BedroomFloor / WetFloor）精确映射至左下象限 [0.01..0.49, 0.01..0.49]
    - 天花（Ceiling）精确映射至右下象限 [0.51..0.99, 0.01..0.49]
    - 全屋墙面（Wall）自动展开并紧凑排布至上半区 [0.01..0.99, 0.51..0.99]
    """
    floor_names = ("Floor", "BedroomFloor", "WetFloor")
    for name in floor_names:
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
        # 退出编辑模式后必须重新获取 UV 层引用，确保缩放偏移真正写回 Mesh
        uv2_fresh = wall_obj.data.uv_layers["UVLightmap"]
        for d in uv2_fresh.data:
            d.uv = (0.01 + d.uv.x * 0.98, 0.51 + d.uv.y * 0.48)
        # 恢复 UVMap 为第 0 套渲染默认纹理通道
        wall_obj.data.uv_layers.active_index = 0


def bake_apartment_cycles_maps():
    """利用本地 Blender 5.3 Cycles 光追烘焙全屋 AO 与间接日光 GI 光照图，以及固装软装顶点 AO"""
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

    arch_names = ["Floor", "BedroomFloor", "WetFloor", "Ceiling", "Wall"]
    arch_objs = [bpy.data.objects[n] for n in arch_names if n in bpy.data.objects]

    # 烘焙期间暂时隐藏玻璃、薄纱与外部底座，让真实太阳光直接穿过南向全景窗与北窗
    temp_hidden = []
    for hname in ("WindowGlass", "ShowerGlass", "CurtainSheer", "MaquettePlinth"):
        ho = bpy.data.objects.get(hname)
        if ho:
            ho.hide_render = True
            temp_hidden.append(ho)

    # PASS 1（墙/地/顶建筑 AO 图）期间隐藏所有可删除的软硬装构件，
    # 避免用户在删除电视墙/挂画/地毯/柜体或切换「毛坯 2.9m 裸房」时墙面残留烘焙阴影印子
    removable_decor_names = {
        "BuiltInWardrobes", "WardrobeHandles", "KitchenBathCabinets",
        "LivingSideboard", "LivingSideboardTop",
        "FeatureWallSlats", "TvFeaturePanel", "AccentLEDs",
        "RugLiving", "RugMaster",
        "CurtainDrapes", "CurtainSheer",
        "ArtFrames", "ArtCanvases",
        "WasherRings", "WasherGlass",
    }
    decor_hidden = []
    for obj in bpy.data.objects:
        if obj in temp_hidden:
            continue
        if obj.name in removable_decor_names or obj.get("is_polyhaven"):
            obj.hide_render = True
            decor_hidden.append(obj)

    # 激活 UVLightmap 作为所有建筑面的烘焙目标 UV
    for obj in arch_objs:
        uv2 = obj.data.uv_layers.get("UVLightmap")
        if uv2:
            obj.data.uv_layers.active = uv2

    saved_mats = {obj: list(obj.data.materials) for obj in arch_objs}

    # ---------- PASS 1: 2048x2048 零噪点光追环境光遮蔽图 (room-ao.jpg) ----------
    tex_size = 2048
    ao_img = bpy.data.images.new("RoomAO", width=tex_size, height=tex_size, alpha=False)
    ao_mat = bpy.data.materials.new("_RoomAOBake")
    if ao_mat.node_tree is None:
        ao_mat.use_nodes = True
    nt = ao_mat.node_tree
    nt.nodes.clear()
    n_ao = nt.nodes.new("ShaderNodeAmbientOcclusion")
    n_ao.samples = 16
    n_ao.inputs["Distance"].default_value = 1.65
    n_mix = nt.nodes.new("ShaderNodeMix")
    n_mix.data_type = "RGBA"
    # 线性空间暖影调底色，保证白墙转角与柜体下方层次深邃而通透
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

    # 恢复原材质、恢复第 0 套 UV
    for obj, orig in saved_mats.items():
        obj.data.materials.clear()
        for m in orig:
            obj.data.materials.append(m)
        obj.data.uv_layers.active_index = 0

    # 恢复可删除软硬装的渲染可见性，以便 PASS 2 为其自身烘焙顶点 AO
    for do in decor_hidden:
        do.hide_render = False

    # ---------- PASS 2: 为固装与软装（窗帘、地毯、衣柜、橱柜、格栅、绿植）烘焙暖调顶点 AO ----------
    prop_names = [
        "BuiltInWardrobes", "KitchenBathCabinets", "LivingSideboard", "FeatureWallSlats",
        "CurtainDrapes", "RugLiving", "RugMaster", "PlantPots", "PlantLeaves",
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
