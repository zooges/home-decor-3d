#!/usr/bin/env python3
"""
基于 Poly Haven 实拍基础纹理，生成 6 套中国主流高端精装 1K 物理 PBR 贴图包（漫反射 + 法线 + 粗糙度）：
1. wood_tile_oak          — 暖橡直铺木纹砖（200×1200mm，清晰 2mm 砖缝 + 木纹起伏 + 瓷砖哑光）
2. wood_tile_herringbone  — 人字拼原木纹砖（150×900mm，微距砖缝 + 哑光瓷釉）
3. wood_tile_walnut       — 中古胡桃木纹砖（200×1200mm，深棕暖木纹 + 交错砖缝）
4. soft_matte_cream       — 奶油杏柔面哑光砖（750×1500mm，18°肌肤釉微石纹 + 1.5mm极细同色美缝）
5. soft_matte_greige      — 暖灰柔面皮肤釉砖（750×1500mm，高级莫兰迪暖灰柔光大砖）
6. soft_matte_ivory       — 象牙白微水泥柔面砖（900×1800mm，通透亮白柔光微水泥大砖）
同时优化 rough_linen 亚麻织纹微反差，提升沙发与床品近景织物触感。
"""
import os
import numpy as np
from PIL import Image, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PBR_ROOT = os.path.join(ROOT, "public", "textures", "pbr")


def load_rgb(rel_path: str, size=(1024, 1024)) -> np.ndarray:
    im = Image.open(os.path.join(PBR_ROOT, rel_path)).convert("RGB").resize(size, Image.Resampling.LANCZOS)
    return np.asarray(im, dtype=np.float32) / 255.0


def load_gray(rel_path: str, size=(1024, 1024)) -> np.ndarray:
    im = Image.open(os.path.join(PBR_ROOT, rel_path)).convert("L").resize(size, Image.Resampling.LANCZOS)
    return np.asarray(im, dtype=np.float32) / 255.0


def save_rgb(arr: np.ndarray, out_dir: str, fname: str, quality=92):
    os.makedirs(out_dir, exist_ok=True)
    Image.fromarray(np.clip(arr * 255.0 + 0.5, 0, 255).astype(np.uint8)).save(
        os.path.join(out_dir, fname), quality=quality, subsampling=0
    )


def save_gray(arr: np.ndarray, out_dir: str, fname: str, quality=90):
    os.makedirs(out_dir, exist_ok=True)
    Image.fromarray(np.clip(arr * 255.0 + 0.5, 0, 255).astype(np.uint8), mode="L").save(
        os.path.join(out_dir, fname), quality=quality
    )


def height_to_normal(height: np.ndarray, strength: float = 2.4) -> np.ndarray:
    """将高度场转为切线空间法线贴图 (RGB)"""
    gx = (np.roll(height, -1, axis=1) - np.roll(height, 1, axis=1)) * 0.5 * strength
    gy = (np.roll(height, -1, axis=0) - np.roll(height, 1, axis=0)) * 0.5 * strength
    nz = np.ones_like(height)
    norm = np.sqrt(gx * gx + gy * gy + nz * nz) + 1e-6
    nx = (-gx / norm) * 0.5 + 0.5
    ny = (gy / norm) * 0.5 + 0.5
    nz = (nz / norm) * 0.5 + 0.5
    return np.stack([nx, ny, nz], axis=2)


def blend_normal(base_nor: np.ndarray, detail_nor: np.ndarray, weight: float = 0.65) -> np.ndarray:
    b = base_nor * 2.0 - 1.0
    d = detail_nor * 2.0 - 1.0
    m = np.stack([b[..., 0] + d[..., 0] * weight, b[..., 1] + d[..., 1] * weight, b[..., 2]], axis=2)
    n = np.linalg.norm(m, axis=2, keepdims=True) + 1e-6
    return np.clip((m / n) * 0.5 + 0.5, 0.0, 1.0)


def rot90_rgb(arr: np.ndarray) -> np.ndarray:
    return np.ascontiguousarray(np.rot90(arr, k=1))


def rot90_normal(nor: np.ndarray) -> np.ndarray:
    """切线空间法线贴图逆时针旋转 90° 并同步旋转 (nx, ny) 向量"""
    r = np.ascontiguousarray(np.rot90(nor, k=1))
    nx = r[..., 0] * 2.0 - 1.0
    ny = r[..., 1] * 2.0 - 1.0
    nz = r[..., 2] * 2.0 - 1.0
    out = np.stack([(-ny) * 0.5 + 0.5, nx * 0.5 + 0.5, nz * 0.5 + 0.5], axis=2)
    return np.clip(out, 0.0, 1.0)


def build_wood_tile_straight(
    folder: str,
    src_folder: str,
    tint_rgb,
    grout_rgb,
    rotate_src_90=False,
    gamma=1.0,
    rough_lo=0.52,
    rough_hi=0.68,
):
    """生成 200×1200mm 错缝直铺木纹瓷砖（基于无原始拼接缝的整幅实木贴图，沿木纹方向精准切割 2mm 砖缝）"""
    S = 1024
    diff_src = load_rgb(f"{src_folder}/diff.jpg", (S, S))
    nor_src = load_rgb(f"{src_folder}/nor.jpg", (S, S))
    rough_src = load_gray(f"{src_folder}/rough.jpg", (S, S))
    if rotate_src_90:
        diff_src = rot90_rgb(diff_src)
        nor_src = rot90_normal(nor_src)
        rough_src = np.ascontiguousarray(np.rot90(rough_src, k=1))
    if abs(gamma - 1.0) > 1e-3:
        diff_src = np.power(np.clip(diff_src, 1e-4, 1.0), gamma)

    rows = 6  # 每贴图宽度放 6 排木纹砖（约 20cm/条 × 120cm/长）
    row_h = S // rows
    rng = np.random.default_rng(abs(hash(folder)) % (2**32))

    diff = np.zeros_like(diff_src)
    nor = np.zeros_like(nor_src)
    rough = np.zeros_like(rough_src)
    grout_mask = np.zeros((S, S), dtype=np.float32)

    for r in range(rows):
        y0 = r * row_h
        y1 = S if r == rows - 1 else (r + 1) * row_h
        shift_x = int((r * 0.36 + rng.uniform(-0.04, 0.04)) * S) % S
        shift_y = int(rng.integers(0, S))
        shade = rng.uniform(0.92, 1.07)
        warm_j = np.array([rng.uniform(0.98, 1.02), rng.uniform(0.98, 1.01), rng.uniform(0.96, 1.02)], dtype=np.float32)

        tile_d = np.roll(np.roll(diff_src, shift_x, axis=1), shift_y, axis=0)[y0:y1, :]
        tile_n = np.roll(np.roll(nor_src, shift_x, axis=1), shift_y, axis=0)[y0:y1, :]
        tile_r = np.roll(np.roll(rough_src, shift_x, axis=1), shift_y, axis=0)[y0:y1, :]

        # 工字 3-6-9 错缝：在横向接头处切换另一截随机木纹，彻底杜绝同一条木纹跨砖缝连续
        jx = int(((r * 0.37 + 0.18) % 1.0) * S)
        shift_x2 = (shift_x + 419) % S
        shift_y2 = (shift_y + 271) % S
        shade2 = rng.uniform(0.92, 1.07)
        tile_d2 = np.roll(np.roll(diff_src, shift_x2, axis=1), shift_y2, axis=0)[y0:y1, :]
        tile_n2 = np.roll(np.roll(nor_src, shift_x2, axis=1), shift_y2, axis=0)[y0:y1, :]
        tile_r2 = np.roll(np.roll(rough_src, shift_x2, axis=1), shift_y2, axis=0)[y0:y1, :]

        merged_d = np.concatenate([tile_d[:, :jx] * shade, tile_d2[:, jx:] * shade2], axis=1)
        merged_n = np.concatenate([tile_n[:, :jx], tile_n2[:, jx:]], axis=1)
        merged_r = np.concatenate([tile_r[:, :jx], tile_r2[:, jx:]], axis=1)

        diff[y0:y1, :] = np.clip(merged_d * warm_j * np.array(tint_rgb, dtype=np.float32), 0.0, 1.0)
        nor[y0:y1, :] = merged_n
        rough[y0:y1, :] = rough_lo + (merged_r - merged_r.min()) / (np.ptp(merged_r) + 1e-5) * (rough_hi - rough_lo)

        # 水平长边砖缝（精工 2mm 倒角凹缝）
        grout_mask[y0 : min(S, y0 + 2), :] = 1.0
        grout_mask[max(0, y1 - 2) : y1, :] = 1.0
        # 垂直端头错缝
        grout_mask[y0:y1, max(0, jx - 1) : min(S, jx + 2)] = 1.0

    # 柔和砖缝微倒角高度场
    grout_img = Image.fromarray((grout_mask * 255).astype(np.uint8), mode="L").filter(ImageFilter.GaussianBlur(radius=1.0))
    gm = np.asarray(grout_img, dtype=np.float32) / 255.0
    grout_nor = height_to_normal(1.0 - gm, strength=3.2)

    out_diff = diff * (1.0 - gm[..., None]) + np.array(grout_rgb, dtype=np.float32)[None, None, :] * gm[..., None]
    out_nor = blend_normal(nor, grout_nor, weight=0.85)
    out_rough = rough * (1.0 - gm) + 0.94 * gm

    out_dir = os.path.join(PBR_ROOT, folder)
    save_rgb(out_diff, out_dir, "diff.jpg")
    save_rgb(out_nor, out_dir, "nor.jpg")
    save_gray(out_rough, out_dir, "rough.jpg")
    print(f"  [PBR] 生成木纹砖：{folder}")


def build_wood_tile_herringbone():
    """基于实拍人字拼原木贴图生成人字拼原木纹瓷砖（哑光瓷釉质感 + 清晰砖缝）"""
    S = 1024
    diff = load_rgb("herringbone_parquet/diff.jpg", (S, S))
    nor = load_rgb("herringbone_parquet/nor.jpg", (S, S))
    rough = load_gray("herringbone_parquet/rough.jpg", (S, S))
    lum = diff.mean(axis=2, keepdims=True)
    diff_out = np.clip((diff - lum) * 0.85 + lum * 1.12 + np.array([[[0.04, 0.03, 0.01]]]), 0.0, 1.0)
    rough_out = np.clip(0.54 + rough * 0.22, 0.50, 0.78)
    out_dir = os.path.join(PBR_ROOT, "wood_tile_herringbone")
    save_rgb(diff_out, out_dir, "diff.jpg")
    save_rgb(nor, out_dir, "nor.jpg")
    save_gray(rough_out, out_dir, "rough.jpg")
    print("  [PBR] 生成木纹砖：wood_tile_herringbone")


def build_soft_matte_tile(folder: str, base_rgb, vein_rgb, grout_rgb, cols=2, rows=4, rough_lo=0.46, rough_hi=0.60):
    """
    生成 750×1500 / 900×1800 大板柔面哑光砖（肌肤釉/微水泥柔光砖）：
    - 严选无原始砖缝的连续实拍矿物灰泥 plaster_grey_04 + white_plaster_02 合成细腻肌肤釉微云纹
    - 单一清晰的极细 1.5mm 同色精工直边美缝，绝无双重错位网格
    - 18°~25° 柔光肌肤釉粗糙度区间 (0.46..0.60)
    """
    S = 1024
    cloud = load_gray("plaster_grey_04/diff.jpg", (S, S))
    cloud_nor = load_rgb("plaster_grey_04/nor.jpg", (S, S))
    plaster = load_gray("white_plaster_02/diff.jpg", (S, S))
    plaster_nor = load_rgb("white_plaster_02/nor.jpg", (S, S))

    rng = np.random.default_rng(abs(hash(folder)) % (2**32))
    diff = np.zeros((S, S, 3), dtype=np.float32)
    nor = np.zeros((S, S, 3), dtype=np.float32)
    rough = np.zeros((S, S), dtype=np.float32)
    grout_mask = np.zeros((S, S), dtype=np.float32)

    cw = S // cols
    rh = S // rows
    base_col = np.array(base_rgb, dtype=np.float32)
    vein_col = np.array(vein_rgb, dtype=np.float32)

    for r in range(rows):
        y0 = r * rh
        y1 = S if r == rows - 1 else (r + 1) * rh
        for c in range(cols):
            x0 = c * cw
            x1 = S if c == cols - 1 else (c + 1) * cw
            sx, sy = int(rng.integers(0, S)), int(rng.integers(0, S))
            c_t = np.roll(np.roll(cloud, sx, axis=1), sy, axis=0)[y0:y1, x0:x1]
            p_t = np.roll(np.roll(plaster, sy, axis=1), sx, axis=0)[y0:y1, x0:x1]
            cn_t = np.roll(np.roll(cloud_nor, sx, axis=1), sy, axis=0)[y0:y1, x0:x1]
            pn_t = np.roll(np.roll(plaster_nor, sy, axis=1), sx, axis=0)[y0:y1, x0:x1]

            c_norm = (c_t - c_t.mean()) / (c_t.std() + 1e-5)
            p_norm = (p_t - p_t.mean()) / (p_t.std() + 1e-5)
            vein_f = np.clip(0.5 - c_norm * 0.17 - p_norm * 0.08, 0.0, 1.0)
            tile_shade = rng.uniform(0.978, 1.022)

            patch = (base_col * (1.0 - vein_f[..., None] * 0.42) + vein_col * (vein_f[..., None] * 0.42)) * tile_shade
            diff[y0:y1, x0:x1] = np.clip(patch, 0.0, 1.0)
            nor[y0:y1, x0:x1] = blend_normal(pn_t, cn_t, weight=0.40)
            rough[y0:y1, x0:x1] = np.clip(rough_lo + (1.0 - vein_f) * (rough_hi - rough_lo), 0.40, 0.68)

        # 极细 1.5mm 精工直边美缝
        grout_mask[y0 : min(S, y0 + 2), :] = 1.0
    for c in range(cols):
        x0 = c * cw
        grout_mask[:, x0 : min(S, x0 + 2)] = 1.0

    grout_img = Image.fromarray((grout_mask * 255).astype(np.uint8), mode="L").filter(ImageFilter.GaussianBlur(radius=0.85))
    gm = np.asarray(grout_img, dtype=np.float32) / 255.0
    grout_nor = height_to_normal(1.0 - gm, strength=2.6)

    out_diff = diff * (1.0 - gm[..., None]) + np.array(grout_rgb, dtype=np.float32)[None, None, :] * gm[..., None]
    out_nor = blend_normal(nor, grout_nor, weight=0.72)
    out_rough = rough * (1.0 - gm) + 0.92 * gm

    out_dir = os.path.join(PBR_ROOT, folder)
    save_rgb(out_diff, out_dir, "diff.jpg")
    save_rgb(out_nor, out_dir, "nor.jpg")
    save_gray(out_rough, out_dir, "rough.jpg")
    print(f"  [PBR] 生成柔面哑光砖：{folder}")


def enhance_linen_weave():
    """增强亚麻布艺实拍漫反射纤维对比度，让沙发、抱枕、窗帘与床品近景拥有真实编织肌理"""
    src = load_rgb("rough_linen/diff.jpg", (1024, 1024))
    lum = src.mean(axis=2, keepdims=True)
    dev = (lum - lum.mean()) * 1.65
    base = np.array([[[0.91, 0.88, 0.83]]], dtype=np.float32)
    out = np.clip(base + dev, 0.0, 1.0)
    save_rgb(out, os.path.join(PBR_ROOT, "rough_linen"), "diff_light.jpg", quality=92)
    print("  [PBR] 已增强亚麻实拍织纹纤维对比度：rough_linen/diff_light.jpg")


def main():
    build_wood_tile_straight(
        "wood_tile_oak",
        "oak_veneer_01",
        tint_rgb=(1.12, 1.07, 1.00),
        grout_rgb=(0.56, 0.49, 0.41),
        rotate_src_90=True,
        gamma=0.92,
        rough_lo=0.52,
        rough_hi=0.68,
    )
    build_wood_tile_herringbone()
    build_wood_tile_straight(
        "wood_tile_walnut",
        "oak_veneer_01",
        tint_rgb=(0.74, 0.62, 0.52),
        grout_rgb=(0.28, 0.22, 0.17),
        rotate_src_90=True,
        gamma=1.32,
        rough_lo=0.50,
        rough_hi=0.66,
    )
    build_soft_matte_tile(
        "soft_matte_cream",
        base_rgb=(0.91, 0.88, 0.82),
        vein_rgb=(0.79, 0.74, 0.66),
        grout_rgb=(0.75, 0.71, 0.65),
        cols=2,
        rows=4,
        rough_lo=0.46,
        rough_hi=0.60,
    )
    build_soft_matte_tile(
        "soft_matte_greige",
        base_rgb=(0.76, 0.74, 0.70),
        vein_rgb=(0.63, 0.61, 0.57),
        grout_rgb=(0.59, 0.57, 0.53),
        cols=2,
        rows=4,
        rough_lo=0.48,
        rough_hi=0.62,
    )
    build_soft_matte_tile(
        "soft_matte_ivory",
        base_rgb=(0.94, 0.93, 0.90),
        vein_rgb=(0.84, 0.82, 0.78),
        grout_rgb=(0.81, 0.79, 0.76),
        cols=2,
        rows=3,
        rough_lo=0.48,
        rough_hi=0.62,
    )
    enhance_linen_weave()


if __name__ == "__main__":
    main()
