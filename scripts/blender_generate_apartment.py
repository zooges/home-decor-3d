"""
栖室 (home-decor-3d) — 高精度 1:1 真实户型 Blender 自动建模与 Draco 导出脚本
依据户型图 IMG_8898.jpg（10.13m × 11.67m，层高 2.80m，单位：米）

运行命令（自动输出可编辑 .blend 源文件及完整层高/矮墙剖视两套 Draco .glb）：
  /Applications/Blender.app/Contents/MacOS/Blender --background --python scripts/blender_generate_apartment.py
"""

import math
import os
import bpy
import bmesh
from mathutils import Vector, Matrix

WIDTH = 10.13
DEPTH = 11.67
FULL_HEIGHT = 2.80
CUTAWAY_HEIGHT = 1.38
TILE_UNIT = 2.80

PROJECT_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MODELS_DIR = os.path.join(PROJECT_ROOT, "public", "models")
BLENDER_DIR = os.path.join(PROJECT_ROOT, "blender")


def bp_to_bl(bp_x: float, bp_z: float, h: float = 0.0) -> Vector:
    """户型坐标（西北角原点，X向东，Z向南）-> Blender坐标（中心原点，X向东，Y向北，Z向上）"""
    return Vector((bp_x - WIDTH / 2.0, DEPTH / 2.0 - bp_z, h))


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


def ensure_collection(name: str):
    if name in bpy.data.collections:
        return bpy.data.collections[name]
    col = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(col)
    return col


def srgb_to_lin(c: float) -> float:
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def make_material(
    name: str,
    rgba,
    roughness: float = 0.75,
    metallic: float = 0.0,
    alpha: float = 1.0,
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
    return mat


def add_quad_meter_uv(bm, p0, p1, p2, p3, u0, v0, u1, v1):
    """按逆时针顺序添加单面四边形并写入米制 UV"""
    uv_layer = bm.loops.layers.uv.verify()
    verts = [bm.verts.new(p) for p in (p0, p1, p2, p3)]
    face = bm.faces.new(verts)
    uvs = [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]
    for loop, uv in zip(face.loops, uvs):
        loop[uv_layer].uv = uv
    return face


def add_box_mesh(bm, x1, y1, z1, x2, y2, z2, bevel_width: float = 0.0):
    """在 BMesh 内添加实心轴对齐盒子并自动赋予世界米制 UV"""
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
            offset=bevel_width,
            segments=2,
            affect="EDGES",
            clamp_overlap=True,
        )


def apply_meter_box_uv(bm):
    uv_layer = bm.loops.layers.uv.verify()
    bm.faces.ensure_lookup_table()
    for face in bm.faces:
        n = face.normal
        for loop in face.loops:
            co = loop.vert.co
            if abs(n.z) > 0.7:
                u, v = (co.x + WIDTH / 2.0) / TILE_UNIT, (DEPTH / 2.0 - co.y) / TILE_UNIT
            elif abs(n.x) > 0.7:
                u, v = (DEPTH / 2.0 - co.y) / TILE_UNIT, co.z / TILE_UNIT
            else:
                u, v = (co.x + WIDTH / 2.0) / TILE_UNIT, co.z / TILE_UNIT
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
    """
    核心墙体建模：
    - 外墙室内侧生成严格朝内的单面网格（Three.js FrontSide 背面自动剔除，任何视角旋转不挡视线）
    - 内隔墙生成双面饰面 + 门洞内侧收口 + 独立哑光石材顶面盖板
    - 同步生成 75mm 倒角踢脚线、窗框窗台玻璃、精装门套与微开实木门扇
    """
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

    # (id, x1, z1, x2, z2, thickness, kind, inward_bp_normal, openings)
    # opening: (type, start, end, bottom, top, extra_tag)
    walls_spec = [
        ("ext-west", 0.0, 0.0, 0.0, 11.67, 0.18, "ext", (1, 0), [("door", 1.98, 2.94, 0.0, 2.15, "entry")]),
        ("ext-kitchen-north", 0.0, 0.0, 2.96, 0.0, 0.18, "ext", (0, 1), [("window", 0.88, 2.08, 0.96, 2.24, "")]),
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
                ("window", 0.68, 2.16, 0.72, 2.32, ""),
                ("window", 3.22, 4.02, 1.15, 2.25, ""),
                ("window", 5.02, 6.54, 0.72, 2.32, ""),
            ],
        ),
        ("ext-east", 10.13, 2.37, 10.13, 11.67, 0.18, "ext", (-1, 0), [("window", 3.74, 4.50, 1.15, 2.25, "")]),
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
                ("window", 0.78, 6.56, 0.35, 2.52, "south_pano"),
                ("window", 6.92, 9.88, 0.45, 2.48, "south_pano"),
            ],
        ),
        # 内隔墙
        ("int-kitchen-south", 0.06, 1.89, 2.90, 1.89, 0.12, "int", (0, 0), [("arch", 0.56, 2.16, 0.0, 2.20, "")]),
        ("int-bed1-west", 2.96, 2.37, 2.96, 5.38, 0.12, "int", (0, 0), []),
        ("int-bed1-south", 2.96, 5.38, 5.83, 5.38, 0.12, "int", (0, 0), [("door", 1.76, 2.68, 0.0, 2.12, "ajar_north")]),
        ("int-bed1-east", 5.83, 2.42, 5.83, 5.38, 0.12, "int", (0, 0), []),
        ("int-gbath-south", 5.83, 4.32, 7.38, 4.32, 0.12, "int", (0, 0), [("door", 0.66, 1.42, 0.0, 2.10, "ajar_north")]),
        ("int-gbath-east", 7.38, 2.42, 7.38, 4.32, 0.12, "int", (0, 0), []),
        ("int-bed2-south", 7.38, 5.38, 10.06, 5.38, 0.12, "int", (0, 0), []),
        ("int-mbath-west", 7.80, 5.38, 7.80, 7.61, 0.12, "int", (0, 0), [("door", 1.24, 2.06, 0.0, 2.10, "ajar_east")]),
        ("int-mbath-south", 7.80, 7.61, 10.06, 7.61, 0.12, "int", (0, 0), []),
        ("int-master-west", 6.70, 6.45, 6.70, 11.61, 0.14, "int", (0, 0), []),
        ("int-balcony-left", 0.06, 10.12, 0.86, 10.12, 0.14, "int", (0, 0), []),
        ("int-balcony-right", 6.24, 10.12, 6.70, 10.12, 0.14, "int", (0, 0), []),
    ]

    def add_vertical_face_on_wall(bm, is_horiz, fixed_coord, s0, s1, h0, h1, face_normal_sign):
        """
        is_horiz=True: 墙沿 bpX 方向延伸，固定 bpZ = fixed_coord
          face_normal_sign = +1 -> 法线朝南 (+bpZ, Blender -Y)
          face_normal_sign = -1 -> 法线朝北 (-bpZ, Blender +Y)
        is_horiz=False: 墙沿 bpZ 方向延伸，固定 bpX = fixed_coord
          face_normal_sign = +1 -> 法线朝东 (+bpX, Blender +X)
          face_normal_sign = -1 -> 法线朝西 (-bpX, Blender -X)
        """
        u0, u1 = s0 / TILE_UNIT, s1 / TILE_UNIT
        v0, v1 = h0 / TILE_UNIT, h1 / TILE_UNIT
        if is_horiz:
            p_a0 = bp_to_bl(s0, fixed_coord, h0)
            p_b0 = bp_to_bl(s1, fixed_coord, h0)
            p_b1 = bp_to_bl(s1, fixed_coord, h1)
            p_a1 = bp_to_bl(s0, fixed_coord, h1)
            if face_normal_sign > 0:
                # 朝南 (-Y): (a0 -> b0 -> b1 -> a1) 叉乘 (+X)x(+Z) = -Y ✅
                add_quad_meter_uv(bm, p_a0, p_b0, p_b1, p_a1, u0, v0, u1, v1)
            else:
                # 朝北 (+Y): 反向绕序
                add_quad_meter_uv(bm, p_b0, p_a0, p_a1, p_b1, u1, v0, u0, v1)
        else:
            p_a0 = bp_to_bl(fixed_coord, s0, h0)
            p_b0 = bp_to_bl(fixed_coord, s1, h0)
            p_b1 = bp_to_bl(fixed_coord, s1, h1)
            p_a1 = bp_to_bl(fixed_coord, s0, h1)
            if face_normal_sign > 0:
                # 朝东 (+X): p_b0 -> p_a0 是 +Y 方向，(+Y)x(+Z) = +X ✅
                add_quad_meter_uv(bm, p_b0, p_a0, p_a1, p_b1, u1, v0, u0, v1)
            else:
                # 朝西 (-X): p_a0 -> p_b0 是 -Y 方向，(-Y)x(+Z) = -X ✅
                add_quad_meter_uv(bm, p_a0, p_b0, p_b1, p_a1, u0, v0, u1, v1)

    for wall_id, x1, z1, x2, z2, thickness, kind, inward_n, openings in walls_spec:
        is_horiz = abs(z2 - z1) < 1e-4
        base_start = min(x1, x2) if is_horiz else min(z1, z2)
        length = abs(x2 - x1) if is_horiz else abs(z2 - z1)
        fixed_c = z1 if is_horiz else x1
        half_t = thickness / 2.0

        sorted_ops = sorted(openings, key=lambda o: o[1])
        pieces = []  # (abs_s0, abs_s1, h0, h1)
        floor_runs = []  # 贴地墙段，用于铺设踢脚线
        cap_runs = []  # 延伸至顶部的墙段，用于内墙顶帽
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

        # 1) 生成主墙面
        if kind == "ext":
            sign = inward_n[1] if is_horiz else inward_n[0]
            face_c = fixed_c + sign * half_t
            for s0, s1, h0, h1 in pieces:
                add_vertical_face_on_wall(bm_wall, is_horiz, face_c, s0, s1, h0, h1, sign)
            # 外墙室内侧极简 75mm 踢脚线
            bb_h = 0.075
            bb_d = 0.012
            for s0, s1 in floor_runs:
                if s1 - s0 < 0.08:
                    continue
                if is_horiz:
                    p1 = bp_to_bl(s0, face_c, 0.0)
                    p2 = bp_to_bl(s1, face_c + sign * bb_d, bb_h)
                else:
                    p1 = bp_to_bl(face_c, s0, 0.0)
                    p2 = bp_to_bl(face_c + sign * bb_d, s1, bb_h)
                add_box_mesh(bm_baseboard, p1.x, p1.y, 0.0, p2.x, p2.y, bb_h, bevel_width=0.003)
        else:
            for s0, s1, h0, h1 in pieces:
                add_vertical_face_on_wall(bm_wall, is_horiz, fixed_c + half_t, s0, s1, h0, h1, +1)
                add_vertical_face_on_wall(bm_wall, is_horiz, fixed_c - half_t, s0, s1, h0, h1, -1)
            # 内墙端头封边与顶帽
            for s0, s1 in cap_runs:
                if is_horiz:
                    p1 = bp_to_bl(s0, fixed_c + half_t, wall_height)
                    p2 = bp_to_bl(s1, fixed_c - half_t, wall_height + 0.008)
                else:
                    p1 = bp_to_bl(fixed_c - half_t, s1, wall_height)
                    p2 = bp_to_bl(fixed_c + half_t, s0, wall_height + 0.008)
                add_box_mesh(bm_top_cap, p1.x, p1.y, wall_height, p2.x, p2.y, wall_height + 0.008)
            # 内墙双侧 75mm 踢脚线
            bb_h = 0.075
            bb_d = 0.012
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

        # 2) 生成门窗细部
        for op_type, op_s, op_e, op_b, op_t, tag in sorted_ops:
            abs_s = base_start + op_s
            abs_e = base_start + op_e
            vis_top = min(op_t, wall_height)
            vis_bot = min(op_b, wall_height)
            if vis_top - vis_bot < 0.05:
                continue

            if op_type == "window":
                if tag == "south_pano":
                    # 南向大阳台与主卧宽窗：低矮倒角橡木窗台 + 单面朝内玻璃，保证南向鸟瞰通透无遮挡
                    sill_c = fixed_c - half_t
                    p1 = bp_to_bl(abs_s - 0.02, sill_c - 0.05, vis_bot - 0.03)
                    p2 = bp_to_bl(abs_e + 0.02, sill_c + 0.04, vis_bot + 0.015)
                    add_box_mesh(bm_win_sill, p1.x, p1.y, vis_bot - 0.03, p2.x, p2.y, vis_bot + 0.015, bevel_width=0.004)
                    # 朝北单面玻璃（从南侧鸟瞰自动隐形，从室内向南看可见柔和反光）
                    add_vertical_face_on_wall(bm_win_glass, True, sill_c + 0.02, abs_s, abs_e, vis_bot + 0.015, vis_top, -1)
                else:
                    ft = thickness * 0.55
                    # 倒角实木窗台板
                    if is_horiz:
                        p1 = bp_to_bl(abs_s - 0.03, fixed_c + half_t + 0.03, vis_bot - 0.02)
                        p2 = bp_to_bl(abs_e + 0.03, fixed_c - half_t - 0.01, vis_bot + 0.02)
                    else:
                        p1 = bp_to_bl(fixed_c - half_t - 0.03, abs_e + 0.03, vis_bot - 0.02)
                        p2 = bp_to_bl(fixed_c + half_t + 0.01, abs_s - 0.03, vis_bot + 0.02)
                    add_box_mesh(bm_win_sill, p1.x, p1.y, vis_bot - 0.02, p2.x, p2.y, vis_bot + 0.02, bevel_width=0.005)

                    # 铝合金深古铜边框（左、右、中梃、完整层高时的顶框）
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
                    # 窗玻璃
                    if is_horiz:
                        g1 = bp_to_bl(abs_s + 0.04, fixed_c + 0.006, vis_bot + 0.02)
                        g2 = bp_to_bl(abs_e - 0.04, fixed_c - 0.006, vis_top - 0.02)
                    else:
                        g1 = bp_to_bl(fixed_c - 0.006, abs_e - 0.04, vis_bot + 0.02)
                        g2 = bp_to_bl(fixed_c + 0.006, abs_s + 0.04, vis_top - 0.02)
                    add_box_mesh(bm_win_glass, g1.x, g1.y, vis_bot + 0.02, g2.x, g2.y, vis_top - 0.02)

            else:
                # 门洞 / 垭口倒角实木门套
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

                # 入户防盗门门板（单面朝室内）
                if tag == "entry":
                    add_vertical_face_on_wall(bm_entry_door, False, fixed_c + half_t - 0.01, abs_s + 0.04, abs_e - 0.04, 0.0, vis_top - 0.04, +1)

                # 室内微开实木门扇 + 黄铜拉手（仅完整层高模式显示，避免矮墙截断门扇显得突兀）
                if is_full and tag in ("ajar_north", "ajar_east"):
                    door_w = (abs_e - abs_s) - 0.085
                    door_h = vis_top - 0.045
                    door_t = 0.042
                    angle = math.radians(26)
                    if tag == "ajar_north":
                        # 铰链位于西侧门套 (abs_s + 0.04, fixed_c)，向北室内推开 26°
                        hinge = bp_to_bl(abs_s + 0.04, fixed_c, 0.0)
                        res = bmesh.ops.create_cube(bm_door_leaf, size=1.0)
                        verts = res["verts"]
                        m_local = (
                            Matrix.Translation((door_w / 2.0, door_t / 2.0, door_h / 2.0))
                            @ Matrix.Diagonal((door_w, door_t, door_h, 1.0))
                        )
                        m_world = Matrix.Translation(hinge) @ Matrix.Rotation(angle, 4, "Z") @ m_local
                        bmesh.ops.transform(bm_door_leaf, matrix=m_world, verts=verts)
                        # 黄铜门把手
                        h_pos = Matrix.Translation(hinge) @ Matrix.Rotation(angle, 4, "Z") @ Vector((door_w - 0.09, door_t + 0.03, 1.02))
                        add_box_mesh(bm_brass, h_pos.x - 0.06, h_pos.y - 0.015, h_pos.z - 0.012, h_pos.x + 0.02, h_pos.y + 0.015, h_pos.z + 0.012, bevel_width=0.003)
                    elif tag == "ajar_east":
                        # 铰链位于北侧门套 (fixed_c, abs_s + 0.04)，向东主卫内推开 26°
                        hinge = bp_to_bl(fixed_c, abs_s + 0.04, 0.0)
                        res = bmesh.ops.create_cube(bm_door_leaf, size=1.0)
                        verts = res["verts"]
                        m_local = (
                            Matrix.Translation((door_t / 2.0, -door_w / 2.0, door_h / 2.0))
                            @ Matrix.Diagonal((door_t, door_w, door_h, 1.0))
                        )
                        m_world = Matrix.Translation(hinge) @ Matrix.Rotation(angle, 4, "Z") @ m_local
                        bmesh.ops.transform(bm_door_leaf, matrix=m_world, verts=verts)
                        h_pos = Matrix.Translation(hinge) @ Matrix.Rotation(angle, 4, "Z") @ Vector((door_t + 0.03, -(door_w - 0.09), 1.02))
                        add_box_mesh(bm_brass, h_pos.x - 0.015, h_pos.y - 0.02, h_pos.z - 0.012, h_pos.x + 0.015, h_pos.y + 0.06, h_pos.z + 0.012, bevel_width=0.003)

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


def build_ceiling_coves(mats, arch_col):
    """客餐厅与主卧无主灯双眼皮石膏吊顶边槽（紧贴实墙，俯视无悬空跨梁）"""
    bm = bmesh.new()
    cove_strips = [
        # 客餐厅西侧通长边吊 + 客厅电视墙边吊 + 次卧1外侧边吊
        (0.09, 1.96, 0.34, 10.12, 2.66, 2.80),
        (6.38, 6.48, 6.62, 10.12, 2.66, 2.80),
        (2.96, 5.44, 5.83, 5.68, 2.66, 2.80),
        # 二层错层收边（双眼皮效果）
        (0.34, 1.96, 0.39, 10.12, 2.71, 2.80),
        (6.33, 6.48, 6.38, 10.12, 2.71, 2.80),
        # 主卧周圈双眼皮边吊
        (7.80, 7.68, 10.04, 7.92, 2.66, 2.80),
        (9.80, 7.92, 10.04, 11.58, 2.66, 2.80),
        (6.77, 7.92, 7.01, 11.58, 2.66, 2.80),
    ]
    for x1, z1, x2, z2, h0, h1 in cove_strips:
        p1 = bp_to_bl(x1, z2, h0)
        p2 = bp_to_bl(x2, z1, h1)
        add_box_mesh(bm, p1.x, p1.y, h0, p2.x, p2.y, h1, bevel_width=0.004)
    finalize_bmesh_object("CeilingCoves", bm, mats["baseboard"], arch_col)


def build_fixtures_and_plinth(is_full: bool, mats, fix_col):
    """高精度厨卫固装（带橱柜分缝、台盆龙头、镜柜、淋浴花洒、马桶与建筑模型底座）"""
    bm_plinth = bmesh.new()
    bm_cab = bmesh.new()
    bm_stone = bmesh.new()
    bm_ceramic = bmesh.new()
    bm_chrome = bmesh.new()
    bm_dark = bmesh.new()
    bm_glass = bmesh.new()
    bm_mirror = bmesh.new()

    # 1. 建筑模型底座（倒角暖石基座）
    p1, p2 = bp_to_bl(-0.14, 2.50, -0.17), bp_to_bl(3.10, -0.14, -0.006)
    add_box_mesh(bm_plinth, p1.x, p1.y, -0.17, p2.x, p2.y, -0.006, bevel_width=0.012)
    p3, p4 = bp_to_bl(-0.14, 11.81, -0.17), bp_to_bl(10.27, 2.23, -0.006)
    add_box_mesh(bm_plinth, p3.x, p3.y, -0.17, p4.x, p4.y, -0.006, bevel_width=0.012)

    # 2. 厨房 L 型精装橱柜（含踢脚退缩、多扇倒角柜门、岩板台面、下沉水槽与鹅颈龙头）
    # 踢脚退缩层
    k1, k2 = bp_to_bl(0.10, 0.63, 0.0), bp_to_bl(2.84, 0.11, 0.10)
    add_box_mesh(bm_dark, k1.x, k1.y, 0.0, k2.x, k2.y, 0.10)
    k3, k4 = bp_to_bl(0.11, 1.72, 0.0), bp_to_bl(0.63, 0.63, 0.10)
    add_box_mesh(bm_dark, k3.x, k3.y, 0.0, k4.x, k4.y, 0.10)
    # 4 扇北侧地柜柜门
    for i in range(4):
        sx = 0.10 + i * 0.685
        q1, q2 = bp_to_bl(sx + 0.004, 0.68, 0.10), bp_to_bl(sx + 0.681, 0.10, 0.83)
        add_box_mesh(bm_cab, q1.x, q1.y, 0.10, q2.x, q2.y, 0.83, bevel_width=0.006)
    # 2 扇西侧地柜柜门
    for i in range(2):
        sz = 0.68 + i * 0.52
        q1, q2 = bp_to_bl(0.10, sz + 0.516, 0.10), bp_to_bl(0.68, sz + 0.004, 0.83)
        add_box_mesh(bm_cab, q1.x, q1.y, 0.10, q2.x, q2.y, 0.83, bevel_width=0.006)
    # L 型倒角岩板台面 + 挡水条
    t1, t2 = bp_to_bl(0.09, 0.70, 0.83), bp_to_bl(2.86, 0.10, 0.865)
    add_box_mesh(bm_stone, t1.x, t1.y, 0.83, t2.x, t2.y, 0.865, bevel_width=0.005)
    t3, t4 = bp_to_bl(0.10, 1.74, 0.83), bp_to_bl(0.70, 0.70, 0.865)
    add_box_mesh(bm_stone, t3.x, t3.y, 0.83, t4.x, t4.y, 0.865, bevel_width=0.005)
    # 水槽与弯曲鹅颈龙头
    s1, s2 = bp_to_bl(1.16, 0.59, 0.862), bp_to_bl(1.80, 0.19, 0.874)
    add_box_mesh(bm_chrome, s1.x, s1.y, 0.862, s2.x, s2.y, 0.874, bevel_width=0.004)
    faucet_base = bp_to_bl(1.48, 0.15, 0.865)
    add_box_mesh(bm_chrome, faucet_base.x - 0.014, faucet_base.y - 0.014, 0.865, faucet_base.x + 0.014, faucet_base.y + 0.014, 1.14, bevel_width=0.006)
    add_box_mesh(bm_chrome, faucet_base.x - 0.012, faucet_base.y - 0.17, 1.11, faucet_base.x + 0.012, faucet_base.y + 0.012, 1.14, bevel_width=0.005)
    # 黑色微晶灶台
    h1, h2 = bp_to_bl(0.18, 1.54, 0.864), bp_to_bl(0.60, 0.92, 0.876)
    add_box_mesh(bm_dark, h1.x, h1.y, 0.864, h2.x, h2.y, 0.876, bevel_width=0.003)
    # 嵌入式双门冰箱（矮墙模式自动微收不超墙高）
    fridge_h = 1.88 if is_full else 1.32
    fr1, fr2 = bp_to_bl(2.22, 1.72, 0.0), bp_to_bl(2.84, 1.06, fridge_h)
    add_box_mesh(bm_stone, fr1.x, fr1.y, 0.0, fr2.x, fr2.y, fridge_h, bevel_width=0.012)
    # 厨房北墙两侧吊柜（仅完整层高模式，避开北窗 0.88..2.08）
    if is_full:
        for sx0, sx1 in ((0.10, 0.84), (2.12, 2.85)):
            u1, u2 = bp_to_bl(sx0, 0.44, 1.56), bp_to_bl(sx1, 0.10, 2.34)
            add_box_mesh(bm_cab, u1.x, u1.y, 1.56, u2.x, u2.y, 2.34, bevel_width=0.006)

    # 3. 玄关悬浮换鞋柜 + 入户地垫
    e1, e2 = bp_to_bl(2.50, 3.12, 0.16), bp_to_bl(2.88, 2.08, 1.06)
    add_box_mesh(bm_cab, e1.x, e1.y, 0.16, e2.x, e2.y, 1.06, bevel_width=0.008)
    m1, m2 = bp_to_bl(0.14, 2.90, 0.0), bp_to_bl(0.84, 2.02, 0.012)
    add_box_mesh(bm_dark, m1.x, m1.y, 0.0, m2.x, m2.y, 0.012, bevel_width=0.004)

    # 4. 客卫 3.0㎡ 悬空洗手台 + 镜子 + 曲面马桶
    gv1, gv2 = bp_to_bl(6.80, 3.55, 0.24), bp_to_bl(7.29, 2.74, 0.80)
    add_box_mesh(bm_cab, gv1.x, gv1.y, 0.24, gv2.x, gv2.y, 0.80, bevel_width=0.008)
    gb_c = bp_to_bl(7.04, 3.14, 0.84)
    bmesh.ops.create_icosphere(bm_ceramic, subdivisions=2, radius=0.19, matrix=Matrix.Translation(gb_c) @ Matrix.Diagonal((1.0, 1.2, 0.38, 1.0)))
    if is_full:
        gm1, gm2 = bp_to_bl(7.29, 3.48, 1.08), bp_to_bl(7.31, 2.80, 1.88)
        add_box_mesh(bm_mirror, gm1.x, gm1.y, 1.08, gm2.x, gm2.y, 1.88, bevel_width=0.004)
    # 客卫马桶
    gt_base = bp_to_bl(6.14, 3.56, 0.0)
    add_box_mesh(bm_ceramic, gt_base.x - 0.22, gt_base.y - 0.19, 0.0, gt_base.x - 0.02, gt_base.y + 0.19, 0.74, bevel_width=0.025)
    bmesh.ops.create_cone(
        bm_ceramic,
        cap_ends=True,
        cap_tris=False,
        segments=24,
        radius1=0.14,
        radius2=0.19,
        depth=0.41,
        matrix=Matrix.Translation((gt_base.x + 0.10, gt_base.y, 0.205)) @ Matrix.Diagonal((1.22, 0.95, 1.0, 1.0)),
    )

    # 5. 主卫 5.2㎡ 双人悬浮浴室柜 + 双圆镜 + 马桶 + 淋浴玻璃隔断与花洒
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
                bm_mirror,
                cap_ends=True,
                cap_tris=False,
                segments=32,
                radius1=0.27,
                radius2=0.27,
                depth=0.018,
                matrix=Matrix.Translation(mc) @ Matrix.Rotation(math.pi / 2.0, 4, "X"),
            )
    # 主卫马桶
    mt_base = bp_to_bl(8.14, 6.02, 0.0)
    add_box_mesh(bm_ceramic, mt_base.x - 0.22, mt_base.y - 0.19, 0.0, mt_base.x - 0.02, mt_base.y + 0.19, 0.74, bevel_width=0.025)
    bmesh.ops.create_cone(
        bm_ceramic,
        cap_ends=True,
        cap_tris=False,
        segments=24,
        radius1=0.14,
        radius2=0.19,
        depth=0.41,
        matrix=Matrix.Translation((mt_base.x + 0.10, mt_base.y, 0.205)) @ Matrix.Diagonal((1.22, 0.95, 1.0, 1.0)),
    )
    # 主卫淋浴隔断与顶喷花洒
    sh_h = 2.08 if is_full else 1.32
    sh1, sh2 = bp_to_bl(9.00, 6.50, 0.0), bp_to_bl(9.02, 5.46, sh_h)
    add_box_mesh(bm_glass, sh1.x, sh1.y, 0.0, sh2.x, sh2.y, sh_h)
    if is_full:
        sr = bp_to_bl(9.58, 5.50, 0.0)
        add_box_mesh(bm_chrome, sr.x - 0.012, sr.y - 0.012, 1.05, sr.x + 0.012, sr.y + 0.012, 2.15, bevel_width=0.004)
        add_box_mesh(bm_chrome, sr.x - 0.012, sr.y - 0.28, 2.13, sr.x + 0.012, sr.y + 0.012, 2.155, bevel_width=0.004)
        bmesh.ops.create_cone(
            bm_chrome,
            cap_ends=True,
            cap_tris=False,
            segments=24,
            radius1=0.11,
            radius2=0.11,
            depth=0.016,
            matrix=Matrix.Translation((sr.x, sr.y - 0.27, 2.11)),
        )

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
        ("Anchor_sofa", 3.05, 7.92, math.pi / 2),
        ("Anchor_table", 4.42, 7.92, math.pi / 2),
        ("Anchor_chair", 4.48, 6.48, -0.45),
        ("Anchor_lamp", 2.96, 9.35, 2.30),
        ("Anchor_cabinet", 6.32, 7.92, -math.pi / 2),
        ("Anchor_dining", 1.50, 4.18, 0.0),
        ("Anchor_masterBed", 8.92, 9.50, -math.pi / 2),
        ("Anchor_guestBed1", 4.06, 3.62, math.pi / 2),
        ("Anchor_guestBed2", 8.98, 3.62, -math.pi / 2),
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
        "door_frame": make_material("Door_Frame", (0.86, 0.83, 0.78, 1.0), roughness=0.58),
        "door_leaf": make_material("Door_Leaf_Oak", (0.83, 0.76, 0.67, 1.0), roughness=0.52),
        "entry_door": make_material("Entry_Door_Walnut", (0.36, 0.27, 0.21, 1.0), roughness=0.50),
        "brass": make_material("Hardware_Brass", (0.78, 0.64, 0.35, 1.0), roughness=0.26, metallic=0.88),
        "glass": make_material("Arch_Glass", (0.86, 0.91, 0.93, 1.0), roughness=0.08, metallic=0.08, alpha=0.34),
        "plinth": make_material("Maquette_Plinth", (0.84, 0.81, 0.77, 1.0), roughness=0.86),
        "cabinet": make_material("Cabinet_Matte", (0.93, 0.91, 0.88, 1.0), roughness=0.52),
        "stone": make_material("Stone_Top", (0.86, 0.84, 0.80, 1.0), roughness=0.32),
        "ceramic": make_material("Ceramic_White", (0.97, 0.97, 0.96, 1.0), roughness=0.18),
        "chrome": make_material("Fixture_Chrome", (0.86, 0.88, 0.90, 1.0), roughness=0.14, metallic=0.92),
        "dark": make_material("Fixture_Dark", (0.19, 0.19, 0.18, 1.0), roughness=0.38, metallic=0.25),
        "mirror": make_material("Bath_Mirror", (0.90, 0.93, 0.95, 1.0), roughness=0.06, metallic=0.94),
    }

    # 分区地面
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
        build_ceiling_coves(mats, arch_col)

    build_walls_and_details(wall_height, is_full, mats, arch_col)
    build_fixtures_and_plinth(is_full, mats, fix_col)
    add_anchor_empties(anchor_col)


def export_glb(filepath: str):
    os.makedirs(os.path.dirname(filepath), exist_ok=True)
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

    # 1. 生成完整层高 2.80m 精装模型 + 保存可编辑 .blend 源文件
    build_apartment_scene(FULL_HEIGHT, is_full=True)
    blend_path = os.path.join(BLENDER_DIR, "apartment-source.blend")
    bpy.ops.wm.save_as_mainfile(filepath=blend_path)
    full_glb = os.path.join(MODELS_DIR, "room.glb")
    export_glb(full_glb)

    # 2. 生成 1.38m 矮墙剖视精装模型
    build_apartment_scene(CUTAWAY_HEIGHT, is_full=False)
    cutaway_glb = os.path.join(MODELS_DIR, "room-cutaway.glb")
    export_glb(cutaway_glb)

    print(f"[home-decor-3d] 已生成可编辑工程：{blend_path}")
    print(f"[home-decor-3d] 已导出完整层高模型：{full_glb} ({os.path.getsize(full_glb) // 1024} KB)")
    print(f"[home-decor-3d] 已导出矮墙剖视模型：{cutaway_glb} ({os.path.getsize(cutaway_glb) // 1024} KB)")


if __name__ == "__main__":
    main()
