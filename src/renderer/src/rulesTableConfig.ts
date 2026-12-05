/**
 * 规则表布局配置：
 * 前三列固定宽度（# / 选中删除 / 启用禁用），
 * 后续列（规则 / 说明 / 操作）宽度可自由拖拽；
 * 规则区高度可拖拽调整。全部持久化到 localStorage。
 */

export type RuleColumnKey = 'num' | 'selected' | 'enabled' | 'type' | 'desc' | 'ops'

export interface RuleColumnDef {
  key: RuleColumnKey
  label: string
  /** 固定列宽（不可拖拽）；undefined 表示可拖拽 */
  fixedWidth?: number
  defaultWidth: number
  minWidth: number
}

export const RULE_COLUMNS: RuleColumnDef[] = [
  { key: 'num', label: '#', fixedWidth: 40, defaultWidth: 40, minWidth: 40 },
  { key: 'selected', label: '选中删除', fixedWidth: 72, defaultWidth: 72, minWidth: 72 },
  { key: 'enabled', label: '启用/禁用', fixedWidth: 76, defaultWidth: 76, minWidth: 76 },
  { key: 'type', label: '规则', defaultWidth: 130, minWidth: 60 },
  { key: 'desc', label: '说明', defaultWidth: 260, minWidth: 80 },
  { key: 'ops', label: '操作', defaultWidth: 140, minWidth: 90 }
]

export interface RulesTableConfig {
  widths: Partial<Record<RuleColumnKey, number>>
  /** 规则区高度（px） */
  panelHeight: number
}

const KEY = 'rename-studio:rules-table:v1'
export const DEFAULT_PANEL_HEIGHT = 300
export const MIN_PANEL_HEIGHT = 120

export function defaultRulesTableConfig(): RulesTableConfig {
  return {
    widths: Object.fromEntries(
      RULE_COLUMNS.filter((c) => !c.fixedWidth).map((c) => [c.key, c.defaultWidth])
    ),
    panelHeight: DEFAULT_PANEL_HEIGHT
  }
}

export function loadRulesTableConfig(): RulesTableConfig {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return defaultRulesTableConfig()
    const parsed = JSON.parse(raw) as RulesTableConfig
    const base = defaultRulesTableConfig()
    return {
      widths: { ...base.widths, ...(parsed.widths || {}) },
      panelHeight: typeof parsed.panelHeight === 'number' && parsed.panelHeight >= MIN_PANEL_HEIGHT
        ? parsed.panelHeight
        : base.panelHeight
    }
  } catch {
    return defaultRulesTableConfig()
  }
}

export function saveRulesTableConfig(config: RulesTableConfig): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(config))
  } catch {
    // 忽略
  }
}

export function ruleColumnDef(key: RuleColumnKey): RuleColumnDef {
  return RULE_COLUMNS.find((c) => c.key === key)!
}

/** 获取列宽：固定列取固定值，可拖拽列取配置值 */
export function ruleColWidth(key: RuleColumnKey, config: RulesTableConfig): number {
  const def = ruleColumnDef(key)
  return def.fixedWidth ?? config.widths[key] ?? def.defaultWidth
}
