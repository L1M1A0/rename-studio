import type { RenameRule, RuleType } from './types'

/** ReNamer 中文规则名（对照原软件语言包） */
export const RULE_LABELS: Record<RuleType, string> = {
  replace: '替换',
  insert: '插入',
  delete: '删除',
  remove: '移除',
  strip: '去除',
  case: '大小写',
  padding: '填充',
  serialize: '序列化',
  regex: '正则',
  extension: '扩展名',
  cleanup: '清理',
  rearrange: '重排',
  randomize: '随机化',
  reformatdate: '日期格式重转',
  translit: '音译',
  userinput: '用户输入'
}

/** 规则说明文字（对照原软件描述） */
export const RULE_DESCRIPTIONS: Record<RuleType, string> = {
  replace: '使用此规则替换文件名中的指定文本。',
  insert: '使用此规则插入文字到文件名。',
  delete: '使用此规则从文件名中删除部分文字。',
  remove: '使用此规则移除文件名中的指定文本。',
  strip: '使用此规则来从文件名中移除指定的字符。',
  case: '使用此规则更改文件名的大小写。',
  padding: '使用此规则添加或移除数字序列中填充字符。',
  serialize: '使用此规则来对文件名序列化（添加增量数）。',
  regex: '使用此规则来使用正则表达式替换文件名中的指定文本。',
  extension: '使用此规则更改文件名后缀。',
  cleanup: '使用此规则清除文件名。',
  rearrange: '使用此规则来分割文件名部分并以新的模式重排。',
  randomize: '使用此规则来向文件名中插入随机字符序列。',
  reformatdate: '使用此规则来更改文件名中日期 / 时间格式。',
  translit: '使用此规则来转换文件名的音译到另一个语言。',
  userinput: '使用此规则来添加文件名到文本指定行。'
}

const BASE = { enabled: true, skipExtension: true }

/** 创建一条带默认配置的规则 */
export function makeRule(type: RuleType): RenameRule {
  const base = { id: `rule-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, ...BASE, type }
  switch (type) {
    case 'replace': return { ...base, find: '', replacement: '', occurrences: 'all', caseSensitive: false, useWildcards: false, wholeWords: false }
    case 'insert': return { ...base, text: '', where: 'prefix', position: 0, anchorText: '', rightToLeft: false }
    case 'delete': return { ...base, deleteFrom: 'position', deleteFromValue: '0', deleteTo: 'end', deleteToValue: '', leaveDelimiter: false }
    case 'remove': return { ...base, find: '', occurrences: 'all', caseSensitive: false, useWildcards: false }
    case 'strip': return { ...base, stripLetters: false, stripDigits: false, stripSymbols: false, stripBrackets: false, stripUserDefined: false, stripChars: '', stripWhere: 'everywhere' }
    case 'case': return { ...base, caseMode: 'lower', caseExtMode: 'none' }
    case 'padding': return { ...base, padZeroLength: 0, padRemoveZero: false, padTextLength: 0, padTextChar: ' ', padSide: 'left' }
    case 'serialize': return { ...base, serStart: 1, serStep: 1, serRepeat: 1, serPad: 0, serSystem: 'numbers', serWhere: 'prefix', text: '{n}', serResetEvery: 0, serResetOnFolder: false }
    case 'regex': return { ...base, pattern: '', regexReplacement: '', regexCaseSensitive: false }
    case 'extension': return { ...base, newExt: '', extAppend: false }
    case 'cleanup': return { ...base, cleanNormalizeSpaces: true, cleanSpaceBeforeCapitals: false, cleanFixSpaces: true, cleanRemoveBrackets: false, cleanSkipVersions: false }
    case 'rearrange': return { ...base, delimiters: '_', rearrangeTemplate: '{2} - {1}', rearrangeMode: 'delimiters', rearrangeRightToLeft: false }
    case 'randomize': return { ...base, randLength: 5, randDigits: true, randLetters: false, randUserDefined: false, randChars: '', randWhere: 'prefix' }
    case 'reformatdate': return { ...base, dateInputFormats: 'yyyy-mm-dd', dateOutputFormat: 'yyyymmdd' }
    case 'translit': return { ...base, translitTable: '', translitForward: true }
    case 'userinput': return { ...base, userNames: '', userWhere: 'replace' }
  }
}

/** 生成规则的一行描述（规则列表「说明」列） */
export function describeRule(rule: RenameRule): string {
  switch (rule.type) {
    case 'replace': return `查找 "${rule.find ?? ''}" → "${rule.replacement ?? ''}" (${rule.occurrences ?? 'all'})`
    case 'insert': return `插入 "${rule.text ?? ''}" 于 ${rule.where ?? 'prefix'}`
    case 'delete': return `删除 ${rule.deleteFrom ?? 'position'} 到 ${rule.deleteTo ?? 'end'}`
    case 'remove': return `移除 "${rule.find ?? ''}" (${rule.occurrences ?? 'all'})`
    case 'strip': return `去除指定字符 (${rule.stripWhere ?? 'everywhere'})`
    case 'case': return `大小写：${rule.caseMode ?? 'none'}`
    case 'padding': return `补零 ${rule.padZeroLength ?? 0} / 文本填充 ${rule.padTextLength ?? 0}`
    case 'serialize': return `序号 ${rule.serStart ?? 1} 步长 ${rule.serStep ?? 1} (${rule.serWhere ?? 'prefix'})`
    case 'regex': return `正则 /${rule.pattern ?? ''}/ → "${rule.regexReplacement ?? ''}"`
    case 'extension': return `扩展名 → ${rule.newExt || '(移除)'}`
    case 'cleanup': return '清理空格与符号'
    case 'rearrange': return `按 "${rule.delimiters ?? ''}" 重排 → "${rule.rearrangeTemplate ?? ''}"`
    case 'randomize': return `随机 ${rule.randLength ?? 5} 位 (${rule.randWhere ?? 'prefix'})`
    case 'reformatdate': return `${rule.dateInputFormats ?? ''} → ${rule.dateOutputFormat ?? ''}`
    case 'translit': return '音译转换'
    case 'userinput': return `用户输入 ${(rule.userNames ?? '').split('\n').filter(Boolean).length} 行`
  }
}
