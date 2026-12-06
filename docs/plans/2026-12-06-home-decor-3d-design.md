# 装修 3D 展示方案

日期：2026-12-06  
项目：`~/Projects/home-decor-3d`  
状态：方案，待实现

## 目标

在浏览器里打开一套样板间。用户可以：

- 旋转、缩放、平移查看房间
- 更换墙面、地面等装修材料
- 更换沙发、桌椅等家具
- 上传自己的图片，当作材料，或贴到当前家具上

## 第一版范围

做这些：

1. 一个样板间场景。先用代码搭盒子房间，之后换成 Blender 导出的 `room.glb`。
2. 内置材料库：墙面、地面各至少 3 种。
3. 内置家具：至少沙发、桌子两个品类，每类 2 件。先用简单几何体，之后换成 `.glb`。
4. 点选墙、地或家具，再点材料或家具完成替换。
5. 上传 jpg / png / webp，单张不超过 8MB。
   - 「用作材料」：铺到当前选中的墙或地面，可调重复次数。
   - 「贴到家具」：铺到当前家具模型里名为 Fabric、Wood、Body 的材质。
   - 模型上没有这些材质时，在该家具位置立一块图片板，界面注明这是图片。
6. 当前材料和家具选择记在 localStorage，刷新后还在。
7. 上传的图片只在本次打开期间有效，刷新后回到内置材料。

先留到以后：

- 账号、服务器、云端保存
- 单张照片自动变成三维家具
- 户型编辑、改墙、量尺、报价
- 移动端精细适配（桌面浏览器优先，页面能看即可）

## 技术选型

- Vite + React + TypeScript
- Three.js、`@react-three/fiber`、`@react-three/drei`
- zustand 保存当前选择
- 模型格式：glTF 2.0 的 `.glb`
- 无后端

本地需要 Node.js 22 LTS。家具和房间模型用 Blender 导出，第一版代码不依赖这些文件也能跑。

起步命令（在项目根目录执行）：

```bash
npm create vite@latest . -- --template react-ts
npm install three @react-three/fiber @react-three/drei zustand
npm install -D @types/three
```

## 用户操作

1. 打开页面，看到样板间。鼠标拖拽旋转，滚轮缩放。
2. 点击墙或地面，该面高亮，材料面板打开。
3. 点击一种材料，表面马上换贴图。
4. 点击一件家具，家具面板打开。点击另一件同类家具后，原位置换成新模型。
5. 点「上传图片」，选择用途：材料，或贴到当前家具。
6. 点「恢复默认」回到初始样板间。

## 场景约定

房间先用代码生成，尺寸约宽 6m、深 4m、高 2.8m。地面在 y = 0，房间中心在原点。

可替换表面：

| id | 说明 |
| --- | --- |
| wall | 墙 |
| floor | 地面 |
| ceiling | 天花，第一版可以只留白 |

以后换成 `public/models/room.glb` 时，网格命名使用 `Wall`、`Floor`、`Ceiling`。加载时按名字绑定。名字对不上就继续用代码房间，并在控制台写出实际网格名。

家具放在锚点上。锚点先写在代码里。

```ts
type Anchor = {
  id: string
  category: "sofa" | "table" | "chair" | "lamp" | "cabinet" | "bed"
  position: [number, number, number]
  rotationY: number
}
```

默认两个锚点：`sofa` 靠一面墙，`table` 在房间中部。

## 数据

```ts
type SurfaceId = "wall" | "floor" | "ceiling"

type MaterialAsset = {
  id: string
  name: string
  surface: SurfaceId
  color: string
  mapUrl?: string
  roughness: number
  metalness: number
  repeat: [number, number]
}

type FurnitureAsset = {
  id: string
  name: string
  category: Anchor["category"]
  modelUrl?: string
}

type DecorState = {
  selected:
    | { kind: "surface"; id: SurfaceId }
    | { kind: "furniture"; anchorId: string }
    | null
  surfaceMaterial: Record<SurfaceId, string>
  furnitureChoice: Record<string, string>
  uploads: Record<string, string>
}
```

- `surfaceMaterial` 的值是材料 id，或上传图的 id。
- `furnitureChoice` 是锚点 id 到家具 id。
- `uploads` 是上传 id 到本次会话的 object URL。
- 材料目录放 `src/catalog/materials.ts`，家具目录放 `src/catalog/furniture.ts`。
- 没有下载贴图时，用三种明显不同的颜色把更换流程跑通。

## 上传

- `accept="image/jpeg,image/png,image/webp"`
- 用 canvas 把长边压到 2048 以内，再 `URL.createObjectURL`
- 材料赋给 `meshStandardMaterial.map`，重复次数用面板上的两个数字
- 家具遍历模型材质，名字包含 `Fabric`、`Wood`、`Body`（忽略大小写）的赋上这张图
- 一个都匹配不到时，在锚点放一个高 1.2m 的平面，双面贴这张图

## 目录

```
docs/plans/2026-12-06-home-decor-3d-design.md
public/models/          # room.glb、家具 glb，可后补
public/textures/
src/main.tsx
src/App.tsx
src/scene/RoomScene.tsx
src/scene/Room.tsx
src/scene/FurnitureSlot.tsx
src/catalog/materials.ts
src/catalog/furniture.ts
src/store/useDecorStore.ts
src/ui/Dock.tsx
src/ui/Uploader.tsx
```

`RoomScene` 负责 Canvas、灯光、接触阴影、OrbitControls。`Dock` 负责分类和缩略图。选择只通过 zustand store 修改。

## 灯光

- 环境光，强度约 0.4
- 一盏方向光从斜上方打下，并投射阴影
- 以后有 HDRI 时用它做环境反射；没有就只用这两盏光

## Blender 导出

素材后补时按这个约定：

- 单位用米，Y 轴向上
- 房间原点在地面中心
- 家具原点在接触地面的那一点
- 可换材质命名为 Fabric、Wood、Metal、Body
- 导出 glTF 2.0 Binary（`.glb`）
- 贴图用 1024 或 2048

免费素材：Poly Haven、ambientCG、Sketchfab 里可下载的 glTF。

## 实现顺序

1. Vite + R3F 空场景，能旋转能缩放。
2. 盒子房间，点击墙或地面有选中态。
3. 材料目录点击后换颜色或贴图，选择写入 localStorage。
4. 两个锚点摆上可替换家具。
5. 上传图片并铺到当前表面。
6. 上传图片铺到家具材质；没有可替换材质时显示图片板。
7. 恢复默认。接入真正的 glb 时只替换加载，交互保持不变。

## 验收

- `npm run dev` 后，桌面 Chrome 能打开样板间并旋转缩放
- 墙、地各能换成至少 3 种外观
- 沙发、桌子各能换成另一件
- 上传一张图后，当前墙面或当前家具立刻使用这张图
- 刷新页面，材料和家具选择仍在；上传图回到默认
- 点恢复默认后回到初始搭配

## 实现时请守住的边界

先让盒子房间的更换和上传跑通，再引入 Blender 模型。模型网格名按上文约定。一张照片在第一版只做贴图或图片板。
