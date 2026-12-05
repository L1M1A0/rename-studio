/** 文件条目（主进程扫描后返回） */
export interface FileItem {
  /** 完整绝对路径 */
  path: string
  /** 所在目录绝对路径 */
  dir: string
  /** 当前文件名（含扩展名） */
  name: string
  /** 主文件名（不含扩展名） */
  base: string
  /** 扩展名（含前导点，无扩展名为空串） */
  ext: string
  /** 是否为目录 */
  isDir: boolean
  /** 字节大小 */
  size: number
  /** 修改时间（毫秒时间戳） */
  mtime: number
  /** 创建时间（毫秒时间戳） */
  ctime: number
  /** 是否被标记（只重命名标记项） */
  marked: boolean
  /** 用户手动指定的新名称（覆盖规则结果），null 表示使用规则结果 */
  manualName: string | null
}

/** ReNamer 的 16 条规则（Pascal Script 暂不实现，用「用户输入」替代脚本场景） */
export type RuleType =
  | 'replace' | 'insert' | 'delete' | 'remove' | 'strip' | 'case'
  | 'padding' | 'serialize' | 'regex' | 'extension' | 'cleanup'
  | 'rearrange' | 'randomize' | 'reformatdate' | 'translit' | 'userinput'

export type CaseMode = 'lower' | 'upper' | 'capitalize' | 'first' | 'invert' | 'none'
export type CaseExtMode = 'none' | 'lower' | 'upper'
export type Occurrence = 'all' | 'first' | 'last'
export type InsertWhere = 'prefix' | 'suffix' | 'position' | 'after' | 'before' | 'replace'
export type DeleteFrom = 'position' | 'delimiter'
export type DeleteTo = 'position' | 'count' | 'delimiter' | 'end'
export type StripWhere = 'everywhere' | 'leading' | 'trailing'
export type NumberingSystem = 'numbers' | 'letters-lower' | 'letters-upper' | 'custom'
export type RearrangeMode = 'delimiters' | 'positions' | 'exact'
export type RandomizeWhere = 'prefix' | 'suffix' | 'position' | 'replace'
export type DateSource = 'modified' | 'created' | 'now'
export type UserInputWhere = 'replace' | 'front' | 'back'

/** 单条重命名规则。不同类型的规则使用不同字段，未用字段忽略。 */
export interface RenameRule {
  id: string
  enabled: boolean
  type: RuleType
  /** 规则说明/备注 */
  comment?: string
  skipExtension?: boolean
  /** replace: 查找 / 替换 */
  find?: string
  replacement?: string
  occurrences?: Occurrence
  caseSensitive?: boolean
  useWildcards?: boolean
  wholeWords?: boolean
  /** insert: 文本 / 位置 / 锚点文本 / 数字位置 / 从右到左 */
  text?: string
  where?: InsertWhere
  anchorText?: string
  position?: number
  rightToLeft?: boolean
  /** delete: 起点 / 终点 */
  deleteFrom?: DeleteFrom
  deleteFromValue?: string
  deleteTo?: DeleteTo
  deleteToValue?: string
  leaveDelimiter?: boolean
  deleteCurrentName?: boolean
  /** strip: 字符集 */
  stripLetters?: boolean
  stripDigits?: boolean
  stripSymbols?: boolean
  stripBrackets?: boolean
  stripUserDefined?: boolean
  stripChars?: string
  stripAllExcept?: boolean
  stripWhere?: StripWhere
  /** case */
  caseMode?: CaseMode
  caseExtMode?: CaseExtMode
  /** padding */
  padZeroLength?: number
  padRemoveZero?: boolean
  padTextLength?: number
  padTextChar?: string
  padSide?: 'left' | 'right'
  /** serialize */
  serStart?: number
  serStep?: number
  serRepeat?: number
  serPad?: number
  serSystem?: NumberingSystem
  serCustom?: string
  serWhere?: 'prefix' | 'suffix' | 'position' | 'replace' | 'after' | 'before'
  serPosition?: number
  serResetEvery?: number
  serResetOnFolder?: boolean
  /** regex */
  pattern?: string
  regexReplacement?: string
  regexCaseSensitive?: boolean
  /** extension */
  newExt?: string
  extAppend?: boolean
  /** cleanup */
  cleanNormalizeSpaces?: boolean
  cleanSpaceBeforeCapitals?: boolean
  cleanReplaceWithSpace?: string
  cleanFixSpaces?: boolean
  cleanSkipVersions?: boolean
  cleanRemoveBrackets?: boolean
  /** rearrange */
  delimiters?: string
  rearrangeTemplate?: string
  rearrangeMode?: RearrangeMode
  rearrangeRightToLeft?: boolean
  /** randomize */
  randLength?: number
  randDigits?: boolean
  randLetters?: boolean
  randUserDefined?: boolean
  randChars?: string
  randUnique?: boolean
  randWhere?: RandomizeWhere
  randPosition?: number
  /** reformatdate */
  dateSource?: DateSource
  dateInputFormats?: string
  dateOutputFormat?: string
  dateWholeWords?: boolean
  /** translit */
  translitTable?: string
  translitForward?: boolean
  /** userinput */
  userNames?: string
  userWhere?: UserInputWhere
}

/** 预览分析后的单条结果 */
export interface PreviewItem {
  item: FileItem
  newName: string
  changed: boolean
  error: string | null
}

/** 一次重命名操作的映射记录（用于撤销） */
export interface RenameRecord {
  entries: Array<{ from: string; to: string }>
  createdAt: number
}

/** 执行结果 */
export interface ExecuteResult {
  success: number
  failed: number
  errors: Array<{ from: string; to: string; message: string }>
  record: RenameRecord | null
}
