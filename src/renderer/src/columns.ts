export type ColumnKey =
  | 'mark' | 'num' | 'name' | 'newName' | 'path'
  | 'size' | 'mtime' | 'ctime' | 'ext' | 'ops'

export interface ColumnDef {
  key: ColumnKey
  label: string
  width: number
  /** 固定列不可隐藏（标记、序号、操作） */
  locked?: boolean
  /** 可排序列 */
  sortable?: boolean
}

/** 全部可用列（含元信息：大小、修改时间、创建时间、扩展名、路径） */
export const ALL_COLUMNS: ColumnDef[] = [
  { key: 'mark', label: '标记 ✓', width: 34, locked: true },
  { key: 'num', label: '#', width: 40, locked: true },
  { key: 'name', label: '原文件名', width: 200, sortable: true },
  { key: 'newName', label: '新文件名', width: 230, sortable: true },
  { key: 'path', label: '路径', width: 200, sortable: true },
  { key: 'size', label: '大小', width: 88, sortable: true },
  { key: 'mtime', label: '修改时间', width: 130, sortable: true },
  { key: 'ctime', label: '创建时间', width: 130, sortable: true },
  { key: 'ext', label: '扩展名', width: 80, sortable: true },
  { key: 'ops', label: '操作', width: 70, locked: true }
]

export const DEFAULT_VISIBLE: ColumnKey[] = [
  'mark', 'num', 'name', 'newName', 'path', 'size', 'mtime', 'ops'
]

const KEY = 'rename-studio:columns:v1'

export interface ColumnConfig {
  order: ColumnKey[]
  visible: ColumnKey[]
  widths: Partial<Record<ColumnKey, number>>
}

export function defaultConfig(): ColumnConfig {
  return {
    order: ALL_COLUMNS.map((c) => c.key),
    visible: [...DEFAULT_VISIBLE],
    widths: Object.fromEntries(ALL_COLUMNS.map((c) => [c.key, c.width]))
  }
}

export function loadConfig(): ColumnConfig {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return defaultConfig()
    const parsed = JSON.parse(raw) as ColumnConfig
    if (!parsed || !Array.isArray(parsed.order) || !Array.isArray(parsed.visible)) return defaultConfig()
    return {
      order: parsed.order,
      visible: parsed.visible,
      widths: { ...defaultConfig().widths, ...(parsed.widths || {}) }
    }
  } catch {
    return defaultConfig()
  }
}

export function saveConfig(config: ColumnConfig): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(config))
  } catch {
    // 忽略
  }
}

export function columnDef(key: ColumnKey): ColumnDef {
  return ALL_COLUMNS.find((c) => c.key === key)!
}
