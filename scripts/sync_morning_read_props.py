"""
从 blender/renders/日间客餐厅-晨读/栖室-晨读.blend 中提取「晨读 · 新增细节」的桌面精细摆件，
精准对齐到现有 1:1 尺度的 table-oak-oval.glb（88×88×38cm 大理石圆茶几）与
table-dining-oak.glb（150×128×80cm 白橡木餐桌椅组），
并清理仅 Cycles 可用的节点以确保 glTF / Three.js 实时渲染轻量化、无失真、零悬空。

运行方式：
  /Applications/Blender.app/Contents/MacOS/Blender --background --python scripts/sync_morning_read_props.py
"""

import math
import os
import bpy
import mathutils

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BLEND_PATH = os.path.join(ROOT, "blender/renders/日间客餐厅-晨读/栖室-晨读.blend")
COFFEE_GLB = os.path.join(ROOT, "public/models/table-oak-oval.glb")
DINING_GLB = os.path.join(ROOT, "public/models/table-dining-oak.glb")

COFFEE_PROP_PREFIXES = (
    "Book · ",
    "Olive · ",
    "Saucer · ",
    "Tea cup · ",
    "Tea · ",
    "Cup · ",
)
COFFEE_EXTRA_OBJECTS = ("ceramic_vase_01.001",)
COFFEE_SKIP_PREFIXES = ("Olive · midribs",)

DINING_PROP_PREFIXES = (
    "Breakfast · ",
    "Carafe · ",
    "Dining · ",
    "Mandarin · ",
    "Runner · ",
)
DINING_SKIP_PREFIXES = ("Runner · hemstitch fringe",)


def sanitize_material_for_gltf(mat: bpy.types.Material):
    """移除 Cycles 专属程序化节点，保留物理标定 Base Color / Roughness / Metallic；玻璃改为高光半透明以兼容 WebGL。"""
    if not mat or not mat.node_tree:
        return
    nt = mat.node_tree
    bsdf = next((n for n in nt.nodes if n.type == "BSDF_PRINCIPLED"), None)
    if not bsdf:
        return

    for inp_name in ("Base Color", "Roughness", "Normal", "Metallic", "Coat Weight", "Specular IOR Level"):
        inp = bsdf.inputs.get(inp_name)
        if not inp or not inp.is_linked:
            continue
        stack = [link.from_node for link in inp.links]
        visited = set()
        has_image = False
        while stack:
            nd = stack.pop()
            if nd in visited:
                continue
            visited.add(nd)
            if nd.type == "TEX_IMAGE" and nd.image is not None:
                has_image = True
                break
            for sub_in in nd.inputs:
                for l in sub_in.links:
                    stack.append(l.from_node)
        if not has_image:
            for l in list(inp.links):
                nt.links.remove(l)

    if mat.name in ("Table glass · clear", "Carafe · water"):
        if "Transmission Weight" in bsdf.inputs:
            bsdf.inputs["Transmission Weight"].default_value = 0.0
        if mat.name == "Table glass · clear":
            bsdf.inputs["Base Color"].default_value = (0.92, 0.96, 0.95, 1.0)
            bsdf.inputs["Roughness"].default_value = 0.06
            bsdf.inputs["Alpha"].default_value = 0.28
        else:
            bsdf.inputs["Base Color"].default_value = (0.84, 0.93, 0.94, 1.0)
            bsdf.inputs["Roughness"].default_value = 0.04
            bsdf.inputs["Alpha"].default_value = 0.24
        if "Specular IOR Level" in bsdf.inputs:
            bsdf.inputs["Specular IOR Level"].default_value = 0.92
        if hasattr(mat, "blend_method"):
            mat.blend_method = "BLEND"

    if mat.name == "Mandarin · peel":
        bsdf.inputs["Base Color"].default_value = (0.68, 0.21, 0.025, 1.0)
        bsdf.inputs["Roughness"].default_value = 0.42
    elif mat.name == "Celadon · iron speckle":
        bsdf.inputs["Base Color"].default_value = (0.31, 0.40, 0.33, 1.0)
        bsdf.inputs["Roughness"].default_value = 0.24
    elif mat.name == "Bottle · ash glaze":
        bsdf.inputs["Base Color"].default_value = (0.55, 0.48, 0.39, 1.0)
        bsdf.inputs["Roughness"].default_value = 0.34
    elif mat.name == "Bookcloth · straw":
        bsdf.inputs["Base Color"].default_value = (0.60, 0.49, 0.34, 1.0)
        bsdf.inputs["Roughness"].default_value = 0.82
    elif mat.name == "Bookcloth · forest":
        bsdf.inputs["Base Color"].default_value = (0.09, 0.17, 0.14, 1.0)
        bsdf.inputs["Roughness"].default_value = 0.82
    elif mat.name == "Runner · washed flax":
        bsdf.inputs["Base Color"].default_value = (0.68, 0.63, 0.55, 1.0)
        bsdf.inputs["Roughness"].default_value = 0.90
        bc_in = bsdf.inputs.get("Base Color")
        if bc_in and bc_in.is_linked:
            for l in list(bc_in.links):
                nt.links.remove(l)
    elif mat.name == "Slipware · chalk glaze":
        bsdf.inputs["Base Color"].default_value = (0.78, 0.76, 0.70, 1.0)
        bsdf.inputs["Roughness"].default_value = 0.24
    elif mat.name == "Napkin · flax":
        bsdf.inputs["Base Color"].default_value = (0.58, 0.50, 0.40, 1.0)
        bsdf.inputs["Roughness"].default_value = 0.90


def append_props_from_blend(prefixes, extra_names, skip_prefixes=()):
    """从栖室-晨读.blend 追加指定名称对象到当前场景，完整求值父级矩阵并转换 CURVE 为 MESH。"""
    with bpy.data.libraries.load(BLEND_PATH, link=False) as (data_from, data_to):
        wanted = []
        for name in data_from.objects:
            if any(name.startswith(sp) for sp in skip_prefixes):
                continue
            if name in extra_names or any(name.startswith(p) for p in prefixes):
                wanted.append(name)
        data_to.objects = wanted

    imported = []
    temp_parents = []
    scene_col = bpy.context.scene.collection
    for obj in data_to.objects:
        if obj is None:
            continue
        # 若对象有父级（例如 ceramic_vase_01.001 的父级 table-oak-oval），临时挂入场景以确保 matrix_world 正确求值
        p = obj.parent
        while p is not None:
            if p.name not in scene_col.objects:
                scene_col.objects.link(p)
                temp_parents.append(p)
            p = p.parent
        if obj.name not in scene_col.objects:
            scene_col.objects.link(obj)
        obj.hide_viewport = False
        obj.hide_render = False
        imported.append(obj)

    bpy.context.view_layer.update()

    # 记录完整世界矩阵后解除父子关系并删除临时父对象
    world_mats = {}
    for obj in imported:
        world_mats[obj] = obj.matrix_world.copy()
        obj.parent = None
        obj.matrix_world = world_mats[obj]

    for tp in temp_parents:
        if tp not in imported and tp.name in bpy.data.objects:
            bpy.data.objects.remove(tp, do_unlink=True)

    bpy.context.view_layer.update()

    converted = []
    bpy.ops.object.select_all(action="DESELECT")
    for obj in imported:
        if obj.type == "CURVE":
            obj.select_set(True)
            bpy.context.view_layer.objects.active = obj
            bpy.ops.object.convert(target="MESH")
            obj.select_set(False)
            converted.append(bpy.context.active_object)
        elif obj.type == "MESH":
            converted.append(obj)

    # 轻量化高面数曲面网格
    for obj in converted:
        if obj.type != "MESH":
            continue
        tris = sum(len(p.vertices) - 2 for p in obj.data.polygons)
        ratio = None
        if obj.name.startswith("Dining · mandarin") and tris > 1200:
            ratio = 0.08
        elif obj.name.startswith("Breakfast · carafe") and tris > 4000:
            ratio = 0.35
        elif obj.name.startswith("Dining · washed linen runner") and tris > 3000:
            ratio = 0.25
        elif obj.name.startswith("ceramic_vase_01") and tris > 6000:
            ratio = 0.35
        if ratio is not None:
            mod = obj.modifiers.new(name="DecimateWeb", type="DECIMATE")
            mod.ratio = ratio
            bpy.ops.object.select_all(action="DESELECT")
            obj.select_set(True)
            bpy.context.view_layer.objects.active = obj
            bpy.ops.object.modifier_apply(modifier=mod.name)

    seen_mats = set()
    for obj in converted:
        if obj.type == "MESH":
            for mat in obj.data.materials:
                if mat and mat.name not in seen_mats:
                    seen_mats.add(mat.name)
                    sanitize_material_for_gltf(mat)

    return converted


def transform_world_to_table_local(objs, cx, cy, z_src_top, z_dst_top, xy_offset_scale=1.0):
    m_trans_in = mathutils.Matrix.Translation((-cx, -cy, -z_src_top))
    m_rot = mathutils.Matrix.Rotation(-math.pi / 2, 4, "Z")
    m_scale = mathutils.Matrix.Diagonal((xy_offset_scale, xy_offset_scale, 1.0, 1.0))
    m_trans_out = mathutils.Matrix.Translation((0.0, 0.0, z_dst_top))
    xform = m_trans_out @ m_scale @ m_rot @ m_trans_in

    for obj in objs:
        if obj.type != "MESH":
            continue
        obj.data = obj.data.copy()
        obj.data.transform(xform @ obj.matrix_world)
        obj.matrix_world = mathutils.Matrix.Identity(4)

    bpy.context.view_layer.update()


def export_glb_verified(filepath, label):
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.export_scene.gltf(
        filepath=filepath,
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_draco_mesh_compression_enable=True,
        export_draco_mesh_compression_level=6,
        export_image_format="JPEG",
        export_jpeg_quality=86,
        export_materials="EXPORT",
    )
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=filepath)
    xs, ys, zs = [], [], []
    tris = 0
    mats = set()
    vase_info = None
    for o in bpy.data.objects:
        if o.type == "MESH":
            tris += sum(len(p.vertices) - 2 for p in o.data.polygons)
            for m in o.data.materials:
                if m:
                    mats.add(m.name)
            ox, oy, oz = [], [], []
            for v in o.bound_box:
                p = o.matrix_world @ mathutils.Vector(v)
                xs.append(p.x); ys.append(p.y); zs.append(p.z)
                ox.append(p.x); oy.append(p.y); oz.append(p.z)
            if "vase" in o.name.lower():
                vase_info = f"{o.name} x=[{min(ox):.3f},{max(ox):.3f}] y=[{min(oy):.3f},{max(oy):.3f}] z=[{min(oz):.3f},{max(oz):.3f}]"
    size_kb = os.path.getsize(filepath) // 1024
    print(
        f"[VERIFIED] {label}: size={size_kb}KB tris={tris} "
        f"W={(max(xs)-min(xs))*100:.1f}cm D={(max(ys)-min(ys))*100:.1f}cm H={(max(zs)-min(zs))*100:.1f}cm "
        f"minZ={min(zs)*100:.2f}cm mats={len(mats)}"
    )
    if vase_info:
        print(f"   [VASE] {vase_info}")


def build_coffee_table():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=COFFEE_GLB)

    to_delete = [
        o for o in bpy.data.objects
        if o.type == "MESH" and not o.name.startswith("coffee_table_round_01")
    ]
    for o in to_delete:
        bpy.data.objects.remove(o, do_unlink=True)

    props = append_props_from_blend(COFFEE_PROP_PREFIXES, COFFEE_EXTRA_OBJECTS, COFFEE_SKIP_PREFIXES)
    transform_world_to_table_local(
        props,
        cx=-3.3450,
        cy=-2.4850,
        z_src_top=0.3980,
        z_dst_top=0.3800,
        xy_offset_scale=0.90,
    )

    max_r = 0.0
    for o in props:
        if o.type == "MESH":
            for v in o.bound_box:
                p = o.matrix_world @ mathutils.Vector(v)
                max_r = max(max_r, math.hypot(p.x, p.y))
    print(f"[COFFEE CHECK] props={len(props)} max prop radial extent = {max_r*100:.1f}cm (tabletop radius = 44.0cm)")
    export_glb_verified(COFFEE_GLB, "table-oak-oval.glb")


def build_dining_table():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=DINING_GLB)

    keep_prefixes = ("DiningTop", "DiningApron", "TableLeg", "dining_chair_02")
    to_delete = [
        o for o in bpy.data.objects
        if o.type == "MESH" and not any(o.name.startswith(p) for p in keep_prefixes)
    ]
    for o in to_delete:
        bpy.data.objects.remove(o, do_unlink=True)

    props = append_props_from_blend(DINING_PROP_PREFIXES, (), DINING_SKIP_PREFIXES)
    transform_world_to_table_local(
        props,
        cx=-0.1150,
        cy=-2.4650,
        z_src_top=0.7570,
        z_dst_top=0.7510,
        xy_offset_scale=1.0,
    )
    print(f"[DINING CHECK] props={len(props)}")
    export_glb_verified(DINING_GLB, "table-dining-oak.glb")


if __name__ == "__main__":
    build_coffee_table()
    build_dining_table()
