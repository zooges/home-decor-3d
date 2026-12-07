export type RenderSeriesId = 'morning' | 'daylight'

export interface StudioRenderItem {
  id: string
  series: RenderSeriesId
  seriesLabel: string
  title: string
  subtitle: string
  meta: string
  url: string
  thumbUrl: string
}

export const RENDER_SERIES_FILTERS: Array<{ id: 'all' | RenderSeriesId; label: string }> = [
  { id: 'all', label: '全部渲染' },
  { id: 'morning', label: '晨读系列' },
  { id: 'daylight', label: '窗光系列' },
]

export const STUDIO_RENDERS: StudioRenderItem[] = [
  {
    id: 'morning-living',
    series: 'morning',
    seriesLabel: '晨读系列',
    title: '客餐厅 · 晨读全景',
    subtitle: '日间南向窗光斜落客厅地毯，搭配橄榄枝圆茶几、晨间餐桌与和纸落地灯',
    meta: 'Cycles 路径追踪 · 2160×1440',
    url: '/renders/morning-living.jpg',
    thumbUrl: '/renders/morning-living-thumb.jpg',
  },
  {
    id: 'morning-coffee-olive',
    series: 'morning',
    seriesLabel: '晨读系列',
    title: '茶几特写 · 橄榄枝与陶杯',
    subtitle: '灰釉陶瓶斜插橄榄枝、铁斑青瓷茶杯碟与双册布面精装书，已同步至 3D 实时场景',
    meta: 'Cycles 路径追踪 · 桌面微距',
    url: '/renders/morning-coffee-olive.jpg',
    thumbUrl: '/renders/morning-coffee-olive-thumb.jpg',
  },
  {
    id: 'morning-dining',
    series: 'morning',
    seriesLabel: '晨读系列',
    title: '餐桌特写 · 晨间摆设',
    subtitle: '水洗亚麻条纹桌旗、竖纹玻璃水壶与水杯、粗陶蜜橘果盘及双人餐具，已同步至 3D 实时场景',
    meta: 'Cycles 路径追踪 · 沙发后餐区',
    url: '/renders/morning-dining.jpg',
    thumbUrl: '/renders/morning-dining-thumb.jpg',
  },
  {
    id: 'daylight-living',
    series: 'daylight',
    seriesLabel: '窗光系列',
    title: '客餐厅 · 南向窗光全景',
    subtitle: '自然光影通透贯穿 34.7㎡ 南向横厅，真实还原 2.90m 净高与宽裕走道尺度',
    meta: 'Cycles 路径追踪 · 1920×1280',
    url: '/renders/daylight-living.jpg',
    thumbUrl: '/renders/daylight-living-thumb.jpg',
  },
  {
    id: 'daylight-coffee-detail',
    series: 'daylight',
    seriesLabel: '窗光系列',
    title: '茶几与布艺材质细节',
    subtitle: '大理石茶几倒角质感、燕麦粗亚麻滚边沙发与编织毛毯的自然织物肌理',
    meta: 'Cycles 路径追踪 · 材质细节',
    url: '/renders/daylight-coffee-detail.jpg',
    thumbUrl: '/renders/daylight-coffee-detail-thumb.jpg',
  },
]
