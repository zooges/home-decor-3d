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
    bm_door_inlay = bmesh.new()
    bm_brass = bmesh.new()
    bm_entry_door = bmesh.new()
    bm_entry_lock = bmesh.new()
    bm_thresholds = bmesh.new()
    bm_switches = bmesh.new()
    bm_switch_trim = bmesh.new()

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
                jt = thickness + 0.016
                target_frame_bm = bm_entry_door if tag == "entry" else bm_door_frame
                arch_w = 0.064  # 外露门套线宽度 64mm
                arch_d = 0.016  # 门套线突出墙面 16mm

                def add_jamb_box(bm_t, ms0, ms1, c0, c1, mh0, mh1, bv=0.003):
                    if is_horiz:
                        q1 = bp_to_bl(ms0, max(c0, c1), mh0)
                        q2 = bp_to_bl(ms1, min(c0, c1), mh1)
                    else:
                        q1 = bp_to_bl(min(c0, c1), ms1, mh0)
                        q2 = bp_to_bl(max(c0, c1), ms0, mh1)
                    add_box_mesh(bm_t, q1.x, q1.y, mh0, q2.x, q2.y, mh1, bevel_width=bv)

                # 1. 内套板（包覆墙厚）
                if tag == "entry":
                    # 入户门位于 ext-west 净边界 x=0，门套向室内侧 +x 与墙体 -x 稳固包边
                    jc0, jc1 = fixed_c - 0.065, fixed_c + 0.016
                else:
                    jc0, jc1 = fixed_c - jt / 2.0, fixed_c + jt / 2.0

                add_jamb_box(target_frame_bm, abs_s, abs_s + 0.036, jc0, jc1, 0.0, vis_top, bv=0.003)
                add_jamb_box(target_frame_bm, abs_e - 0.036, abs_e, jc0, jc1, 0.0, vis_top, bv=0.003)
                if wall_height >= op_t - 0.02:
                    add_jamb_box(target_frame_bm, abs_s, abs_e, jc0, jc1, vis_top - 0.036, vis_top, bv=0.003)

                # 2. 内侧阶梯门挡止口条（门扇合页闭合处真实凹凸层次）
                if tag != "entry" and op_type == "door":
                    add_jamb_box(target_frame_bm, abs_s + 0.034, abs_s + 0.048, fixed_c - 0.014, fixed_c + 0.014, 0.0, vis_top - 0.034, bv=0.002)
                    add_jamb_box(target_frame_bm, abs_e - 0.048, abs_e - 0.034, fixed_c - 0.014, fixed_c + 0.014, 0.0, vis_top - 0.034, bv=0.002)
                    if wall_height >= op_t - 0.02:
                        add_jamb_box(target_frame_bm, abs_s + 0.034, abs_e - 0.034, fixed_c - 0.014, fixed_c + 0.014, vis_top - 0.048, vis_top - 0.034, bv=0.002)

                # 3. 双面分层实木门套线（主套线 64mm×16mm + 内侧阶梯收口线 36mm×21mm，光影立体感拉满）
                if tag == "entry":
                    casing_sides = [(fixed_c, fixed_c + arch_d), (fixed_c + arch_d - 0.002, fixed_c + arch_d + 0.006)]
                else:
                    casing_sides = [
                        (fixed_c - half_t - arch_d, fixed_c - half_t + 0.002),
                        (fixed_c + half_t - 0.002, fixed_c + half_t + arch_d),
                    ]
                for cs0, cs1 in casing_sides:
                    add_jamb_box(target_frame_bm, abs_s - arch_w, abs_s + 0.018, cs0, cs1, 0.0, vis_top + (arch_w if wall_height >= op_t - 0.02 else 0.0), bv=0.004)
                    add_jamb_box(target_frame_bm, abs_e - 0.018, abs_e + arch_w, cs0, cs1, 0.0, vis_top + (arch_w if wall_height >= op_t - 0.02 else 0.0), bv=0.004)
                    if wall_height >= op_t - 0.02:
                        add_jamb_box(target_frame_bm, abs_s - arch_w, abs_e + arch_w, cs0, cs1, vis_top - 0.018, vis_top + arch_w, bv=0.004)
                # 第二层细倒角外阶梯线（仅内门双面）
                if tag != "entry":
                    for step_c0, step_c1 in (
                        (fixed_c - half_t - arch_d - 0.006, fixed_c - half_t - arch_d + 0.002),
                        (fixed_c + half_t + arch_d - 0.002, fixed_c + half_t + arch_d + 0.006),
                    ):
                        add_jamb_box(target_frame_bm, abs_s - 0.042, abs_s + 0.012, step_c0, step_c1, 0.0, vis_top + (0.042 if wall_height >= op_t - 0.02 else 0.0), bv=0.002)
                        add_jamb_box(target_frame_bm, abs_e - 0.012, abs_e + 0.042, step_c0, step_c1, 0.0, vis_top + (0.042 if wall_height >= op_t - 0.02 else 0.0), bv=0.002)
                        if wall_height >= op_t - 0.02:
                            add_jamb_box(target_frame_bm, abs_s - 0.042, abs_e + 0.042, step_c0, step_c1, vis_top - 0.012, vis_top + 0.042, bv=0.002)

                # 4. 高精立体装甲入户门（58mm实心胡桃木装甲门体 + 水平分缝造型 + 拉丝金属竖向嵌条 + 智能指纹推拉锁 + 电子猫眼 + 不锈钢门槛）
                if tag == "entry":
                    es0, es1 = abs_s + 0.036, abs_e - 0.036
                    eh_top = vis_top - 0.036
                    # 58mm 实心门扇主体
                    add_jamb_box(bm_entry_door, es0, es1, fixed_c - 0.048, fixed_c + 0.010, 0.014, eh_top, bv=0.004)
                    # 立体外框装饰线与极简分段凹槽线条
                    for gz in (0.48, 0.96, 1.44, 1.84):
                        if gz < eh_top - 0.05:
                            add_jamb_box(bm_door_inlay, es0 + 0.04, es1 - 0.04, fixed_c + 0.008, fixed_c + 0.014, gz - 0.004, gz + 0.004, bv=0.001)
                    # 竖向拉丝青铜金属嵌条
                    add_jamb_box(bm_door_inlay, es0 + 0.16, es0 + 0.172, fixed_c + 0.008, fixed_c + 0.015, 0.08, eh_top - 0.08, bv=0.001)
                    if is_full:
                        # 3D 推拉式智能指纹密码锁（黑晶玻璃面板 + 极简拉丝青铜推拉把手 + 下部反锁旋钮）
                        ls0, ls1 = es0 + 0.065, es0 + 0.140
                        add_jamb_box(bm_entry_lock, ls0, ls1, fixed_c + 0.010, fixed_c + 0.030, 0.88, 1.24, bv=0.004)
                        # 智能锁立式拉丝推拉桥形把手
                        add_jamb_box(bm_brass, ls0 + 0.018, ls1 - 0.018, fixed_c + 0.046, fixed_c + 0.062, 0.94, 1.18, bv=0.004)
                        add_jamb_box(bm_brass, ls0 + 0.022, ls1 - 0.022, fixed_c + 0.028, fixed_c + 0.050, 1.145, 1.175, bv=0.002)
                        add_jamb_box(bm_brass, ls0 + 0.022, ls1 - 0.022, fixed_c + 0.028, fixed_c + 0.050, 0.945, 0.975, bv=0.002)
                        # 下方独立机械反锁旋钮圆座
                        lock_knob_c = bp_to_bl(fixed_c + 0.032, (ls0 + ls1) * 0.5, 0.91)
                        bmesh.ops.create_cone(bm_brass, cap_ends=True, cap_tris=False, segments=20, radius1=0.016, radius2=0.014, depth=0.018, matrix=Matrix.Translation(lock_knob_c) @ Matrix.Rotation(math.pi / 2.0, 4, "Y"))
                        # 智能广角电子猫眼（门扇居中 h=1.54m）
                        eye_c = bp_to_bl(fixed_c + 0.014, (es0 + es1) * 0.5, 1.54)
                        bmesh.ops.create_cone(bm_entry_lock, cap_ends=True, cap_tris=False, segments=24, radius1=0.024, radius2=0.022, depth=0.012, matrix=Matrix.Translation(eye_c) @ Matrix.Rotation(math.pi / 2.0, 4, "Y"))
                        bmesh.ops.create_cone(bm_brass, cap_ends=True, cap_tris=False, segments=20, radius1=0.014, radius2=0.014, depth=0.015, matrix=Matrix.Translation(eye_c) @ Matrix.Rotation(math.pi / 2.0, 4, "Y"))
                    # 入户不锈钢门槛收口条
                    add_jamb_box(bm_brass, abs_s, abs_e, fixed_c - 0.055, fixed_c + 0.025, 0.0, 0.013, bv=0.002)

                # 5. 高定极简静音室内门（44mm 实心门扇 + 双面阶梯造型框 + 双面竖向拉丝金属嵌条 +
                #    双面分体圆座 3D 静音执手与锁芯盖 + 锁舌钢片 + 3 组竖向合页 + 地面磁吸门吸）
                if is_full and tag in ("ajar_north", "ajar_east", "ajar_south"):
                    door_w = (abs_e - abs_s) - 0.078
                    door_h = vis_top - 0.044
                    door_t = 0.044
                    angle = math.radians(26)
                    if tag == "ajar_north":
                        hinge = bp_to_bl(abs_s + 0.039, fixed_c, 0.0)
                        M_door = Matrix.Translation(hinge) @ Matrix.Rotation(+angle, 4, "Z") @ Matrix.Translation((0.0, door_t / 2.0, 0.0))
                    elif tag == "ajar_south":
                        hinge = bp_to_bl(abs_s + 0.039, fixed_c, 0.0)
                        M_door = Matrix.Translation(hinge) @ Matrix.Rotation(-angle, 4, "Z") @ Matrix.Translation((0.0, -door_t / 2.0, 0.0))
                    else:  # ajar_east
                        hinge = bp_to_bl(fixed_c, abs_s + 0.039, 0.0)
                        M_door = Matrix.Translation(hinge) @ Matrix.Rotation(-math.pi / 2.0 + angle, 4, "Z") @ Matrix.Translation((0.0, door_t / 2.0, 0.0))

                    def add_door_local_box(bm_t, u0, u1, v0, v1, z0, z1, bv=0.0):
                        lu0, lu1 = min(u0, u1), max(u0, u1)
                        lv0, lv1 = min(v0, v1), max(v0, v1)
                        lz0, lz1 = min(z0, z1), max(z0, z1)
                        if lu1 - lu0 < 1e-4 or lv1 - lv0 < 1e-4 or lz1 - lz0 < 1e-4:
                            return
                        res_b = bmesh.ops.create_cube(bm_t, size=1.0)
                        vs = res_b["verts"]
                        m_loc = (
                            Matrix.Translation(((lu0 + lu1) * 0.5, (lv0 + lv1) * 0.5, (lz0 + lz1) * 0.5))
                            @ Matrix.Diagonal((lu1 - lu0, lv1 - lv0, lz1 - lz0, 1.0))
                        )
                        bmesh.ops.transform(bm_t, matrix=M_door @ m_loc, verts=vs)
                        if bv > 0.0:
                            es = list({e for v in vs for e in v.link_edges})
                            bmesh.ops.bevel(bm_t, geom=es, offset=bv, segments=2, affect="EDGES", clamp_overlap=True)

                    def add_door_local_cyl(bm_t, u, v, z, r1, r2, depth, axis="V", segs=20):
                        if axis == "V":
                            rot = Matrix.Rotation(math.pi / 2.0, 4, "X")
                        elif axis == "U":
                            rot = Matrix.Rotation(math.pi / 2.0, 4, "Y")
                        else:
                            rot = Matrix.Identity(4)
                        bmesh.ops.create_cone(
                            bm_t,
                            cap_ends=True,
                            cap_tris=False,
                            segments=segs,
                            radius1=r1,
                            radius2=r2,
                            depth=depth,
                            matrix=M_door @ Matrix.Translation((u, v, z)) @ rot,
                        )

                    # 5A. 实心门芯主体（底部留 6mm 真实离地缝隙）
                    ht = door_t * 0.5
                    add_door_local_box(bm_door_leaf, 0.0, door_w, -ht, +ht, 0.006, door_h, bv=0.003)

                    # 5B. 双面立体极简造型框（左右竖挺 72mm + 上下横冒 82mm，形成 4mm 柔和内凹层次）
                    stile_w = 0.072
                    rail_h = 0.082
                    relief = 0.004
                    for face_s in (-1.0, +1.0):
                        v_in = face_s * (ht - 0.001)
                        v_out = face_s * (ht + relief)
                        add_door_local_box(bm_door_leaf, 0.004, stile_w, v_in, v_out, 0.008, door_h - 0.004, bv=0.0015)
                        add_door_local_box(bm_door_leaf, door_w - stile_w, door_w - 0.004, v_in, v_out, 0.008, door_h - 0.004, bv=0.0015)
                        add_door_local_box(bm_door_leaf, stile_w, door_w - stile_w, v_in, v_out, 0.008, rail_h, bv=0.0015)
                        add_door_local_box(bm_door_leaf, stile_w, door_w - stile_w, v_in, v_out, door_h - rail_h, door_h - 0.004, bv=0.0015)
                        # 中间精致分格细线条（上下双框极简法式轻奢比例）
                        add_door_local_box(bm_door_leaf, stile_w, door_w - stile_w, v_in, face_s * (ht + relief * 0.85), 0.72, 0.765, bv=0.0015)

                        # 5C. 双面竖向拉丝金属嵌条（高定极简木门点睛细节，距执手侧 145mm 贯通上下）
                        inlay_u = door_w - 0.148
                        add_door_local_box(bm_door_inlay, inlay_u - 0.0045, inlay_u + 0.0045, face_s * (ht + 0.0005), face_s * (ht + 0.0038), 0.06, door_h - 0.06, bv=0.001)
                        # 铰链侧对称细金属饰条
                        inlay_u2 = 0.115
                        add_door_local_box(bm_door_inlay, inlay_u2 - 0.003, inlay_u2 + 0.003, face_s * (ht + 0.0005), face_s * (ht + 0.0032), 0.06, door_h - 0.06, bv=0.001)

                        # 5D. 双面分体圆座 3D 静音磁吸执手 + 下部独立反锁圆座（彻底告别空白门面与方块把手！）
                        hu = door_w - 0.068
                        hz = 1.02
                        # 圆形大装饰盖座 (Ø52mm × 9mm)
                        add_door_local_cyl(bm_brass, hu, face_s * (ht + 0.0045), hz, 0.026, 0.025, 0.009, axis="V", segs=22)
                        # 执手颈轴 (Ø18mm × 34mm)
                        add_door_local_cyl(bm_brass, hu, face_s * (ht + 0.024), hz, 0.009, 0.0085, 0.036, axis="V", segs=16)
                        # 人体工学微倒角横握执手杆（朝铰链方向 -u 延伸 128mm）
                        add_door_local_box(
                            bm_brass,
                            hu - 0.122,
                            hu + 0.012,
                            face_s * (ht + 0.038),
                            face_s * (ht + 0.052),
                            hz - 0.010,
                            hz + 0.010,
                            bv=0.0035,
                        )
                        # 独立分体锁芯 / 卫生间反锁圆座 (Ø46mm, h=0.925m) + 旋钮拨片
                        add_door_local_cyl(bm_brass, hu, face_s * (ht + 0.0045), 0.925, 0.023, 0.022, 0.009, axis="V", segs=20)
                        add_door_local_box(
                            bm_brass,
                            hu - 0.014,
                            hu + 0.014,
                            face_s * (ht + 0.008),
                            face_s * (ht + 0.020),
                            0.921,
                            0.929,
                            bv=0.0015,
                        )

                    # 5E. 门边静音磁吸锁舌钢片（位于门扇前端立边 u=door_w）
                    add_door_local_box(bm_brass, door_w - 0.002, door_w + 0.003, -0.011, +0.011, 0.90, 1.10, bv=0.001)
                    add_door_local_box(bm_brass, door_w + 0.001, door_w + 0.014, -0.006, +0.006, 1.005, 1.032, bv=0.002)

                    # 5F. 3 组重型静音合页柱（h=0.28 / 1.06 / 1.82m）
                    for hz_hinge in (0.28, 1.06, 1.82):
                        if hz_hinge < door_h - 0.10:
                            add_door_local_cyl(bm_brass, -0.003, 0.0, hz_hinge, 0.0075, 0.0075, 0.096, axis="Z", segs=14)

                    # 5G. 门后地面磁吸门吸底座（精准位于门扇背面 28mm 处，绝不穿模门底）
                    stop_v = -(ht + 0.028) if tag == "ajar_south" else +(ht + 0.028)
                    add_door_local_cyl(bm_brass, door_w - 0.075, stop_v, 0.022, 0.019, 0.014, 0.044, axis="Z", segs=16)

    # 厨卫精装微倒角门槛石（过门石：厨房移门下方、客卫门口、主卫门口）
    for tx1, tz1, tx2, tz2, th in (
        (0.56, 1.835, 2.16, 1.945, 0.010),
        (6.49, 4.265, 7.25, 4.375, 0.012),
        (7.745, 6.62, 7.855, 7.44, 0.012),
    ):
        tp1, tp2 = bp_to_bl(tx1, tz2, 0.0), bp_to_bl(tx2, tz1, th)
        add_box_mesh(bm_thresholds, tp1.x, tp1.y, 0.0, tp2.x, tp2.y, th, bevel_width=0.0025)

    # 全屋 86 型极简无框墙壁开关面板与主卧床头双控插座（精确落位各大门口 1.28m / 床头 0.62m 高度）
    if is_full:
        def add_wall_switch(axis, fixed_coord, s_center, h_center, normal_sign, gangs=2):
            plate_w = 0.086 * gangs
            plate_h = 0.086
            plate_d = 0.009
            for gi in range(gangs):
                gc = s_center - plate_w * 0.5 + (gi + 0.5) * 0.086
                if axis == "X":  # 垂直于 X（贴于东西墙）
                    p1 = bp_to_bl(fixed_coord, gc + 0.042, h_center - plate_h * 0.5)
                    p2 = bp_to_bl(fixed_coord + normal_sign * plate_d, gc - 0.042, h_center + plate_h * 0.5)
                    add_box_mesh(bm_switches, p1.x, p1.y, h_center - plate_h * 0.5, p2.x, p2.y, h_center + plate_h * 0.5, bevel_width=0.002)
                    r1 = bp_to_bl(fixed_coord + normal_sign * (plate_d - 0.001), gc + 0.032, h_center - 0.030)
                    r2 = bp_to_bl(fixed_coord + normal_sign * (plate_d + 0.004), gc - 0.032, h_center + 0.030)
                    add_box_mesh(bm_switch_trim, r1.x, r1.y, h_center - 0.030, r2.x, r2.y, h_center + 0.030, bevel_width=0.0015)
                else:  # 垂直于 Z（贴于南北墙）
                    p1 = bp_to_bl(gc - 0.042, fixed_coord + normal_sign * plate_d, h_center - plate_h * 0.5)
                    p2 = bp_to_bl(gc + 0.042, fixed_coord, h_center + plate_h * 0.5)
                    add_box_mesh(bm_switches, p1.x, p1.y, h_center - plate_h * 0.5, p2.x, p2.y, h_center + plate_h * 0.5, bevel_width=0.002)
                    r1 = bp_to_bl(gc - 0.032, fixed_coord + normal_sign * (plate_d + 0.004), h_center - 0.030)
                    r2 = bp_to_bl(gc + 0.032, fixed_coord + normal_sign * (plate_d - 0.001), h_center + 0.030)
                    add_box_mesh(bm_switch_trim, r1.x, r1.y, h_center - 0.030, r2.x, r2.y, h_center + 0.030, bevel_width=0.0015)

        add_wall_switch("X", 0.0, 3.16, 1.28, +1, gangs=2)      # 入户门玄关总控开关
        add_wall_switch("Z", 5.43, 4.46, 1.28, +1, gangs=2)     # 客厅北墙次卧1门旁双开
        add_wall_switch("X", 6.76, 6.84, 1.28, +1, gangs=2)     # 主卧入门西墙主灯双控
        add_wall_switch("X", 10.13, 8.48, 0.62, -1, gangs=2)    # 主卧北侧床头柜开关插座
        add_wall_switch("X", 10.13, 10.76, 0.62, -1, gangs=2)   # 主卧南侧床头柜开关插座
        add_wall_switch("Z", 5.33, 5.77, 1.28, -1, gangs=1)     # 次卧1室内门口单开
        add_wall_switch("Z", 5.33, 7.72, 1.28, -1, gangs=1)     # 次卧2室内门口单开

    # 厨房东外墙室外立面（面对次卧1北窗采光天井，避免透过次卧1北窗看到单面厨房内墙背面的橱柜）
    if is_full:
        kp1 = bp_to_bl(3.04, 2.37, 0.0)
        kp2 = bp_to_bl(3.12, 0.0, wall_height)
        add_box_mesh(bm_baseboard, kp1.x, kp1.y, 0.0, kp2.x, kp2.y, wall_height)

    for b in (bm_baseboard, bm_win_sill, bm_door_frame, bm_door_leaf, bm_entry_door, bm_thresholds):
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
    finalize_bmesh_object("DoorMetalInlay", bm_door_inlay, mats["bronze"], arch_col)
    finalize_bmesh_object("EntryDoor", bm_entry_door, mats["entry_door"], arch_col)
    finalize_bmesh_object("EntrySmartLock", bm_entry_lock, mats["dark"], arch_col, smooth=True)
    finalize_bmesh_object("DoorHardware", bm_brass, mats["brass"], arch_col, smooth=True)
    finalize_bmesh_object("DoorThresholds", bm_thresholds, mats["stone"], arch_col)
    finalize_bmesh_object("WallSwitches", bm_switches, mats["baseboard"], arch_col)
    finalize_bmesh_object("WallSwitchRockers", bm_switch_trim, mats["stone"], arch_col)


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

    # 中央空调加长极简黑线性出风口（客厅北吊顶侧出风 + 主卧北吊顶侧出风，含黑铝外框与5道内嵌百叶导风片）
    bm_ac = bmesh.new()
    for ax0, ax1, az_face in ((3.18, 5.12, 5.66), (7.96, 9.64, 7.90)):
        # 黑色内凹外框与背腔
        af1, af2 = bp_to_bl(ax0, az_face + 0.008, 2.788), bp_to_bl(ax1, az_face - 0.014, 2.874)
        add_box_mesh(bm_ac, af1.x, af1.y, 2.788, af2.x, af2.y, 2.874, bevel_width=0.002)
        # 5 道极简细黑横向导风百叶条（微微凸出于出风槽形成层次高光）
        for li in range(5):
            lh = 2.798 + li * 0.0165
            lf1, lf2 = bp_to_bl(ax0 + 0.014, az_face + 0.011, lh), bp_to_bl(ax1 - 0.014, az_face + 0.004, lh + 0.0045)
            add_box_mesh(bm_ac, lf1.x, lf1.y, lh, lf2.x, lf2.y, lh + 0.0045)

    finalize_bmesh_object("CeilingCoves", bm_cove, mats["baseboard"], arch_col)
    finalize_bmesh_object("CoveLEDs", bm_led, mats["led_warm"], arch_col)
    finalize_bmesh_object("DownlightBezels", bm_bezel, mats["dark"], arch_col, smooth=True)
    finalize_bmesh_object("AcVents", bm_ac, mats["dark"], arch_col)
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
    # 厨房全套高精构件
    bm_kit_cab = bmesh.new()
    bm_kit_handles = bmesh.new()
    bm_kit_stone = bmesh.new()
    bm_kit_chrome = bmesh.new()
    bm_kit_fridge = bmesh.new()
    bm_kit_dark = bmesh.new()
    bm_kit_glass = bmesh.new()
    bm_kit_led = bmesh.new()
    # 玄关通顶悬空鞋柜构件
    bm_entry_cab = bmesh.new()
    bm_entry_wood = bmesh.new()
    bm_entry_handles = bmesh.new()
    bm_entry_led = bmesh.new()
    bm_entry_mat = bmesh.new()
    # 主卫 + 客卫全套精雕洁具与淋浴间构件
    bm_bath_cab = bmesh.new()
    bm_bath_handles = bmesh.new()
    bm_bath_stone = bmesh.new()
    bm_bath_ceramic = bmesh.new()
    bm_bath_chrome = bmesh.new()
    bm_bath_glass = bmesh.new()
    bm_bath_mirror = bmesh.new()
    bm_bath_led = bmesh.new()

    def add_sculpted_basin(bm_cer, bm_chr, cx_bp, cz_bp, top_y, w_x, d_z, orient="z"):
        """生成真正中空薄边陶瓷洗手台盆（非扁蛋球）+ 镀铬下水器"""
        rim_t = 0.022
        h_b = 0.115
        y0 = top_y
        y1 = top_y + h_b
        if orient == "x":
            w_x, d_z = d_z, w_x
        x0, x1 = cx_bp - w_x * 0.5, cx_bp + w_x * 0.5
        z0, z1 = cz_bp - d_z * 0.5, cz_bp + d_z * 0.5
        # 底板
        p1, p2 = bp_to_bl(x0, z1, y0), bp_to_bl(x1, z0, y0 + 0.026)
        add_box_mesh(bm_cer, p1.x, p1.y, y0, p2.x, p2.y, y0 + 0.026, bevel_width=0.008)
        # 四周薄边池壁（形成真实内凹盆腔）
        for bx0, bz0, bx1, bz1 in (
            (x0, z0, x1, z0 + rim_t),
            (x0, z1 - rim_t, x1, z1),
            (x0, z0 + rim_t, x0 + rim_t, z1 - rim_t),
            (x1 - rim_t, z0 + rim_t, x1, z1 - rim_t),
        ):
            q1, q2 = bp_to_bl(bx0, bz1, y0 + 0.014), bp_to_bl(bx1, bz0, y1)
            add_box_mesh(bm_cer, q1.x, q1.y, y0 + 0.014, q2.x, q2.y, y1, bevel_width=0.006)
        # 镀铬弹跳下水盖
        dc = bp_to_bl(cx_bp, cz_bp, y0 + 0.028)
        bmesh.ops.create_cone(bm_chr, cap_ends=True, cap_tris=False, segments=20, radius1=0.024, radius2=0.024, depth=0.008, matrix=Matrix.Translation(dc))

    def add_sculpted_faucet(bm_chr, fx_bp, fz_bp, base_y, dir_x, dir_z, tall=False):
        """生成精细圆柱台盆龙头（底座 + 阀体 + 斜出水管 + 侧拨手把）"""
        fc = bp_to_bl(fx_bp, fz_bp, base_y)
        stem_h = 0.24 if tall else 0.165
        bmesh.ops.create_cone(bm_chr, cap_ends=True, cap_tris=False, segments=22, radius1=0.022, radius2=0.020, depth=0.022, matrix=Matrix.Translation((fc.x, fc.y, base_y + 0.011)))
        bmesh.ops.create_cone(bm_chr, cap_ends=True, cap_tris=False, segments=22, radius1=0.016, radius2=0.015, depth=stem_h, matrix=Matrix.Translation((fc.x, fc.y, base_y + stem_h * 0.5)))
        # 出水嘴（朝盆心方向延伸：dir_x, dir_z 为户型坐标方向，Blender Y = -bpZ）
        bl_dx, bl_dy = dir_x, -dir_z
        sp_len = 0.115
        sp_y = base_y + stem_h - 0.022
        sx0 = min(fc.x, fc.x + bl_dx * sp_len) - (0.010 if abs(bl_dx) < 0.1 else 0.0)
        sx1 = max(fc.x, fc.x + bl_dx * sp_len) + (0.010 if abs(bl_dx) < 0.1 else 0.0)
        sy0 = min(fc.y, fc.y + bl_dy * sp_len) - (0.010 if abs(bl_dy) < 0.1 else 0.0)
        sy1 = max(fc.y, fc.y + bl_dy * sp_len) + (0.010 if abs(bl_dy) < 0.1 else 0.0)
        add_box_mesh(bm_chr, sx0, sy0, sp_y - 0.009, sx1, sy1, sp_y + 0.009, bevel_width=0.005)
        # 起泡器嘴
        bmesh.ops.create_cone(bm_chr, cap_ends=True, cap_tris=False, segments=16, radius1=0.010, radius2=0.009, depth=0.020, matrix=Matrix.Translation((fc.x + bl_dx * (sp_len - 0.012), fc.y + bl_dy * (sp_len - 0.012), sp_y - 0.014)))
        # 顶/侧控水细杆拨柄
        lv_y = base_y + stem_h + 0.008
        add_box_mesh(bm_chr, fc.x - 0.008, fc.y - 0.008, lv_y - 0.005, fc.x + 0.008 + bl_dx * 0.055, fc.y + 0.008 + bl_dy * 0.055, lv_y + 0.006, bevel_width=0.003)

    def add_smart_toilet(bm_cer, bm_chr, wall_x_bp, cz_bp):
        """生成一体化无水箱/超薄水箱现代智能马桶（紧贴西墙 wall_x_bp，朝东 +X）"""
        # 后部一体瓷体背箱（厚 19cm，宽 39cm，高 58cm）
        t1, t2 = bp_to_bl(wall_x_bp + 0.005, cz_bp + 0.195, 0.0), bp_to_bl(wall_x_bp + 0.20, cz_bp - 0.195, 0.56)
        add_box_mesh(bm_cer, t1.x, t1.y, 0.0, t2.x, t2.y, 0.56, bevel_width=0.035)
        # 前伸流线型加长座体底座与内缩裙边
        bc = bp_to_bl(wall_x_bp + 0.36, cz_bp, 0.0)
        bmesh.ops.create_cone(
            bm_cer, cap_ends=True, cap_tris=False, segments=32, radius1=0.145, radius2=0.188, depth=0.39,
            matrix=Matrix.Translation((bc.x, bc.y, 0.195)) @ Matrix.Diagonal((1.42, 0.96, 1.0, 1.0)),
        )
        # 一体式缓降超薄座圈与盖板（略微抬起阶差）
        bmesh.ops.create_cone(
            bm_cer, cap_ends=True, cap_tris=False, segments=32, radius1=0.184, radius2=0.178, depth=0.042,
            matrix=Matrix.Translation((bc.x - 0.01, bc.y, 0.412)) @ Matrix.Diagonal((1.44, 0.98, 1.0, 1.0)),
        )
        # 顶部超薄镀铬双档冲水按键面板
        fb = bp_to_bl(wall_x_bp + 0.105, cz_bp, 0.562)
        add_box_mesh(bm_chr, fb.x - 0.024, fb.y - 0.045, 0.558, fb.x + 0.024, fb.y + 0.045, 0.570, bevel_width=0.003)
        # 侧墙极简纸巾架（马桶南侧 38cm）
        tp = bp_to_bl(wall_x_bp + 0.005, cz_bp + 0.38, 0.68)
        add_box_mesh(bm_chr, tp.x, tp.y - 0.07, 0.665, tp.x + 0.075, tp.y + 0.07, 0.682, bevel_width=0.003)

    # 建筑底座
    p1, p2 = bp_to_bl(-0.14, 2.50, -0.17), bp_to_bl(3.10, -0.14, -0.006)
    add_box_mesh(bm_plinth, p1.x, p1.y, -0.17, p2.x, p2.y, -0.006, bevel_width=0.012)
    p3, p4 = bp_to_bl(-0.14, 11.81, -0.17), bp_to_bl(10.27, 2.23, -0.006)
    add_box_mesh(bm_plinth, p3.x, p3.y, -0.17, p4.x, p4.y, -0.006, bevel_width=0.012)

    # =========================================================================
    # 1. 厨房全套高精精装橱柜（2.96 × 1.84m，含防溅岩板、中空水槽、高弯抽拉龙头、
    #    双灶黑玻燃气灶+铸铁炉架、T型黑玻烟机、嵌入式蒸烤箱、洗碗机、零嵌十字门冰箱与黑框玻璃移门）
    # =========================================================================
    # 1A. 内缩黑色防潮踢脚板（北排 + 西排）
    k1, k2 = bp_to_bl(0.01, 0.55, 0.0), bp_to_bl(2.94, 0.01, 0.10)
    add_box_mesh(bm_kit_dark, k1.x, k1.y, 0.0, k2.x, k2.y, 0.10)
    k3, k4 = bp_to_bl(0.01, 1.79, 0.0), bp_to_bl(0.50, 0.55, 0.10)
    add_box_mesh(bm_kit_dark, k3.x, k3.y, 0.0, k4.x, k4.y, 0.10)

    # 1B. 北排功能地柜（x=0.01..2.95, z=0.01..0.60, h=0.10..0.835m）
    # 转角柜 (0.01..0.58)
    q1, q2 = bp_to_bl(0.01, 0.60, 0.10), bp_to_bl(0.58, 0.01, 0.835)
    add_box_mesh(bm_kit_cab, q1.x, q1.y, 0.10, q2.x, q2.y, 0.835, bevel_width=0.005)
    # 精细三层拉篮抽屉组（x=0.585..1.155：上浅餐具抽 + 中碗碟抽 + 下大锅抽 + 横向古铜拉手）
    for dh0, dh1 in ((0.105, 0.365), (0.373, 0.635), (0.643, 0.830)):
        d1, d2 = bp_to_bl(0.586, 0.60, dh0), bp_to_bl(1.154, 0.01, dh1)
        add_box_mesh(bm_kit_cab, d1.x, d1.y, dh0, d2.x, d2.y, dh1, bevel_width=0.005)
        h1, h2 = bp_to_bl(0.76, 0.614, dh1 - 0.028), bp_to_bl(0.98, 0.600, dh1 - 0.016)
        add_box_mesh(bm_kit_handles, h1.x, h1.y, dh1 - 0.028, h2.x, h2.y, dh1 - 0.016, bevel_width=0.002)
    # 水槽下双开门柜（x=1.16..1.82，严格居中对位北窗）
    for si in range(2):
        sx0 = 1.162 + si * 0.328
        sx1 = sx0 + 0.320
        q1, q2 = bp_to_bl(sx0, 0.60, 0.105), bp_to_bl(sx1, 0.01, 0.830)
        add_box_mesh(bm_kit_cab, q1.x, q1.y, 0.105, q2.x, q2.y, 0.830, bevel_width=0.005)
        hx = sx1 - 0.045 if si == 0 else sx0 + 0.045
        hp = bp_to_bl(hx, 0.608, 0.0)
        add_box_mesh(bm_kit_handles, hp.x - 0.006, hp.y - 0.007, 0.64, hp.x + 0.006, hp.y + 0.007, 0.80, bevel_width=0.002)
    # 嵌入式黑玻洗碗机（x=1.828..2.415, h=0.105..0.830m，含顶部不锈钢操控条与隐藏白光数显）
    dw1, dw2 = bp_to_bl(1.832, 0.602, 0.105), bp_to_bl(2.412, 0.02, 0.830)
    add_box_mesh(bm_kit_dark, dw1.x, dw1.y, 0.105, dw2.x, dw2.y, 0.830, bevel_width=0.006)
    dwc1, dwc2 = bp_to_bl(1.842, 0.610, 0.755), bp_to_bl(2.402, 0.598, 0.818)
    add_box_mesh(bm_kit_chrome, dwc1.x, dwc1.y, 0.755, dwc2.x, dwc2.y, 0.818, bevel_width=0.003)
    dwh1, dwh2 = bp_to_bl(1.94, 0.628, 0.715), bp_to_bl(2.30, 0.602, 0.733)
    add_box_mesh(bm_kit_chrome, dwh1.x, dwh1.y, 0.715, dwh2.x, dwh2.y, 0.733, bevel_width=0.003)
    dwl1, dwl2 = bp_to_bl(2.06, 0.613, 0.778), bp_to_bl(2.18, 0.608, 0.798)
    add_box_mesh(bm_kit_led, dwl1.x, dwl1.y, 0.778, dwl2.x, dwl2.y, 0.798)
    # 东端小备餐柜（x=2.42..2.95）
    q1, q2 = bp_to_bl(2.422, 0.60, 0.105), bp_to_bl(2.948, 0.01, 0.830)
    add_box_mesh(bm_kit_cab, q1.x, q1.y, 0.105, q2.x, q2.y, 0.830, bevel_width=0.005)
    hp = bp_to_bl(2.47, 0.608, 0.0)
    add_box_mesh(bm_kit_handles, hp.x - 0.006, hp.y - 0.007, 0.64, hp.x + 0.006, hp.y + 0.007, 0.80, bevel_width=0.002)

    # 1C. 西排烹饪地柜（x=0.01..0.545，严控 55cm 进深绝不突入 x=0.56 厨房门洞，z=0.60..1.80）
    # 备菜抽屉 (z=0.605..0.88)
    q1, q2 = bp_to_bl(0.01, 0.88, 0.105), bp_to_bl(0.545, 0.605, 0.830)
    add_box_mesh(bm_kit_cab, q1.x, q1.y, 0.105, q2.x, q2.y, 0.830, bevel_width=0.005)
    # 嵌入式黑玻蒸烤箱（z=0.89..1.49，位于双灶正下方，带拉丝不锈钢管状把手、控制旋钮与数显灯条）
    ov_f1, ov_f2 = bp_to_bl(0.01, 1.49, 0.105), bp_to_bl(0.535, 0.89, 0.830)
    add_box_mesh(bm_kit_cab, ov_f1.x, ov_f1.y, 0.105, ov_f2.x, ov_f2.y, 0.830, bevel_width=0.004)
    ov1, ov2 = bp_to_bl(0.520, 1.475, 0.155), bp_to_bl(0.556, 0.905, 0.775)
    add_box_mesh(bm_kit_dark, ov1.x, ov1.y, 0.155, ov2.x, ov2.y, 0.775, bevel_width=0.006)
    # 蒸烤箱视窗亮边 + 顶部管状金属长拉手 + 双旋钮 + 数显
    ovh1, ovh2 = bp_to_bl(0.556, 1.41, 0.605), bp_to_bl(0.586, 0.97, 0.625)
    add_box_mesh(bm_kit_chrome, ovh1.x, ovh1.y, 0.605, ovh2.x, ovh2.y, 0.625, bevel_width=0.004)
    for kz in (1.02, 1.36):
        kp = bp_to_bl(0.562, kz, 0.720)
        bmesh.ops.create_cone(bm_kit_chrome, cap_ends=True, cap_tris=False, segments=20, radius1=0.018, radius2=0.016, depth=0.018, matrix=Matrix.Translation(kp) @ Matrix.Rotation(math.pi / 2.0, 4, "Y"))
    ovl1, ovl2 = bp_to_bl(0.555, 1.24, 0.708), bp_to_bl(0.562, 1.14, 0.734)
    add_box_mesh(bm_kit_led, ovl1.x, ovl1.y, 0.708, ovl2.x, ovl2.y, 0.734)
    # 调料拉篮窄柜（z=1.498..1.80）
    q1, q2 = bp_to_bl(0.01, 1.80, 0.105), bp_to_bl(0.545, 1.498, 0.830)
    add_box_mesh(bm_kit_cab, q1.x, q1.y, 0.105, q2.x, q2.y, 0.830, bevel_width=0.005)
    hp = bp_to_bl(0.553, 1.65, 0.0)
    add_box_mesh(bm_kit_handles, hp.x - 0.006, hp.y - 0.06, 0.76, hp.x + 0.006, hp.y + 0.06, 0.774, bevel_width=0.002)

    # 1D. L型石英石/岩板台面 + 全覆盖防溅岩板背墙（彻底消除灶台与水槽后裸露毛坯腻子感）
    t1, t2 = bp_to_bl(0.01, 0.62, 0.835), bp_to_bl(2.95, 0.01, 0.870)
    add_box_mesh(bm_kit_stone, t1.x, t1.y, 0.835, t2.x, t2.y, 0.870, bevel_width=0.005)
    t3, t4 = bp_to_bl(0.01, 1.815, 0.835), bp_to_bl(0.555, 0.62, 0.870)
    add_box_mesh(bm_kit_stone, t3.x, t3.y, 0.835, t4.x, t4.y, 0.870, bevel_width=0.005)
    if is_full:
        # 北墙防溅岩板（精准避让北窗 x=0.88..2.08, h=0.96..2.28）
        for bx0, bx1, bh1 in ((0.01, 0.87, 1.58), (0.87, 2.09, 0.95), (2.09, 2.95, 1.58)):
            bs1, bs2 = bp_to_bl(bx0, 0.024, 0.870), bp_to_bl(bx1, 0.004, bh1)
            add_box_mesh(bm_kit_stone, bs1.x, bs1.y, 0.870, bs2.x, bs2.y, bh1, bevel_width=0.003)
        # 西墙整面防溅岩板（z=0.02..1.81, h=0.87..2.36m）
        ws1, ws2 = bp_to_bl(0.004, 1.81, 0.870), bp_to_bl(0.024, 0.02, 2.36)
        add_box_mesh(bm_kit_stone, ws1.x, ws1.y, 0.870, ws2.x, ws2.y, 2.36, bevel_width=0.003)
        # 西墙拉丝挂杆与调料搁架（h=1.24m）
        rl1, rl2 = bp_to_bl(0.032, 1.66, 1.24), bp_to_bl(0.048, 0.72, 1.258)
        add_box_mesh(bm_kit_handles, rl1.x, rl1.y, 1.24, rl2.x, rl2.y, 1.258, bevel_width=0.003)
        for rz in (0.76, 1.18, 1.62):
            rb1, rb2 = bp_to_bl(0.022, rz + 0.010, 1.240), bp_to_bl(0.046, rz - 0.010, 1.258)
            add_box_mesh(bm_kit_handles, rb1.x, rb1.y, 1.240, rb2.x, rb2.y, 1.258)
        shf1, shf2 = bp_to_bl(0.024, 1.62, 1.14), bp_to_bl(0.145, 1.38, 1.158)
        add_box_mesh(bm_kit_stone, shf1.x, shf1.y, 1.14, shf2.x, shf2.y, 1.158, bevel_width=0.003)

    # 1E. 精雕 3D 台中盆不锈钢大单槽 + 高弯抽拉式鹅颈龙头 + 皂液器
    # 外圈不锈钢盆沿（四条围边形成真实凹陷大槽）+ 槽底深灰钢板 + 落水滤网圆环
    for sx0, sz0, sx1, sz1 in (
        (1.16, 0.12, 1.82, 0.165),
        (1.16, 0.495, 1.82, 0.54),
        (1.16, 0.165, 1.205, 0.495),
        (1.775, 0.165, 1.82, 0.495),
    ):
        s1, s2 = bp_to_bl(sx0, sz1, 0.868), bp_to_bl(sx1, sz0, 0.884)
        add_box_mesh(bm_kit_chrome, s1.x, s1.y, 0.868, s2.x, s2.y, 0.884, bevel_width=0.004)
    sb1, sb2 = bp_to_bl(1.202, 0.498, 0.866), bp_to_bl(1.778, 0.162, 0.873)
    add_box_mesh(bm_kit_dark, sb1.x, sb1.y, 0.866, sb2.x, sb2.y, 0.873)
    drain_c = bp_to_bl(1.49, 0.30, 0.875)
    bmesh.ops.create_cone(bm_kit_chrome, cap_ends=True, cap_tris=False, segments=24, radius1=0.044, radius2=0.044, depth=0.007, matrix=Matrix.Translation(drain_c))
    # 多段圆弧高弯鹅颈抽拉龙头（x=1.49, z=0.075）+ 侧拨把 + 嵌入式皂液泵
    fb = bp_to_bl(1.49, 0.075, 0.870)
    bmesh.ops.create_cone(bm_kit_chrome, cap_ends=True, cap_tris=False, segments=22, radius1=0.025, radius2=0.021, depth=0.030, matrix=Matrix.Translation((fb.x, fb.y, 0.885)))
    bmesh.ops.create_cone(bm_kit_chrome, cap_ends=True, cap_tris=False, segments=20, radius1=0.012, radius2=0.012, depth=0.25, matrix=Matrix.Translation((fb.x, fb.y, 1.015)))
    # 7段圆弧鹅颈弯头（沿 -Y_bl 即 +bpZ 朝水槽中心弯曲）
    arch_r = 0.095
    arch_cy = fb.y - arch_r
    arch_cz = 1.14
    prev_pt = Vector((fb.x, fb.y, 1.14))
    for ai in range(1, 9):
        ang = (ai / 8.0) * math.pi
        cur_pt = Vector((fb.x, arch_cy + math.cos(ang) * arch_r, arch_cz + math.sin(ang) * arch_r))
        seg = cur_pt - prev_pt
        seg_len = seg.length
        mid = (prev_pt + cur_pt) * 0.5
        rot_q = Vector((0, 0, 1)).rotation_difference(seg.normalized()).to_matrix().to_4x4()
        bmesh.ops.create_cone(bm_kit_chrome, cap_ends=True, cap_tris=False, segments=16, radius1=0.0115, radius2=0.0115, depth=seg_len + 0.008, matrix=Matrix.Translation(mid) @ rot_q)
        prev_pt = cur_pt
    # 抽拉花洒喷头 + 侧控水杆 + 皂液器
    bmesh.ops.create_cone(bm_kit_chrome, cap_ends=True, cap_tris=False, segments=18, radius1=0.016, radius2=0.012, depth=0.062, matrix=Matrix.Translation((fb.x, fb.y - 2.0 * arch_r, 1.11)))
    add_box_mesh(bm_kit_chrome, fb.x + 0.014, fb.y - 0.008, 0.945, fb.x + 0.078, fb.y + 0.008, 0.960, bevel_width=0.003)
    sp = bp_to_bl(1.64, 0.085, 0.870)
    bmesh.ops.create_cone(bm_kit_chrome, cap_ends=True, cap_tris=False, segments=16, radius1=0.016, radius2=0.013, depth=0.055, matrix=Matrix.Translation((sp.x, sp.y, 0.898)))

    # 1F. 精雕双灶钢化黑玻燃气灶（铸铁四脚炉架 + 黄铜火盖 + 前置拉丝旋钮）
    h1, h2 = bp_to_bl(0.075, 1.54, 0.870), bp_to_bl(0.505, 0.86, 0.886)
    add_box_mesh(bm_kit_dark, h1.x, h1.y, 0.870, h2.x, h2.y, 0.886, bevel_width=0.004)
    for bz in (1.03, 1.37):
        bc_p = bp_to_bl(0.275, bz, 0.886)
        # 外圈盛液盘 + 铜色火盖
        bmesh.ops.create_cone(bm_kit_dark, cap_ends=True, cap_tris=False, segments=28, radius1=0.105, radius2=0.100, depth=0.010, matrix=Matrix.Translation((bc_p.x, bc_p.y, 0.891)))
        bmesh.ops.create_cone(bm_kit_handles, cap_ends=True, cap_tris=False, segments=24, radius1=0.052, radius2=0.048, depth=0.018, matrix=Matrix.Translation((bc_p.x, bc_p.y, 0.900)))
        # 铸铁十字四脚锅支架
        add_box_mesh(bm_kit_dark, bc_p.x - 0.115, bc_p.y - 0.008, 0.894, bc_p.x + 0.115, bc_p.y + 0.008, 0.916, bevel_width=0.002)
        add_box_mesh(bm_kit_dark, bc_p.x - 0.008, bc_p.y - 0.115, 0.894, bc_p.x + 0.008, bc_p.y + 0.115, 0.916, bevel_width=0.002)
        # 灶前圆旋钮
        kn_p = bp_to_bl(0.465, bz, 0.886)
        bmesh.ops.create_cone(bm_kit_chrome, cap_ends=True, cap_tris=False, segments=20, radius1=0.018, radius2=0.016, depth=0.022, matrix=Matrix.Translation((kn_p.x, kn_p.y, 0.897)))

    # 1G. 东侧零嵌十字四门钛银冰箱（x=2.34..2.94, z=1.06..1.82，外包定制柜框 + 顶柜齐平 2.64m）
    fridge_h = 1.92 if is_full else 1.32
    # 冰箱主箱体略微内缩，前贴 4 扇圆角钛银独立门板 + 竖向暗拉手槽 + 温控 LED 屏
    fb1, fb2 = bp_to_bl(2.38, 1.80, 0.02), bp_to_bl(2.94, 1.08, fridge_h)
    add_box_mesh(bm_kit_dark, fb1.x, fb1.y, 0.02, fb2.x, fb2.y, fridge_h)
    # 上左/上右冷藏门（h=0.88..fridge_h）+ 下左/下右冷冻门（h=0.03..0.86）
    f_rows = [(0.03, 0.86), (0.88, fridge_h)] if is_full else [(0.03, 0.65), (0.67, fridge_h)]
    for fh0, fh1 in f_rows:
        for fz0, fz1 in ((1.085, 1.434), (1.446, 1.795)):
            fd1, fd2 = bp_to_bl(2.34, fz1, fh0), bp_to_bl(2.385, fz0, fh1)
            add_box_mesh(bm_kit_fridge, fd1.x, fd1.y, fh0, fd2.x, fd2.y, fh1, bevel_width=0.006)
    if is_full:
        # 冰箱右门竖向隐藏温控屏
        fl1, fl2 = bp_to_bl(2.334, 1.56, 1.34), bp_to_bl(2.342, 1.50, 1.48)
        add_box_mesh(bm_kit_led, fl1.x, fl1.y, 1.34, fl2.x, fl2.y, 1.48)
        # 冰箱外包侧板与顶柜（与吊柜齐平至 2.64m）
        for fsz0, fsz1 in ((1.045, 1.075), (1.805, 1.835)):
            fp1, fp2 = bp_to_bl(2.33, fsz1, 0.0), bp_to_bl(2.95, fsz0, 2.64)
            add_box_mesh(bm_kit_cab, fp1.x, fp1.y, 0.0, fp2.x, fp2.y, 2.64, bevel_width=0.004)
        for fi in range(2):
            fz0 = 1.080 + fi * 0.362
            fz1 = fz0 + 0.354
            fu1, fu2 = bp_to_bl(2.34, fz1, 1.95), bp_to_bl(2.95, fz0, 2.64)
            add_box_mesh(bm_kit_cab, fu1.x, fu1.y, 1.95, fu2.x, fu2.y, 2.64, bevel_width=0.005)
            fhz = fz1 - 0.035 if fi == 0 else fz0 + 0.035
            fhp = bp_to_bl(2.332, fhz, 0.0)
            add_box_mesh(bm_kit_handles, fhp.x - 0.006, fhp.y - 0.006, 2.00, fhp.x + 0.006, fhp.y + 0.006, 2.18, bevel_width=0.002)

    # 1H. 多门高吊柜（h=1.58..2.64m + 顶封板 2.64..2.88m）+ T型黑玻油烟机 + 极窄黑框玻璃推拉门
    if is_full:
        for run_x0, run_x1 in ((0.01, 0.84), (2.12, 2.95)):
            dw_u = (run_x1 - run_x0) * 0.5
            for ui in range(2):
                ux0 = run_x0 + ui * dw_u + 0.004
                ux1 = run_x0 + (ui + 1) * dw_u - 0.004
                u1, u2 = bp_to_bl(ux0, 0.37, 1.58), bp_to_bl(ux1, 0.01, 2.64)
                add_box_mesh(bm_kit_cab, u1.x, u1.y, 1.58, u2.x, u2.y, 2.64, bevel_width=0.005)
                # 底部隐藏拉手槽装饰条
                uhx = ux1 - 0.04 if ui == 0 else ux0 + 0.04
                uhp = bp_to_bl(uhx, 0.378, 0.0)
                add_box_mesh(bm_kit_handles, uhp.x - 0.005, uhp.y - 0.006, 1.62, uhp.x + 0.005, uhp.y + 0.006, 1.80, bevel_width=0.002)
            # 顶部石膏/柜体封板消除顶面灰尘黑缝
            tf1, tf2 = bp_to_bl(run_x0, 0.34, 2.64), bp_to_bl(run_x1, 0.01, 2.88)
            add_box_mesh(bm_kit_cab, tf1.x, tf1.y, 2.64, tf2.x, tf2.y, 2.88)
            # 吊柜底面 3000K 暖光操作台灯带
            kl1, kl2 = bp_to_bl(run_x0 + 0.05, 0.24, 1.566), bp_to_bl(run_x1 - 0.05, 0.20, 1.580)
            add_box_mesh(bm_kit_led, kl1.x, kl1.y, 1.566, kl2.x, kl2.y, 1.580)

        # 现代极简 T 型黑玻吸油烟机（底座集烟腔 + 不锈钢油网 + 触控发光条 + 烟道立罩 + 照明灯带）
        rh1, rh2 = bp_to_bl(0.01, 1.58, 1.55), bp_to_bl(0.47, 0.82, 1.69)
        add_box_mesh(bm_kit_dark, rh1.x, rh1.y, 1.55, rh2.x, rh2.y, 1.69, bevel_width=0.006)
        # 烟机前缘黑玻斜挡板与触控亮条
        rf1, rf2 = bp_to_bl(0.455, 1.58, 1.55), bp_to_bl(0.482, 0.82, 1.69)
        add_box_mesh(bm_kit_dark, rf1.x, rf1.y, 1.55, rf2.x, rf2.y, 1.69, bevel_width=0.004)
        rl_t1, rl_t2 = bp_to_bl(0.478, 1.32, 1.605), bp_to_bl(0.486, 1.08, 1.630)
        add_box_mesh(bm_kit_led, rl_t1.x, rl_t1.y, 1.605, rl_t2.x, rl_t2.y, 1.630)
        # 烟机底部双片不锈钢滤网与暖光灶台照明灯
        rg1, rg2 = bp_to_bl(0.10, 1.50, 1.542), bp_to_bl(0.40, 0.90, 1.552)
        add_box_mesh(bm_kit_chrome, rg1.x, rg1.y, 1.542, rg2.x, rg2.y, 1.552, bevel_width=0.002)
        rhl1, rhl2 = bp_to_bl(0.06, 1.46, 1.540), bp_to_bl(0.09, 0.94, 1.552)
        add_box_mesh(bm_kit_led, rhl1.x, rhl1.y, 1.540, rhl2.x, rhl2.y, 1.552)
        # 上部烟管围罩直通天花
        rh3, rh4 = bp_to_bl(0.01, 1.39, 1.69), bp_to_bl(0.30, 1.01, 2.88)
        add_box_mesh(bm_kit_dark, rh3.x, rh3.y, 1.69, rh4.x, rh4.y, 2.88, bevel_width=0.005)

        # 厨房南口极窄黑框双联动玻璃移门（x=0.56..2.16, z=1.89，两扇向两侧半开，中央留 78cm 净通行口）
        tr1, tr2 = bp_to_bl(0.56, 1.925, 2.18), bp_to_bl(2.16, 1.855, 2.22)
        add_box_mesh(bm_kit_dark, tr1.x, tr1.y, 2.18, tr2.x, tr2.y, 2.22, bevel_width=0.002)
        for lx0, lx1, lz_c, h_side in ((0.57, 0.97, 1.878, "right"), (1.75, 2.15, 1.902, "left")):
            fw = 0.026
            for fx0, fx1, fh0, fh1 in (
                (lx0, lx0 + fw, 0.01, 2.18),
                (lx1 - fw, lx1, 0.01, 2.18),
                (lx0, lx1, 0.01, 0.045),
                (lx0, lx1, 2.15, 2.18),
                (lx0, lx1, 1.06, 1.082),
            ):
                p1, p2 = bp_to_bl(fx0, lz_c + 0.012, fh0), bp_to_bl(fx1, lz_c - 0.012, fh1)
                add_box_mesh(bm_kit_dark, p1.x, p1.y, fh0, p2.x, p2.y, fh1, bevel_width=0.002)
            # 极简竖拉手
            hx = lx1 - 0.036 if h_side == "right" else lx0 + 0.036
            hp1, hp2 = bp_to_bl(hx - 0.006, lz_c + 0.024, 0.94), bp_to_bl(hx + 0.006, lz_c - 0.024, 1.24)
            add_box_mesh(bm_kit_handles, hp1.x, hp1.y, 0.94, hp2.x, hp2.y, 1.24, bevel_width=0.002)
            # 玻璃门芯
            gp1, gp2 = bp_to_bl(lx0 + fw, lz_c + 0.004, 0.045), bp_to_bl(lx1 - fw, lz_c - 0.004, 2.15)
            add_box_mesh(bm_kit_glass, gp1.x, gp1.y, 0.045, gp2.x, gp2.y, 2.15)

    # =========================================================================
    # 2. 入户玄关通顶悬空收纳鞋柜（紧贴东墙 x=2.91，零缝隙，含底部换鞋槽灯带、
    #    中空原木端景壁龛与隐藏灯带、上下各 4 门通顶收纳 + 入户门智能指纹锁）
    # =========================================================================
    ec_h = 2.74 if is_full else 1.32
    # 局部 5cm 补齐板封严 z=2.04..2.37 处外墙与内墙台阶缝
    ef1, ef2 = bp_to_bl(2.90, 2.37, 0.18), bp_to_bl(2.96, 2.04, ec_h)
    add_box_mesh(bm_entry_cab, ef1.x, ef1.y, 0.18, ef2.x, ef2.y, ec_h)
    # 4 扇下部悬空鞋柜门（h=0.18..0.94m, z=2.04..3.48）
    for ei in range(4):
        ez0 = 2.045 + ei * 0.358
        ez1 = ez0 + 0.350
        e1, e2 = bp_to_bl(2.51, ez1, 0.18), bp_to_bl(2.905, ez0, 0.94)
        add_box_mesh(bm_entry_cab, e1.x, e1.y, 0.18, e2.x, e2.y, 0.94, bevel_width=0.005)
        ehz = ez1 - 0.036 if ei % 2 == 0 else ez0 + 0.036
        ehp = bp_to_bl(2.502, ehz, 0.0)
        add_box_mesh(bm_entry_handles, ehp.x - 0.006, ehp.y - 0.006, 0.72, ehp.x + 0.006, ehp.y + 0.006, 0.90, bevel_width=0.002)
    # 底部悬空换鞋槽 3000K 感应暖光灯带
    el1, el2 = bp_to_bl(2.60, 3.42, 0.172), bp_to_bl(2.64, 2.10, 0.182)
    add_box_mesh(bm_entry_led, el1.x, el1.y, 0.172, el2.x, el2.y, 0.182)
    # 中空原木壁龛端景台面、背板与小托盘（h=0.94..1.42m）
    ew1, ew2 = bp_to_bl(2.505, 3.48, 0.94), bp_to_bl(2.905, 2.04, 0.972)
    add_box_mesh(bm_entry_wood, ew1.x, ew1.y, 0.94, ew2.x, ew2.y, 0.972, bevel_width=0.004)
    if is_full:
        ewb1, ewb2 = bp_to_bl(2.86, 3.47, 0.972), bp_to_bl(2.905, 2.05, 1.42)
        add_box_mesh(bm_entry_wood, ewb1.x, ewb1.y, 0.972, ewb2.x, ewb2.y, 1.42)
        for esz0, esz1 in ((2.04, 2.07), (3.45, 3.48)):
            es1, es2 = bp_to_bl(2.51, esz1, 0.94), bp_to_bl(2.905, esz0, 1.42)
            add_box_mesh(bm_entry_cab, es1.x, es1.y, 0.94, es2.x, es2.y, 1.42, bevel_width=0.004)
        # 壁龛顶暖光洗墙灯带
        el3, el4 = bp_to_bl(2.74, 3.42, 1.406), bp_to_bl(2.78, 2.10, 1.418)
        add_box_mesh(bm_entry_led, el3.x, el3.y, 1.406, el4.x, el4.y, 1.418)
        # 壁龛钥匙托盘与装饰摆件
        tr_c = bp_to_bl(2.68, 2.76, 0.972)
        bmesh.ops.create_cone(bm_entry_handles, cap_ends=True, cap_tris=False, segments=24, radius1=0.095, radius2=0.105, depth=0.022, matrix=Matrix.Translation((tr_c.x, tr_c.y, 0.983)))
        # 上部 4 扇通顶储物门（h=1.42..2.74m）
        for ei in range(4):
            ez0 = 2.045 + ei * 0.358
            ez1 = ez0 + 0.350
            e1, e2 = bp_to_bl(2.51, ez1, 1.42), bp_to_bl(2.905, ez0, ec_h)
            add_box_mesh(bm_entry_cab, e1.x, e1.y, 1.42, e2.x, e2.y, ec_h, bevel_width=0.005)
            ehz = ez1 - 0.036 if ei % 2 == 0 else ez0 + 0.036
            ehp = bp_to_bl(2.502, ehz, 0.0)
            add_box_mesh(bm_entry_handles, ehp.x - 0.006, ehp.y - 0.006, 1.48, ehp.x + 0.006, ehp.y + 0.006, 1.72, bevel_width=0.002)
    # 入户装甲门内侧智能指纹锁面板（x=0.00, z=2.84, h=1.00..1.34m）+ 纹理地垫
    lk1, lk2 = bp_to_bl(0.015, 2.86, 0.98), bp_to_bl(0.048, 2.79, 1.32)
    add_box_mesh(bm_entry_handles, lk1.x, lk1.y, 0.98, lk2.x, lk2.y, 1.32, bevel_width=0.005)
    m1, m2 = bp_to_bl(0.03, 2.92, 0.0), bp_to_bl(0.76, 2.00, 0.014)
    add_box_mesh(bm_entry_mat, m1.x, m1.y, 0.0, m2.x, m2.y, 0.014, bevel_width=0.005)

    # =========================================================================
    # 3. 客卫（1.45×1.90m）与主卫（2.28×2.13m）酒店级精装洁具、背光智能镜与淋浴房
    #    所有构件 100% 紧贴无缩水内墙（零悬空缝隙）
    # =========================================================================
    # 3A. 客卫（东墙 x=7.33，西墙 x=5.88，北墙 z=2.37，南墙 z=4.27）
    # 东墙悬空双门浴室柜（错位靠北 z=2.58..3.42, x=6.86..7.325，留足与马桶间人体通道）
    for gi in range(2):
        gz0 = 2.584 + gi * 0.418
        gz1 = gz0 + 0.410
        gv1, gv2 = bp_to_bl(6.86, gz1, 0.28), bp_to_bl(7.325, gz0, 0.80)
        add_box_mesh(bm_bath_cab, gv1.x, gv1.y, 0.28, gv2.x, gv2.y, 0.80, bevel_width=0.006)
        ghz = gz1 - 0.04 if gi == 0 else gz0 + 0.04
        ghp = bp_to_bl(6.852, ghz, 0.0)
        add_box_mesh(bm_bath_handles, ghp.x - 0.005, ghp.y - 0.006, 0.64, ghp.x + 0.005, ghp.y + 0.006, 0.77, bevel_width=0.002)
    # 客卫底槽悬浮暖光灯带 + 洞石台面与挡水沿
    gl1, gl2 = bp_to_bl(6.98, 3.38, 0.268), bp_to_bl(7.02, 2.62, 0.280)
    add_box_mesh(bm_bath_led, gl1.x, gl1.y, 0.268, gl2.x, gl2.y, 0.280)
    gtp1, gtp2 = bp_to_bl(6.845, 3.43, 0.80), bp_to_bl(7.33, 2.57, 0.835)
    add_box_mesh(bm_bath_stone, gtp1.x, gtp1.y, 0.80, gtp2.x, gtp2.y, 0.835, bevel_width=0.005)
    gbs1, gbs2 = bp_to_bl(7.31, 3.43, 0.835), bp_to_bl(7.33, 2.57, 0.90)
    add_box_mesh(bm_bath_stone, gbs1.x, gbs1.y, 0.835, gbs2.x, gbs2.y, 0.90, bevel_width=0.003)
    # 客卫中空薄边陶瓷台盆 + 精细龙头
    add_sculpted_basin(bm_bath_ceramic, bm_bath_chrome, 7.06, 3.00, 0.835, 0.50, 0.36, orient="x")
    add_sculpted_faucet(bm_bath_chrome, 7.26, 3.00, 0.835, -1.0, 0.0, tall=False)
    if is_full:
        # 客卫极窄黑框智能 LED 背光长镜（紧贴东墙 x=7.33）
        gmf1, gmf2 = bp_to_bl(7.302, 3.38, 1.08), bp_to_bl(7.326, 2.62, 1.86)
        add_box_mesh(bm_bath_handles, gmf1.x, gmf1.y, 1.08, gmf2.x, gmf2.y, 1.86, bevel_width=0.004)
        gm1, gm2 = bp_to_bl(7.296, 3.365, 1.095), bp_to_bl(7.306, 2.635, 1.845)
        add_box_mesh(bm_bath_mirror, gm1.x, gm1.y, 1.095, gm2.x, gm2.y, 1.845, bevel_width=0.002)
        gml1, gml2 = bp_to_bl(7.320, 3.39, 1.072), bp_to_bl(7.330, 2.61, 1.868)
        add_box_mesh(bm_bath_led, gml1.x, gml1.y, 1.072, gml2.x, gml2.y, 1.868)
        # 客卫西墙哑光黑毛巾杆
        tw1, tw2 = bp_to_bl(5.93, 3.16, 1.18), bp_to_bl(5.948, 2.68, 1.198)
        add_box_mesh(bm_bath_handles, tw1.x, tw1.y, 1.18, tw2.x, tw2.y, 1.198, bevel_width=0.003)
        for tz in (2.72, 3.12):
            tb1, tb2 = bp_to_bl(5.882, tz + 0.012, 1.178), bp_to_bl(5.94, tz - 0.012, 1.20)
            add_box_mesh(bm_bath_handles, tb1.x, tb1.y, 1.178, tb2.x, tb2.y, 1.20)
    # 客卫西墙一体化智能马桶（错位靠南 z=3.70，紧贴西墙 x=5.88）
    add_smart_toilet(bm_bath_ceramic, bm_bath_chrome, 5.88, 3.70)

    # 3B. 主卫（西墙 x=7.85，东墙 x=10.13，北墙 z=5.43，南墙 z=7.56）
    # 南墙 1.48m 双台盆悬浮四抽浴室柜（x=8.44..9.92, z=7.04..7.555，紧贴南墙 z=7.56 且避让西侧房门开启）
    for mi in range(2):
        mx0 = 8.444 + mi * 0.738
        mx1 = mx0 + 0.730
        for mh0, mh1 in ((0.28, 0.535), (0.545, 0.80)):
            mv1, mv2 = bp_to_bl(mx0, 7.555, mh0), bp_to_bl(mx1, 7.04, mh1)
            add_box_mesh(bm_bath_cab, mv1.x, mv1.y, mh0, mv2.x, mv2.y, mh1, bevel_width=0.006)
            mh_x0, mh_x1 = (mx0 + mx1) * 0.5 - 0.14, (mx0 + mx1) * 0.5 + 0.14
            mhp1, mhp2 = bp_to_bl(mh_x0, 7.040, mh1 - 0.032), bp_to_bl(mh_x1, 7.026, mh1 - 0.018)
            add_box_mesh(bm_bath_handles, mhp1.x, mhp1.y, mh1 - 0.032, mhp2.x, mhp2.y, mh1 - 0.018, bevel_width=0.002)
    # 主卫柜底悬浮暖光灯带 + 洞石台面与防溅背板
    ml1, ml2 = bp_to_bl(8.50, 7.36, 0.266), bp_to_bl(9.86, 7.32, 0.280)
    add_box_mesh(bm_bath_led, ml1.x, ml1.y, 0.266, ml2.x, ml2.y, 0.280)
    mt1, mt2 = bp_to_bl(8.43, 7.56, 0.80), bp_to_bl(9.93, 7.025, 0.838)
    add_box_mesh(bm_bath_stone, mt1.x, mt1.y, 0.80, mt2.x, mt2.y, 0.838, bevel_width=0.005)
    mbs1, mbs2 = bp_to_bl(8.43, 7.56, 0.838), bp_to_bl(9.93, 7.54, 0.905)
    add_box_mesh(bm_bath_stone, mbs1.x, mbs1.y, 0.838, mbs2.x, mbs2.y, 0.905, bevel_width=0.003)
    # 主卫双中空薄边台盆 + 双精细冷热龙头 + 双智能 LED 背光圆镜
    for bx in (8.81, 9.55):
        add_sculpted_basin(bm_bath_ceramic, bm_bath_chrome, bx, 7.26, 0.838, 0.52, 0.36, orient="z")
        add_sculpted_faucet(bm_bath_chrome, bx, 7.47, 0.838, 0.0, -1.0, tall=False)
        if is_full:
            # 镜后暖白光环形灯带 + 深古铜窄框 + 高反镜面（紧贴南墙 z=7.56）
            mc_led = bp_to_bl(bx, 7.550, 1.46)
            bmesh.ops.create_cone(bm_bath_led, cap_ends=True, cap_tris=False, segments=36, radius1=0.322, radius2=0.322, depth=0.012, matrix=Matrix.Translation(mc_led) @ Matrix.Rotation(math.pi / 2.0, 4, "X"))
            mc_frm = bp_to_bl(bx, 7.536, 1.46)
            bmesh.ops.create_cone(bm_bath_handles, cap_ends=True, cap_tris=False, segments=36, radius1=0.308, radius2=0.308, depth=0.022, matrix=Matrix.Translation(mc_frm) @ Matrix.Rotation(math.pi / 2.0, 4, "X"))
            mc_mir = bp_to_bl(bx, 7.523, 1.46)
            bmesh.ops.create_cone(bm_bath_mirror, cap_ends=True, cap_tris=False, segments=36, radius1=0.296, radius2=0.296, depth=0.008, matrix=Matrix.Translation(mc_mir) @ Matrix.Rotation(math.pi / 2.0, 4, "X"))
    # 主卫台面摆件（极简陶瓷漱口杯与香薰瓶）
    for dx_b, dz_b, r_b, h_b in ((9.18, 7.42, 0.032, 0.11), (9.24, 7.44, 0.024, 0.085)):
        bp_p = bp_to_bl(dx_b, dz_b, 0.838)
        bmesh.ops.create_cone(bm_bath_ceramic, cap_ends=True, cap_tris=False, segments=18, radius1=r_b, radius2=r_b * 0.9, depth=h_b, matrix=Matrix.Translation((bp_p.x, bp_p.y, 0.838 + h_b * 0.5)))

    # 主卫西墙一体化智能马桶（z=5.96，紧贴西墙 x=7.85，避开南侧门洞 z=6.62..7.44）
    add_smart_toilet(bm_bath_ceramic, bm_bath_chrome, 7.85, 5.96)

    # 主卫东北角酒店级步入式玻璃淋浴间（x=9.04..10.12, z=5.44..6.46，净留 58cm 宽步入通道至浴室柜）
    # 石材挡水条（沿西/南两面围合）
    sc1, sc2 = bp_to_bl(9.00, 6.48, 0.0), bp_to_bl(9.08, 5.44, 0.055)
    add_box_mesh(bm_bath_stone, sc1.x, sc1.y, 0.0, sc2.x, sc2.y, 0.055, bevel_width=0.005)
    sc3, sc4 = bp_to_bl(9.00, 6.48, 0.0), bp_to_bl(10.12, 6.40, 0.055)
    add_box_mesh(bm_bath_stone, sc3.x, sc3.y, 0.0, sc4.x, sc4.y, 0.055, bevel_width=0.005)
    sh_h = 2.12 if is_full else 1.32
    # 淋浴超白钢化玻璃隔断 + 极窄哑光黑/古铜边框型材与拉杆
    sh1, sh2 = bp_to_bl(9.034, 6.45, 0.055), bp_to_bl(9.048, 5.44, sh_h)
    add_box_mesh(bm_bath_glass, sh1.x, sh1.y, 0.055, sh2.x, sh2.y, sh_h)
    for fx0, fz0, fx1, fz1, fh0, fh1 in (
        (9.026, 5.435, 9.056, 5.468, 0.055, sh_h),
        (9.026, 6.432, 9.056, 6.462, 0.055, sh_h),
        (9.026, 5.435, 9.056, 6.462, 0.055, 0.082),
        (9.026, 5.435, 9.056, 6.462, sh_h - 0.026, sh_h),
    ):
        p1, p2 = bp_to_bl(fx0, fz1, fh0), bp_to_bl(fx1, fz0, fh1)
        add_box_mesh(bm_bath_handles, p1.x, p1.y, fh0, p2.x, p2.y, fh1, bevel_width=0.003)
    if is_full:
        # 顶部横向固定拉杆（连接玻璃隔断顶至东外墙）
        sb_t1, sb_t2 = bp_to_bl(9.04, 6.44, sh_h - 0.018), bp_to_bl(10.12, 6.415, sh_h + 0.006)
        add_box_mesh(bm_bath_handles, sb_t1.x, sb_t1.y, sh_h - 0.018, sb_t2.x, sb_t2.y, sh_h + 0.006, bevel_width=0.002)
        # 淋浴区北墙石材背板与发光收纳壁龛（x=9.12..10.12, z=5.435）
        swp1, swp2 = bp_to_bl(9.10, 5.456, 0.055), bp_to_bl(10.12, 5.434, 2.38)
        add_box_mesh(bm_bath_stone, swp1.x, swp1.y, 0.055, swp2.x, swp2.y, 2.38, bevel_width=0.003)
        # 突出式壁龛边框搁板 + 顶部暖光灯带 + 两瓶极简洗浴瓶
        for ny0, ny1 in ((1.06, 1.085), (1.38, 1.405)):
            np1, np2 = bp_to_bl(9.16, 5.56, ny0), bp_to_bl(9.52, 5.45, ny1)
            add_box_mesh(bm_bath_stone, np1.x, np1.y, ny0, np2.x, np2.y, ny1, bevel_width=0.003)
        nl1, nl2 = bp_to_bl(9.18, 5.52, 1.370), bp_to_bl(9.50, 5.49, 1.382)
        add_box_mesh(bm_bath_led, nl1.x, nl1.y, 1.370, nl2.x, nl2.y, 1.382)
        for bx_p, r_p, h_p in ((9.26, 0.028, 0.16), (9.37, 0.026, 0.14)):
            bp_p = bp_to_bl(bx_p, 5.505, 1.085)
            bmesh.ops.create_cone(bm_bath_ceramic, cap_ends=True, cap_tris=False, segments=16, radius1=r_p, radius2=r_p * 0.92, depth=h_p, matrix=Matrix.Translation((bp_p.x, bp_p.y, 1.085 + h_p * 0.5)))
        # 恒温雨淋花洒套装（横向恒温阀体 + 双控温旋钮 + 圆柱立管 + 顶喷雨淋盘 + 侧手持花洒）
        sr = bp_to_bl(9.72, 5.475, 0.0)
        # 恒温混水阀横杆（h=1.04m）
        add_box_mesh(bm_bath_chrome, sr.x - 0.125, sr.y - 0.042, 1.02, sr.x + 0.125, sr.y + 0.015, 1.062, bevel_width=0.006)
        for kx in (-0.115, 0.115):
            bmesh.ops.create_cone(bm_bath_chrome, cap_ends=True, cap_tris=False, segments=20, radius1=0.022, radius2=0.020, depth=0.025, matrix=Matrix.Translation((sr.x + kx, sr.y - 0.02, 1.041)) @ Matrix.Rotation(math.pi / 2.0, 4, "Y"))
        # 圆柱立管 + 顶喷弯臂 + Ø26cm 超薄大顶喷
        bmesh.ops.create_cone(bm_bath_chrome, cap_ends=True, cap_tris=False, segments=18, radius1=0.012, radius2=0.012, depth=1.14, matrix=Matrix.Translation((sr.x, sr.y - 0.012, 1.62)))
        add_box_mesh(bm_bath_chrome, sr.x - 0.011, sr.y - 0.34, 2.17, sr.x + 0.011, sr.y + 0.005, 2.192, bevel_width=0.004)
        bmesh.ops.create_cone(bm_bath_chrome, cap_ends=True, cap_tris=False, segments=32, radius1=0.13, radius2=0.13, depth=0.014, matrix=Matrix.Translation((sr.x, sr.y - 0.32, 2.155)))
        # 侧挂手持花洒支座与手柄
        bmesh.ops.create_cone(bm_bath_chrome, cap_ends=True, cap_tris=False, segments=16, radius1=0.014, radius2=0.018, depth=0.18, matrix=Matrix.Translation((sr.x + 0.17, sr.y - 0.045, 1.48)) @ Matrix.Rotation(math.radians(16.0), 4, "X"))
        bmesh.ops.create_cone(bm_bath_chrome, cap_ends=True, cap_tris=False, segments=20, radius1=0.045, radius2=0.042, depth=0.016, matrix=Matrix.Translation((sr.x + 0.17, sr.y - 0.068, 1.575)) @ Matrix.Rotation(math.radians(32.0), 4, "X"))

    for b in (
        bm_plinth, bm_kit_cab, bm_kit_stone, bm_kit_fridge, bm_kit_dark,
        bm_entry_cab, bm_entry_wood, bm_entry_mat,
        bm_bath_cab, bm_bath_stone, bm_bath_ceramic, bm_bath_mirror,
    ):
        apply_meter_box_uv(b)

    finalize_bmesh_object("MaquettePlinth", bm_plinth, mats["plinth"], fix_col)
    finalize_bmesh_object("KitchenCabinets", bm_kit_cab, mats["cabinet"], fix_col)
    finalize_bmesh_object("KitchenHandles", bm_kit_handles, mats["bronze"], fix_col)
    finalize_bmesh_object("KitchenCountertops", bm_kit_stone, mats["stone"], fix_col)
    finalize_bmesh_object("KitchenChrome", bm_kit_chrome, mats["chrome"], fix_col, smooth=True)
    finalize_bmesh_object("KitchenFridge", bm_kit_fridge, mats["ceramic"], fix_col, smooth=False)
    finalize_bmesh_object("KitchenAppliances", bm_kit_dark, mats["dark"], fix_col)
    finalize_bmesh_object("KitchenSlidingGlass", bm_kit_glass, mats["glass"], fix_col)
    finalize_bmesh_object("KitchenAccentLEDs", bm_kit_led, mats["led_warm"], fix_col)
    finalize_bmesh_object("EntryShoeCabinet", bm_entry_cab, mats["cabinet"], fix_col)
    finalize_bmesh_object("EntryCabinetWood", bm_entry_wood, mats["oak"], fix_col)
    finalize_bmesh_object("EntryCabinetHandles", bm_entry_handles, mats["bronze"], fix_col)
    finalize_bmesh_object("EntryLEDs", bm_entry_led, mats["led_warm"], fix_col)
    finalize_bmesh_object("EntryMat", bm_entry_mat, mats["dark"], fix_col)
    finalize_bmesh_object("BathVanities", bm_bath_cab, mats["cabinet"], fix_col)
    finalize_bmesh_object("BathHandles", bm_bath_handles, mats["bronze"], fix_col)
    finalize_bmesh_object("BathCountertops", bm_bath_stone, mats["stone"], fix_col)
    finalize_bmesh_object("BathCeramics", bm_bath_ceramic, mats["ceramic"], fix_col, smooth=True)
    finalize_bmesh_object("BathChrome", bm_bath_chrome, mats["chrome"], fix_col, smooth=True)
    finalize_bmesh_object("ShowerGlass", bm_bath_glass, mats["glass"], fix_col)
    finalize_bmesh_object("BathMirrors", bm_bath_mirror, mats["mirror"], fix_col, smooth=True)
    finalize_bmesh_object("BathLEDs", bm_bath_led, mats["led_warm"], fix_col)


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
    for hname in ("WindowGlass", "ShowerGlass", "KitchenSlidingGlass", "CurtainLivingSheer", "CurtainMasterSheer", "MaquettePlinth"):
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
        "EntryShoeCabinet", "EntryCabinetWood", "EntryCabinetHandles", "EntryLEDs", "EntryMat",
        "KitchenCabinets", "KitchenHandles", "KitchenCountertops", "KitchenChrome",
        "KitchenFridge", "KitchenAppliances", "KitchenSlidingGlass", "KitchenAccentLEDs",
        "BathVanities", "BathHandles", "BathCountertops", "BathCeramics", "BathChrome", "BathMirrors", "BathLEDs",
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

    # ---------- PASS 1B: 2048x2048 Cycles Nishita 物理天光 + 30° 午后暖阳多反弹 GI 照度图 ----------
    t_gi = time.time()
    gi_size = 2048
    gi_img = bpy.data.images.new("RoomGI", width=gi_size, height=gi_size, alpha=False, float_buffer=True)

    # 采用 Blender Cycles 原生 Nishita 物理大气天光模型：真实瑞利/米氏大气散射 + 西南 30° 暖太阳光斜射进厅
    world = scene.world
    world.use_nodes = True
    wnt = world.node_tree
    wnt.nodes.clear()
    w_sky = wnt.nodes.new("ShaderNodeTexSky")
    w_sky.sky_type = "MULTIPLE_SCATTERING"
    w_sky.sun_disc = True
    w_sky.sun_size = math.radians(3.2)
    w_sky.sun_intensity = 1.85
    # Blender SkyTexture: 0° = 北(+Y), 180° = 南(-Y)；设 152° 让西南午后暖阳精准斜射穿入 5.9m 南阳台落地窗与主卧飘窗！
    w_sky.sun_elevation = math.radians(27.0)
    w_sky.sun_rotation = math.radians(152.0)
    w_sky.altitude = 120.0
    if hasattr(w_sky, "air_density"):
        w_sky.air_density = 1.2
    if hasattr(w_sky, "dust_density"):
        w_sky.dust_density = 1.45
    if hasattr(w_sky, "ozone_density"):
        w_sky.ozone_density = 1.25
    w_bg = wnt.nodes.new("ShaderNodeBackground")
    w_bg.inputs["Strength"].default_value = 0.62
    w_out = wnt.nodes.new("ShaderNodeOutputWorld")
    wnt.links.new(w_sky.outputs["Color"], w_bg.inputs["Color"])
    wnt.links.new(w_bg.outputs["Background"], w_out.inputs["Surface"])

    # 仅留极轻柔的辅助平行光对齐西南天光主方向，保持单一清晰阳光轴线（零双重重影）
    sun_data = bpy.data.lights.new("_BakeSun", type="SUN")
    sun_data.energy = 0.6
    sun_data.color = (1.0, 0.90, 0.74)
    sun_data.angle = math.radians(10.0)
    sun_obj = bpy.data.objects.new("_BakeSun", sun_data)
    scene.collection.objects.link(sun_obj)
    sun_obj.rotation_euler = (math.radians(60.0), math.radians(14.0), math.radians(-26.0))

    # 仅在封闭过道与厨卫保留克制微弱环境补光（较 V8 削减 70%），彻底保留真实窗光衰减与明暗立体反差
    fill_lights = []
    for lname, bx, bz, h, energy, sz, col_rgb in (
        ("_GiHall", 2.0, 4.2, 2.74, 7.5, 1.5, (1.0, 0.92, 0.80)),
        ("_GiBed1", 4.4, 3.9, 2.74, 5.5, 1.2, (0.94, 0.96, 1.0)),
        ("_GiBed2", 8.7, 3.9, 2.74, 5.5, 1.2, (0.94, 0.96, 1.0)),
        ("_GiKit", 1.5, 1.0, 2.74, 7.0, 1.0, (0.99, 0.96, 0.91)),
        ("_GiMBath", 8.9, 6.5, 2.74, 6.5, 0.9, (0.98, 0.96, 0.94)),
        ("_GiGBath", 6.6, 3.3, 2.74, 5.0, 0.7, (0.96, 0.97, 1.0)),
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

    scene.cycles.samples = 56
    scene.render.bake.target = "IMAGE_TEXTURES"
    scene.render.bake.margin = 14
    # 仅烘焙纯多反弹间接全局光 (INDIRECT GI)：彻底杜绝与实时 4K 阳光叠加造成南向墙面过曝死白，
    # 同时保留真实的阳光地板→天花暖金反弹、天光冷暖色温对比与门窗暗角深邃立体感！
    scene.render.bake.use_pass_direct = False
    scene.render.bake.use_pass_indirect = True
    scene.render.bake.use_pass_color = False

    for idx, obj in enumerate(arch_objs):
        bpy.ops.object.select_all(action="DESELECT")
        obj.select_set(True)
        bpy.context.view_layer.objects.active = obj
        scene.render.bake.use_clear = (idx == 0)
        bpy.ops.object.bake(type="DIFFUSE", pass_filter={"INDIRECT"})

    gi_path = os.path.join(TEXTURES_DIR, "room-lightmap.jpg")
    old_vt = scene.view_settings.view_transform
    old_exp = scene.view_settings.exposure
    scene.view_settings.view_transform = "Filmic"
    scene.view_settings.exposure = 0.25
    scene.render.image_settings.file_format = "JPEG"
    scene.render.image_settings.quality = 92
    gi_img.save_render(gi_path, scene=scene)
    scene.view_settings.view_transform = old_vt
    scene.view_settings.exposure = old_exp
    print(f"  [Cycles] 已烘焙 2K 纯间接反弹 Nishita GI 光照图：{gi_path} ({os.path.getsize(gi_path) // 1024} KB, {time.time() - t_gi:.1f}s)")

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
        "Baseboards", "CeilingCoves", "DoorFrames", "DoorLeaves", "EntryDoor",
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
