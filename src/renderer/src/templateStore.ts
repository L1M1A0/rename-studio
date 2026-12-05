import type { RenameRule } from '../../shared/types'

export interface RuleTemplate {
  id: string
  name: string
  rules: RenameRule[]
  createdAt: number
}

const KEY = 'rename-studio:templates:v1'

/** 读取全部模板（异常时返回空数组，避免启动崩溃） */
export function loadTemplates(): RuleTemplate[] {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

/** 覆盖保存全部模板 */
export function saveTemplates(templates: RuleTemplate[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(templates))
  } catch {
    // 存储不可用时静默忽略
  }
}

export function makeTemplateId(): string {
  return `tpl-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
}
