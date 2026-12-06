# 外部 PBR 贴图放置说明

可将无缝材质贴图（建议 1024×1024 或 2048×2048，jpg/png/webp）放入本目录，并在 `src/catalog/materials.ts` 中配置 `mapUrl` 字段。
未配置 `mapUrl` 时，系统自动使用内置离线 Canvas PBR 程序化贴图。
