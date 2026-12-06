# 装修 3D 展示系统 — 方案评审与详细设计

日期：2026-12-06  
关联原方案：[2026-12-06-home-decor-3d-design.md](./2026-12-06-home-decor-3d-design.md)  
状态：详细设计定稿，按本文档实施

---

## 1. 原方案评审结论

原方案整体**非常合适且边界清晰**：无后端、纯前端运行、先代码生成房间与家具、预留 `.glb` 命名契约、localStorage 仅存内置选择、上传图仅当前会话有效，完全贴合第一版快速交付与后续无痛升级 Blender 资产的演进路线。

在落地实现前，识别出 **8 个关键工程细节与体验盲区**，并在本次详细设计中一并补齐：

| # | 原方案现状 | 潜在问题 / 风险 | 详细设计改进 |
| --- | --- | --- | --- |
| 1 | 盒子房间四墙闭合 | 鼠标旋转到房间外侧时，近处墙体会遮挡视线；若设为双面渲染会彻底挡住内部 | 墙面与天花板采用**朝室内单面渲染（`THREE.FrontSide`）**：外侧看自动背面剔除，射线检测同步穿透，天然实现建筑剖视（Dollhouse）效果，同时保留从室内仰视天花板的能力 |
| 2 | 无贴图时用纯色替代 | 纯色块缺乏装修质感，且无法直观验证「材质重复次数（UV Repeat）」效果 | 内置**程序化 Canvas PBR 纹理生成器**（离线零依赖）：生成微水泥、人字拼橡木、胡桃木、水磨石、爵士白大理石、护墙板、格栅木饰面等无缝贴图（含颜色、凹凸、粗糙度贴图），并原生兼容外部 `mapUrl` 贴图 |
| 3 | `DecorState` 未含重复次数与家具贴图槽位 | 调整墙地重复次数无状态承接；若把上传图 ID 存进 `furnitureChoice` 会覆盖当前家具模型 ID | 拆分为 `surfaceMaterial`（内置材料 ID）、`surfaceUpload`（当前会话表面贴图）、`surfaceRepeat`（UV 重复次数）、`furnitureChoice`（锚点家具 ID）、`furnitureUpload`（家具贴图）、`furnitureBindingInfo`（命中材质或图片板状态） |
| 4 | 刷新回退逻辑边界模糊 | 若直接持久化整个 store，刷新后指向失效的 `blob:` URL 会导致白模或报错 | Zustand `persist` 通过 `partialize` **仅持久化内置材料、家具选择与内置材质重复次数**；`uploads`、`surfaceUpload`、`furnitureUpload` 永不写入 localStorage；且在反序列化时校验 ID 有效性 |
| 5 | `useGLTF` 加载缺失 `.glb` | Vite SPA 回退机制对缺失静态文件返回 `200 text/html`，直接调用 `useGLTF` 会触发解析崩溃 | 实现 `useOptionalGltf` 安全探测与加载：先检验 HTTP 响应类型与 glTF 魔数，加载失败或 `room.glb` 网格名不含 `Wall`/`Floor` 时在控制台打印实际网格名并无损回退至代码场景 |
| 6 | 家具贴图「无匹配材质时立图片板」难以验收 | 如果所有代码家具都带有 `Fabric/Wood/Body` 材质，第一版无法直接验证图片板兜底分支 | 除带标准材质的沙发、实木茶几、单椅、落地灯外，刻意提供一款**玻璃镀铬茶几**（材质仅含 `Glass`、`Chrome`），贴图时自动触发 1.2m 高双面图片板并在 UI 明确标注 |
| 7 | 鼠标拖拽旋转误触点击 | R3F `onClick` 在拖拽轨道旋转结束时仍可能触发，导致用户想看角度却误选墙面 | 统一指针位移过滤：仅当 `pointerdown` 到 `pointerup` 屏幕位移 `< 5px` 时才判定为有效点击选中 |
| 8 | 纹理色彩与显存管理 | Three.js r152+ 上传图未设 `SRGBColorSpace` 会严重发白；频繁上传不销毁纹理会泄漏 GPU 显存 | 上传图压缩至长边 `<= 2048px`，强制 `SRGBColorSpace` + 最大各向异性过滤；按上传图实际宽高比计算图片板宽度（高固定 `1.2m`）避免拉伸；切换/重置时安全 `dispose()` 纹理与 `URL.revokeObjectURL()` |

---

## 2. 技术栈与版本策略

- **构建与框架**：Vite 6 + React 19 + TypeScript 5
- **3D 引擎**：`three` + `@react-three/fiber` v9 + `@react-three/drei` v10（与 React 19 完全兼容）
- **状态管理**：`zustand` v5（配合 `persist` 中间件，key 为 `home-decor-3d:v1`）
- **样式体系**：原生 CSS + 设计令牌（`src/styles/tokens.css` + `src/styles/app.css`），零外部重型 UI 框架，遵循建筑材料工作室美学（温润石膏灰、炭墨文字、赤陶暖棕强调色、无多余装饰）

---

## 3. 架构与目录设计

在原方案目录结构基础上保持高度一致，按职责细分为 4 层：

```
public/
  models/                     # 可选 Blender .glb 放置目录（room.glb 及家具 glb）
  textures/                   # 可选外部 PBR 贴图目录
src/
  main.tsx                    # React 入口
  App.tsx                     # 顶层布局：TopBar + 3D Canvas + StudioDock + Toast
  types/
    decor.ts                  # 全量领域类型定义
  catalog/
    anchors.ts                # 样板间锚点定义与相机预设
    materials.ts              # 内置墙面/地面/天花材料目录（13 种）
    furniture.ts              # 内置家具目录（4 品类共 10 件）
  store/
    useDecorStore.ts          # Zustand 状态 + localStorage 持久化 + 上传管理
  utils/
    imageUpload.ts            # 文件校验（类型/8MB）、Canvas 压图至 2048px、ObjectURL 生成
  scene/
    RoomScene.tsx             # Canvas、灯光、程序化环境反射、接触阴影、OrbitControls、相机过渡
    Room.tsx                  # 代码房间（建筑剖视单面墙+窗洞+踢脚线）与 room.glb 热插拔
    FurnitureSlot.tsx         # 家具锚点容器、选中圈、GLB/程序化模型渲染、材质贴图注入与图片板兜底
    ProceduralFurniture.tsx   # 精细化代码生成家具模型库（标注 Fabric/Wood/Body/Metal/Glass 材质名）
    proceduralTextures.ts     # Canvas 离线无缝 PBR 贴图工厂（带缓存）
    useOptionalGltf.ts        # 安全探测与加载可选 .glb 文件的 Hook
  ui/
    TopBar.tsx                # 顶部工具栏：品牌标题、视角切换、房间信息、恢复默认
    Dock.tsx                  # 右侧工作室面板：场景快选、材料库、重复次数调节、家具库、上传集成
    Uploader.tsx              # 图片上传控件：拖拽/选图、用途选择（材料/家具）、会话图库复用
    Icons.tsx                 # 统一风格线性 SVG 图标
    Toast.tsx                 # 轻量状态提示
  styles/
    tokens.css                # 颜色/字体/间距/圆角/动效令牌
    app.css                   # 全局与组件样式
```

---

## 4. 场景与几何详细设计

### 4.1 样板间坐标系与尺寸

- **坐标系**：右手系，Y 轴向上，单位为 **米（m）**
- **房间尺寸**：宽 `6.0m`（X ∈ `[-3.0, 3.0]`），深 `4.0m`（Z ∈ `[-2.0, 2.0]`），高 `2.8m`（Y ∈ `[0, 2.8]`）
- **地面**：`y = 0`，中心 `(0, 0, 0)`

### 4.2 代码房间结构（`Room.tsx`）

采用建筑样板间级细节，同时确保所有可换材质面严格按 `wall` / `floor` / `ceiling` 分类：

1. **地面（`floor`）**：`6.0 × 4.0m` 平面，`rotation={[-Math.PI/2, 0, 0]}`，接收阴影与接触阴影。
2. **四面墙体（`wall`）**：均面向室内（`THREE.FrontSide`），从而实现自动背面剔除，无论从哪个方位旋转观察都不会被近墙遮挡：
   - **北墙（后墙，z = -2.0）**：沙发主背景墙，完整墙面。
   - **西墙（左墙，x = -3.0）**：带落地采光窗框结构（窗框采用暗哑金属边框 + 室外天光背板，墙体用窗周四块拼接，UV 保持世界坐标米制连续无拉伸）。
   - **东墙（右墙，x = +3.0）**：完整侧墙，可搭配落地灯与边几区域。
   - **南墙（前墙，z = +2.0）**：完整正面墙，从默认前侧观察时自动隐形，转到房间后方时自然显现。
3. **天花板（`ceiling`）**：`y = 2.8`，法线朝下（`THREE.FrontSide`），俯视自动透视，室内仰视可见，并配简洁灯槽边线。
4. **建筑细部（非替换装饰件）**：沿底边 8cm 极简踢脚线、外廓底座收边（让剖视样板间像建筑模型底座一样完整耐看）。
5. **选中高亮**：当某表面被选中时，渲染该表面对应边缘的柔和赤陶暖棕线框（`#b85d3b`）与微弱高亮，避免破坏真实材质色相判断。

### 4.3 `room.glb` 热插拔协议

启动时异步检测 `/models/room.glb`：
- 若文件不存在或非合法 `glTF` 二进制流：静默使用代码房间。
- 若加载成功：遍历所有 `THREE.Mesh`，按名称（忽略大小写）匹配 `Wall`、`Floor`、`Ceiling`（支持前缀/完全匹配，如 `Wall`, `Wall_North`）。
- 若未同时找到 `Wall` 与 `Floor`：在浏览器控制台输出 `console.warn` 列出实际网格名称数组，并回退至代码房间。
- 若匹配成功：保留其几何体，动态将当前 `surfaceMaterial` / `surfaceUpload` 对应的材质绑定到对应网格并支持点击选中。

### 4.4 锚点与家具目录设计

默认配置 **4 个合理布局的客厅样板间锚点**（保留原方案要求的 `sofa` 靠后墙、`table` 在中部，并补充 `chair` 与 `lamp` 完善空间层次）：

| Anchor ID | 品类 | 坐标 `[x, y, z]` | 朝向 `rotationY` | 默认家具 |
| --- | --- | --- | --- | --- |
| `sofa` | `sofa` | `[0, 0, -1.28]` | `0`（朝南/+Z） | 北欧亚麻三人沙发 |
| `table` | `table` | `[0, 0, 0.25]` | `0` | 原木椭圆茶几 |
| `chair` | `chair` | `[-1.85, 0, 0.35]` | `0.62`（斜向客厅中心） | 焦糖皮艺休闲单椅 |
| `lamp` | `lamp` | `[1.95, 0, -1.25]` | `-0.45` | 建筑弧形落地灯 |

内置家具清单（全部精细几何建模，原点严格位于接触地面中心 `y = 0`）：

- **沙发（3 件）**：
  1. `sofa-nordic-linen` — 北欧亚麻三人沙发（材质：`Fabric`、`Wood`）
  2. `sofa-modular-boucle` — 意式云朵模块沙发（材质：`Fabric`、`Body`）
  3. `sofa-midcentury-leather` — 中古鞍革双人沙发（材质：`Fabric`、`Wood`、`Metal`）
- **茶几 / 桌子（3 件）**：
  1. `table-oak-oval` — 原木椭圆茶几（材质：`Wood`、`Metal`）
  2. `table-walnut-slab` — 胡桃木矮方几（材质：`Wood`、`Body`）
  3. `table-glass-chrome` — 极简玻璃金属茶几（材质：`Glass`、`Chrome` — **不含 `Fabric/Wood/Body`，用于直接展示上传贴图时的 1.2m 图片板兜底机制**）
- **单椅（2 件）**：
  1. `chair-lounge-cognac` — 中古休闲单椅（材质：`Fabric`、`Wood`）
  2. `chair-sculpted-barrel` — 弧背布艺围椅（材质：`Fabric`、`Body`）
- **落地灯（2 件）**：
  1. `lamp-arch-brass` — 拱形黄铜落地灯（材质：`Body`、`Metal`、`Fabric`）
  2. `lamp-cylinder-paper` — 和纸圆柱落地灯（材质：`Fabric`、`Wood`）

---

## 5. 数据结构与状态流转

```ts
export type SurfaceId = "wall" | "floor" | "ceiling"

export type FurnitureCategory = "sofa" | "table" | "chair" | "lamp" | "cabinet" | "bed"

export interface Anchor {
  id: string
  label: string
  category: FurnitureCategory
  position: [number, number, number]
  rotationY: number
  footprintRadius: number
}

export interface MaterialAsset {
  id: string
  name: string
  subtitle: string
  surface: SurfaceId
  color: string
  accentColor?: string
  pattern:
    | "microcement"
    | "plaster"
    | "limewash"
    | "wainscoting"
    | "oak-slats"
    | "herringbone-wood"
    | "plank-wood"
    | "terrazzo"
    | "marble-tile"
    | "matte-paint"
    | "timber-ceiling"
  mapUrl?: string
  roughness: number
  metalness: number
  bumpScale: number
  repeat: [number, number]
}

export interface FurnitureAsset {
  id: string
  name: string
  subtitle: string
  category: FurnitureCategory
  modelUrl?: string
  swatchColor: string
  secondaryColor: string
  replaceableMaterials: string[]
  dimensions: string
}

export interface UploadedImage {
  id: string
  name: string
  objectUrl: string
  width: number
  height: number
  sizeBytes: number
  createdAt: number
}

export interface FurnitureTextureReport {
  mode: "mapped" | "billboard"
  matchedMaterials: string[]
  uploadId: string
}

export type Selection =
  | { kind: "surface"; id: SurfaceId }
  | { kind: "furniture"; anchorId: string }
  | null
```

### 持久化规则（localStorage）

- **持久化字段**：`surfaceMaterial`、`furnitureChoice`、`surfaceRepeat`（仅保存内置材料调整；当某表面应用上传图时，不覆盖其 `surfaceMaterial`，而是记录在非持久化的 `surfaceUpload` 中；刷新页面后 `surfaceUpload`、`furnitureUpload`、`uploads` 均为初始空值，表面自动回到内置材料，且若要符合「上传图回到默认」预期，对曾被上传覆盖的表面可在清空时回退到默认或已选内置材料 —— 为精准匹配验收项「刷新页面，材料和家具选择仍在；上传图回到默认」，当对表面应用上传图时，同步将其 `surfaceMaterial[surface]` 记为默认内置材料 ID，或保持默认行为：用户明确选择的内置材料保留，而应用了上传图的表面刷新后恢复该表面默认内置材料）。
- Let's think one more second about that subtle case!
  - Case 1: User changes floor to Marble (`floor-marble`), uploads a custom photo to wall (`wall`). Refreshes page -> Floor is still Marble! Wall returns to default built-in wall!
  - Case 2: User changes wall to Sage Panel (`wall-sage`), then DOES NOT upload to wall. Refreshes page -> Wall is still Sage Panel!
  - Case 3: User uploads a photo to sofa (`sofa`). Refreshes page -> Sofa model choice stays persisted, uploaded photo is gone (back to sofa's built-in fabric)!
  - That satisfies BOTH "刷新页面，材料和家具选择仍在" AND "上传图回到默认" with 100% consistency!

---

## 6. 图片上传与贴图映射管线

1. **格式与大小校验**：
   - 允许 MIME：`image/jpeg`、`image/png`、`image/webp`
   - 单张上限：`8 * 1024 * 1024` 字节（8MB）
   - 异常提示清晰可读（例如文件过大或格式不支持时弹出提示，不中断当前状态）
2. **客户端压缩**：
   - 使用 `createImageBitmap`（降级 `Image`）读取尺寸
   - 若 `Math.max(width, height) > 2048`，使用 `<canvas>` 等比缩放到长边 `2048px`
   - 导出 `Blob`（保持原格式，JPEG/WebP 质量 `0.9`）并生成会话期 `URL.createObjectURL(blob)`
3. **「用作材料」流程**：
   - 目标为当前选中的表面（若当前未选中表面或选中了家具，允许用户在上传卡片里直接选择目标表面：墙面 / 地面 / 天花，默认优先当前选中表面或墙面）
   - 绑定至目标表面 `meshStandardMaterial.map`，设置 `SRGBColorSpace`、`RepeatWrapping`
   - 面板提供 `横向重复 (U)` 与 `纵向重复 (V)` 滑块 + 数字输入（范围 `0.5` ~ `12`，步长 `0.5`），实时更新 `texture.repeat.set(u, v)`
4. **「贴到家具」流程**：
   - 目标为当前选中的家具锚点（若未选中家具，提供快速选择目标锚点，默认优先当前选中家具或沙发）
   - 遍历当前家具模型所有 `THREE.Mesh` 及其材质（兼容单材质与材质数组）
   - 若 `material.name`（忽略大小写）包含 `fabric`、`wood` 或 `body`：克隆该材质，将 `map` 设为上传纹理、`color` 置白（`#ffffff` 避免底色偏色）、启用 `needsUpdate`，并记录命中材质名
   - 若遍历完毕**命中数量为 0**（例如「极简玻璃金属茶几」或无约定材质名的外部 `.glb`）：
     - 在该锚点处立一块高 `1.2m`、按图片真实纵横比计算的平面（宽度限幅 `[0.55m, 2.2m]`），双面贴图（`THREE.DoubleSide`），底部加简洁立座提示其为参考展示板
     - 在界面面板和 3D 锚点状态条中**明确注明**：「当前展示为参考图片板（该模型无 Fabric / Wood / Body 可替换材质）」
5. **会话图库复用**：
   - 上传过的图片保留在本次会话列表中，用户可一键再次应用到其他墙面、地面或家具，无需重复选择文件。

---

## 7. 界面与交互体验设计

- **整体风格**：建筑材料样本间（Architectural Material Studio），浅暖灰背景 `#eae6df` 衬托 3D 空间，浮层采用半透明暖白面板 + 1px 柔和边框，赤陶暖棕 `#b55635` 作为唯一选中与主操作强调色。
- **视口布局**：
  - 全屏 3D 舞台居中，默认右侧停靠 `340px` 宽工作室面板（支持折叠收起以全屏欣赏样板间）。
  - 顶部轻量工具栏：项目名、4 个相机视角预设（全景 / 正视客厅 / 材质近景 / 俯视平面）、快捷键提示、「恢复默认」按钮（带确认态防止误点）。
- **右侧工作室面板（`Dock`）**：
  - **区域 1：空间元素快速切换** — 墙面 / 地面 / 天花 / 沙发 / 茶几 / 单椅 / 落地灯，与 3D 点击完全双向同步。
  - **区域 2：属性与替换列表**：
    - 选中表面时：展示对应材料色卡网格（可视化预览纹理风格 + 名称 + 材质属性）；若已贴图或选中有纹理材质，提供横向/纵向重复次数微调控件。
    - 选中家具时：展示同品类家具卡片（名称、尺寸、支持贴图材质标签）；若当前已贴上传图，展示贴图绑定状态卡片（区分「已映射至材质 X」或「图片板模式」），支持一键清除贴图。
  - **区域 3：图片上传模块（`Uploader`）**：支持点击选择与拖放图片，明确切换用途「用作表面材料」或「贴到当前家具」，并展示本次会话已上传图片列表。
- **交互细节**：
  - 鼠标悬停可交互物体时指针变为 `pointer`
  - 键盘 `Esc` 取消选中，`R` 重置相机视角
  - 完整 `:focus-visible` 焦点环与 `prefers-reduced-motion` 支持

---

## 8. 验收对照清单

- [ ] `npm run dev` 后桌面 Chrome 正常打开样板间，支持拖拽旋转、滚轮缩放、右键平移
- [ ] 点击墙、地、天花有明确选中高亮；墙、地各至少 3 种（实做各 5 种）可即时切换的逼真材料
- [ ] 点击沙发、茶几（及单椅、落地灯）有选中态，每类至少 2 件可原地替换
- [ ] 上传 jpg / png / webp（<= 8MB），可「用作材料」铺到墙/地并实时调节 U/V 重复次数
- [ ] 上传图片可「贴到家具」映射到 `Fabric`/`Wood`/`Body` 材质；对无这些材质的模型（如玻璃金属茶几）自动显示 1.2m 高双面图片板，并在界面明确注明这是图片
- [ ] 刷新页面后，已选内置材料与家具保持不变；上传图片自动失效并回到内置默认状态
- [ ] 点击「恢复默认」后所有表面、家具、重复次数与上传贴图回到初始搭配
- [ ] 接入 `public/models/room.glb` 或家具 `.glb` 时仅走加载适配层，网格名不符时控制台输出实际网格名并无缝回退


---

## 9. 真实户型升级落地（基于 `IMG_8898.jpg`）

收到实际房屋户型图后，已将单间盒子样板间升级为 **1:1 真实三室两厅全屋三维模型**（总尺寸 `10.13m × 11.67m`，层高 `2.80m`），并保留全部换材、家具替换、贴图上传与 `.glb` 热插拔机制。

### 9.1 户型尺寸核对（毫米 → 米）

- **东西总宽**：北侧 `2.96 + 2.87 + 1.55 + 2.75 = 10.13m`；南侧 `6.70 + 3.43 = 10.13m`（完全闭合）
- **南北总深**：西侧 `1.89 + 1.15 + 2.34 + 4.74 + 1.55 = 11.67m`；东侧 `2.37 + 3.02 + 2.23 + 4.06 = 11.68m`
- **房间与面积**：
  - 公共区：玄关 `3.4㎡`、餐厅 `6.9㎡`、客厅含过道 `34.7㎡` → 统一归入 `客餐厅地面 (floor)`
  - 卧室区：主卧 `15.2㎡`、次卧1 `8.6㎡`、次卧2 `8.3㎡` → 统一归入 `卧室地面 (bedroomFloor)`
  - 厨卫阳台：厨房 `5.6㎡`、客卫 `3.0㎡`、主卫 `5.2㎡`、南向大阳台 `10.3㎡` → 统一归入 `厨卫阳台 (wetFloor)`
- **贴图比例一致性**：全屋所有墙体与地面均按真实世界米制（基准 `2.8m = 1 UV`）生成 UV，保证客厅、卧室、卫浴与过梁上的木纹、石纹、护墙板与上传壁纸完全等比连续无拉伸。

### 9.2 全屋交互增强

- **5 个相机视角预设**：全屋鸟瞰 / 客餐厅 / 主卧套间 / 北向次卧 / 平面俯视（平面俯视方向上北下南，与原户型图完全对应）
- **墙体模式切换**：支持「完整层高（2.8m）」与「矮墙剖视（1.38m）」一键切换；外墙采用朝室内单面渲染，任意角度旋转观察均不遮挡室内空间
- **空间标注开关**：支持一键显隐 10 个功能区名称及面积浮标
- **全屋 6 大品类 9 处家具锚点**：客厅沙发、客厅茶几、休闲单椅、落地灯、电视柜、餐厅餐桌、主卧双人床、次卧1床具、次卧2床具，全部支持原地替换与图片贴图
