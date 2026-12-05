import type { FileItem, PreviewItem, RenameRule, Occurrence } from './types'
import { resolveMetaTags, formatDate as formatDateLocal } from './metatags'

/** 拆分文件名为主名和扩展名（隐藏文件如 .gitignore 视为无扩展名） */
export function splitName(name: string): { base: string; ext: string } {
  const dot = name.lastIndexOf('.')
  if (dot > 0) return { base: name.slice(0, dot), ext: name.slice(dot) }
  return { base: name, ext: '' }
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/** 通配符 * ? [ ] → 正则，并记录 $1.. 反向引用 */
function wildcardToRegExp(pattern: string, wholeWords: boolean): string {
  let out = ''
  for (let i = 0; i < pattern.length; i++) {
    const c = pattern[i]
    if (c === '*') out += '(.*)'
    else if (c === '?') out += '(.)'
    else if (c === '[') {
      const end = pattern.indexOf(']', i)
      if (end > i) {
        out += `(${pattern.slice(i, end + 1)})`
        i = end
      } else out += '\\['
    } else out += escapeRegExp(c)
  }
  if (wholeWords) out = `\\b${out}\\b`
  return out
}

/** 大小写：模仿 ReNamer 各模式 */
function applyCase(base: string, mode: string): string {
  switch (mode) {
    case 'lower': return base.toLowerCase()
    case 'upper': return base.toUpperCase()
    case 'capitalize': return base.replace(/\b([a-z])/gi, (_, c: string) => c.toUpperCase())
    case 'first': return base.charAt(0).toUpperCase() + base.slice(1)
    case 'invert': return base.split('').map((c) => (c === c.toUpperCase() ? c.toLowerCase() : c.toUpperCase())).join('')
    default: return base
  }
}

/** 替换出现次数：all / first / last */
function replaceOccurrences(text: string, needle: string, replacement: string, occ: Occurrence, caseSensitive: boolean): string {
  if (!needle) return text
  const flags = caseSensitive ? 'g' : 'gi'
  const re = new RegExp(escapeRegExp(needle), flags)
  const matches = [...text.matchAll(re)]
  if (matches.length === 0) return text
  const targets = occ === 'all' ? matches : occ === 'first' ? [matches[0]] : [matches[matches.length - 1]]
  // 从后往前替换，避免索引偏移
  for (let i = targets.length - 1; i >= 0; i--) {
    const m = targets[i]
    const start = m.index!
    text = text.slice(0, start) + replacement + text.slice(start + m[0].length)
  }
  return text
}

/** 在某位置插入文本（position 为字符索引，负数表示从末尾算） */
function insertAt(text: string, pos: number, value: string): string {
  let p = pos
  if (p < 0) p = Math.max(0, text.length + p + 1)
  p = Math.max(0, Math.min(text.length, p))
  return text.slice(0, p) + value + text.slice(p)
}

/** 数字系统：数字 / 字母 / 自定义 */
function serializeNumber(value: number, system: string, custom: string): string {
  if (system === 'numbers') return String(value)
  if (system === 'letters-lower' || system === 'letters-upper') {
    let n = value
    let s = ''
    const alphabet = 'abcdefghijklmnopqrstuvwxyz'
    do {
      s = alphabet[(n - 1) % 26] + s
      n = Math.floor((n - 1) / 26)
    } while (n > 0)
    return system === 'letters-upper' ? s.toUpperCase() : s
  }
  if (system === 'custom' && custom) {
    const chars = custom.split('')
    return chars[(value - 1) % chars.length] + String(Math.floor((value - 1) / chars.length) + 1)
  }
  return String(value)
}

function randomString(length: number, digits: boolean, letters: boolean, userDefined: boolean, chars: string): string {
  let pool = ''
  if (digits) pool += '0123456789'
  if (letters) pool += 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ'
  if (userDefined) pool += chars
  if (!pool) pool = '0123456789'
  let out = ''
  for (let i = 0; i < length; i++) out += pool[Math.floor(Math.random() * pool.length)]
  return out
}

/** 应用单条规则，返回新的 { base, ext } */
function applyRule(
  current: { base: string; ext: string },
  rule: RenameRule,
  ctx: { item: FileItem; index: number; items: FileItem[] }
): { base: string; ext: string } {
  const meta = (text: string) => resolveMetaTags(text, ctx.item)
  let base = current.base
  let ext = current.ext
  const useBase = () => base
  const setBase = (v: string) => { base = v }

  switch (rule.type) {
    case 'replace': {
      const find = meta(rule.find ?? '')
      if (!find) break
      const to = meta(rule.replacement ?? '')
      const occ = rule.occurrences ?? 'all'
      if (rule.useWildcards) {
        const re = new RegExp(wildcardToRegExp(find, !!rule.wholeWords), rule.caseSensitive ? 'g' : 'gi')
        // 通配符替换（$n 反向引用）
        if (occ === 'all') base = base.replace(re, to)
        else {
          const matches = [...base.matchAll(re)]
          if (matches.length) {
            const m = occ === 'first' ? matches[0] : matches[matches.length - 1]
            base = base.slice(0, m.index!) + m[0].replace(new RegExp(wildcardToRegExp(find, !!rule.wholeWords), rule.caseSensitive ? '' : 'i'), to) + base.slice(m.index! + m[0].length)
          }
        }
      } else {
        base = replaceOccurrences(base, find, to, occ, !!rule.caseSensitive)
      }
      break
    }
    case 'insert': {
      const text = meta(rule.text ?? '')
      const where = rule.where ?? 'prefix'
      switch (where) {
        case 'prefix': base = text + base; break
        case 'suffix': base = base + text; break
        case 'replace': base = text; break
        case 'position': base = insertAt(base, rule.position ?? 0, text); break
        case 'after': {
          const anchor = meta(rule.anchorText ?? '')
          const idx = rule.rightToLeft ? base.lastIndexOf(anchor) : base.indexOf(anchor)
          base = idx < 0 ? base : insertAt(base, idx + anchor.length, text)
          break
        }
        case 'before': {
          const anchor = meta(rule.anchorText ?? '')
          const idx = rule.rightToLeft ? base.lastIndexOf(anchor) : base.indexOf(anchor)
          base = idx < 0 ? base : insertAt(base, idx, text)
          break
        }
      }
      break
    }
    case 'delete': {
      const delim = rule.deleteFromValue ?? ''
      const fromIdx = rule.deleteFrom === 'delimiter'
        ? base.indexOf(delim)
        : Math.max(0, parseInt(rule.deleteFromValue ?? '0', 10) || 0)
      if (fromIdx < 0) break
      let endIdx = base.length
      if (rule.deleteTo === 'count') {
        endIdx = fromIdx + (parseInt(rule.deleteToValue ?? '0', 10) || 0)
      } else if (rule.deleteTo === 'delimiter') {
        const d = base.indexOf(rule.deleteToValue ?? '', fromIdx + 1)
        if (d >= 0) endIdx = rule.leaveDelimiter ? d : d + (rule.deleteToValue ?? '').length
      } else if (rule.deleteTo === 'position') {
        endIdx = parseInt(rule.deleteToValue ?? '0', 10) || 0
      }
      base = base.slice(0, fromIdx) + base.slice(Math.max(fromIdx, endIdx))
      break
    }
    case 'remove': {
      const target = meta(rule.find ?? '')
      if (!target) break
      const occ = rule.occurrences ?? 'all'
      if (rule.useWildcards) {
        const re = new RegExp(wildcardToRegExp(target, !!rule.wholeWords), rule.caseSensitive ? 'g' : 'gi')
        base = occ === 'all' ? base.replace(re, '') : base.replace(re, '')
      } else {
        base = replaceOccurrences(base, target, '', occ, !!rule.caseSensitive)
      }
      break
    }
    case 'strip': {
      let charsToStrip = ''
      if (rule.stripLetters) charsToStrip += 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ'
      if (rule.stripDigits) charsToStrip += '0123456789'
      if (rule.stripSymbols) charsToStrip += '!@#$%^&*()-_=+[]{};:\'",.<>/?\\|`~'
      if (rule.stripBrackets) charsToStrip += '()[]{}<>'
      if (rule.stripUserDefined) charsToStrip += rule.stripChars ?? ''
      if (!charsToStrip) break
      const where = rule.stripWhere ?? 'everywhere'
      const escaped = escapeRegExp(charsToStrip)
      const re = new RegExp(`[${escaped}]`, 'g')
      if (where === 'leading') {
        const lead = new RegExp(`^[${escaped}]+`)
        base = base.replace(lead, '')
      } else if (where === 'trailing') {
        const trail = new RegExp(`[${escaped}]+$`)
        base = base.replace(trail, '')
      } else {
        base = base.replace(re, '')
      }
      break
    }
    case 'case': {
      base = applyCase(base, rule.caseMode ?? 'none')
      const extMode = rule.caseExtMode ?? 'none'
      if (extMode === 'lower') ext = ext.toLowerCase()
      else if (extMode === 'upper') ext = ext.toUpperCase()
      break
    }
    case 'padding': {
      let b = base
      // 数字补零：找到连续数字段
      if ((rule.padZeroLength ?? 0) > 0) {
        b = b.replace(/\d+/g, (num) => num.padStart(rule.padZeroLength!, '0'))
      }
      if (rule.padRemoveZero) {
        b = b.replace(/\b0+(\d)/g, '$1')
      }
      if ((rule.padTextLength ?? 0) > 0) {
        const padChar = (rule.padTextChar ?? ' ').charAt(0) || ' '
        const need = Math.max(0, rule.padTextLength! - b.length)
        const pad = padChar.repeat(need)
        b = rule.padSide === 'right' ? b + pad : pad + b
      }
      base = b
      break
    }
    case 'serialize': {
      const start = rule.serStart ?? 1
      const step = rule.serStep ?? 1
      const repeat = Math.max(1, rule.serRepeat ?? 1)
      let value = start + Math.floor(ctx.index / repeat) * step
      // 重置逻辑：按文件夹或间隔重置
      if (rule.serResetOnFolder && ctx.index > 0) {
        const prev = ctx.items[ctx.index - 1]
        if (prev && prev.dir !== ctx.item.dir) value = start
      }
      if ((rule.serResetEvery ?? 0) > 0 && ctx.index > 0 && ctx.index % rule.serResetEvery! === 0) {
        value = start
      }
      let token = serializeNumber(value, rule.serSystem ?? 'numbers', rule.serCustom ?? '')
      if ((rule.serPad ?? 0) > 0 && /^\d+$/.test(token)) token = token.padStart(rule.serPad!, '0')
      const pattern = rule.text ?? '{n}'
      const rendered = pattern.includes('{n}') ? pattern.replace(/\{n\}/g, token) : token
      const where = rule.serWhere ?? 'prefix'
      switch (where) {
        case 'prefix': base = rendered + base; break
        case 'suffix': base = base + rendered; break
        case 'replace': base = rendered; break
        case 'position': base = insertAt(base, rule.serPosition ?? 0, rendered); break
        case 'after': {
          const anchor = rule.anchorText ?? ''
          const idx = base.indexOf(anchor)
          base = idx < 0 ? base : insertAt(base, idx + anchor.length, rendered)
          break
        }
        case 'before': {
          const anchor = rule.anchorText ?? ''
          const idx = base.indexOf(anchor)
          base = idx < 0 ? base : insertAt(base, idx, rendered)
          break
        }
      }
      break
    }
    case 'regex': {
      const pattern = meta(rule.pattern ?? '')
      if (!pattern) break
      try {
        const re = new RegExp(pattern, rule.regexCaseSensitive ? 'g' : 'gi')
        base = base.replace(re, meta(rule.regexReplacement ?? ''))
      } catch {
        // 无效正则：忽略
      }
      break
    }
    case 'extension': {
      let target = (rule.newExt ?? '').trim().replace(/^\.+/, '').replace(/[\\/:*?"<>|]/g, '')
      if (rule.extAppend) {
        target = target ? `${current.ext.replace(/^\./, '')}.${target}` : current.ext.replace(/^\./, '')
      }
      ext = target ? `.${target}` : ''
      break
    }
    case 'cleanup': {
      let b = base
      if (rule.cleanNormalizeSpaces) b = b.replace(/\s+/g, ' ').trim()
      if (rule.cleanSpaceBeforeCapitals) b = b.replace(/([a-z])([A-Z])/g, '$1 $2')
      if (rule.cleanReplaceWithSpace) {
        const chars = escapeRegExp(rule.cleanReplaceWithSpace)
        b = b.replace(new RegExp(`[${chars}]`, 'g'), ' ')
      }
      if (rule.cleanFixSpaces) {
        b = b.replace(/\s+/g, ' ').trim()
        b = b.replace(/\s+([.,])/g, '$1')
      }
      if (rule.cleanRemoveBrackets) b = b.replace(/\s*[\[\(（][^\]\)）]*[\]\)）]\s*/g, ' ')
      if (rule.cleanSkipVersions) {
        // 版本号 1.2.3 中的点不改（本实现不改动，保留占位）
      }
      base = b
      break
    }
    case 'rearrange': {
      const template = meta(rule.rearrangeTemplate ?? '')
      if (!template) break
      let parts: string[] = []
      const mode = rule.rearrangeMode ?? 'delimiters'
      if (mode === 'delimiters') {
        const delims = rule.delimiters ?? '_'
        parts = base.split(new RegExp(`[${escapeRegExp(delims)}]+`)).filter(Boolean)
      } else if (mode === 'positions') {
        const positions = (rule.delimiters ?? '').split(',').map((s) => parseInt(s.trim(), 10)).filter((n) => !Number.isNaN(n))
        let last = 0
        for (const p of positions) {
          if (p > last && p <= base.length) { parts.push(base.slice(last, p)); last = p }
        }
        parts.push(base.slice(last))
      } else {
        // exact：按分隔符序列精确切分
        const delims = rule.delimiters ?? '_'
        parts = base.split(delims).filter(Boolean)
      }
      if (rule.rearrangeRightToLeft) parts = parts.reverse()
      base = template.replace(/\{(\d+)\}/g, (_, i: string) => parts[parseInt(i, 10) - 1] ?? '')
      break
    }
    case 'randomize': {
      const value = randomString(
        Math.max(1, rule.randLength ?? 5),
        !!rule.randDigits, !!rule.randLetters, !!rule.randUserDefined, rule.randChars ?? ''
      )
      const where = rule.randWhere ?? 'prefix'
      switch (where) {
        case 'prefix': base = value + base; break
        case 'suffix': base = base + value; break
        case 'replace': base = value; break
        case 'position': base = insertAt(base, rule.randPosition ?? 0, value); break
      }
      break
    }
    case 'reformatdate': {
      // 在文件名中查找日期格式并转换，如 2024-01-02 → 20240102
      const inputFormats = (rule.dateInputFormats ?? 'yyyy-mm-dd').split('\n').filter(Boolean)
      const output = rule.dateOutputFormat ?? 'yyyy-mm-dd'
      for (const fmt of inputFormats) {
        // 构造匹配正则：yyyy→\d{4}, mm→\d{2}, dd→\d{2}
        let pattern = escapeRegExp(fmt)
        pattern = pattern.replace(/yyyy|mm|dd|hh|nn|ss/g, (m) => `\\d{${m.length === 4 ? 4 : 2}}`)
        const re = new RegExp(pattern, 'g')
        const matches = [...base.matchAll(re)]
        if (matches.length === 0) continue
        for (let i = matches.length - 1; i >= 0; i--) {
          const m = matches[i]
          const raw = m[0]
          // 解析出日期各部分
          const parts: Record<string, string> = {}
          let ri = 0, pi = 0
          while (pi < fmt.length && ri < raw.length) {
            const token = ['yyyy', 'mm', 'dd', 'hh', 'nn', 'ss'].find((t) => fmt.slice(pi, pi + t.length) === t)
            if (token) {
              const len = token === 'yyyy' ? 4 : 2
              parts[token] = raw.slice(ri, ri + len)
              pi += token.length; ri += len
            } else { pi++; ri++ }
          }
          const d = new Date(
            Number(parts.yyyy ?? '1970'), Number(parts.mm ?? '1') - 1, Number(parts.dd ?? '1'),
            Number(parts.hh ?? '0'), Number(parts.nn ?? '0'), Number(parts.ss ?? '0')
          )
          const converted = formatDateLocal(d.getTime(), output)
          if (converted) base = base.slice(0, m.index!) + converted + base.slice(m.index! + raw.length)
        }
        break
      }
      break
    }
    case 'translit': {
      const table = (rule.translitTable ?? '').split('\n')
      const map = new Map<string, string>()
      for (const line of table) {
        const [from, to] = line.split('=')
        if (from && to !== undefined) map.set(rule.translitForward ? from.trim() : to.trim(), rule.translitForward ? to.trim() : from.trim())
      }
      if (map.size === 0) break
      base = base.split('').map((c) => map.get(c) ?? c).join('')
      break
    }
    case 'userinput': {
      const lines = (rule.userNames ?? '').split('\n').filter((l) => l.trim() !== '')
      const name = lines[ctx.index] ?? ''
      if (!name) break
      const where = rule.userWhere ?? 'replace'
      if (where === 'replace') base = name
      else if (where === 'front') base = name + base
      else base = base + name
      break
    }
  }

  // 忽略扩展名选项（默认行为即只处理主名；此字段用于将来扩展）
  void useBase
  return { base, ext }
}

/** 按顺序应用所有启用的规则 */
export function computeNewName(item: FileItem, index: number, rules: RenameRule[], items: FileItem[]): string {
  let current = splitName(item.name)
  for (const rule of rules) {
    if (!rule.enabled) continue
    current = applyRule(current, rule, { item, index, items })
  }
  const base = current.base.trim().replace(/\.+$/, '')
  return `${base}${current.ext}`
}

const WINDOWS_RESERVED = /^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(\..*)?$/i
/** Windows 不允许：\ / : * ? " < > | 及控制字符 */
const ILLEGAL_CHARS_WIN = /[\\/:*?"<>|\x00-\x1F]/
/** macOS 不允许：/ 及 NUL（其余字符 Finder 层会转义显示，文件系统允许） */
const ILLEGAL_CHARS_MAC = /[\/\x00]/

/** platform: 传入 Node 的 process.platform，用于按系统校验文件名 */
export function validateName(name: string, platform: string = 'win32'): string | null {
  if (!name || name === '.' || name === '..') return '新文件名为空或无效'
  const isMac = platform === 'darwin'
  if (isMac ? ILLEGAL_CHARS_MAC.test(name) : ILLEGAL_CHARS_WIN.test(name)) {
    return isMac ? '文件名含非法字符（/ 或空字符）' : '文件名含非法字符（\\ / : * ? " < > |）'
  }
  if (!isMac && WINDOWS_RESERVED.test(name)) return '文件名是系统保留名称'
  if (name.length > 255) return '文件名过长（超过 255 字符）'
  return null
}

/** 分析整批文件的重命名结果（只处理标记项） */
export function analyzeRenames(items: FileItem[], rules: RenameRule[], platform: string = 'win32'): PreviewItem[] {
  const nameCount = new Map<string, number>()
  const previews: PreviewItem[] = items.map((item, index) => {
    const newName = item.manualName !== null ? item.manualName : computeNewName(item, index, rules, items)
    nameCount.set(newName, (nameCount.get(newName) ?? 0) + 1)
    return { item, newName, changed: newName !== item.name, error: null }
  })
  for (const preview of previews) {
    const error = validateName(preview.newName, platform)
    if (error) { preview.error = error; continue }
    if (!preview.item.marked) continue
    if ((nameCount.get(preview.newName) ?? 0) > 1) {
      // 仅当同名项都标记为待重命名时才算冲突
      const markedSame = previews.filter((p) => p.newName === preview.newName && p.item.marked)
      if (markedSame.length > 1) preview.error = '批量内有其他文件重名'
    }
  }
  return previews
}
