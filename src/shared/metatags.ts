import type { FileItem } from './types'

/** 取路径最后一段（兼容 / 与 \，避免在渲染层引入 node:path） */
function baseOf(p: string): string {
  const parts = p.split(/[\\/]/).filter(Boolean)
  return parts[parts.length - 1] ?? p
}

/** ReNamer 日期格式符 → 输出（yyyy 年 mm 月 dd 日 hh 时 nn 分 ss 秒） */
export function formatDate(timestamp: number, format: string): string {
  const d = new Date(timestamp)
  if (Number.isNaN(d.getTime())) return ''
  const pad = (n: number, len = 2) => String(n).padStart(len, '0')
  const map: Record<string, string> = {
    yyyy: String(d.getFullYear()),
    yy: pad(d.getFullYear() % 100),
    mmmm: String(d.getMonth() + 1),
    mmm: String(d.getMonth() + 1),
    mm: pad(d.getMonth() + 1),
    m: String(d.getMonth() + 1),
    dd: pad(d.getDate()),
    d: String(d.getDate()),
    hh: pad(d.getHours()),
    h: String(d.getHours()),
    nn: pad(d.getMinutes()),
    n: String(d.getMinutes()),
    ss: pad(d.getSeconds()),
    s: String(d.getSeconds())
  }
  // 按长度降序替换，避免 yy 先于 yyyy 被替换
  const keys = Object.keys(map).sort((a, b) => b.length - a.length)
  let out = format
  // 用占位符防止替换后的内容再次被替换
  const tokens: string[] = []
  for (const key of keys) {
    const token = `\u0000${tokens.length}\u0000`
    tokens.push(map[key])
    out = out.split(key).join(token)
  }
  out = out.replace(/\u0000(\d+)\u0000/g, (_, i) => tokens[Number(i)])
  return out
}

/** 内置元标签值（不含 EXIF/音频等第三方元数据，仅文件属性） */
export function getMetaTagValue(tag: string, item: FileItem, format?: string): string {
  switch (tag) {
    case 'FileName': return item.name
    case 'BaseName': return item.base
    case 'Extension': return item.ext.replace(/^\./, '')
    case 'FilePath': return item.path
    case 'FolderName': return baseOf(item.dir)
    case 'ParentPath': return item.dir
    case 'Size': return String(item.size)
    case 'SizeBytes': return String(item.size)
    case 'SizeKB': return (item.size / 1024).toFixed(2)
    case 'SizeMB': return (item.size / 1024 / 1024).toFixed(2)
    case 'SizeGB': return (item.size / 1024 / 1024 / 1024).toFixed(2)
    case 'DateCreated': return format ? formatDate(item.ctime, format) : formatDate(item.ctime, 'yyyy-mm-dd_hhnnss')
    case 'DateModified': return format ? formatDate(item.mtime, format) : formatDate(item.mtime, 'yyyy-mm-dd_hhnnss')
    case 'DateNow': return format ? formatDate(Date.now(), format) : formatDate(Date.now(), 'yyyy-mm-dd_hhnnss')
    default: return ''
  }
}

export interface MetaTagInfo {
  tag: string
  label: string
  hasFormat: boolean
}

/** 日期时间精度预设：分隔符均使用 Windows 文件名合法字符（不含冒号） */
export interface DateFormatPreset {
  key: string
  label: string
  format: string
}

export const DATE_FORMAT_PRESETS: DateFormatPreset[] = [
  { key: 'date', label: '仅日期', format: 'yyyy-mm-dd' },
  { key: 'date-hour', label: '日期 + 时', format: 'yyyy-mm-dd_hh' },
  { key: 'date-minute', label: '日期 + 时分', format: 'yyyy-mm-dd_hhnn' },
  { key: 'date-second', label: '日期 + 时分秒', format: 'yyyy-mm-dd_hhnnss' },
  { key: 'time-second', label: '仅时分秒', format: 'hhnnss' },
  { key: 'compact', label: '紧凑日期时间', format: 'yyyymmdd_hhnnss' },
  { key: 'dash', label: '连字符日期时间', format: 'yyyy-mm-dd-hhnnss' }
]

/** 可在规则输入框中插入的元标签列表 */
export const META_TAGS: MetaTagInfo[] = [
  { tag: 'FileName', label: '文件完整名', hasFormat: false },
  { tag: 'BaseName', label: '文件基名称', hasFormat: false },
  { tag: 'Extension', label: '文件扩展名', hasFormat: false },
  { tag: 'FilePath', label: '文件完整路径', hasFormat: false },
  { tag: 'FolderName', label: '父文件夹名称', hasFormat: false },
  { tag: 'ParentPath', label: '父文件夹路径', hasFormat: false },
  { tag: 'Size', label: '文件大小（字节）', hasFormat: false },
  { tag: 'SizeKB', label: '文件大小（KB）', hasFormat: false },
  { tag: 'SizeMB', label: '文件大小（MB）', hasFormat: false },
  { tag: 'DateModified', label: '修改日期/时间', hasFormat: true },
  { tag: 'DateCreated', label: '创建日期/时间', hasFormat: true },
  { tag: 'DateNow', label: '当前日期/时间', hasFormat: true }
]

/** 日期类元标签（点击后展开精度选择） */
export const DATE_TAGS = new Set(['DateModified', 'DateCreated', 'DateNow'])

/** 替换字符串中形如 %:Tag:format: 的元标签 */
export function resolveMetaTags(template: string, item: FileItem): string {
  if (!template || !template.includes('%:')) return template
  // %:Tag:format: 或 %:Tag:
  return template.replace(/%:([A-Za-z]+):([^:%]*):?/g, (match, tag: string, format: string) => {
    const value = getMetaTagValue(tag, item, format || undefined)
    return value !== '' ? value : match
  })
}
