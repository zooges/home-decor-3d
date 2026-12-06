# Blender 高精度建模与公网部署指南

本指南帮助您将 Blender 制作的高精度整屋与家具模型无缝接入本网页，并发布为公网可访问的分享链接。

---

## 一、用 Blender 一键生成精确户型底模（省去手动量尺）

Blender 下载安装完成后：

1. 打开 Blender → 顶部切换到 **Scripting（脚本）** 工作区。
2. 点击 **Open** 打开项目里的 `scripts/blender_generate_apartment.py`，点击 **Run Script（运行）**。
3. 1 秒内即可生成与您户型图（`10.13m × 11.67m`，层高 `2.80m`）毫米对齐的精确结构，包含：
   - 5 个已按网页规范命名的表面网格：`Wall`、`Floor`、`BedroomFloor`、`WetFloor`、`Ceiling`
   - 9 个家具位置参考锚点（`Furniture_Anchors` 集合中的 `Anchor_*`）
4. 在该底模上继续精细化设计（石膏线、无主灯吊顶、门套踢脚线、窗框玻璃、厨房橱柜、卫浴洁具等），**保持上述 5 个可换材表面的对象/网格命名不变**即可。

---

## 二、Blender 导出 `.glb` 最佳实践（高精度 + 公网快加载）

在 Blender 中选择 `File -> Export -> glTF 2.0 (.glb/.gltf)`：

| 设置项 | 推荐值 | 说明 |
| --- | --- | --- |
| Format | `glTF Binary (.glb)` | 单文件打包，浏览器加载最快 |
| Transform -> `+Y Up` | **勾选（默认）** | 与 Three.js Y 轴向上保持一致 |
| Data -> Mesh -> Apply Modifiers | **勾选** | 应用倒角/细分修改器 |
| Data -> Compression -> **Draco** | **务必勾选** | 可将 30MB 高模压至 2–4MB，本项目已内置国内自托管 Draco 解码器（不依赖 Google CDN） |
| Data -> Material -> Images | WebP 或 JPEG（长边 ≤ 2048px） | 清晰度与公网首屏加载速度最佳平衡 |

### 家具模型导出规范

- 单位为 **米（m）**，家具底部中心贴在世界原点 `(0, 0, 0)`，正面朝向 `+Z`（对应 Blender 中的 `-Y`）。
- 希望在网页端支持「上传图片替换贴图」的材质，名称需包含 **`Fabric`**、**`Wood`** 或 **`Body`**（忽略大小写，如 `Fabric_Sofa`、`Wood_Oak`）。
- 导出后可先在网页右侧面板点击 **「导入 .glb」** 即时拖入预览比例和材质诊断，确认无误后再放入 `public/models/` 并在 `src/catalog/furniture.ts` 对应家具项填写 `modelUrl: '/models/xxx.glb'`。
- 整屋模型导出后放入 `public/models/room.glb` 即可自动替换代码户型（网页端也支持先点击 **「预览 .glb」** 实时验证）。

---

## 三、如何接入 2K 真实 PBR 贴图

可从免费高精度材质库（Poly Haven / ambientCG，CC0 商用免费）下载 1K/2K 贴图放入 `public/textures/`，在 `src/catalog/materials.ts` 对应材料中补上：

```ts
mapUrl: '/textures/oak-color.jpg',
normalUrl: '/textures/oak-normal.jpg',
roughnessUrl: '/textures/oak-roughness.jpg',
```

网页会自动切换到真实 PBR 颜色 + 法线 + 粗糙度贴图渲染，并完整支持实时调节 U/V 平铺次数。

---

## 四、公网可访问部署与方案链接分享

本项目为 **100% 纯静态前端应用**（已配置相对路径 `base: './'` 与自托管 Draco 解码器，国内及海外访问均无外链阻塞），构建产物在 `dist/` 目录，可零成本部署为永久 HTTPS 公网链接：

### 方式 1：Cloudflare Pages / Vercel（推荐，全球 CDN 极速访问）
- 将本仓库推送至 GitHub，在 Cloudflare Pages 或 Vercel 导入仓库：
  - Build command：`npm run build`
  - Output directory：`dist`
- 每次放入新的高精度 `.glb` 或材质并推送，公网链接自动更新。

### 方式 2：GitHub Pages（已内置自动工作流）
- 已预置 `.github/workflows/deploy.yml`：推送到 GitHub 仓库的 `main` 分支，并在仓库 `Settings -> Pages` 选择 `GitHub Actions`，即自动发布公网 HTTPS 访问地址。

### 方式 3：点击网页顶部「分享链接」
- 调整好墙地材料、重复次数、家具款式、家具移动/旋转/缩放/显隐及光影模式后，点击右上角 **「分享链接」** 即可复制带方案参数的公网 URL；任何人打开后既能看到您的完整搭配，也能继续自由换材与调整家具摆位。
