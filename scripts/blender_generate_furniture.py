"""
栖室 (home-decor-3d) — 15 件写实高模家具 Blender 雕刻、Subsurf 细分与 Cycles 光追 AO 烘焙导出脚本
严格按 10.13m × 11.67m 三室两厅真实居住尺度制作：
- Catmull-Clark 细分曲面 + 有机布料褶皱 / 坐垫自然塌陷 / 掐角羽绒抱枕 / 酒店翻折蓬松羽绒被 / 扶手搭毯
- 真实软装陈设：车削陶瓷花瓶、精装建筑画册、浓缩咖啡杯托盘、85 寸画框 OLED 艺术电视 + 声霸、弧背实木餐椅
- 内置 Blender 5.3 Cycles 光追环境光遮蔽（AO）烘焙至顶点色 COLOR_0，保留所有可替换材质槽位（Fabric / Wood / Body）

运行命令：
  /Applications/Blender.app/Contents/MacOS/Blender --background --python scripts/blender_generate_furniture.py
"""

import math
import os
import time
import bpy
import bmesh
from mathutils import Vector, Matrix, Euler

PROJECT_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MODELS_DIR = os.path.join(PROJECT_ROOT, "public", "models")
BLENDER_DIR = os.path.join(PROJECT_ROOT, "blender")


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
    scene.cycles.samples = 24
    scene.cycles.use_adaptive_sampling = False
    if scene.world is None:
        scene.world = bpy.data.worlds.new("StudioWorld")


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
            lin_em = (srgb_to_lin(emission[0]), srgb_to_lin(emission[1]), srgb_to_lin(emission[2]), 1.0)
            bsdf.inputs["Emission Color"].default_value = lin_em
            bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


def apply_cubic_uv(bm, scale=0.85):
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


def create_obj_from_bm(name, bm, mat, col, smooth=True, subsurf_levels=0, custom_uv=False):
    if not custom_uv:
        apply_cubic_uv(bm)
    bm.normal_update()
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


def add_bevel_box(name, size, loc, rot=(0, 0, 0), bevel=0.015, segments=3, mat=None, col=None, subsurf=0):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=Vector(size), verts=bm.verts)
    if bevel > 0:
        bmesh.ops.bevel(
            bm,
            geom=list(bm.edges),
            offset=min(bevel, min(size) * 0.44),
            segments=segments,
            affect="EDGES",
            clamp_overlap=True,
        )
    m = Matrix.Translation(loc) @ Euler(rot, "XYZ").to_matrix().to_4x4()
    bmesh.ops.transform(bm, matrix=m, verts=bm.verts)
    return create_obj_from_bm(name, bm, mat, col, smooth=True, subsurf_levels=subsurf)


def add_plush_cushion(
    name,
    size,
    loc,
    rot=(0, 0, 0),
    mat=None,
    col=None,
    puff=0.032,
    dimple=0.012,
    wrinkle=0.0055,
    subsurf=2,
    seed=1.0,
    piping_mat=None,
):
    """写实羽绒软包坐垫/靠垫：自然蓬松穹顶 + 轻微坐痕凹陷 + 织物微褶皱 + 可选滚边缝线"""
    sx, sy, sz = size
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=Vector(size), verts=bm.verts)
    bmesh.ops.bevel(
        bm,
        geom=list(bm.edges),
        offset=min(sx, sy, sz) * 0.22,
        segments=2,
        affect="EDGES",
        clamp_overlap=True,
    )
    bmesh.ops.subdivide_edges(bm, edges=list(bm.edges), cuts=2, use_grid_fill=True)

    hx, hy, hz = sx * 0.5 + 1e-5, sy * 0.5 + 1e-5, sz * 0.5 + 1e-5
    for v in bm.verts:
        nx = max(-1.0, min(1.0, v.co.x / hx))
        ny = max(-1.0, min(1.0, v.co.y / hy))
        nz = max(-1.0, min(1.0, v.co.z / hz))
        dome = math.cos(nx * math.pi * 0.5) * math.cos(ny * math.pi * 0.5)
        r2 = nx * nx + ny * ny
        sit_dip = math.exp(-3.8 * r2) * dimple
        # 顶面鼓起+自然落坐凹痕，侧面腰部微鼓
        if v.co.z > 0:
            v.co.z += dome * puff - sit_dip
        else:
            v.co.z -= dome * puff * 0.35
        belly = math.cos(nz * math.pi * 0.5) * puff * 0.42
        v.co.x += nx * belly * (1.0 - abs(ny) * 0.35)
        v.co.y += ny * belly * (1.0 - abs(nx) * 0.35)
        # 多频自然布艺微褶皱
        w = (
            math.sin(nx * 6.5 + seed * 2.1 + ny * 3.2) * math.cos(ny * 5.0 - seed)
            + 0.45 * math.sin(nx * 12.0 - ny * 9.0 + seed * 4.3)
        ) * wrinkle * (0.4 + 0.6 * dome)
        v.co.z += w * (1.0 if nz >= 0 else -0.4)
        v.co.y += w * 0.35

    m = Matrix.Translation(loc) @ Euler(rot, "XYZ").to_matrix().to_4x4()
    bmesh.ops.transform(bm, matrix=m, verts=bm.verts)
    obj = create_obj_from_bm(name, bm, mat, col, smooth=True, subsurf_levels=min(1, subsurf))

    if piping_mat is not None:
        # 沿顶面边缘生成精致 4.5mm 缝线滚边
        rx = sx * 0.485
        ry = sy * 0.485
        pz = sz * 0.46
        raw_pts = [
            (-rx, -ry, pz), (0.0, -ry * 1.02, pz + puff * 0.15), (rx, -ry, pz),
            (rx * 1.02, 0.0, pz + puff * 0.15), (rx, ry, pz),
            (0.0, ry * 1.02, pz + puff * 0.15), (-rx, ry, pz),
            (-rx * 1.02, 0.0, pz + puff * 0.15), (-rx, -ry, pz),
        ]
        world_pts = [tuple(m @ Vector(p)) for p in raw_pts]
        add_tube_curve(f"{name}_Piping", world_pts, radius=0.005, mat=piping_mat, col=col, bevel_res=4)
    return obj


def add_sculpted_pillow(name, width, thickness, height, loc, rot=(0, 0, 0), mat=None, col=None, seed=1.0):
    """掐角立体羽绒抱枕/睡枕：饱满鼓腹 + 缝边折耳 + 顶缘自然塌腰"""
    bm = bmesh.new()
    nu, nv = 12, 12
    top_grid = []
    bot_grid = []

    for iv in range(nv + 1):
        v = (iv / nv) * 2.0 - 1.0
        row_t = []
        row_b = []
        for iu in range(nu + 1):
            u = (iu / nu) * 2.0 - 1.0
            # 掐角微微外探，边缘柔和内收（真实抱枕轮廓）
            corner_boost = 1.0 + 0.08 * (u * u) * (v * v) - 0.04 * (1.0 - u * u) * (1.0 - v * v)
            x = u * (width * 0.5) * corner_boost
            z = v * (height * 0.5) * corner_boost
            # 顶部中心自然微压凹（软装造型手拍凹痕）
            chop = 0.0
            if v > 0.35:
                chop = -0.024 * math.exp(-5.0 * u * u) * ((v - 0.35) / 0.65)
            z += chop

            # 鼓腹厚度：中心饱满，缝边锐利收拢
            du = max(0.0, math.cos(u * math.pi * 0.5))
            dv = max(0.0, math.cos(v * math.pi * 0.5))
            inflate = (du * dv) ** 0.72
            seam = 0.004
            wrinkle = math.sin(u * 9.0 + seed * 3.1) * math.cos(v * 7.5 - seed * 1.7) * 0.005 * inflate
            half_y = seam + (thickness * 0.5) * inflate + wrinkle

            if iu == 0 or iu == nu or iv == 0 or iv == nv:
                # 缝合边共用顶点形成真实掐缝折边
                vert = bm.verts.new((x, 0.0, z))
                row_t.append(vert)
                row_b.append(vert)
            else:
                row_t.append(bm.verts.new((x, -half_y, z)))
                row_b.append(bm.verts.new((x, half_y, z)))
        top_grid.append(row_t)
        bot_grid.append(row_b)

    for iv in range(nv):
        for iu in range(nu):
            # 前表面 (-Y 朝向)
            p00, p10 = top_grid[iv][iu], top_grid[iv][iu + 1]
            p11, p01 = top_grid[iv + 1][iu + 1], top_grid[iv + 1][iu]
            verts_f = []
            for p in (p00, p10, p11, p01):
                if p not in verts_f:
                    verts_f.append(p)
            if len(verts_f) >= 3:
                try:
                    bm.faces.new(verts_f)
                except ValueError:
                    pass
            # 后表面 (+Y 朝向)
            q00, q10 = bot_grid[iv][iu], bot_grid[iv][iu + 1]
            q11, q01 = bot_grid[iv + 1][iu + 1], bot_grid[iv + 1][iu]
            verts_b = []
            for p in (q00, q01, q11, q10):
                if p not in verts_b:
                    verts_b.append(p)
            if len(verts_b) >= 3:
                try:
                    bm.faces.new(verts_b)
                except ValueError:
                    pass

    # 显式强制所有面法线朝外（背离枕芯中心），彻底避免薄片羽绒面法线翻转导致烘焙变暗
    bm.normal_update()
    for f in bm.faces:
        if f.normal.dot(f.calc_center_median()) < 0:
            f.normal_flip()
    m = Matrix.Translation(loc) @ Euler(rot, "XYZ").to_matrix().to_4x4()
    bmesh.ops.transform(bm, matrix=m, verts=bm.verts)
    return create_obj_from_bm(name, bm, mat, col, smooth=True, subsurf_levels=1)


def add_draped_throw_blanket(name, loc, rot=(0, 0, 0), width=0.58, span_y=0.92, drop=0.42, mat=None, col=None):
    """自然搭在沙发扶手或椅背上的粗针织羊毛搭毯（带垂坠波浪褶皱与厚度）"""
    bm = bmesh.new()
    nu, nv = 14, 18
    grid_top = []
    grid_bot = []
    thick = 0.014

    for iv in range(nv + 1):
        t = iv / nv  # 0..1 沿拱形垂坠路径
        # 从前垂面 -> 顶部搭跨 -> 后垂面
        if t < 0.30:
            s = t / 0.30
            y = -span_y * 0.5 - (1.0 - s) * 0.03
            z = -drop * (1.0 - s)
            ny, nz = -1.0, 0.0
        elif t <= 0.70:
            s = (t - 0.30) / 0.40
            y = -span_y * 0.5 + s * span_y
            z = math.sin(s * math.pi) * 0.025
            ny, nz = 0.0, 1.0
        else:
            s = (t - 0.70) / 0.30
            y = span_y * 0.5 + s * 0.03
            z = -drop * s
            ny, nz = 1.0, 0.0

        row_t = []
        row_b = []
        for iu in range(nu + 1):
            u = (iu / nu) * 2.0 - 1.0
            x = u * (width * 0.5) + math.sin(t * math.pi * 2.0) * 0.022
            # 垂坠褶皱波浪
            hang_factor = 1.0 if (t < 0.28 or t > 0.72) else 0.45
            fold = (
                math.sin(u * 10.5 + t * 4.0) * 0.014
                + math.cos(u * 5.2 - t * 6.0) * 0.010
            ) * hang_factor
            py = y + ny * fold
            pz = z + nz * fold
            row_t.append(bm.verts.new((x, py + ny * thick * 0.5, pz + nz * thick * 0.5)))
            row_b.append(bm.verts.new((x, py - ny * thick * 0.5, pz - nz * thick * 0.5)))
        grid_top.append(row_t)
        grid_bot.append(row_b)

    for iv in range(nv):
        for iu in range(nu):
            bm.faces.new((grid_top[iv][iu], grid_top[iv][iu + 1], grid_top[iv + 1][iu + 1], grid_top[iv + 1][iu]))
            bm.faces.new((grid_bot[iv][iu], grid_bot[iv + 1][iu], grid_bot[iv + 1][iu + 1], grid_bot[iv][iu + 1]))
    # 封边
    for iu in range(nu):
        bm.faces.new((grid_top[0][iu], grid_bot[0][iu], grid_bot[0][iu + 1], grid_top[0][iu + 1]))
        bm.faces.new((grid_top[nv][iu], grid_top[nv][iu + 1], grid_bot[nv][iu + 1], grid_bot[nv][iu]))
    for iv in range(nv):
        bm.faces.new((grid_top[iv][0], grid_top[iv + 1][0], grid_bot[iv + 1][0], grid_bot[iv][0]))
        bm.faces.new((grid_top[iv][nu], grid_bot[iv][nu], grid_bot[iv + 1][nu], grid_top[iv + 1][nu]))

    # 显式强制所有面法线朝外（背离枕芯中心），彻底避免薄片羽绒面法线翻转导致烘焙变暗
    bm.normal_update()
    for f in bm.faces:
        if f.normal.dot(f.calc_center_median()) < 0:
            f.normal_flip()
    m = Matrix.Translation(loc) @ Euler(rot, "XYZ").to_matrix().to_4x4()
    bmesh.ops.transform(bm, matrix=m, verts=bm.verts)
    return create_obj_from_bm(name, bm, mat, col, smooth=True, subsurf_levels=1)


def add_rumpled_duvet(name, width, length, base_z, mat, col, fold_mat=None):
    """五星酒店蓬松翻折羽绒被：柔和床沿垂边 + 自然鼓泡布褶 + 被头双层翻折领口"""
    bm = bmesh.new()
    nu, nv = 18, 16
    top_g = []
    bot_g = []
    half_w = width * 0.5
    half_l = length * 0.5

    for iv in range(nv + 1):
        v = (iv / nv) * 2.0 - 1.0  # -1=床尾, +1=靠枕头侧
        row_t = []
        row_b = []
        for iu in range(nu + 1):
            u = (iu / nu) * 2.0 - 1.0  # -1..1 左右
            # 左右与床尾柔和下垂包裹床垫边缘
            edge_x = max(0.0, abs(u) - 0.80) / 0.20
            edge_foot = max(0.0, -v - 0.78) / 0.22
            drop_z = (edge_x ** 1.8) * 0.20 + (edge_foot ** 1.8) * 0.16

            x = u * (half_w + 0.06)
            y = v * half_l - 0.28  # 覆盖床中下 68%
            # 羽绒被蓬松度 + 自然睡眠起皱波浪
            loft = 0.085 * math.cos(u * math.pi * 0.45) * math.cos(v * math.pi * 0.42)
            rumple = (
                math.sin(u * 5.8 + v * 3.4) * 0.016
                + math.cos(u * 9.5 - v * 6.2) * 0.009
                + math.sin((u + v) * 4.2) * 0.011
            ) * (1.0 - edge_x * 0.5)

            zt = base_z + loft + rumple - drop_z
            zb = max(base_z - 0.22, zt - 0.062)
            row_t.append(bm.verts.new((x, y, zt)))
            row_b.append(bm.verts.new((x, y, zb)))
        top_g.append(row_t)
        bot_g.append(row_b)

    for iv in range(nv):
        for iu in range(nu):
            bm.faces.new((top_g[iv][iu], top_g[iv][iu + 1], top_g[iv + 1][iu + 1], top_g[iv + 1][iu]))
            bm.faces.new((bot_g[iv][iu], bot_g[iv + 1][iu], bot_g[iv + 1][iu + 1], bot_g[iv][iu + 1]))
    for iu in range(nu):
        bm.faces.new((top_g[0][iu], bot_g[0][iu], bot_g[0][iu + 1], top_g[0][iu + 1]))
        bm.faces.new((top_g[nv][iu], top_g[nv][iu + 1], bot_g[nv][iu + 1], bot_g[nv][iu]))
    for iv in range(nv):
        bm.faces.new((top_g[iv][0], top_g[iv + 1][0], bot_g[iv + 1][0], bot_g[iv][0]))
        bm.faces.new((top_g[iv][nu], bot_g[iv][nu], bot_g[iv + 1][nu], top_g[iv + 1][nu]))

    # 显式保证顶面法线朝上(+Z)、底面法线朝下，防止 Cycles AO 烘焙内部阴影
    bm.normal_update()
    duvet_center = Vector((0.0, -0.28, base_z - 0.15))
    for f in bm.faces:
        if f.normal.dot(f.calc_center_median() - duvet_center) < 0:
            f.normal_flip()
    duvet_obj = create_obj_from_bm(name, bm, mat, col, smooth=True, subsurf_levels=1)

    if fold_mat is not None:
        # 被头蓬松翻折边（自然起伏）
        add_plush_cushion(
            f"{name}_FoldCuff",
            (width + 0.04, 0.28, 0.095),
            (0.0, half_l - 0.32, base_z + 0.06),
            rot=(0.06, 0.0, 0.0),
            mat=fold_mat,
            col=col,
            puff=0.026,
            dimple=0.0,
            wrinkle=0.011,
            subsurf=2,
            seed=3.7,
        )
    return duvet_obj


def add_lathe_vessel(name, profile_rz, loc, segs=32, mat=None, col=None, fluted=False):
    """车削旋转器皿（花瓶、陶碗、茶杯），支持精细竖棱肌理"""
    bm = bmesh.new()
    rings = []
    for r, z in profile_rz:
        ring = []
        for i in range(segs):
            a = (i / segs) * math.pi * 2.0
            rf = r * (1.0 + 0.032 * math.sin(a * 16.0)) if fluted and r > 0.015 else r
            ring.append(bm.verts.new((math.cos(a) * rf, math.sin(a) * rf, z)))
        rings.append(ring)

    for ri in range(len(rings) - 1):
        r0, r1 = rings[ri], rings[ri + 1]
        for i in range(segs):
            j = (i + 1) % segs
            bm.faces.new((r0[i], r0[j], r1[j], r1[i]))
    # 封底
    bm.faces.new(list(reversed(rings[0])))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bmesh.ops.transform(bm, matrix=Matrix.Translation(loc), verts=bm.verts)
    return create_obj_from_bm(name, bm, mat, col, smooth=True)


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


def add_tv_art_unit(col, center_y, base_z, m_metal, m_screen):
    """85 寸极窄画框 OLED 艺术电视 + 声霸（屏幕带 0..1 完整正面 UV，自动呈现画廊艺术待机画面）"""
    tv_w, tv_h = 1.90, 1.08
    # 外金属画框
    add_bevel_box("TvFrame", (tv_w, 0.036, tv_h), (0, center_y, base_z), bevel=0.006, segments=2, mat=m_metal, col=col)
    add_bevel_box("TvStand", (0.34, 0.075, 0.16), (0, center_y, base_z - tv_h * 0.5 - 0.07), bevel=0.006, mat=m_metal, col=col)
    # 独立正面显示屏面片（位于 -Y 前表面，UV 0..1 正向不拉伸）
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.verify()
    sw, sh = tv_w - 0.044, tv_h - 0.044
    sy = center_y - 0.0195
    v0 = bm.verts.new((-sw * 0.5, sy, base_z - sh * 0.5))
    v1 = bm.verts.new((sw * 0.5, sy, base_z - sh * 0.5))
    v2 = bm.verts.new((sw * 0.5, sy, base_z + sh * 0.5))
    v3 = bm.verts.new((-sw * 0.5, sy, base_z + sh * 0.5))
    face = bm.faces.new((v0, v1, v2, v3))
    for loop, uv in zip(face.loops, [(0.0, 0.0), (1.0, 0.0), (1.0, 1.0), (0.0, 1.0)]):
        loop[uv_layer].uv = uv
    create_obj_from_bm("TvArtScreen", bm, m_screen, col, smooth=False, custom_uv=True)
    # 柜面超薄全景声声霸
    add_bevel_box("Soundbar", (1.12, 0.095, 0.056), (0, center_y - 0.11, base_z - tv_h * 0.5 - 0.125), bevel=0.012, mat=m_metal, col=col)


# ================== 15 件精雕真实大尺度家具 ==================

def build_sofa_nordic_linen(col):
    """直排大四人位北欧羽绒棉麻沙发：3.20 × 1.02 × 0.85m（含滚边坐垫、掐角抱枕、粗针织搭毯）"""
    m_wood = make_mat("Wood", (0.68, 0.51, 0.34, 1.0), roughness=0.46)
    m_fab = make_mat("Fabric", (0.86, 0.82, 0.76, 1.0), roughness=0.90)
    m_piping = make_mat("Fabric_Piping", (0.78, 0.74, 0.67, 1.0), roughness=0.88)
    m_fab_p1 = make_mat("Fabric_Pillow", (0.68, 0.40, 0.27, 1.0), roughness=0.86)
    m_fab_p2 = make_mat("Fabric_Pillow2", (0.44, 0.52, 0.46, 1.0), roughness=0.88)
    m_throw = make_mat("Fabric_Throw", (0.76, 0.69, 0.60, 1.0), roughness=0.94)

    add_bevel_box("BaseRail", (3.14, 0.96, 0.085), (0, 0, 0.19), bevel=0.015, mat=m_wood, col=col)
    for lx in (-1.42, -0.48, 0.48, 1.42):
        for ly in (-0.36, 0.36):
            rx = -0.07 if ly < 0 else 0.07
            ry = -0.06 if lx < 0 else 0.06
            add_cylinder("Leg", 0.015, 0.025, 0.18, (lx, ly, 0.085), rot=(rx, ry, 0), mat=m_wood, col=col)

    for idx, x in enumerate((-0.96, 0.0, 0.96)):
        add_plush_cushion(
            f"SeatCushion_{idx}", (0.945, 0.92, 0.205), (x, -0.04, 0.33),
            mat=m_fab, col=col, puff=0.036, dimple=0.014, wrinkle=0.006, subsurf=2, seed=idx + 1.2, piping_mat=m_piping,
        )
        add_plush_cushion(
            f"BackCushion_{idx}", (0.925, 0.22, 0.45), (x, 0.27, 0.63), rot=(0.17, 0, 0),
            mat=m_fab, col=col, puff=0.038, dimple=0.010, wrinkle=0.007, subsurf=2, seed=idx + 4.5,
        )

    add_bevel_box("BackShell", (3.18, 0.16, 0.49), (0, 0.42, 0.51), bevel=0.042, mat=m_fab, col=col, subsurf=1)
    for x in (-1.51, 1.51):
        add_plush_cushion(f"Armrest_{x}", (0.185, 0.98, 0.45), (x, 0, 0.45), mat=m_fab, col=col, puff=0.014, dimple=0.0, wrinkle=0.003, subsurf=1)

    # 3 只掐角立体抱枕 + 右扶手自然垂坠粗针织搭毯
    add_sculpted_pillow("Pillow1", 0.46, 0.17, 0.46, (-1.20, 0.07, 0.59), rot=(0.24, 0.08, -0.44), mat=m_fab_p1, col=col, seed=1.1)
    add_sculpted_pillow("Pillow2", 0.42, 0.16, 0.42, (1.20, 0.06, 0.57), rot=(0.20, -0.06, 0.38), mat=m_fab_p2, col=col, seed=2.4)
    add_sculpted_pillow("Pillow3", 0.48, 0.14, 0.30, (-0.82, 0.06, 0.51), rot=(0.28, -0.04, -0.15), mat=m_throw, col=col, seed=3.8)
    add_draped_throw_blanket("ArmThrow", (1.49, -0.08, 0.68), rot=(0, 0, 0.06), width=0.52, span_y=0.32, drop=0.38, mat=m_throw, col=col)


def build_sofa_modular_boucle(col):
    """意式云朵带贵妃榻 L 型模块大沙发：3.30 × 1.72 × 0.80m"""
    m_body = make_mat("Body", (0.24, 0.22, 0.20, 1.0), roughness=0.78)
    m_fab = make_mat("Fabric", (0.93, 0.91, 0.87, 1.0), roughness=0.95)
    m_fab2 = make_mat("Fabric_Bolster", (0.76, 0.68, 0.58, 1.0), roughness=0.92)
    m_fab3 = make_mat("Fabric_Accent", (0.64, 0.40, 0.29, 1.0), roughness=0.88)

    add_bevel_box("PlinthMain", (3.16, 0.98, 0.065), (0, 0, 0.032), bevel=0.014, mat=m_body, col=col)
    add_bevel_box("ChaisePlinth", (1.06, 1.60, 0.065), (-1.02, -0.32, 0.032), bevel=0.014, mat=m_body, col=col)

    for idx, x in enumerate((0.0, 1.02)):
        add_plush_cushion(f"CloudSeat_{idx}", (1.02, 1.04, 0.32), (x, -0.03, 0.23), mat=m_fab, col=col, puff=0.048, dimple=0.015, wrinkle=0.008, subsurf=2, seed=idx + 2.0)
        add_plush_cushion(f"CloudBack_{idx}", (1.00, 0.31, 0.43), (x, 0.36, 0.55), rot=(0.12, 0, 0), mat=m_fab, col=col, puff=0.042, dimple=0.008, wrinkle=0.007, subsurf=2, seed=idx + 5.0)

    # 贵妃榻大坐垫与靠背
    add_plush_cushion("ChaiseSeat", (1.12, 1.70, 0.32), (-1.02, -0.35, 0.23), mat=m_fab, col=col, puff=0.052, dimple=0.016, wrinkle=0.009, subsurf=2, seed=7.1)
    add_plush_cushion("ChaiseBack", (1.10, 0.31, 0.43), (-1.02, 0.36, 0.55), rot=(0.12, 0, 0), mat=m_fab, col=col, puff=0.042, dimple=0.008, wrinkle=0.007, subsurf=2, seed=8.3)
    for x in (-1.56, 1.56):
        add_plush_cushion(f"CloudArm_{x}", (0.28, 1.02, 0.48), (x, 0.0, 0.33), mat=m_fab, col=col, puff=0.032, dimple=0.0, wrinkle=0.005, subsurf=2, seed=9.0)

    add_sculpted_pillow("CloudPillow1", 0.54, 0.17, 0.34, (-0.98, 0.08, 0.52), rot=(0.24, 0, -0.14), mat=m_fab2, col=col, seed=1.9)
    add_sculpted_pillow("CloudPillow2", 0.46, 0.16, 0.46, (1.12, 0.08, 0.56), rot=(0.22, 0, 0.34), mat=m_fab3, col=col, seed=4.2)
    add_draped_throw_blanket("ChaiseThrow", (-1.02, -0.82, 0.43), rot=(0, 0, math.pi * 0.5), width=0.58, span_y=0.92, drop=0.28, mat=m_fab2, col=col)


def build_sofa_midcentury_leather(col):
    """中古焦糖鞍革宽体大三人沙发：2.96 × 0.98 × 0.85m"""
    m_wood = make_mat("Wood", (0.34, 0.22, 0.15, 1.0), roughness=0.38)
    m_fab = make_mat("Fabric", (0.58, 0.31, 0.19, 1.0), roughness=0.40, metallic=0.04)
    m_metal = make_mat("Metal", (0.80, 0.66, 0.36, 1.0), roughness=0.22, metallic=0.90)
    m_throw = make_mat("Fabric_Throw", (0.86, 0.82, 0.75, 1.0), roughness=0.92)

    add_bevel_box("WalnutDeck", (2.92, 0.94, 0.08), (0, 0, 0.22), bevel=0.014, mat=m_wood, col=col)
    for x in (-1.45, 1.45):
        add_bevel_box("SidePanel", (0.065, 0.94, 0.46), (x, 0, 0.45), bevel=0.014, mat=m_wood, col=col)
        add_cylinder("LegF", 0.016, 0.025, 0.23, (x, -0.38, 0.11), rot=(-0.08, 0, 0), mat=m_wood, col=col)
        add_cylinder("LegB", 0.016, 0.025, 0.23, (x, 0.38, 0.11), rot=(0.08, 0, 0), mat=m_wood, col=col)
        add_cylinder("CapF", 0.016, 0.019, 0.05, (x, -0.39, 0.025), mat=m_metal, col=col)
        add_cylinder("CapB", 0.016, 0.019, 0.05, (x, 0.39, 0.025), mat=m_metal, col=col)

    for idx, x in enumerate((-0.91, 0.0, 0.91)):
        add_plush_cushion(f"LeatherSeat_{idx}", (0.90, 0.90, 0.21), (x, -0.03, 0.36), mat=m_fab, col=col, puff=0.030, dimple=0.014, wrinkle=0.005, subsurf=2, seed=idx + 1.5)
        add_plush_cushion(f"LeatherBack_{idx}", (0.89, 0.20, 0.44), (x, 0.30, 0.64), rot=(0.16, 0, 0), mat=m_fab, col=col, puff=0.032, dimple=0.010, wrinkle=0.006, subsurf=2, seed=idx + 6.1)
    for x in (-1.33, 1.33):
        add_cylinder("Bolster", 0.09, 0.09, 0.78, (x, -0.02, 0.54), rot=(math.pi / 2.0, 0, 0), bevel=0.024, mat=m_fab, col=col)
    add_sculpted_pillow("LeatherThrowPillow", 0.42, 0.14, 0.42, (1.06, 0.06, 0.60), rot=(0.22, -0.06, 0.34), mat=m_throw, col=col, seed=5.5)


def build_table_oak_oval(col):
    """大尺度原木椭圆双拼茶几 + 精装艺术画册、车削陶瓶、洞石托盘与咖啡杯：1.48 × 0.84 × 0.38m"""
    m_wood = make_mat("Wood", (0.74, 0.58, 0.41, 1.0), roughness=0.42)
    m_metal = make_mat("Metal", (0.16, 0.15, 0.15, 1.0), roughness=0.34, metallic=0.72)
    m_book = make_mat("Metal_Book", (0.90, 0.87, 0.81, 1.0), roughness=0.74)
    m_book2 = make_mat("Metal_Book2", (0.28, 0.33, 0.31, 1.0), roughness=0.70)
    m_vase = make_mat("Metal_Bowl", (0.86, 0.82, 0.76, 1.0), roughness=0.58)
    m_cup = make_mat("Metal_Cup", (0.95, 0.93, 0.89, 1.0), roughness=0.22)
    m_coffee = make_mat("Metal_Coffee", (0.14, 0.08, 0.05, 1.0), roughness=0.14)

    add_cylinder("TopOval", 0.50, 0.52, 0.046, (0, 0, 0.365), segs=64, scale=(1.44, 0.82, 1.0), bevel=0.014, mat=m_wood, col=col)
    add_cylinder("SubApron", 0.44, 0.44, 0.036, (0, 0, 0.326), segs=44, scale=(1.18, 0.62, 1.0), mat=m_wood, col=col)
    for lx, ly, rx, ry in (
        (-0.44, -0.22, -0.10, -0.12),
        (0.44, -0.22, -0.10, 0.12),
        (-0.44, 0.22, 0.10, -0.12),
        (0.44, 0.22, 0.10, 0.12),
    ):
        add_cylinder("Leg", 0.014, 0.018, 0.36, (lx, ly, 0.175), rot=(rx, ry, 0), mat=m_metal, col=col)
    add_cylinder("Stretcher", 0.011, 0.011, 0.88, (0, 0, 0.12), rot=(0, math.pi / 2.0, 0), mat=m_metal, col=col)

    # 叠放精装画册 + 车削竖棱陶罐 + 咖啡杯托盘
    add_bevel_box("ArtBook1", (0.33, 0.24, 0.030), (-0.28, 0.05, 0.403), rot=(0, 0, 0.16), bevel=0.003, mat=m_book2, col=col)
    add_bevel_box("ArtBook2", (0.28, 0.21, 0.022), (-0.27, 0.06, 0.429), rot=(0, 0, -0.09), bevel=0.003, mat=m_book, col=col)
    add_lathe_vessel(
        "CeramicBowl",
        [(0.065, 0.0), (0.095, 0.018), (0.125, 0.052), (0.118, 0.068), (0.108, 0.064), (0.092, 0.022)],
        (0.24, -0.06, 0.388), segs=36, mat=m_vase, col=col, fluted=True,
    )
    add_lathe_vessel(
        "SculptVase",
        [(0.045, 0.0), (0.072, 0.06), (0.068, 0.12), (0.038, 0.17), (0.044, 0.195), (0.036, 0.195)],
        (0.06, 0.14, 0.388), segs=32, mat=m_vase, col=col, fluted=True,
    )
    add_cylinder("Saucer", 0.055, 0.062, 0.008, (-0.08, -0.15, 0.392), segs=28, mat=m_cup, col=col)
    add_lathe_vessel(
        "EspressoCup",
        [(0.028, 0.0), (0.038, 0.022), (0.041, 0.058), (0.036, 0.058), (0.033, 0.015)],
        (-0.08, -0.15, 0.396), segs=24, mat=m_cup, col=col,
    )
    add_cylinder("CoffeeLiquid", 0.033, 0.033, 0.005, (-0.08, -0.15, 0.442), segs=20, mat=m_coffee, col=col)


def build_table_walnut_slab(col):
    """大尺度北美胡桃木厚板矮方几 + 托盘摆件：1.42 × 0.86 × 0.36m"""
    m_wood = make_mat("Wood", (0.40, 0.27, 0.18, 1.0), roughness=0.38)
    m_body = make_mat("Body", (0.28, 0.19, 0.13, 1.0), roughness=0.48)
    m_stone = make_mat("Metal_Tray", (0.86, 0.83, 0.77, 1.0), roughness=0.55)

    add_bevel_box("WalnutTop", (1.42, 0.86, 0.065), (0, 0, 0.335), bevel=0.016, segments=3, mat=m_wood, col=col)
    add_bevel_box("LowerShelf", (1.14, 0.70, 0.036), (0, 0, 0.115), bevel=0.008, mat=m_body, col=col)
    for x in (-0.56, 0.56):
        add_bevel_box("SlabLeg", (0.062, 0.72, 0.32), (x, 0, 0.16), bevel=0.012, mat=m_wood, col=col)
    add_bevel_box("StoneTray", (0.44, 0.28, 0.022), (0.18, 0.02, 0.378), rot=(0, 0, -0.05), bevel=0.006, mat=m_stone, col=col)
    add_lathe_vessel(
        "WalnutVase",
        [(0.048, 0.0), (0.078, 0.05), (0.072, 0.11), (0.042, 0.16), (0.048, 0.185)],
        (0.24, 0.04, 0.388), segs=28, mat=m_stone, col=col, fluted=True,
    )


def build_table_glass_chrome(col):
    """大尺度包豪斯玻璃镀铬雕塑茶几：1.44 × 0.80 × 0.38m（严格仅含 Glass & Chrome）"""
    m_glass = make_mat("Glass", (0.85, 0.90, 0.91, 1.0), roughness=0.06, metallic=0.10, alpha=0.40)
    m_chrome = make_mat("Chrome", (0.88, 0.90, 0.92, 1.0), roughness=0.10, metallic=0.95)

    add_bevel_box("GlassTop", (1.44, 0.80, 0.022), (0, 0, 0.38), bevel=0.006, segments=2, mat=m_glass, col=col)
    add_bevel_box("GlassShelf", (1.16, 0.60, 0.016), (0, 0, 0.135), bevel=0.004, segments=2, mat=m_glass, col=col)
    for x in (-0.61, 0.61):
        add_tube_curve(
            f"ChromeFrame_{x}",
            [(x, -0.36, 0.36), (x, -0.36, 0.018), (x, 0.36, 0.018), (x, 0.36, 0.36), (x, -0.36, 0.36)],
            radius=0.016,
            mat=m_chrome,
            col=col,
        )
    for y in (-0.28, 0.28):
        add_cylinder("TieBar", 0.011, 0.011, 1.22, (0, y, 0.128), rot=(0, math.pi / 2.0, 0), mat=m_chrome, col=col)


def build_table_dining_oak(col):
    """大尺度实木餐桌椅组：1.65 × 0.92 × 0.75m + 4 把广岛弯背软包餐椅 + 桌旗与果盘花艺"""
    m_wood = make_mat("Wood", (0.74, 0.58, 0.41, 1.0), roughness=0.44)
    m_fab = make_mat("Fabric", (0.87, 0.84, 0.78, 1.0), roughness=0.88)
    m_runner = make_mat("Fabric_Runner", (0.81, 0.77, 0.70, 1.0), roughness=0.92)
    m_vase = make_mat("Metal_Vase", (0.86, 0.83, 0.77, 1.0), roughness=0.50)

    add_bevel_box("DiningTop", (1.65, 0.92, 0.046), (0, 0, 0.74), bevel=0.018, segments=3, mat=m_wood, col=col)
    add_bevel_box("DiningApron", (1.42, 0.72, 0.045), (0, 0, 0.695), bevel=0.008, mat=m_wood, col=col)
    for lx, ly in ((-0.70, -0.36), (0.70, -0.36), (-0.70, 0.36), (0.70, 0.36)):
        add_cylinder("TableLeg", 0.019, 0.028, 0.72, (lx, ly, 0.36), mat=m_wood, col=col)

    # 亚麻桌旗 + 雕塑花瓶与浅果盘
    add_bevel_box("TableRunner", (1.68, 0.34, 0.006), (0, 0, 0.765), bevel=0.002, mat=m_runner, col=col)
    add_lathe_vessel(
        "DiningVase",
        [(0.055, 0.0), (0.095, 0.07), (0.088, 0.16), (0.048, 0.24), (0.056, 0.275), (0.046, 0.275)],
        (-0.08, 0.02, 0.768), segs=32, mat=m_vase, col=col, fluted=True,
    )
    add_lathe_vessel(
        "FruitBowl",
        [(0.07, 0.0), (0.125, 0.028), (0.15, 0.068), (0.142, 0.072), (0.10, 0.025)],
        (0.26, -0.04, 0.768), segs=32, mat=m_vase, col=col,
    )

    # 4 把自然微角度摆放的人体工学弯背软包餐椅
    chair_specs = [
        (-0.43, 0.57, 0.06),
        (0.43, 0.56, -0.05),
        (-0.42, -0.57, math.pi - 0.04),
        (0.44, -0.56, math.pi + 0.07),
    ]
    for ci, (cx, cy, rz) in enumerate(chair_specs):
        m_chair = Matrix.Translation((cx, cy, 0)) @ Matrix.Rotation(rz, 4, "Z")
        p_seat = m_chair @ Vector((0, 0, 0.46))
        add_plush_cushion(f"ChairSeat_{ci}", (0.49, 0.46, 0.065), p_seat, rot=(0, 0, rz), mat=m_fab, col=col, puff=0.015, dimple=0.005, wrinkle=0.002, subsurf=1, seed=ci + 1.0)
        # 广岛风格一体弧形木靠背护臂
        pts = [
            m_chair @ Vector((-0.245, -0.04, 0.72)),
            m_chair @ Vector((-0.23, 0.14, 0.77)),
            m_chair @ Vector((-0.14, 0.22, 0.80)),
            m_chair @ Vector((0.0, 0.24, 0.81)),
            m_chair @ Vector((0.14, 0.22, 0.80)),
            m_chair @ Vector((0.23, 0.14, 0.77)),
            m_chair @ Vector((0.245, -0.04, 0.72)),
        ]
        add_tube_curve(f"ChairBack_{ci}", pts, radius=0.024, mat=m_wood, col=col, bevel_res=6)
        for lx, ly, lh in ((-0.20, -0.18, 0.44), (0.20, -0.18, 0.44), (-0.20, 0.19, 0.76), (0.20, 0.19, 0.76)):
            p_leg = m_chair @ Vector((lx, ly, lh / 2.0))
            add_cylinder(f"ChairLeg_{ci}", 0.013, 0.018, lh, p_leg, mat=m_wood, col=col)


def build_chair_lounge_cognac(col):
    """宽体中古焦糖扶手休闲椅（带弧面软包坐靠垫与腰枕）：0.86 × 0.88 × 0.82m"""
    m_wood = make_mat("Wood", (0.45, 0.30, 0.19, 1.0), roughness=0.42)
    m_fab = make_mat("Fabric", (0.65, 0.36, 0.24, 1.0), roughness=0.58)
    m_pillow = make_mat("Fabric_Pillow", (0.88, 0.84, 0.77, 1.0), roughness=0.90)
    m_brass = make_mat("Metal", (0.80, 0.66, 0.36, 1.0), roughness=0.22, metallic=0.88)

    for x in (-0.39, 0.39):
        add_cylinder("LegF", 0.017, 0.024, 0.60, (x, -0.28, 0.29), rot=(0.14, 0, 0), mat=m_wood, col=col)
        add_cylinder("LegB", 0.017, 0.024, 0.59, (x, 0.28, 0.28), rot=(-0.20, 0, 0), mat=m_wood, col=col)
        add_cylinder("FootCapF", 0.017, 0.018, 0.04, (x, -0.32, 0.02), mat=m_brass, col=col)
        add_bevel_box("Arm", (0.066, 0.73, 0.042), (x, 0.01, 0.59), bevel=0.016, segments=3, mat=m_wood, col=col)
    add_cylinder("CrossF", 0.018, 0.018, 0.78, (0, -0.21, 0.29), rot=(0, math.pi / 2.0, 0), mat=m_wood, col=col)
    add_cylinder("CrossB", 0.018, 0.018, 0.78, (0, 0.21, 0.24), rot=(0, math.pi / 2.0, 0), mat=m_wood, col=col)

    add_plush_cushion("LoungeSeat", (0.72, 0.68, 0.16), (0, -0.03, 0.38), rot=(0.12, 0, 0), mat=m_fab, col=col, puff=0.034, dimple=0.012, wrinkle=0.005, subsurf=2, seed=2.2)
    add_plush_cushion("LoungeBack", (0.70, 0.16, 0.48), (0, 0.25, 0.64), rot=(0.28, 0, 0), mat=m_fab, col=col, puff=0.034, dimple=0.008, wrinkle=0.006, subsurf=2, seed=4.8)
    add_sculpted_pillow("LoungeLumbar", 0.42, 0.13, 0.24, (0.0, 0.12, 0.53), rot=(0.30, 0, 0.06), mat=m_pillow, col=col, seed=6.3)


def build_chair_sculpted_barrel(col):
    """宽体雾绿弧背围合单椅：0.86 × 0.84 × 0.79m"""
    m_body = make_mat("Body", (0.24, 0.26, 0.24, 1.0), roughness=0.75)
    m_fab = make_mat("Fabric", (0.42, 0.49, 0.44, 1.0), roughness=0.90)

    add_cylinder("BasePlinth", 0.37, 0.36, 0.095, (0, 0, 0.047), segs=44, bevel=0.012, mat=m_body, col=col)
    add_cylinder("PlushSeat", 0.38, 0.39, 0.33, (0, -0.02, 0.25), segs=48, bevel=0.05, mat=m_fab, col=col)

    bm = bmesh.new()
    segs = 36
    r_in, r_out = 0.34, 0.43
    z_bot, z_top = 0.25, 0.79
    a_start, a_end = math.radians(-20), math.radians(200)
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
    bmesh.ops.bevel(bm, geom=list(bm.edges), offset=0.028, segments=3, affect="EDGES", clamp_overlap=True)
    create_obj_from_bm("BarrelBack", bm, m_fab, col, smooth=True, subsurf_levels=1)


def build_lamp_arch_brass(col):
    """大客厅真实高度钓鱼拱形黄铜落地灯：高 2.06m，洞石底座 + 百褶棉麻灯罩"""
    m_body = make_mat("Body", (0.85, 0.82, 0.76, 1.0), roughness=0.66)
    m_metal = make_mat("Metal", (0.80, 0.66, 0.36, 1.0), roughness=0.22, metallic=0.88)
    m_fab = make_mat("Fabric", (0.97, 0.94, 0.88, 1.0), roughness=0.84, emission=(1.0, 0.88, 0.66, 1.0), emission_strength=0.45)
    m_bulb = make_mat("Metal_Bulb", (1.0, 0.95, 0.84, 1.0), roughness=0.2, emission=(1.0, 0.92, 0.74, 1.0), emission_strength=2.8)

    add_cylinder("StoneBase", 0.22, 0.21, 0.13, (0, 0, 0.065), segs=44, bevel=0.015, mat=m_body, col=col)
    add_tube_curve(
        "BrassArc",
        [(0, 0.0, 0.11), (0, 0.02, 1.32), (0, -0.14, 2.08), (0, -0.58, 2.12), (0, -0.82, 1.82)],
        radius=0.014,
        mat=m_metal,
        col=col,
    )
    # 精细百褶亚麻灯罩
    bm = bmesh.new()
    segs = 64
    r_top, r_bot, h_top, h_bot, t = 0.16, 0.235, 1.82, 1.54, 0.007
    cy = -0.82
    t_out, b_out, t_in, b_in = [], [], [], []
    for i in range(segs):
        a = (i / segs) * math.pi * 2.0
        pleat = 1.0 + 0.028 * math.sin(a * 32.0)
        ca, sa = math.cos(a), math.sin(a)
        t_out.append(bm.verts.new((ca * r_top * pleat, cy + sa * r_top * pleat, h_top)))
        b_out.append(bm.verts.new((ca * r_bot * pleat, cy + sa * r_bot * pleat, h_bot)))
        t_in.append(bm.verts.new((ca * (r_top - t), cy + sa * (r_top - t), h_top)))
        b_in.append(bm.verts.new((ca * (r_bot - t), cy + sa * (r_bot - t), h_bot)))
    for i in range(segs):
        j = (i + 1) % segs
        bm.faces.new((b_out[i], b_out[j], t_out[j], t_out[i]))
        bm.faces.new((t_in[i], t_in[j], b_in[j], b_in[i]))
        bm.faces.new((t_out[i], t_out[j], t_in[j], t_in[i]))
        bm.faces.new((b_in[i], b_in[j], b_out[j], b_out[i]))
    create_obj_from_bm("DrumShade", bm, m_fab, col, smooth=True)
    bm_b = bmesh.new()
    bmesh.ops.create_icosphere(bm_b, subdivisions=2, radius=0.048, matrix=Matrix.Translation((0, cy, 1.70)))
    create_obj_from_bm("Bulb", bm_b, m_bulb, col, smooth=True)


def build_lamp_cylinder_paper(col):
    """日式雕塑和纸木框落地灯：高 1.76m"""
    m_wood = make_mat("Wood", (0.40, 0.27, 0.19, 1.0), roughness=0.46)
    m_fab = make_mat("Fabric", (0.96, 0.93, 0.87, 1.0), roughness=0.92, emission=(1.0, 0.89, 0.70, 1.0), emission_strength=0.48)

    add_bevel_box("Base", (0.38, 0.38, 0.05), (0, 0, 0.025), bevel=0.008, mat=m_wood, col=col)
    add_bevel_box("Cap", (0.34, 0.34, 0.032), (0, 0, 1.74), bevel=0.006, mat=m_wood, col=col)
    for lx, ly in ((-0.155, -0.155), (0.155, -0.155), (-0.155, 0.155), (0.155, 0.155)):
        add_cylinder("Dowel", 0.012, 0.012, 1.72, (lx, ly, 0.88), mat=m_wood, col=col)
    add_cylinder("PaperTube", 0.145, 0.145, 1.64, (0, 0, 0.88), segs=40, bevel=0.014, mat=m_fab, col=col)


def build_cabinet_oak_media(col):
    """大客厅 2.85m 悬空橡木格栅电视柜 + 85 寸画框艺术 OLED 电视 + 声霸与花艺摆件"""
    m_wood = make_mat("Wood", (0.74, 0.57, 0.40, 1.0), roughness=0.44)
    m_body = make_mat("Body", (0.24, 0.22, 0.20, 1.0), roughness=0.56)
    m_metal = make_mat("Metal", (0.14, 0.14, 0.15, 1.0), roughness=0.28, metallic=0.72)
    m_screen = make_mat("Metal_Screen", (0.95, 0.94, 0.91, 1.0), roughness=0.18, metallic=0.08)
    m_vase = make_mat("Metal_Decor", (0.87, 0.83, 0.77, 1.0), roughness=0.52)
    m_book = make_mat("Metal_Book", (0.74, 0.48, 0.36, 1.0), roughness=0.72)

    add_bevel_box("CabinetCarcass", (2.85, 0.45, 0.34), (0, 0, 0.32), bevel=0.014, mat=m_wood, col=col)
    add_bevel_box("CenterDrawer", (0.88, 0.026, 0.26), (0, -0.225, 0.32), bevel=0.006, mat=m_body, col=col)
    for side in (-1, 1):
        for i in range(15):
            sx = side * (0.50 + i * 0.062)
            add_bevel_box("Slat", (0.034, 0.024, 0.27), (sx, -0.228, 0.32), bevel=0.004, mat=m_wood, col=col)
    for lx in (-1.24, -0.42, 0.42, 1.24):
        for ly in (-0.16, 0.16):
            add_cylinder("Leg", 0.013, 0.016, 0.16, (lx, ly, 0.08), mat=m_metal, col=col)

    add_tv_art_unit(col, 0.06, 1.22, m_metal, m_screen)
    # 柜面艺术车削陶瓶 + 横放画册
    add_lathe_vessel(
        "DecorVase",
        [(0.052, 0.0), (0.088, 0.08), (0.082, 0.18), (0.044, 0.26), (0.052, 0.29)],
        (-1.16, -0.02, 0.49), segs=32, mat=m_vase, col=col, fluted=True,
    )
    add_bevel_box("CabinetBook", (0.28, 0.21, 0.03), (1.10, -0.02, 0.505), rot=(0, 0, -0.18), bevel=0.003, mat=m_book, col=col)


def build_cabinet_walnut_credenza(col):
    """大客厅 2.80m 胡桃木中古电视柜 + 85 寸画框艺术电视"""
    m_wood = make_mat("Wood", (0.39, 0.26, 0.18, 1.0), roughness=0.40)
    m_body = make_mat("Body", (0.32, 0.21, 0.14, 1.0), roughness=0.46)
    m_brass = make_mat("Metal", (0.79, 0.65, 0.36, 1.0), roughness=0.22, metallic=0.88)
    m_metal_dark = make_mat("Metal_Frame", (0.14, 0.14, 0.15, 1.0), roughness=0.28, metallic=0.72)
    m_screen = make_mat("Metal_Screen", (0.95, 0.94, 0.91, 1.0), roughness=0.18, metallic=0.08)

    add_bevel_box("WalnutBody", (2.80, 0.46, 0.38), (0, 0, 0.35), bevel=0.016, mat=m_wood, col=col)
    for x in (-0.98, -0.33, 0.33, 0.98):
        add_bevel_box("Door", (0.63, 0.022, 0.30), (x, -0.232, 0.35), bevel=0.006, mat=m_body, col=col)
        add_cylinder("Pull", 0.008, 0.008, 0.14, (x, -0.252, 0.40), rot=(0, math.pi / 2.0, 0), mat=m_brass, col=col)
    for lx in (-1.22, -0.40, 0.40, 1.22):
        for ly in (-0.17, 0.17):
            add_cylinder("Leg", 0.013, 0.020, 0.17, (lx, ly, 0.085), mat=m_wood, col=col)
    add_tv_art_unit(col, 0.06, 1.24, m_metal_dark, m_screen)


def add_bedside_nightstands(col, bed_w, bed_l, m_wood, m_lamp_shade, m_brass, m_accent):
    """两侧实木带抽屉床头柜 + 暖光百褶床头台灯 + 睡前读物与陶瓷托盘"""
    for side in (-1, 1):
        nx = side * (bed_w / 2.0 + 0.32)
        ny = bed_l / 2.0 - 0.25
        add_bevel_box("Nightstand", (0.48, 0.42, 0.44), (nx, ny, 0.28), bevel=0.014, mat=m_wood, col=col)
        # 抽屉分缝与黄铜拉手
        add_bevel_box("NSDrawer", (0.43, 0.018, 0.18), (nx, ny - 0.212, 0.36), bevel=0.004, mat=m_wood, col=col)
        add_cylinder("NSPull", 0.007, 0.007, 0.10, (nx, ny - 0.228, 0.37), rot=(0, math.pi / 2.0, 0), mat=m_brass, col=col)
        for lx in (-0.18, 0.18):
            for ly in (-0.15, 0.15):
                add_cylinder("NSLeg", 0.012, 0.015, 0.08, (nx + lx, ny + ly, 0.04), mat=m_wood, col=col)
        # 车削黄铜灯座 + 柔光床头灯罩
        add_lathe_vessel(
            "NSLampBase",
            [(0.062, 0.0), (0.056, 0.03), (0.022, 0.12), (0.018, 0.22)],
            (nx, ny + 0.04, 0.50), segs=24, mat=m_brass, col=col,
        )
        add_cylinder("LampShade", 0.135, 0.098, 0.195, (nx, ny + 0.04, 0.76), segs=32, bevel=0.008, mat=m_lamp_shade, col=col)
        if side < 0:
            add_bevel_box("BedsideBook", (0.20, 0.14, 0.024), (nx + 0.04, ny - 0.11, 0.512), rot=(0, 0, 0.22), bevel=0.003, mat=m_accent, col=col)


def build_bed_nordic_oak(col):
    """主卧 1.8m 五星酒店级实木软包大床 + 翻折蓬松羽绒被 + 五重掐角睡枕 + 两侧床头柜台灯"""
    w, l = 1.96, 2.16
    m_wood = make_mat("Wood", (0.70, 0.54, 0.37, 1.0), roughness=0.46)
    m_fab_sheet = make_mat("Fabric", (0.96, 0.94, 0.90, 1.0), roughness=0.90)
    m_fab_duvet = make_mat("Fabric_Duvet", (0.85, 0.81, 0.74, 1.0), roughness=0.90)
    m_fab_head = make_mat("Fabric_Head", (0.84, 0.80, 0.74, 1.0), roughness=0.88)
    m_runner = make_mat("Fabric_Runner", (0.66, 0.44, 0.33, 1.0), roughness=0.92)
    m_brass = make_mat("Metal", (0.80, 0.66, 0.36, 1.0), roughness=0.22, metallic=0.88)
    m_shade = make_mat("Metal_Shade", (0.98, 0.94, 0.86, 1.0), roughness=0.82, emission=(1.0, 0.86, 0.62, 1.0), emission_strength=1.35)

    add_bevel_box("BedFrame", (w, l, 0.20), (0, 0, 0.24), bevel=0.022, mat=m_wood, col=col)
    for lx, ly in ((-w / 2 + 0.09, -l / 2 + 0.09), (w / 2 - 0.09, -l / 2 + 0.09), (-w / 2 + 0.09, l / 2 - 0.09), (w / 2 - 0.09, l / 2 - 0.09)):
        add_cylinder("Leg", 0.019, 0.028, 0.16, (lx, ly, 0.08), mat=m_wood, col=col)
    add_bevel_box("HeadboardWood", (w + 0.08, 0.075, 0.90), (0, l / 2 - 0.04, 0.70), bevel=0.016, mat=m_wood, col=col)
    # 两侧分块羽绒靠包床头
    for sx in (-w * 0.23, w * 0.23):
        add_plush_cushion(f"HeadPad_{sx}", (w * 0.44, 0.13, 0.56), (sx, l / 2 - 0.12, 0.77), rot=(0.06, 0, 0), mat=m_fab_head, col=col, puff=0.028, dimple=0.008, wrinkle=0.006, subsurf=2, seed=sx + 2.0)

    add_bevel_box("Mattress", (w - 0.08, l - 0.14, 0.23), (0, -0.02, 0.44), bevel=0.055, mat=m_fab_sheet, col=col, subsurf=1)
    # 蓬松自然褶皱翻折羽绒被 + 床尾焦糖羊毛搭毯
    add_rumpled_duvet("HotelDuvet", w - 0.02, l * 0.66, 0.585, m_fab_duvet, col, fold_mat=m_fab_sheet)
    add_plush_cushion(
        "BedRunner", (w + 0.05, 0.48, 0.068), (0.0, -l * 0.33, 0.658),
        mat=m_runner, col=col, puff=0.018, dimple=0.0, wrinkle=0.008, subsurf=1, seed=8.8,
    )

    # 五重五星酒店层次枕头（2 大欧式靠枕 + 2 蓬松羽绒睡枕 + 1 居中长条腰枕）
    for idx, px in enumerate((-w * 0.23, w * 0.23)):
        add_sculpted_pillow(f"EuroSham_{idx}", 0.62, 0.18, 0.54, (px, l / 2 - 0.28, 0.78), rot=(0.24, 0, 0), mat=m_fab_duvet, col=col, seed=idx + 1.0)
        add_sculpted_pillow(f"SleepPillow_{idx}", 0.66, 0.18, 0.42, (px, l / 2 - 0.47, 0.71), rot=(0.55, 0, 0.04 * (1 if idx else -1)), mat=m_fab_sheet, col=col, seed=idx + 3.5)
    add_sculpted_pillow("AccentLumbar", 0.56, 0.14, 0.26, (0.0, l / 2 - 0.60, 0.67), rot=(0.40, 0, 0), mat=m_runner, col=col, seed=7.2)

    add_bedside_nightstands(col, w, l, m_wood, m_shade, m_brass, m_runner)


def build_bed_cloud_fabric(col):
    """奶油全软包悬浮大床 + 翻折羽绒被 + 五重软枕 + 两侧床头柜与暖光台灯"""
    w, l = 1.96, 2.18
    m_body = make_mat("Body", (0.28, 0.26, 0.24, 1.0), roughness=0.78)
    m_fab = make_mat("Fabric", (0.92, 0.89, 0.85, 1.0), roughness=0.92)
    m_fab_blue = make_mat("Fabric_Duvet", (0.48, 0.56, 0.60, 1.0), roughness=0.90)
    m_fab_sheet = make_mat("Fabric_Sheet", (0.96, 0.94, 0.91, 1.0), roughness=0.90)
    m_brass = make_mat("Metal", (0.80, 0.66, 0.36, 1.0), roughness=0.22, metallic=0.88)
    m_shade = make_mat("Metal_Shade", (0.98, 0.94, 0.86, 1.0), roughness=0.82, emission=(1.0, 0.86, 0.62, 1.0), emission_strength=1.35)

    add_bevel_box("FloatBase", (w - 0.28, l - 0.28, 0.12), (0, 0, 0.06), bevel=0.015, mat=m_body, col=col)
    add_bevel_box("UpholsteredFrame", (w, l, 0.27), (0, 0, 0.255), bevel=0.08, segments=4, mat=m_fab, col=col, subsurf=1)
    for idx, px in enumerate((-w * 0.24, w * 0.24)):
        add_plush_cushion(f"CloudHeadboard_{idx}", (w * 0.48, 0.21, 0.80), (px, l / 2 - 0.09, 0.69), mat=m_fab, col=col, puff=0.034, dimple=0.008, wrinkle=0.006, subsurf=2, seed=idx + 2.5)
    add_bevel_box("Mattress", (w - 0.12, l - 0.24, 0.22), (0, -0.06, 0.46), bevel=0.055, mat=m_fab_sheet, col=col, subsurf=1)
    add_rumpled_duvet("CloudDuvet", w - 0.06, l * 0.64, 0.595, m_fab_blue, col, fold_mat=m_fab_sheet)

    for idx, px in enumerate((-w * 0.22, w * 0.22)):
        add_sculpted_pillow(f"CloudEuro_{idx}", 0.60, 0.17, 0.50, (px, l / 2 - 0.30, 0.78), rot=(0.24, 0, 0), mat=m_fab_blue, col=col, seed=idx + 2.0)
        add_sculpted_pillow(f"CloudSleep_{idx}", 0.64, 0.17, 0.40, (px, l / 2 - 0.47, 0.71), rot=(0.55, 0, 0), mat=m_fab_sheet, col=col, seed=idx + 5.1)

    add_bedside_nightstands(col, w, l, m_fab, m_shade, m_brass, m_fab_blue)


def bake_furniture_cycles_ao(col):
    """使用 Blender 5.3 Cycles 为高模家具烘焙暖调光追环境光遮蔽（AO）至顶点色 COLOR_0"""
    scene = bpy.context.scene

    # 1. 将所有曲线与 Subsurf 细分修改器实体化，以便精确烘焙至每个折皱顶点
    bpy.ops.object.select_all(action="DESELECT")
    mesh_objs = []
    for obj in list(col.objects):
        if obj.type == "CURVE":
            obj.select_set(True)
            bpy.context.view_layer.objects.active = obj
            bpy.ops.object.convert(target="MESH")
            obj.select_set(False)
            mesh_objs.append(obj)
        elif obj.type == "MESH":
            for mod in list(obj.modifiers):
                bpy.context.view_layer.objects.active = obj
                bpy.ops.object.modifier_apply(modifier=mod.name)
            mesh_objs.append(obj)

    # 2. 创建临时地面遮挡板（让家具底部/桌腿/床底形成真实柔和接地阴影）
    bm_floor = bmesh.new()
    bmesh.ops.create_grid(bm_floor, x_segments=1, y_segments=1, size=8.0)
    m_floor = bpy.data.meshes.new("_BakeFloor")
    bm_floor.to_mesh(m_floor)
    bm_floor.free()
    floor_obj = bpy.data.objects.new("_BakeFloor", m_floor)
    scene.collection.objects.link(floor_obj)

    # 3. 构建 Cycles 暖调光追 AO 烘焙材质（将 0..1 AO 柔和映射为 0.46..1.0 暖石影调）
    bake_mat = bpy.data.materials.new("_CyclesAOBakeMat")
    if bake_mat.node_tree is None:
        bake_mat.use_nodes = True
    nt = bake_mat.node_tree
    nt.nodes.clear()
    n_ao = nt.nodes.new("ShaderNodeAmbientOcclusion")
    n_ao.samples = 16
    n_ao.inputs["Distance"].default_value = 0.52
    n_mix = nt.nodes.new("ShaderNodeMix")
    n_mix.data_type = "RGBA"
    # 线性空间通透暖阴影底色（保留明快浅色床品与亚麻沙发质感，只在缝隙处浮现细腻立体阴影）
    n_mix.inputs["A"].default_value = (0.46, 0.43, 0.39, 1.0)
    n_mix.inputs["B"].default_value = (1.0, 1.0, 1.0, 1.0)
    n_em = nt.nodes.new("ShaderNodeEmission")
    n_out = nt.nodes.new("ShaderNodeOutputMaterial")
    nt.links.new(n_ao.outputs["AO"], n_mix.inputs["Factor"])
    nt.links.new(n_mix.outputs["Result"], n_em.inputs["Color"])
    nt.links.new(n_em.outputs["Emission"], n_out.inputs["Surface"])

    # 玻璃、自发光灯泡、电视画面不烘焙暗角
    skip_keywords = ("glass", "chrome", "bulb", "shade", "screen")
    targets = []
    saved_mats = {}

    for obj in mesh_objs:
        mat_names = " ".join((m.name.lower() for m in obj.data.materials if m))
        if any(k in mat_names for k in skip_keywords):
            # 仍写入纯白顶点色以保持整组导出一致性
            ca = obj.data.color_attributes.new("AO", "BYTE_COLOR", "CORNER")
            for c in ca.data:
                c.color = (1.0, 1.0, 1.0, 1.0)
            obj.data.color_attributes.active_color = ca
            obj.data.color_attributes.render_color_index = 0
            continue
        ca = obj.data.color_attributes.new("AO", "BYTE_COLOR", "CORNER")
        obj.data.color_attributes.active_color = ca
        obj.data.color_attributes.render_color_index = 0
        saved_mats[obj] = list(obj.data.materials)
        obj.data.materials.clear()
        obj.data.materials.append(bake_mat)
        targets.append(obj)

    if targets:
        bpy.ops.object.select_all(action="DESELECT")
        for obj in targets:
            obj.select_set(True)
        bpy.context.view_layer.objects.active = targets[0]
        scene.render.bake.target = "VERTEX_COLORS"
        bpy.ops.object.bake(type="EMIT")

    # 恢复原材质并移除临时遮挡地面
    for obj, orig in saved_mats.items():
        obj.data.materials.clear()
        for m in orig:
            obj.data.materials.append(m)

    bpy.data.objects.remove(floor_obj, do_unlink=True)
    bpy.data.meshes.remove(m_floor)
    bpy.data.materials.remove(bake_mat)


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
    ("bed-nordic-oak", build_bed_nordic_oak),
    ("bed-cloud-fabric", build_bed_cloud_fabric),
]


def export_glb(filepath: str):
    bpy.ops.export_scene.gltf(
        filepath=filepath,
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_normals=True,
        export_materials="EXPORT",
        export_vertex_color="ACTIVE",
        export_draco_mesh_compression_enable=True,
        export_draco_mesh_compression_level=6,
    )


def main():
    t_all = time.time()
    os.makedirs(MODELS_DIR, exist_ok=True)
    os.makedirs(BLENDER_DIR, exist_ok=True)
    total_kb = 0

    for item_id, builder in FURNITURE_BUILDERS:
        t0 = time.time()
        clear_scene()
        setup_units()
        col = bpy.data.collections.new(item_id)
        bpy.context.scene.collection.children.link(col)
        builder(col)
        bake_furniture_cycles_ao(col)
        out_path = os.path.join(MODELS_DIR, f"{item_id}.glb")
        export_glb(out_path)
        kb = os.path.getsize(out_path) // 1024
        total_kb += kb
        print(f"  [OK] {item_id}.glb ({kb} KB, Cycles AO 烘焙 {time.time() - t0:.2f}s)")

    clear_scene()
    setup_units()
    for idx, (item_id, builder) in enumerate(FURNITURE_BUILDERS):
        col = bpy.data.collections.new(item_id)
        bpy.context.scene.collection.children.link(col)
        builder(col)
        gx = (idx % 5) * 4.4 - 8.8
        gy = -(idx // 5) * 4.4 + 4.4
        for obj in col.objects:
            obj.location.x += gx
            obj.location.y += gy

    lib_blend = os.path.join(BLENDER_DIR, "furniture-library.blend")
    bpy.ops.wm.save_as_mainfile(filepath=lib_blend)
    print(f"[home-decor-3d] 已完成 15 件 Cycles 光追 AO 精雕高模导出（总计 {total_kb} KB，耗时 {time.time() - t_all:.1f}s）")


if __name__ == "__main__":
    main()
