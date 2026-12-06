# home-decor-3d（栖室 — 3D 实景装修样板间）

基于真实户型图（10.13m × 11.67m，三室两厅两卫一厨一阳台）构建的公网可部署 3D 装修样板间：支持随时替换墙/地/天花材料、自由移动/旋转/缩放/显隐家具、上传本地图片贴图、实时预览高精度 Blender `.glb` 模型，以及一键生成可分享方案链接。

## 启动与构建

需要 Node.js 22+：

```bash
npm install
npm run dev
```

类型检查与生产构建：

```bash
npm run typecheck
npm run build
```

## 核心能力

- **1:1 真实户型三维模型**：精确还原 `10.13m × 11.67m × 2.80m` 三室两厅两卫一厨一阳台，支持 **完整层高 / 矮墙剖视**、**5 个房间视角预设**、**日光 / 暖昏 / 影棚** 三套光影及空间面积标注。
- **随时替换材料与平铺调节**：支持独立更换 **全屋墙面、客餐厅地面、卧室地面、厨卫阳台、全屋天花** 5 组表面（内置 1024px 离线 PBR 纹理，兼容外部 2K Color/Normal/Roughness 贴图），支持实时调节 U/V 重复次数。
- **自由调整家具位置与姿态**：点击任意家具可原地替换样式，支持 **3D 地面锁定拖拽移动 (`W`) / 旋转 (`E`) 控制柄**、5cm 吸附对齐、精确 X/Z/角度/缩放微调及暂时隐藏/一键复位。
- **图片上传与兜底图片板**：支持 JPG/PNG/WebP（≤ 8MB，自动压至长边 2048px 内），可「用作材料」或「贴到家具」（匹配 `Fabric` / `Wood` / `Body` 材质，无匹配时自动立起 1.2m 双面参考图片板并明确注明）。
- **高精度 Blender 工作流**：内置国内自托管 **Draco / Meshopt 解码器**、网页内本地 `.glb` 实时拖入诊断预览，以及一键生成 1:1 精确户型底模的 [scripts/blender_generate_apartment.py](scripts/blender_generate_apartment.py)。
- **公网分享链接**：点击右上角 **「分享链接」** 可将当前墙地材料、家具选型、自定义摆位/角度/缩放与光影模式编码为 URL 分享给他人继续浏览与编辑；已配置相对路径与 Vercel / Netlify / GitHub Pages 静态部署文件。

## 文档索引

- 原方案：[docs/plans/2026-12-06-home-decor-3d-design.md](docs/plans/2026-12-06-home-decor-3d-design.md)
- 方案评审与详细设计：[docs/plans/2026-12-06-home-decor-3d-detailed-design.md](docs/plans/2026-12-06-home-decor-3d-detailed-design.md)
- Blender 高精度建模导出与公网部署指南：[docs/blender-workflow.md](docs/blender-workflow.md)
