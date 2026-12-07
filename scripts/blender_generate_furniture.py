"""
栖室 (home-decor-3d) — 15 件写实级高模家具 Blender 组装、真实物理布料模拟与 Cycles AO 烘焙导出脚本
核心真实感工艺：
- 直接导入并按真实住宅 1:1 尺度重构 Poly Haven CC0 实拍扫描高模：
  * 休闲椅：mid_century_lounge_chair（实拍真皮褶皱曲木旋转椅）、modern_arm_chair_01（实木真皮扶手椅）
  * 茶几：coffee_table_round_01（圆弧大理石面配黑钢织带脚 + 实拍陶瓷花瓶与多肉盆栽）、modern_coffee_table_01（人字橡木石材茶几）
  * 电视柜：modern_wooden_cabinet（2.74m 弧形竖格栅卷帘实木电视柜 + 85 寸画框艺术 OLED 电视 + 声霸 + 实拍瓷瓶）
  * 餐桌椅：1.68m 实木餐桌 + 4 把实拍拉扣真皮餐椅（dining_chair_02）+ 实拍花艺盆栽
- 沙发与床品：采用 Blender 5.3 真实物理 CLOTH 气压膨胀模拟（真实缝线褶皱与重力塌陷）+ Cycles 光追暖调 AO 烘焙
- 全部保留 Fabric / Wood / Body 材质槽位命名，确保网页自定义图片上传贴图 100% 可用

运行命令：
  /Applications/Blender.app/Contents/MacOS/Blender --background --python scripts/blender_generate_furniture.py
"""

import glob
import math
import os
import time
import bpy
import bmesh
from mathutils import Vector, Matrix, Euler

PROJECT_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MODELS_DIR = os.path.join(PROJECT_ROOT, "public", "models")
BLENDER_DIR = os.path.join(PROJECT_ROOT, "blender")
PH_DIR = os.path.join(BLENDER_DIR, "polyhaven_models")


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


def import_polyhaven_asset(
    asset_id: str,
    col,
    target_size=None,
    uniform_scale: float = 1.0,
    loc=(0.0, 0.0, 0.0),
    rot_z: float = 0.0,
    mat_rename: dict | None = None,
):
    """导入本地 Poly Haven CC0 实拍 glTF 高模，居中接地 Z=0、按需缩放并规范材质命名"""
    gltfs = glob.glob(os.path.join(PH_DIR, asset_id, "*.gltf"))
    if not gltfs:
        raise FileNotFoundError(f"Missing Poly Haven asset: {asset_id}")

    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=gltfs[0])
    new_objs = [o for o in bpy.data.objects if o not in before]
    mesh_objs = [o for o in new_objs if o.type == "MESH"]

    # 创建父空物体统一做变换与烘焙实体化，保留原始高精 UV 与实拍 PBR 贴图
    bpy.context.view_layer.update()
    pts = [o.matrix_world @ Vector(b) for o in mesh_objs for b in o.bound_box]
    min_x, max_x = min(p.x for p in pts), max(p.x for p in pts)
    min_y, max_y = min(p.y for p in pts), max(p.y for p in pts)
    min_z, max_z = min(p.z for p in pts), max(p.z for p in pts)
    cx, cy = (min_x + max_x) * 0.5, (min_y + max_y) * 0.5
    cur_sx = max(1e-4, max_x - min_x)
    cur_sy = max(1e-4, max_y - min_y)
    cur_sz = max(1e-4, max_z - min_z)

    if target_size is not None:
        sx = target_size[0] / cur_sx if target_size[0] else uniform_scale
        sy = target_size[1] / cur_sy if target_size[1] else uniform_scale
        sz = target_size[2] / cur_sz if target_size[2] else uniform_scale
    else:
        sx = sy = sz = uniform_scale

    # 先烘焙原始节点矩阵到网格顶点，再做干净的居中/接地/缩放/旋转/平移
    m_norm = (
        Matrix.Translation(loc)
        @ Matrix.Rotation(rot_z, 4, "Z")
        @ Matrix.Diagonal((sx, sy, sz, 1.0))
        @ Matrix.Translation((-cx, -cy, -min_z))
    )

    imported_meshes = []
    for obj in new_objs:
        # 解除原有父级并移入目标集合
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
            # 标记为 Poly Haven 实拍资产（自带艺术级 AO/粗糙度贴图，避免重复烘焙变暗）
            obj["is_polyhaven"] = True
            if mat_rename:
                for i, mat in enumerate(obj.data.materials):
                    if not mat:
                        continue
                    for match_sub, new_name in mat_rename.items():
                        if match_sub == "*" or match_sub.lower() in mat.name.lower():
                            cloned_mat = mat.copy()
                            cloned_mat.name = new_name
                            obj.data.materials[i] = cloned_mat
                            break
            imported_meshes.append(obj)
        else:
            bpy.data.objects.remove(obj, do_unlink=True)
    return imported_meshes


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


def add_cloth_inflated_pillow(
    name,
    width,
    thickness,
    height,
    loc,
    rot=(0, 0, 0),
    mat=None,
    col=None,
    pressure=3.4,
    frames=16,
):
    """使用 Blender 5.3 真实物理 CLOTH 气压模拟生成自然充气羽绒抱枕（含真实缝边起皱与柔塌弧度）"""
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0, 0, 0))
    obj = bpy.context.active_object
    obj.name = name
    for c in list(obj.users_collection):
        c.objects.unlink(obj)
    col.objects.link(obj)

    obj.scale = (width, thickness * 0.62, height)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.transform_apply(scale=True)

    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.subdivide(number_cuts=8)
    bpy.ops.object.mode_set(mode="OBJECT")

    mod = obj.modifiers.new(name="ClothSim", type="CLOTH")
    mod.settings.use_pressure = True
    mod.settings.uniform_pressure_force = pressure
    mod.settings.effector_weights.gravity = 0.22
    mod.settings.tension_stiffness = 11.0
    mod.settings.compression_stiffness = 11.0
    mod.settings.bending_stiffness = 0.55
    mod.settings.air_damping = 1.6

    scene = bpy.context.scene
    scene.frame_set(1)
    for f in range(2, frames + 1):
        scene.frame_set(f)

    # 固化真实物理模拟后的网格顶点
    deps = bpy.context.evaluated_depsgraph_get()
    eval_obj = obj.evaluated_get(deps)
    mesh = bpy.data.meshes.new_from_object(eval_obj)
    obj.modifiers.clear()
    old_mesh = obj.data
    obj.data = mesh
    bpy.data.meshes.remove(old_mesh)
    scene.frame_set(1)

    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    apply_cubic_uv(bm, scale=0.65)
    m = Matrix.Translation(loc) @ Euler(rot, "XYZ").to_matrix().to_4x4()
    bmesh.ops.transform(bm, matrix=m, verts=bm.verts)
    bm.to_mesh(obj.data)
    bm.free()

    for p in obj.data.polygons:
        p.use_smooth = True
    obj.data.materials.append(mat)
    sub = obj.modifiers.new("Subsurf", "SUBSURF")
    sub.levels = 1
    sub.render_levels = 1
    return obj


def add_plush_cushion(
    name,
    size,
    loc,
    rot=(0, 0, 0),
    mat=None,
    col=None,
    puff=0.032,
    dimple=0.012,
    wrinkle=0.006,
    subsurf=1,
    seed=1.0,
    piping_mat=None,
):
    """写实羽绒软包坐垫/靠垫：自然蓬松穹顶 + 落坐凹痕 + 多频织物皱褶 + 可选缝线滚边"""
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
        if v.co.z > 0:
            v.co.z += dome * puff - sit_dip
        else:
            v.co.z -= dome * puff * 0.35
        belly = math.cos(nz * math.pi * 0.5) * puff * 0.42
        v.co.x += nx * belly * (1.0 - abs(ny) * 0.35)
        v.co.y += ny * belly * (1.0 - abs(nx) * 0.35)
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


def add_draped_throw_blanket(name, loc, rot=(0, 0, 0), width=0.52, span_y=0.32, drop=0.38, mat=None, col=None):
    """自然搭在沙发扶手上的针织羊毛搭毯"""
    bm = bmesh.new()
    nu, nv = 14, 18
    grid_top = []
    grid_bot = []
    thick = 0.014

    for iv in range(nv + 1):
        t = iv / nv
        if t < 0.30:
            s = t / 0.30
            y = -span_y * 0.5 - (1.0 - s) * 0.03
            z = -drop * (1.0 - s)
            ny, nz = -1.0, 0.0
        elif t <= 0.70:
            s = (t - 0.30) / 0.40
            y = -span_y * 0.5 + s * span_y
            z = math.sin(s * math.pi) * 0.024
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
            x = u * (width * 0.5) + math.sin(t * math.pi * 2.0) * 0.02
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
    for iu in range(nu):
        bm.faces.new((grid_top[0][iu], grid_bot[0][iu], grid_bot[0][iu + 1], grid_top[0][iu + 1]))
        bm.faces.new((grid_top[nv][iu], grid_top[nv][iu + 1], grid_bot[nv][iu + 1], grid_bot[nv][iu]))
    for iv in range(nv):
        bm.faces.new((grid_top[iv][0], grid_top[iv + 1][0], grid_bot[iv + 1][0], grid_bot[iv][0]))
        bm.faces.new((grid_top[iv][nu], grid_bot[iv][nu], grid_bot[iv + 1][nu], grid_top[iv + 1][nu]))

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    m = Matrix.Translation(loc) @ Euler(rot, "XYZ").to_matrix().to_4x4()
    bmesh.ops.transform(bm, matrix=m, verts=bm.verts)
    return create_obj_from_bm(name, bm, mat, col, smooth=True, subsurf_levels=1)


def add_rumpled_duvet(name, width, length, base_z, mat, col, fold_mat=None):
    """五星酒店蓬松翻折羽绒被"""
    bm = bmesh.new()
    nu, nv = 18, 16
    top_g = []
    bot_g = []
    half_w = width * 0.5
    half_l = length * 0.5

    for iv in range(nv + 1):
        v = (iv / nv) * 2.0 - 1.0
        row_t = []
        row_b = []
        for iu in range(nu + 1):
            u = (iu / nu) * 2.0 - 1.0
            edge_x = max(0.0, abs(u) - 0.80) / 0.20
            edge_foot = max(0.0, -v - 0.78) / 0.22
            drop_z = (edge_x ** 1.8) * 0.20 + (edge_foot ** 1.8) * 0.16

            x = u * (half_w + 0.015)
            y = v * half_l - 0.28
            loft = 0.085 * math.cos(u * math.pi * 0.45) * math.cos(v * math.pi * 0.42)
            rumple = (
                math.sin(u * 5.8 + v * 3.4) * 0.017
                + math.cos(u * 9.5 - v * 6.2) * 0.010
                + math.sin((u + v) * 4.2) * 0.012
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

    bm.normal_update()
    duvet_center = Vector((0.0, -0.28, base_z - 0.15))
    for f in bm.faces:
        if f.normal.dot(f.calc_center_median() - duvet_center) < 0:
            f.normal_flip()
    duvet_obj = create_obj_from_bm(name, bm, mat, col, smooth=True, subsurf_levels=1)

    if fold_mat is not None:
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
            subsurf=1,
            seed=3.7,
        )
    return duvet_obj


def add_draped_bed_runner(name, width, depth, base_z, y_center, mat, col):
    """自然贴合羽绒被完整起伏并垂挂至床两侧的酒店针织床尾搭巾（零穿模、零悬浮）"""
    bm = bmesh.new()
    nu, nv = 26, 12
    half_w = width * 0.5 + 0.032
    thick = 0.016
    top_g, bot_g = [], []
    for iv in range(nv + 1):
        v = iv / nv
        y = y_center + (v - 0.5) * depth
        row_t, row_b = [], []
        for iu in range(nu + 1):
            u = iu / nu
            nx = (u - 0.5) * 2.0
            x = nx * half_w
            edge_x = max(0.0, abs(nx) - 0.78) / 0.22
            # 严格跟随 add_rumpled_duvet 的峰值拱高 (0.068) + 褶皱包络 (+0.044 彻底杜绝羽绒被中段穿模)
            loft = (1.0 - min(1.0, nx * nx * 0.48)) * 0.068
            drop = (edge_x ** 1.9) * 0.160
            rumple = (
                math.sin(x * 7.2 + y * 5.6) * 0.008
                + math.cos(x * 13.0 - y * 9.0) * 0.004
            ) * (1.0 - edge_x * 0.5)
            zt = base_z + loft + rumple - drop + 0.044
            zb = zt - thick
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
    bm.normal_update()
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return create_obj_from_bm(name, bm, mat, col, smooth=True, subsurf_levels=1)


def add_lathe_vessel(name, profile_rz, loc, segs=32, mat=None, col=None, fluted=False):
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


def add_tv_art_unit(col, center_y, base_z, m_metal, m_screen, include_stand=True, include_soundbar=True, soundbar_y=None, soundbar_z=None):
    """75 寸极窄画框 OLED 艺术电视（167 × 95 cm，适配 3.8~4.1m 观影开间；前端可按 55~98 寸无损实时等比缩放）"""
    tv_w, tv_h = 1.67, 0.95
    add_bevel_box("TvFrame", (tv_w, 0.030, tv_h), (0, center_y, base_z), bevel=0.0045, segments=2, mat=m_metal, col=col)
    if include_stand:
        add_bevel_box("TvStand", (0.30, 0.068, 0.14), (0, center_y, base_z - tv_h * 0.5 - 0.065), bevel=0.005, mat=m_metal, col=col)
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.verify()
    sw, sh = tv_w - 0.032, tv_h - 0.032
    sy = center_y - 0.0165
    v0 = bm.verts.new((-sw * 0.5, sy, base_z - sh * 0.5))
    v1 = bm.verts.new((sw * 0.5, sy, base_z - sh * 0.5))
    v2 = bm.verts.new((sw * 0.5, sy, base_z + sh * 0.5))
    v3 = bm.verts.new((-sw * 0.5, sy, base_z + sh * 0.5))
    face = bm.faces.new((v0, v1, v2, v3))
    for loop, uv in zip(face.loops, [(0.0, 0.0), (1.0, 0.0), (1.0, 1.0), (0.0, 1.0)]):
        loop[uv_layer].uv = uv
    create_obj_from_bm("TvArtScreen", bm, m_screen, col, smooth=False, custom_uv=True)
    if include_soundbar:
        sby = (center_y - 0.09) if soundbar_y is None else soundbar_y
        sbz = (base_z - tv_h * 0.5 - 0.10) if soundbar_z is None else soundbar_z
        add_bevel_box("Soundbar", (0.96, 0.078, 0.046), (0, sby, sbz), bevel=0.010, mat=m_metal, col=col)


def add_swivel_caster(prefix, cx, cy, m_metal, m_rubber, col):
    """写实 3D 万向静音刹车滑轮（Ø60mm 橡胶轮 + 金属轮叉 + 顶轴 + 轴心钉，轮底严格落于 z=0.000）"""
    # 橡胶滚轮（半径 0.030m，轴向沿 X，底部 z=0.000）
    add_cylinder(f"{prefix}_Wheel", 0.030, 0.030, 0.026, (cx, cy, 0.030), rot=(0, math.pi / 2.0, 0), segs=24, bevel=0.004, mat=m_rubber, col=col)
    # 金属中心轴套
    add_cylinder(f"{prefix}_Axle", 0.010, 0.010, 0.034, (cx, cy, 0.030), rot=(0, math.pi / 2.0, 0), segs=16, mat=m_metal, col=col)
    # U 型金属轮叉与转向顶轴
    add_bevel_box(f"{prefix}_ForkL", (0.006, 0.024, 0.038), (cx - 0.016, cy, 0.048), bevel=0.001, mat=m_metal, col=col)
    add_bevel_box(f"{prefix}_ForkR", (0.006, 0.024, 0.038), (cx + 0.016, cy, 0.048), bevel=0.001, mat=m_metal, col=col)
    add_cylinder(f"{prefix}_Stem", 0.014, 0.014, 0.026, (cx, cy, 0.068), segs=18, mat=m_metal, col=col)


def build_tv_stand_rolling(col, frame_rgba, shelf_rgba, accent_rgba, dark_mode=False):
    """高定极简双立柱滑轮可移动电视支架（96 × 52 × 165cm，4只3D万向静音轮 + 实木置物托盘 + 75寸可调尺寸画框电视）"""
    m_frame = make_mat("Body", frame_rgba, roughness=0.34, metallic=0.22 if not dark_mode else 0.42)
    m_wood = make_mat("Wood", shelf_rgba, roughness=0.46)
    m_metal = make_mat("Metal", accent_rgba, roughness=0.24, metallic=0.82)
    m_tv_bezel = make_mat("Metal_Frame", (0.14, 0.14, 0.15, 1.0), roughness=0.28, metallic=0.72)
    m_rubber = make_mat("Metal_CasterRubber", (0.12, 0.12, 0.13, 1.0), roughness=0.72, metallic=0.05)
    m_screen = make_mat("Metal_Screen", (0.95, 0.94, 0.91, 1.0), roughness=0.18, metallic=0.08)

    # 1. 4 只 3D 万向静音橡胶滑轮（轮底精准贴合 z=0）
    for idx, (wx, wy) in enumerate(((-0.42, -0.21), (0.42, -0.21), (-0.42, 0.21), (0.42, 0.21))):
        add_swivel_caster(f"Caster_{idx}", wx, wy, m_metal, m_rubber, col)

    # 2. 低重心钢制 H 型圆角滑轮底座（z=0.075..0.115m）
    add_bevel_box("BaseCross", (0.88, 0.11, 0.036), (0, 0.02, 0.095), bevel=0.010, segments=2, mat=m_frame, col=col)
    for sx in (-0.42, 0.42):
        add_bevel_box(f"BaseRail_{sx}", (0.072, 0.48, 0.036), (sx, 0.0, 0.095), bevel=0.010, segments=2, mat=m_frame, col=col)

    # 3. 双圆形静音立柱 + 后置理线槽与 VESA 挂架横梁
    for sx in (-0.23, 0.23):
        add_cylinder(f"Column_{sx}", 0.022, 0.022, 1.32, (sx, 0.035, 0.755), segs=28, bevel=0.004, mat=m_frame, col=col)
    # 顶部圆弧连接桥 + VESA 背部钢板挂架
    add_bevel_box("TopBridge", (0.50, 0.044, 0.036), (0, 0.035, 1.41), bevel=0.010, mat=m_frame, col=col)
    add_bevel_box("VesaBarTop", (0.76, 0.022, 0.048), (0, 0.010, 1.32), bevel=0.004, mat=m_tv_bezel, col=col)
    add_bevel_box("VesaBarBot", (0.76, 0.022, 0.048), (0, 0.010, 1.02), bevel=0.004, mat=m_tv_bezel, col=col)
    for vx in (-0.26, 0.26):
        add_bevel_box(f"VesaArm_{vx}", (0.034, 0.024, 0.44), (vx, 0.004, 1.17), bevel=0.003, mat=m_tv_bezel, col=col)

    # 4. 温润实木置物托盘（z=0.45m）+ 机顶盒与艺术画册
    add_bevel_box("MediaTray", (0.78, 0.28, 0.024), (0, -0.055, 0.45), bevel=0.008, segments=2, mat=m_wood, col=col)
    for sx in (-0.23, 0.23):
        add_bevel_box(f"TrayBracket_{sx}", (0.036, 0.20, 0.020), (sx, -0.035, 0.43), bevel=0.003, mat=m_frame, col=col)
    add_bevel_box("MediaBox", (0.16, 0.14, 0.028), (-0.24, -0.06, 0.476), bevel=0.004, mat=m_tv_bezel, col=col)
    add_bevel_box("TrayBook1", (0.24, 0.17, 0.020), (0.20, -0.06, 0.472), rot=(0, 0, -0.14), bevel=0.003, mat=m_frame, col=col)

    # 5. 75 寸极窄画框 OLED 艺术电视（基准中心 z=1.18m，无柜脚，声霸置于实木托盘前沿）
    add_tv_art_unit(col, -0.018, 1.18, m_tv_bezel, m_screen, include_stand=False, include_soundbar=False)


def build_tv_stand_rolling_cream(col):
    """奶油白钢制滑轮可移动电视架 + 原木托盘"""
    build_tv_stand_rolling(
        col,
        frame_rgba=(0.93, 0.90, 0.85, 1.0),
        shelf_rgba=(0.76, 0.61, 0.44, 1.0),
        accent_rgba=(0.78, 0.66, 0.42, 1.0),
        dark_mode=False,
    )


def build_tv_stand_rolling_black(col):
    """哑光曜石黑钢制滑轮可移动电视架 + 胡桃木托盘"""
    build_tv_stand_rolling(
        col,
        frame_rgba=(0.16, 0.16, 0.17, 1.0),
        shelf_rgba=(0.40, 0.27, 0.19, 1.0),
        accent_rgba=(0.72, 0.73, 0.75, 1.0),
        dark_mode=True,
    )


def build_tv_stand_easel_walnut(col):
    """意式胡桃木三脚画架可移动电视架（Studio Easel 雕塑风：46cm 紧凑进深绝不碰墙 + 拉丝黄铜平底脚垫严格贴地 + 75寸可调屏）"""
    m_wood = make_mat("Wood", (0.38, 0.25, 0.17, 1.0), roughness=0.42)
    m_brass = make_mat("Metal", (0.80, 0.66, 0.38, 1.0), roughness=0.22, metallic=0.88)
    m_dark = make_mat("Metal_Frame", (0.14, 0.14, 0.15, 1.0), roughness=0.28, metallic=0.72)
    m_screen = make_mat("Metal_Screen", (0.95, 0.94, 0.91, 1.0), roughness=0.18, metallic=0.08)

    hub = Vector((0.0, 0.015, 1.18))
    # 总进深严格控制在 46cm (-0.25..+0.21)，落位电视柜默认点位 bpX=0.27 时后脚距背景墙仍留 2cm 净距绝不穿墙！
    feet = [
        ("LegFL", Vector((-0.44, -0.24, 0.014))),
        ("LegFR", Vector((0.44, -0.24, 0.014))),
        ("LegBack", Vector((0.0, 0.20, 0.014))),
    ]
    for lname, foot in feet:
        vec = hub - foot
        length = vec.length
        mid = (foot + hub) * 0.5
        rot_e = Vector((0, 0, 1)).rotation_difference(vec.normalized()).to_euler()
        add_cylinder(lname, 0.015, 0.022, length, tuple(mid), rot=(rot_e.x, rot_e.y, rot_e.z), segs=24, mat=m_wood, col=col)
        # 底部黄铜保护脚套 + 严格平底贴地脚垫 (z=0.000..0.016)
        ferrule_mid = foot + vec.normalized() * 0.042
        add_cylinder(f"{lname}_BrassTip", 0.016, 0.017, 0.084, tuple(ferrule_mid), rot=(rot_e.x, rot_e.y, rot_e.z), segs=24, mat=m_brass, col=col)
        add_cylinder(f"{lname}_Pad", 0.019, 0.017, 0.016, (foot.x, foot.y, 0.008), segs=20, mat=m_brass, col=col)

    # 顶部拉丝黄铜汇聚轴座 + 背部 VESA 钢梁
    add_cylinder("EaselHub", 0.042, 0.038, 0.11, tuple(hub), segs=28, bevel=0.006, mat=m_brass, col=col)
    add_bevel_box("VesaCross", (0.80, 0.024, 0.052), (0, -0.025, 1.18), bevel=0.004, mat=m_dark, col=col)
    # 中段胡桃木三角稳固拉杆（z=0.44m）
    add_cylinder("BraceFront", 0.011, 0.011, 0.56, (0, -0.145, 0.44), rot=(0, math.pi / 2.0, 0), segs=18, mat=m_wood, col=col)
    add_tv_art_unit(col, -0.055, 1.18, m_dark, m_screen, include_stand=False, include_soundbar=False)


def build_tv_wall_mount_only(col):
    """极简去电视柜化纯壁挂悬浮电视（背板严丝紧贴西墙背景板 x=0.04，配悬浮回音壁，零落地占地）"""
    m_dark = make_mat("Metal", (0.14, 0.14, 0.15, 1.0), roughness=0.28, metallic=0.72)
    m_screen = make_mat("Metal_Screen", (0.95, 0.94, 0.91, 1.0), roughness=0.18, metallic=0.08)
    # 隐形超薄壁挂背板：在默认点位 bpX=0.27、rotY=+90° 下，+Y=0.22 精准贴合 x=0.05 电视背景岩板，零悬空缝隙！
    add_bevel_box("WallBracket", (0.68, 0.024, 0.34), (0, 0.212, 1.16), bevel=0.003, mat=m_dark, col=col)
    add_tv_art_unit(col, 0.184, 1.16, m_dark, m_screen, include_stand=False, include_soundbar=True, soundbar_y=0.182, soundbar_z=0.56)


# ================== 18 件实拍高模 + 真实物理布料家具（严格 1:1 真实家装尺度） ==================

def build_sofa_nordic_linen(col):
    """直排北欧羽绒棉麻标准三人沙发：2.46 × 0.90 × 0.79m（物理充气抱枕 + 滚边坐垫 + 贴合搭毯）"""
    m_wood = make_mat("Wood", (0.68, 0.51, 0.34, 1.0), roughness=0.52)
    m_fab = make_mat("Fabric", (0.88, 0.84, 0.78, 1.0), roughness=0.94)
    m_piping = make_mat("Fabric_Piping", (0.80, 0.75, 0.68, 1.0), roughness=0.92)
    m_fab_p1 = make_mat("Fabric_Pillow", (0.68, 0.40, 0.27, 1.0), roughness=0.92)
    m_fab_p2 = make_mat("Fabric_Pillow2", (0.44, 0.52, 0.46, 1.0), roughness=0.92)
    m_throw = make_mat("Fabric_Throw", (0.76, 0.69, 0.60, 1.0), roughness=0.95)

    add_bevel_box("BaseRail", (2.40, 0.84, 0.072), (0, 0, 0.175), bevel=0.014, mat=m_wood, col=col)
    for lx in (-1.06, -0.36, 0.36, 1.06):
        for ly in (-0.32, 0.32):
            rx = -0.07 if ly < 0 else 0.07
            ry = -0.06 if lx < 0 else 0.06
            add_cylinder("Leg", 0.014, 0.022, 0.165, (lx, ly, 0.080), rot=(rx, ry, 0), mat=m_wood, col=col)

    for idx, x in enumerate((-0.72, 0.0, 0.72)):
        add_plush_cushion(
            f"SeatCushion_{idx}", (0.71, 0.80, 0.185), (x, -0.04, 0.305),
            mat=m_fab, col=col, puff=0.030, dimple=0.012, wrinkle=0.006, subsurf=1, seed=idx + 1.2, piping_mat=m_piping,
        )
        add_plush_cushion(
            f"BackCushion_{idx}", (0.70, 0.19, 0.41), (x, 0.23, 0.57), rot=(0.17, 0, 0),
            mat=m_fab, col=col, puff=0.030, dimple=0.008, wrinkle=0.007, subsurf=1, seed=idx + 4.5,
        )

    add_bevel_box("BackShell", (2.44, 0.135, 0.45), (0, 0.37, 0.47), bevel=0.036, mat=m_fab, col=col, subsurf=1)
    for x in (-1.14, 1.14):
        add_plush_cushion(f"Armrest_{x}", (0.155, 0.86, 0.41), (x, 0, 0.41), mat=m_fab, col=col, puff=0.010, dimple=0.0, wrinkle=0.003, subsurf=1)

    add_cloth_inflated_pillow("Pillow1", 0.41, 0.15, 0.41, (-0.88, 0.05, 0.54), rot=(0.24, 0.08, -0.44), mat=m_fab_p1, col=col, pressure=3.4)
    add_cloth_inflated_pillow("Pillow2", 0.39, 0.14, 0.39, (0.88, 0.05, 0.53), rot=(0.20, -0.06, 0.38), mat=m_fab_p2, col=col, pressure=3.3)
    add_cloth_inflated_pillow("Pillow3", 0.43, 0.13, 0.27, (-0.58, 0.03, 0.48), rot=(0.28, -0.04, -0.15), mat=m_throw, col=col, pressure=2.9)
    # 沿扶手内外自然垂挂，绝不横向探出增大沙发宽度
    add_draped_throw_blanket("ArmThrow", (1.13, -0.08, 0.625), rot=(0, 0, math.pi * 0.5 + 0.04), width=0.42, span_y=0.22, drop=0.33, mat=m_throw, col=col)


def build_sofa_modular_boucle(col):
    """意式云朵带贵妃榻 L 型模块沙发：2.76 × 1.52 × 0.76m"""
    m_body = make_mat("Body", (0.24, 0.22, 0.20, 1.0), roughness=0.78)
    m_fab = make_mat("Fabric", (0.93, 0.91, 0.87, 1.0), roughness=0.95)
    m_fab2 = make_mat("Fabric_Bolster", (0.76, 0.68, 0.58, 1.0), roughness=0.92)
    m_fab3 = make_mat("Fabric_Accent", (0.64, 0.40, 0.29, 1.0), roughness=0.88)

    add_bevel_box("PlinthMain", (2.64, 0.88, 0.06), (0, 0, 0.03), bevel=0.012, mat=m_body, col=col)
    add_bevel_box("ChaisePlinth", (0.92, 1.44, 0.06), (-0.86, -0.28, 0.03), bevel=0.012, mat=m_body, col=col)

    for idx, x in enumerate((0.0, 0.86)):
        add_plush_cushion(f"CloudSeat_{idx}", (0.86, 0.92, 0.29), (x, -0.02, 0.21), mat=m_fab, col=col, puff=0.040, dimple=0.014, wrinkle=0.007, subsurf=1, seed=idx + 2.0)
        add_plush_cushion(f"CloudBack_{idx}", (0.85, 0.27, 0.40), (x, 0.32, 0.51), rot=(0.12, 0, 0), mat=m_fab, col=col, puff=0.036, dimple=0.008, wrinkle=0.006, subsurf=1, seed=idx + 5.0)

    add_plush_cushion("ChaiseSeat", (0.95, 1.50, 0.29), (-0.86, -0.31, 0.21), mat=m_fab, col=col, puff=0.044, dimple=0.015, wrinkle=0.008, subsurf=1, seed=7.1)
    add_plush_cushion("ChaiseBack", (0.94, 0.27, 0.40), (-0.86, 0.32, 0.51), rot=(0.12, 0, 0), mat=m_fab, col=col, puff=0.036, dimple=0.008, wrinkle=0.006, subsurf=1, seed=8.3)
    for x in (-1.30, 1.30):
        add_plush_cushion(f"CloudArm_{x}", (0.24, 0.90, 0.44), (x, 0.0, 0.30), mat=m_fab, col=col, puff=0.026, dimple=0.0, wrinkle=0.004, subsurf=1, seed=9.0)

    add_cloth_inflated_pillow("CloudPillow1", 0.46, 0.14, 0.30, (-0.82, 0.06, 0.49), rot=(0.24, 0, -0.14), mat=m_fab2, col=col, pressure=3.1)
    add_cloth_inflated_pillow("CloudPillow2", 0.42, 0.15, 0.42, (0.94, 0.06, 0.52), rot=(0.22, 0, 0.34), mat=m_fab3, col=col, pressure=3.4)


def build_sofa_midcentury_leather(col):
    """中古焦糖头层真皮三人沙发：2.46 × 0.90 × 0.80m"""
    m_wood = make_mat("Wood_Walnut", (0.34, 0.22, 0.15, 1.0), roughness=0.38)
    m_fab = make_mat("Fabric_Leather", (0.58, 0.31, 0.19, 1.0), roughness=0.40, metallic=0.04)
    m_metal = make_mat("Metal", (0.80, 0.66, 0.36, 1.0), roughness=0.22, metallic=0.90)
    m_throw = make_mat("Fabric_Throw", (0.86, 0.82, 0.75, 1.0), roughness=0.92)

    add_bevel_box("WalnutDeck", (2.42, 0.86, 0.075), (0, 0, 0.21), bevel=0.014, mat=m_wood, col=col)
    for x in (-1.20, 1.20):
        add_bevel_box("SidePanel", (0.058, 0.86, 0.42), (x, 0, 0.42), bevel=0.012, mat=m_wood, col=col)
        add_cylinder("LegF", 0.015, 0.022, 0.21, (x, -0.34, 0.105), rot=(-0.08, 0, 0), mat=m_wood, col=col)
        add_cylinder("LegB", 0.015, 0.022, 0.21, (x, 0.34, 0.105), rot=(0.08, 0, 0), mat=m_wood, col=col)
        add_cylinder("CapF", 0.015, 0.018, 0.045, (x, -0.35, 0.022), mat=m_metal, col=col)
        add_cylinder("CapB", 0.015, 0.018, 0.045, (x, 0.35, 0.022), mat=m_metal, col=col)

    for idx, x in enumerate((-0.75, 0.0, 0.75)):
        add_plush_cushion(f"LeatherSeat_{idx}", (0.74, 0.82, 0.19), (x, -0.03, 0.34), mat=m_fab, col=col, puff=0.026, dimple=0.012, wrinkle=0.005, subsurf=1, seed=idx + 1.5)
        add_plush_cushion(f"LeatherBack_{idx}", (0.73, 0.18, 0.41), (x, 0.27, 0.60), rot=(0.16, 0, 0), mat=m_fab, col=col, puff=0.028, dimple=0.009, wrinkle=0.005, subsurf=1, seed=idx + 6.1)
    for x in (-1.10, 1.10):
        add_cylinder("Bolster", 0.08, 0.08, 0.70, (x, -0.02, 0.50), rot=(math.pi / 2.0, 0, 0), bevel=0.020, mat=m_fab, col=col)
    add_cloth_inflated_pillow("LeatherThrowPillow", 0.40, 0.14, 0.40, (0.86, 0.04, 0.56), rot=(0.22, -0.06, 0.34), mat=m_throw, col=col, pressure=3.2)


def build_table_oak_oval(col):
    """Poly Haven 实拍圆弧爵士白大理石雕塑茶几（真实标准 88cm Ø × 38cm 高）+ 实拍陶瓷花瓶与多肉盆栽"""
    import_polyhaven_asset(
        "coffee_table_round_01",
        col,
        target_size=(0.88, 0.88, 0.38),
        loc=(0.0, 0.0, 0.0),
        mat_rename={"*": "Body_MarbleCoffeeTable"},
    )
    import_polyhaven_asset("ceramic_vase_01", col, uniform_scale=0.62, loc=(0.16, 0.08, 0.38))
    import_polyhaven_asset("potted_plant_04", col, uniform_scale=0.68, loc=(-0.15, -0.10, 0.38))
    m_book = make_mat("Metal_Book", (0.90, 0.87, 0.81, 1.0), roughness=0.74)
    m_book2 = make_mat("Metal_Book2", (0.28, 0.33, 0.31, 1.0), roughness=0.70)
    add_bevel_box("ArtBook1", (0.26, 0.19, 0.022), (-0.13, 0.12, 0.391), rot=(0, 0, 0.22), bevel=0.003, mat=m_book2, col=col)
    add_bevel_box("ArtBook2", (0.22, 0.16, 0.016), (-0.12, 0.13, 0.410), rot=(0, 0, -0.06), bevel=0.003, mat=m_book, col=col)


def build_table_walnut_slab(col):
    """Poly Haven 实拍现代橡木人字嵌石茶几（真实标准 118 × 62 × 38cm）+ 实拍瓷瓶与多肉"""
    import_polyhaven_asset(
        "modern_coffee_table_01",
        col,
        target_size=(0.62, 1.18, 0.38),
        rot_z=math.pi / 2.0,
        loc=(0.0, 0.0, 0.0),
        mat_rename={"*": "Wood_ModernCoffeeTable"},
    )
    import_polyhaven_asset("ceramic_vase_01", col, uniform_scale=0.62, loc=(0.24, 0.05, 0.38))
    import_polyhaven_asset("potted_plant_04", col, uniform_scale=0.68, loc=(-0.24, -0.04, 0.38))


def build_table_glass_chrome(col):
    """包豪斯玻璃镀铬雕塑茶几：116 × 64 × 36cm（严格仅含 Glass & Chrome）"""
    m_glass = make_mat("Glass", (0.85, 0.90, 0.91, 1.0), roughness=0.06, metallic=0.10, alpha=0.40)
    m_chrome = make_mat("Chrome", (0.88, 0.90, 0.92, 1.0), roughness=0.10, metallic=0.95)

    add_bevel_box("GlassTop", (1.16, 0.64, 0.020), (0, 0, 0.36), bevel=0.005, segments=2, mat=m_glass, col=col)
    add_bevel_box("GlassShelf", (0.94, 0.48, 0.015), (0, 0, 0.13), bevel=0.004, segments=2, mat=m_glass, col=col)
    for x in (-0.49, 0.49):
        add_cylinder(f"ChromeBarBot_{x}", 0.014, 0.014, 0.58, (x, 0.0, 0.014), rot=(math.pi / 2.0, 0, 0), segs=20, mat=m_chrome, col=col)
        add_cylinder(f"ChromeBarTop_{x}", 0.014, 0.014, 0.58, (x, 0.0, 0.346), rot=(math.pi / 2.0, 0, 0), segs=20, mat=m_chrome, col=col)
        for y in (-0.29, 0.29):
            add_cylinder(f"ChromePost_{x}_{y}", 0.014, 0.014, 0.34, (x, y, 0.18), segs=20, mat=m_chrome, col=col)
    for y in (-0.22, 0.22):
        add_cylinder("TieBar", 0.010, 0.010, 0.98, (0, y, 0.125), rot=(0, math.pi / 2.0, 0), mat=m_chrome, col=col)


def build_table_dining_oak(col):
    """标准实木四人餐桌（150 × 82 × 75cm）+ 4 把自然半推进式拉扣真皮餐椅（整体占地仅 150 × 126cm，沙发后与边柜动线宽裕）"""
    m_wood = make_mat("Wood", (0.74, 0.58, 0.41, 1.0), roughness=0.50)
    m_runner = make_mat("Fabric_Runner", (0.85, 0.82, 0.76, 1.0), roughness=0.94)

    add_bevel_box("DiningTop", (1.50, 0.82, 0.038), (0, 0, 0.732), bevel=0.015, segments=3, mat=m_wood, col=col)
    add_bevel_box("DiningApron", (1.30, 0.64, 0.040), (0, 0, 0.692), bevel=0.008, mat=m_wood, col=col)
    for lx, ly in ((-0.63, -0.31), (0.63, -0.31), (-0.63, 0.31), (0.63, 0.31)):
        add_cylinder("TableLeg", 0.016, 0.024, 0.71, (lx, ly, 0.355), mat=m_wood, col=col)

    add_bevel_box("TableRunner", (1.48, 0.28, 0.005), (0, 0, 0.753), bevel=0.002, mat=m_runner, col=col)
    import_polyhaven_asset("ceramic_vase_01", col, uniform_scale=0.64, loc=(-0.08, 0.02, 0.755))
    import_polyhaven_asset("potted_plant_04", col, uniform_scale=0.64, loc=(0.20, -0.03, 0.755))

    chair_specs = [
        (-0.36, 0.39, 0.04),
        (0.36, 0.38, -0.03),
        (-0.35, -0.39, math.pi - 0.04),
        (0.37, -0.38, math.pi + 0.05),
    ]
    for cx, cy, rz in chair_specs:
        import_polyhaven_asset(
            "dining_chair_02",
            col,
            target_size=(0.46, 0.48, 0.80),
            loc=(cx, cy, 0.0),
            rot_z=rz,
            mat_rename={"*": "Fabric_DiningChair"},
        )


def build_chair_lounge_cognac(col):
    """Poly Haven 实拍中古曲木真皮旋转休闲椅（精确标准尺度 76 × 80 × 86cm）"""
    import_polyhaven_asset(
        "mid_century_lounge_chair",
        col,
        target_size=(0.76, 0.80, 0.86),
        loc=(0.0, 0.0, 0.0),
        mat_rename={"*": "Fabric_MidCenturyLeather"},
    )


def build_chair_sculpted_barrel(col):
    """Poly Haven 实拍实木框架真皮扶手椅（精确标准尺度 70 × 78 × 82cm）"""
    import_polyhaven_asset(
        "modern_arm_chair_01",
        col,
        target_size=(0.70, 0.78, 0.82),
        loc=(0.0, 0.0, 0.0),
        mat_rename={"legs": "Wood_ArmchairFrame", "pillow": "Fabric_ArmchairLeather"},
    )


def build_lamp_arch_brass(col):
    """现代极简钓鱼拱形黄铜落地灯：标准高 186cm，纤细 34cm 百褶灯罩 + 洞石底座"""
    m_body = make_mat("Body", (0.85, 0.82, 0.76, 1.0), roughness=0.66)
    m_metal = make_mat("Metal", (0.80, 0.66, 0.36, 1.0), roughness=0.22, metallic=0.88)
    m_fab = make_mat("Fabric", (0.97, 0.94, 0.88, 1.0), roughness=0.84, emission=(1.0, 0.88, 0.66, 1.0), emission_strength=0.45)
    m_bulb = make_mat("Metal_Bulb", (1.0, 0.95, 0.84, 1.0), roughness=0.2, emission=(1.0, 0.92, 0.74, 1.0), emission_strength=2.8)

    add_cylinder("StoneBase", 0.17, 0.16, 0.11, (0, 0, 0.055), segs=44, bevel=0.012, mat=m_body, col=col)
    add_tube_curve(
        "BrassArc",
        [(0, 0.0, 0.10), (0, 0.02, 1.18), (0, -0.12, 1.84), (0, -0.46, 1.87), (0, -0.66, 1.62)],
        radius=0.011,
        mat=m_metal,
        col=col,
    )
    bm = bmesh.new()
    segs = 64
    r_top, r_bot, h_top, h_bot, t = 0.125, 0.172, 1.62, 1.40, 0.006
    cy = -0.66
    t_out, b_out, t_in, b_in = [], [], [], []
    for i in range(segs):
        a = (i / segs) * math.pi * 2.0
        pleat = 1.0 + 0.026 * math.sin(a * 32.0)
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
    bmesh.ops.create_icosphere(bm_b, subdivisions=2, radius=0.040, matrix=Matrix.Translation((0, cy, 1.52)))
    create_obj_from_bm("Bulb", bm_b, m_bulb, col, smooth=True)


def build_lamp_cylinder_paper(col):
    """日式雕塑和纸木框落地灯：高 158cm"""
    m_wood = make_mat("Wood", (0.40, 0.27, 0.19, 1.0), roughness=0.46)
    m_fab = make_mat("Fabric", (0.96, 0.93, 0.87, 1.0), roughness=0.92, emission=(1.0, 0.89, 0.70, 1.0), emission_strength=0.48)

    add_bevel_box("Base", (0.32, 0.32, 0.045), (0, 0, 0.022), bevel=0.008, mat=m_wood, col=col)
    add_bevel_box("Cap", (0.29, 0.29, 0.028), (0, 0, 1.56), bevel=0.006, mat=m_wood, col=col)
    for lx, ly in ((-0.13, -0.13), (0.13, -0.13), (-0.13, 0.13), (0.13, 0.13)):
        add_cylinder("Dowel", 0.010, 0.010, 1.54, (lx, ly, 0.79), mat=m_wood, col=col)
    add_cylinder("PaperTube", 0.125, 0.125, 1.48, (0, 0, 0.79), segs=40, bevel=0.012, mat=m_fab, col=col)


def build_cabinet_oak_media(col):
    """Poly Haven 实拍弧形竖格栅实木电视柜（真实 220 × 42 × 44cm）+ 75 寸画框艺术电视 + 实拍瓷瓶"""
    m_metal = make_mat("Metal", (0.14, 0.14, 0.15, 1.0), roughness=0.28, metallic=0.72)
    m_screen = make_mat("Metal_Screen", (0.95, 0.94, 0.91, 1.0), roughness=0.18, metallic=0.08)

    import_polyhaven_asset(
        "modern_wooden_cabinet",
        col,
        target_size=(2.20, 0.42, 0.44),
        loc=(0.0, 0.0, 0.0),
        mat_rename={"*": "Wood_TambourCabinet"},
    )
    add_tv_art_unit(col, 0.05, 1.12, m_metal, m_screen)
    import_polyhaven_asset("ceramic_vase_01", col, uniform_scale=0.68, loc=(-0.92, -0.02, 0.44))
    import_polyhaven_asset("potted_plant_04", col, uniform_scale=0.68, loc=(0.90, -0.03, 0.44))


def build_cabinet_walnut_credenza(col):
    """胡桃木中古长电视柜（224 × 42 × 44cm）+ 75 寸画框艺术电视 + 实拍瓷瓶"""
    m_wood = make_mat("Wood_Walnut", (0.39, 0.26, 0.18, 1.0), roughness=0.40)
    m_body = make_mat("Body", (0.32, 0.21, 0.14, 1.0), roughness=0.46)
    m_brass = make_mat("Metal", (0.79, 0.65, 0.36, 1.0), roughness=0.22, metallic=0.88)
    m_metal_dark = make_mat("Metal_Frame", (0.14, 0.14, 0.15, 1.0), roughness=0.28, metallic=0.72)
    m_screen = make_mat("Metal_Screen", (0.95, 0.94, 0.91, 1.0), roughness=0.18, metallic=0.08)

    add_bevel_box("WalnutBody", (2.24, 0.42, 0.32), (0, 0, 0.28), bevel=0.014, mat=m_wood, col=col)
    for x in (-0.80, -0.27, 0.27, 0.80):
        add_bevel_box("Door", (0.50, 0.020, 0.25), (x, -0.212, 0.28), bevel=0.005, mat=m_body, col=col)
        add_cylinder("Pull", 0.007, 0.007, 0.12, (x, -0.228, 0.32), rot=(0, math.pi / 2.0, 0), mat=m_brass, col=col)
    for lx in (-0.98, -0.32, 0.32, 0.98):
        for ly in (-0.15, 0.15):
            add_cylinder("Leg", 0.012, 0.018, 0.14, (lx, ly, 0.07), mat=m_wood, col=col)
    add_tv_art_unit(col, 0.05, 1.12, m_metal_dark, m_screen)
    import_polyhaven_asset("ceramic_vase_01", col, uniform_scale=0.66, loc=(-0.92, -0.02, 0.44))


def add_bedside_nightstands(col, bed_w, bed_l, m_wood, m_lamp_shade, m_brass, m_accent):
    for side in (-1, 1):
        nx = side * (bed_w / 2.0 + 0.24)
        ny = bed_l / 2.0 - 0.22
        add_bevel_box("Nightstand", (0.40, 0.36, 0.42), (nx, ny, 0.27), bevel=0.012, mat=m_wood, col=col)
        add_bevel_box("NSDrawer", (0.35, 0.016, 0.16), (nx, ny - 0.182, 0.34), bevel=0.004, mat=m_wood, col=col)
        add_cylinder("NSPull", 0.006, 0.006, 0.09, (nx, ny - 0.196, 0.35), rot=(0, math.pi / 2.0, 0), mat=m_brass, col=col)
        for lx in (-0.14, 0.14):
            for ly in (-0.12, 0.12):
                add_cylinder("NSLeg", 0.011, 0.014, 0.08, (nx + lx, ny + ly, 0.04), mat=m_wood, col=col)
        add_lathe_vessel(
            "NSLampBase",
            [(0.052, 0.0), (0.046, 0.03), (0.018, 0.11), (0.015, 0.20)],
            (nx, ny + 0.02, 0.48), segs=24, mat=m_brass, col=col,
        )
        add_cylinder("LampShade", 0.11, 0.082, 0.165, (nx, ny + 0.02, 0.705), segs=32, bevel=0.007, mat=m_lamp_shade, col=col)
        if side < 0:
            add_bevel_box("BedsideBook", (0.17, 0.12, 0.022), (nx + 0.02, ny - 0.08, 0.491), rot=(0, 0, 0.22), bevel=0.003, mat=m_accent, col=col)


def build_bed_nordic_oak(col):
    """主卧标准 1.8m 实木软包大床（利落齐边床架 186 × 202cm，配双 40cm 床头柜总宽 270cm，留足 75cm 衣柜通道）"""
    w, l = 1.86, 2.02
    m_wood = make_mat("Wood", (0.70, 0.54, 0.37, 1.0), roughness=0.46)
    m_fab_sheet = make_mat("Fabric", (0.96, 0.94, 0.90, 1.0), roughness=0.90)
    m_fab_duvet = make_mat("Fabric_Duvet", (0.86, 0.82, 0.75, 1.0), roughness=0.90)
    m_fab_head = make_mat("Fabric_Head", (0.85, 0.81, 0.75, 1.0), roughness=0.88)
    m_runner = make_mat("Fabric_Runner", (0.66, 0.44, 0.33, 1.0), roughness=0.92)
    m_brass = make_mat("Metal", (0.80, 0.66, 0.36, 1.0), roughness=0.22, metallic=0.88)
    m_shade = make_mat("Metal_Shade", (0.98, 0.94, 0.86, 1.0), roughness=0.82, emission=(1.0, 0.86, 0.62, 1.0), emission_strength=1.35)

    add_bevel_box("BedFrame", (w, l, 0.20), (0, 0, 0.24), bevel=0.022, mat=m_wood, col=col)
    for lx, ly in ((-w / 2 + 0.09, -l / 2 + 0.09), (w / 2 - 0.09, -l / 2 + 0.09), (-w / 2 + 0.09, l / 2 - 0.09), (w / 2 - 0.09, l / 2 - 0.09)):
        add_cylinder("Leg", 0.019, 0.028, 0.16, (lx, ly, 0.08), mat=m_wood, col=col)
    add_bevel_box("HeadboardWood", (w + 0.08, 0.075, 0.90), (0, l / 2 - 0.04, 0.70), bevel=0.016, mat=m_wood, col=col)
    for sx in (-w * 0.23, w * 0.23):
        add_plush_cushion(f"HeadPad_{sx}", (w * 0.44, 0.13, 0.56), (sx, l / 2 - 0.12, 0.77), rot=(0.06, 0, 0), mat=m_fab_head, col=col, puff=0.028, dimple=0.008, wrinkle=0.006, subsurf=1, seed=sx + 2.0)

    add_bevel_box("Mattress", (w - 0.08, l - 0.14, 0.23), (0, -0.02, 0.44), bevel=0.055, mat=m_fab_sheet, col=col, subsurf=1)
    add_rumpled_duvet("HotelDuvet", w - 0.02, l * 0.66, 0.585, m_fab_duvet, col, fold_mat=m_fab_sheet)
    add_draped_bed_runner("BedRunner", w - 0.02, 0.44, 0.588, -l * 0.29, m_runner, col)

    # 五重真实物理布料模拟充气酒店羽绒枕
    for idx, px in enumerate((-w * 0.23, w * 0.23)):
        add_cloth_inflated_pillow(f"EuroSham_{idx}", 0.60, 0.19, 0.52, (px, l / 2 - 0.29, 0.78), rot=(0.24, 0, 0), mat=m_fab_duvet, col=col, pressure=3.4)
        add_cloth_inflated_pillow(f"SleepPillow_{idx}", 0.64, 0.19, 0.41, (px, l / 2 - 0.48, 0.71), rot=(0.55, 0, 0.04 * (1 if idx else -1)), mat=m_fab_sheet, col=col, pressure=3.3)
    add_cloth_inflated_pillow("AccentLumbar", 0.54, 0.14, 0.25, (0.0, l / 2 - 0.61, 0.67), rot=(0.40, 0, 0), mat=m_runner, col=col, pressure=2.8)

    add_bedside_nightstands(col, w, l, m_wood, m_shade, m_brass, m_runner)


def build_bed_cloud_fabric(col):
    """奶油全软包悬浮大床（利落 1.8m 床架 186 × 202cm，配双 40cm 床头柜总宽 270cm）"""
    w, l = 1.86, 2.02
    m_body = make_mat("Body", (0.28, 0.26, 0.24, 1.0), roughness=0.78)
    m_fab = make_mat("Fabric", (0.92, 0.89, 0.85, 1.0), roughness=0.92)
    m_fab_blue = make_mat("Fabric_Duvet", (0.48, 0.56, 0.60, 1.0), roughness=0.90)
    m_fab_sheet = make_mat("Fabric_Sheet", (0.96, 0.94, 0.91, 1.0), roughness=0.90)
    m_brass = make_mat("Metal", (0.80, 0.66, 0.36, 1.0), roughness=0.22, metallic=0.88)
    m_shade = make_mat("Metal_Shade", (0.98, 0.94, 0.86, 1.0), roughness=0.82, emission=(1.0, 0.86, 0.62, 1.0), emission_strength=1.35)

    add_bevel_box("FloatBase", (w - 0.28, l - 0.28, 0.12), (0, 0, 0.06), bevel=0.015, mat=m_body, col=col)
    add_bevel_box("UpholsteredFrame", (w, l, 0.27), (0, 0, 0.255), bevel=0.08, segments=4, mat=m_fab, col=col, subsurf=1)
    for idx, px in enumerate((-w * 0.24, w * 0.24)):
        add_plush_cushion(f"CloudHeadboard_{idx}", (w * 0.48, 0.21, 0.80), (px, l / 2 - 0.09, 0.69), mat=m_fab, col=col, puff=0.034, dimple=0.008, wrinkle=0.006, subsurf=1, seed=idx + 2.5)
    add_bevel_box("Mattress", (w - 0.12, l - 0.24, 0.22), (0, -0.06, 0.46), bevel=0.055, mat=m_fab_sheet, col=col, subsurf=1)
    add_rumpled_duvet("CloudDuvet", w - 0.06, l * 0.64, 0.595, m_fab_blue, col, fold_mat=m_fab_sheet)

    for idx, px in enumerate((-w * 0.22, w * 0.22)):
        add_cloth_inflated_pillow(f"CloudEuro_{idx}", 0.58, 0.18, 0.48, (px, l / 2 - 0.30, 0.78), rot=(0.24, 0, 0), mat=m_fab_blue, col=col, pressure=3.3)
        add_cloth_inflated_pillow(f"CloudSleep_{idx}", 0.62, 0.18, 0.39, (px, l / 2 - 0.48, 0.71), rot=(0.55, 0, 0), mat=m_fab_sheet, col=col, pressure=3.2)

    add_bedside_nightstands(col, w, l, m_fab, m_shade, m_brass, m_fab_blue)


def build_bed_guest_150(col):
    """次卧标准 1.5m 现代原木软包床（精准外径 156 × 198 × 100cm，零穿墙完美适配 8.3~8.6㎡ 次卧）"""
    w, l = 1.56, 1.98
    m_wood = make_mat("Wood", (0.72, 0.57, 0.41, 1.0), roughness=0.52)
    m_fab_sheet = make_mat("Fabric", (0.95, 0.93, 0.89, 1.0), roughness=0.94)
    m_fab_duvet = make_mat("Fabric_Duvet", (0.79, 0.82, 0.78, 1.0), roughness=0.94)
    m_fab_head = make_mat("Fabric_Head", (0.87, 0.84, 0.78, 1.0), roughness=0.94)
    m_accent = make_mat("Fabric_Accent", (0.66, 0.50, 0.39, 1.0), roughness=0.94)

    add_bevel_box("BedFrame", (w, l, 0.19), (0, 0, 0.235), bevel=0.020, mat=m_wood, col=col)
    for lx, ly in ((-w / 2 + 0.08, -l / 2 + 0.08), (w / 2 - 0.08, -l / 2 + 0.08), (-w / 2 + 0.08, l / 2 - 0.08), (w / 2 - 0.08, l / 2 - 0.08)):
        add_cylinder("Leg", 0.017, 0.025, 0.15, (lx, ly, 0.075), mat=m_wood, col=col)
    add_bevel_box("HeadboardWood", (w + 0.02, 0.065, 0.86), (0, l / 2 - 0.035, 0.64), bevel=0.015, mat=m_wood, col=col)
    for sx in (-w * 0.23, w * 0.23):
        add_plush_cushion(
            f"HeadPad_{sx}", (w * 0.44, 0.11, 0.50), (sx, l / 2 - 0.10, 0.72),
            rot=(0.06, 0, 0), mat=m_fab_head, col=col, puff=0.024, dimple=0.006, wrinkle=0.005, subsurf=1, seed=sx + 1.5,
        )

    add_bevel_box("Mattress", (w - 0.07, l - 0.12, 0.21), (0, -0.02, 0.42), bevel=0.050, mat=m_fab_sheet, col=col, subsurf=1)
    add_rumpled_duvet("GuestDuvet", w - 0.04, l * 0.65, 0.555, m_fab_duvet, col, fold_mat=m_fab_sheet)
    add_draped_bed_runner("BedRunner", w - 0.04, 0.38, 0.558, -l * 0.28, m_accent, col)

    for idx, px in enumerate((-w * 0.22, w * 0.22)):
        add_cloth_inflated_pillow(f"GuestSham_{idx}", 0.52, 0.17, 0.44, (px, l / 2 - 0.26, 0.73), rot=(0.24, 0, 0), mat=m_fab_duvet, col=col, pressure=3.2)
        add_cloth_inflated_pillow(f"GuestPillow_{idx}", 0.54, 0.16, 0.36, (px, l / 2 - 0.44, 0.67), rot=(0.54, 0, 0.04 * (1 if idx else -1)), mat=m_fab_sheet, col=col, pressure=3.1)
    add_cloth_inflated_pillow("GuestLumbar", 0.44, 0.12, 0.22, (0.0, l / 2 - 0.55, 0.64), rot=(0.40, 0, 0), mat=m_accent, col=col, pressure=2.7)


def build_bed_guest_135(col):
    """次卧2标准 1.35m 现代原木布艺床（精准外径 138 × 198 × 98cm，适配 8.3㎡ 次卧，留足 78cm 衣柜走道与 1.3m 入口空间）"""
    w, l = 1.38, 1.98
    m_wood = make_mat("Wood", (0.72, 0.57, 0.41, 1.0), roughness=0.52)
    m_fab_sheet = make_mat("Fabric", (0.95, 0.93, 0.89, 1.0), roughness=0.94)
    m_fab_duvet = make_mat("Fabric_Duvet", (0.83, 0.79, 0.73, 1.0), roughness=0.94)
    m_fab_head = make_mat("Fabric_Head", (0.88, 0.85, 0.79, 1.0), roughness=0.94)
    m_accent = make_mat("Fabric_Accent", (0.50, 0.57, 0.61, 1.0), roughness=0.94)

    add_bevel_box("BedFrame", (w, l, 0.19), (0, 0, 0.235), bevel=0.020, mat=m_wood, col=col)
    for lx, ly in ((-w / 2 + 0.07, -l / 2 + 0.08), (w / 2 - 0.07, -l / 2 + 0.08), (-w / 2 + 0.07, l / 2 - 0.08), (w / 2 - 0.07, l / 2 - 0.08)):
        add_cylinder("Leg", 0.016, 0.024, 0.15, (lx, ly, 0.075), mat=m_wood, col=col)
    add_bevel_box("HeadboardWood", (w + 0.02, 0.062, 0.84), (0, l / 2 - 0.032, 0.63), bevel=0.015, mat=m_wood, col=col)
    add_plush_cushion(
        "HeadPad_Center", (w - 0.10, 0.105, 0.48), (0.0, l / 2 - 0.095, 0.71),
        rot=(0.06, 0, 0), mat=m_fab_head, col=col, puff=0.022, dimple=0.006, wrinkle=0.005, subsurf=1, seed=2.2,
    )

    add_bevel_box("Mattress", (w - 0.06, l - 0.12, 0.21), (0, -0.02, 0.42), bevel=0.048, mat=m_fab_sheet, col=col, subsurf=1)
    add_rumpled_duvet("Guest135Duvet", w - 0.06, l * 0.65, 0.555, m_fab_duvet, col, fold_mat=m_fab_sheet)
    add_draped_bed_runner("BedRunner", w - 0.06, 0.36, 0.558, -l * 0.28, m_accent, col)

    for idx, px in enumerate((-w * 0.22, w * 0.22)):
        add_cloth_inflated_pillow(f"G135Sham_{idx}", 0.46, 0.16, 0.42, (px, l / 2 - 0.25, 0.72), rot=(0.24, 0, 0), mat=m_fab_duvet, col=col, pressure=3.1)
        add_cloth_inflated_pillow(f"G135Pillow_{idx}", 0.48, 0.15, 0.34, (px, l / 2 - 0.43, 0.66), rot=(0.54, 0, 0.04 * (1 if idx else -1)), mat=m_fab_sheet, col=col, pressure=3.0)
    add_cloth_inflated_pillow("G135Lumbar", 0.40, 0.12, 0.21, (0.0, l / 2 - 0.54, 0.63), rot=(0.40, 0, 0), mat=m_accent, col=col, pressure=2.6)


def bake_furniture_cycles_ao(col):
    """使用 Blender 5.3 Cycles 为非 Poly Haven 自制细分网格烘焙柔和光追 AO（Poly Haven 实拍高模保持自带原生艺术贴图）"""
    scene = bpy.context.scene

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

    custom_targets = []
    skip_keywords = ("glass", "chrome", "bulb", "shade", "screen")
    for obj in mesh_objs:
        if obj.get("is_polyhaven"):
            continue
        mat_names = " ".join((m.name.lower() for m in obj.data.materials if m))
        if any(k in mat_names for k in skip_keywords):
            continue
        custom_targets.append(obj)

    if not custom_targets:
        return

    bm_floor = bmesh.new()
    bmesh.ops.create_grid(bm_floor, x_segments=1, y_segments=1, size=8.0)
    m_floor = bpy.data.meshes.new("_BakeFloor")
    bm_floor.to_mesh(m_floor)
    bm_floor.free()
    floor_obj = bpy.data.objects.new("_BakeFloor", m_floor)
    scene.collection.objects.link(floor_obj)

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
    n_mix.inputs["A"].default_value = (0.48, 0.45, 0.41, 1.0)
    n_mix.inputs["B"].default_value = (1.0, 1.0, 1.0, 1.0)
    n_em = nt.nodes.new("ShaderNodeEmission")
    n_out = nt.nodes.new("ShaderNodeOutputMaterial")
    nt.links.new(n_ao.outputs["AO"], n_mix.inputs["Factor"])
    nt.links.new(n_mix.outputs["Result"], n_em.inputs["Color"])
    nt.links.new(n_em.outputs["Emission"], n_out.inputs["Surface"])

    saved_mats = {}
    for obj in custom_targets:
        ca = obj.data.color_attributes.new("AO", "BYTE_COLOR", "CORNER")
        obj.data.color_attributes.active_color = ca
        obj.data.color_attributes.render_color_index = 0
        saved_mats[obj] = list(obj.data.materials)
        obj.data.materials.clear()
        obj.data.materials.append(bake_mat)

    bpy.ops.object.select_all(action="DESELECT")
    for obj in custom_targets:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = custom_targets[0]
    scene.render.bake.target = "VERTEX_COLORS"
    bpy.ops.object.bake(type="EMIT")

    for obj, orig in saved_mats.items():
        obj.data.materials.clear()
        for m in orig:
            obj.data.materials.append(m)

    bpy.data.objects.remove(floor_obj, do_unlink=True)
    bpy.data.meshes.remove(m_floor)
    bpy.data.materials.remove(bake_mat)


def build_plant_terracotta_tree(col):
    """Poly Haven 实拍陶盆观叶树（精准室内标准 56 × 56 × 138cm，精巧 32cm 陶盆）"""
    import_polyhaven_asset(
        "potted_plant_01",
        col,
        target_size=(0.56, 0.56, 1.38),
        loc=(0.0, 0.0, 0.0),
        mat_rename={"pot": "Body_TerracottaPot", "leaves": "Plant_Leaves"},
    )


def build_plant_caladium_pot(col):
    """Poly Haven 实拍热带斑叶陶盆栽（精准室内标准 48 × 48 × 88cm，精致 28cm 陶盆）"""
    import_polyhaven_asset(
        "potted_plant_02",
        col,
        target_size=(0.48, 0.48, 0.88),
        loc=(0.0, 0.0, 0.0),
        mat_rename={"pot": "Body_ClayPot", "leaves": "Plant_Leaves"},
    )


def build_plant_succulent_ceramic(col):
    """Poly Haven 实拍极简白陶盆景（搭配高脚原木花架，总高 78cm）"""
    m_wood = make_mat("Wood_PlantStand", (0.70, 0.54, 0.37, 1.0), roughness=0.46)
    add_cylinder("StandTop", 0.14, 0.14, 0.025, (0, 0, 0.44), segs=32, bevel=0.005, mat=m_wood, col=col)
    for ang_i in range(3):
        a = ang_i * (math.pi * 2.0 / 3.0)
        add_cylinder("StandLeg", 0.011, 0.015, 0.44, (math.cos(a) * 0.115, math.sin(a) * 0.115, 0.22), rot=(math.sin(a) * 0.08, -math.cos(a) * 0.08, 0), mat=m_wood, col=col)
    import_polyhaven_asset(
        "potted_plant_04",
        col,
        uniform_scale=1.18,
        loc=(0.0, 0.0, 0.452),
        mat_rename={"*": "Body_CeramicSucculent"},
    )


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
    ("tv-stand-rolling-cream", build_tv_stand_rolling_cream),
    ("tv-stand-rolling-black", build_tv_stand_rolling_black),
    ("tv-stand-easel-walnut", build_tv_stand_easel_walnut),
    ("tv-wall-mount-only", build_tv_wall_mount_only),
    ("bed-nordic-oak", build_bed_nordic_oak),
    ("bed-cloud-fabric", build_bed_cloud_fabric),
    ("bed-guest-150", build_bed_guest_150),
    ("bed-guest-135", build_bed_guest_135),
    ("plant-terracotta-tree", build_plant_terracotta_tree),
    ("plant-caladium-pot", build_plant_caladium_pot),
    ("plant-succulent-ceramic", build_plant_succulent_ceramic),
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
        export_image_format="JPEG",
        export_image_quality=84,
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
        print(f"  [OK] {item_id}.glb ({kb} KB, {time.time() - t0:.2f}s)")

    print(f"[home-decor-3d] 已完成 15 件实拍扫描 + 物理布料高模导出（总计 {total_kb} KB，耗时 {time.time() - t_all:.1f}s）")


if __name__ == "__main__":
    main()
