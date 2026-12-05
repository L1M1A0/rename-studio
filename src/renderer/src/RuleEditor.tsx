import { useState } from 'react'
import { X, AtSign, ChevronLeft, CalendarClock } from 'lucide-react'
import type { RenameRule, RuleType, CaseMode, CaseExtMode, Occurrence, InsertWhere } from './types'
import { META_TAGS, DATE_TAGS, DATE_FORMAT_PRESETS, formatDate } from '../../shared/metatags'
import { RULE_LABELS, RULE_DESCRIPTIONS, makeRule } from './rulesMeta'

interface Props {
  rule: RenameRule
  onSave: (rule: RenameRule) => void
  onClose: () => void
}

/** 输入框 + 元标签插入按钮 */
function MetaInput({ value, onChange, placeholder, multiline }: {
  value: string
  onChange: (v: string) => void
  placeholder?: string
  multiline?: boolean
}) {
  const [showTags, setShowTags] = useState(false)
  const [dateTag, setDateTag] = useState<string | null>(null)

  const close = () => { setShowTags(false); setDateTag(null) }
  const insertToken = (token: string) => {
    onChange((value || '') + token)
    close()
  }
  const onTagClick = (tag: string, hasFormat: boolean) => {
    // 日期类元标签：先展开精度选择，支持精确到时分秒
    if (hasFormat && DATE_TAGS.has(tag)) {
      setDateTag(tag)
      return
    }
    insertToken(`%:${tag}:`)
  }
  const insertDate = (format: string) => {
    if (!dateTag) return
    insertToken(`%:${dateTag}:${format}:`)
  }
  return (
    <div className="meta-input-wrap">
      <div className="meta-input-row">
        {multiline ? (
          <textarea value={value ?? ''} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} rows={4} />
        ) : (
          <input value={value ?? ''} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} />
        )}
        <button type="button" className="meta-btn" title="插入元标签" onClick={() => setShowTags((v) => !v)}>
          <AtSign size={15} />
        </button>
      </div>
      {showTags && (
        <div className="meta-menu">
          {dateTag ? (
            <>
              <div className="meta-subhead">
                <button type="button" className="meta-back" onClick={() => setDateTag(null)}><ChevronLeft size={14} /> 返回</button>
                <span>{META_TAGS.find((t) => t.tag === dateTag)?.label} · 选择精度</span>
              </div>
              {DATE_FORMAT_PRESETS.map((preset) => (
                <button key={preset.key} type="button" onClick={() => insertDate(preset.format)} title={`格式：${preset.format}`}>
                  <strong>{preset.label}</strong><code>{formatDate(Date.now(), preset.format)}</code>
                </button>
              ))}
              <p className="meta-tip">格式符：yyyy 年 · mm 月 · dd 日 · hh 时 · nn 分 · ss 秒</p>
            </>
          ) : (
            META_TAGS.map((tag) => (
              <button key={tag.tag} type="button" onClick={() => onTagClick(tag.tag, tag.hasFormat)}>
                <strong>{tag.label}</strong>
                <code>{tag.hasFormat ? (DATE_TAGS.has(tag.tag) ? '选择精度 ›' : '格式') : `%:${tag.tag}:`}</code>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  )
}

export default function RuleEditor({ rule, onSave, onClose }: Props) {
  const [draft, setDraft] = useState<RenameRule>({ ...rule })
  const update = (patch: Partial<RenameRule>) => setDraft((d) => ({ ...d, ...patch }))
  // 「插入」规则的日期时间快捷插入状态
  const [quickDateTag, setQuickDateTag] = useState('DateCreated')
  const [quickDatePreset, setQuickDatePreset] = useState('date-second')
  const quickFormat = DATE_FORMAT_PRESETS.find((p) => p.key === quickDatePreset)?.format ?? 'yyyy-mm-dd_hhnnss'
  const insertQuickDate = () => update({ text: (draft.text ?? '') + `%:${quickDateTag}:${quickFormat}:` })

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="rule-editor" onClick={(e) => e.stopPropagation()}>
        <div className="editor-head">
          <div>
            <h3>{RULE_LABELS[draft.type]}</h3>
            <p>{RULE_DESCRIPTIONS[draft.type]}</p>
          </div>
          <button className="icon-btn" onClick={onClose}><X size={18} /></button>
        </div>

        <div className="editor-body">
          <div className="editor-field-row">
            <label className="field">
              <span>规则类型</span>
              <select
                value={draft.type}
                onChange={(e) => {
                  const type = e.target.value as RuleType
                  setDraft(makeRule(type))
                }}
              >
                {(Object.keys(RULE_LABELS) as RuleType[]).map((t) => (
                  <option key={t} value={t}>{RULE_LABELS[t]}</option>
                ))}
              </select>
            </label>
            <label className="field checkbox-field">
              <span>&nbsp;</span>
              <label className="check-label">
                <input type="checkbox" checked={draft.skipExtension !== false} onChange={(e) => update({ skipExtension: e.target.checked })} />
                忽略扩展名
              </label>
            </label>
          </div>

          {/* 替换 */}
          {draft.type === 'replace' && (
            <>
              <label className="field"><span>查找：</span><MetaInput value={draft.find ?? ''} onChange={(v) => update({ find: v })} placeholder="要查找的文本，支持通配符 * ? [ ] 与元标签" /></label>
              <label className="field"><span>替换为：</span><MetaInput value={draft.replacement ?? ''} onChange={(v) => update({ replacement: v })} placeholder="替换文本，$1..$9 为通配符反向引用" /></label>
              <div className="editor-options">
                <label className="field small"><span>替换出现：</span><select value={draft.occurrences ?? 'all'} onChange={(e) => update({ occurrences: e.target.value as Occurrence })}><option value="all">全部</option><option value="first">首个</option><option value="last">末个</option></select></label>
                <label className="check-label"><input type="checkbox" checked={!!draft.caseSensitive} onChange={(e) => update({ caseSensitive: e.target.checked })} />区分大小写</label>
                <label className="check-label"><input type="checkbox" checked={!!draft.useWildcards} onChange={(e) => update({ useWildcards: e.target.checked })} />使用通配符</label>
                <label className="check-label"><input type="checkbox" checked={!!draft.wholeWords} onChange={(e) => update({ wholeWords: e.target.checked })} />仅全字</label>
              </div>
            </>
          )}

          {/* 插入 */}
          {draft.type === 'insert' && (
            <>
              <label className="field"><span>插入：</span><MetaInput value={draft.text ?? ''} onChange={(v) => update({ text: v })} placeholder="要插入的文本，可点击右侧 @ 插入元标签" /></label>
              <div className="datetime-quick">
                <div className="datetime-quick-head"><CalendarClock size={15} /><span>快捷插入文件日期时间</span></div>
                <div className="editor-field-row">
                  <label className="field"><span>时间来源：</span>
                    <select value={quickDateTag} onChange={(e) => setQuickDateTag(e.target.value)}>
                      <option value="DateCreated">创建日期/时间</option>
                      <option value="DateModified">修改日期/时间</option>
                      <option value="DateNow">当前日期/时间</option>
                    </select>
                  </label>
                  <label className="field"><span>精度：</span>
                    <select value={quickDatePreset} onChange={(e) => setQuickDatePreset(e.target.value)}>
                      {DATE_FORMAT_PRESETS.map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}
                    </select>
                  </label>
                </div>
                <div className="datetime-quick-foot">
                  <span className="datetime-sample">示例：{formatDate(Date.now(), quickFormat)}</span>
                  <button type="button" className="btn mini" onClick={insertQuickDate}>＋ 插入到文本框</button>
                </div>
              </div>
              <label className="field"><span>位置：</span><select value={draft.where ?? 'prefix'} onChange={(e) => update({ where: e.target.value as InsertWhere })}><option value="prefix">前缀</option><option value="suffix">后缀</option><option value="position">指定位置</option><option value="after">到文本后</option><option value="before">到文本前</option><option value="replace">替换当前名称</option></select></label>
              {(draft.where === 'position') && <label className="field"><span>位置（字符索引，0 起，负数从末尾）：</span><input type="number" value={draft.position ?? 0} onChange={(e) => update({ position: Number(e.target.value) })} /></label>}
              {(draft.where === 'after' || draft.where === 'before') && <label className="field"><span>锚点文本：</span><input value={draft.anchorText ?? ''} onChange={(e) => update({ anchorText: e.target.value })} placeholder="定位到的文本" /></label>}
              <label className="check-label"><input type="checkbox" checked={!!draft.rightToLeft} onChange={(e) => update({ rightToLeft: e.target.checked })} />从右到左查找</label>
            </>
          )}

          {/* 删除 */}
          {draft.type === 'delete' && (
            <>
              <div className="editor-field-row">
                <label className="field"><span>始于：</span><select value={draft.deleteFrom ?? 'position'} onChange={(e) => update({ deleteFrom: e.target.value as 'position' | 'delimiter' })}><option value="position">位置</option><option value="delimiter">分隔符</option></select></label>
                <label className="field"><span>值：</span><input value={draft.deleteFromValue ?? ''} onChange={(e) => update({ deleteFromValue: e.target.value })} placeholder="索引或分隔符文本" /></label>
              </div>
              <div className="editor-field-row">
                <label className="field"><span>直到：</span><select value={draft.deleteTo ?? 'end'} onChange={(e) => update({ deleteTo: e.target.value as 'position' | 'count' | 'delimiter' | 'end' })}><option value="end">末尾</option><option value="position">位置</option><option value="count">计数</option><option value="delimiter">分隔符</option></select></label>
                {draft.deleteTo !== 'end' && <label className="field"><span>值：</span><input value={draft.deleteToValue ?? ''} onChange={(e) => update({ deleteToValue: e.target.value })} /></label>}
              </div>
              <label className="check-label"><input type="checkbox" checked={!!draft.leaveDelimiter} onChange={(e) => update({ leaveDelimiter: e.target.checked })} />禁止移除分隔符</label>
            </>
          )}

          {/* 移除（与替换共用字段） */}
          {draft.type === 'remove' && (
            <>
              <label className="field"><span>移除：</span><MetaInput value={draft.find ?? ''} onChange={(v) => update({ find: v })} placeholder="要移除的文本" /></label>
              <div className="editor-options">
                <label className="field small"><span>操作序数：</span><select value={draft.occurrences ?? 'all'} onChange={(e) => update({ occurrences: e.target.value as Occurrence })}><option value="all">全部</option><option value="first">首个</option><option value="last">末个</option></select></label>
                <label className="check-label"><input type="checkbox" checked={!!draft.caseSensitive} onChange={(e) => update({ caseSensitive: e.target.checked })} />区分大小写</label>
                <label className="check-label"><input type="checkbox" checked={!!draft.useWildcards} onChange={(e) => update({ useWildcards: e.target.checked })} />使用通配符</label>
              </div>
            </>
          )}

          {/* Strip */}
          {draft.type === 'strip' && (
            <>
              <div className="editor-options wrap">
                <label className="check-label"><input type="checkbox" checked={!!draft.stripLetters} onChange={(e) => update({ stripLetters: e.target.checked })} />英语字母</label>
                <label className="check-label"><input type="checkbox" checked={!!draft.stripDigits} onChange={(e) => update({ stripDigits: e.target.checked })} />数字</label>
                <label className="check-label"><input type="checkbox" checked={!!draft.stripSymbols} onChange={(e) => update({ stripSymbols: e.target.checked })} />符号</label>
                <label className="check-label"><input type="checkbox" checked={!!draft.stripBrackets} onChange={(e) => update({ stripBrackets: e.target.checked })} />括号</label>
                <label className="check-label"><input type="checkbox" checked={!!draft.stripUserDefined} onChange={(e) => update({ stripUserDefined: e.target.checked })} />用户定义</label>
              </div>
              <label className="field"><span>用户定义字符：</span><input value={draft.stripChars ?? ''} onChange={(e) => update({ stripChars: e.target.value })} placeholder="要去除的字符集合" /></label>
              <label className="field"><span>去除位置：</span><select value={draft.stripWhere ?? 'everywhere'} onChange={(e) => update({ stripWhere: e.target.value as 'everywhere' | 'leading' | 'trailing' })}><option value="everywhere">全部位置</option><option value="leading">开头</option><option value="trailing">末尾</option></select></label>
              <label className="check-label"><input type="checkbox" checked={!!draft.stripAllExcept} onChange={(e) => update({ stripAllExcept: e.target.checked })} />去除选定项外的全部字符</label>
            </>
          )}

          {/* 大小写 */}
          {draft.type === 'case' && (
            <>
              <label className="field"><span>大小写变更：</span><select value={draft.caseMode ?? 'lower'} onChange={(e) => update({ caseMode: e.target.value as CaseMode })}><option value="lower">全部小写</option><option value="upper">全部大写</option><option value="capitalize">每个单词大写</option><option value="first">首字母大写</option><option value="invert">反转大小写</option><option value="none">无</option></select></label>
              <label className="field"><span>扩展名处理：</span><select value={draft.caseExtMode ?? 'none'} onChange={(e) => update({ caseExtMode: e.target.value as CaseExtMode })}><option value="none">不变</option><option value="lower">全部小写</option><option value="upper">全部大写</option></select></label>
            </>
          )}

          {/* 填充 */}
          {draft.type === 'padding' && (
            <>
              <div className="editor-field-row">
                <label className="field"><span>数字补零到长度：</span><input type="number" min={0} value={draft.padZeroLength ?? 0} onChange={(e) => update({ padZeroLength: Number(e.target.value) })} /></label>
                <label className="check-label top"><input type="checkbox" checked={!!draft.padRemoveZero} onChange={(e) => update({ padRemoveZero: e.target.checked })} />移除补零</label>
              </div>
              <div className="editor-field-row">
                <label className="field"><span>文本填充长度：</span><input type="number" min={0} value={draft.padTextLength ?? 0} onChange={(e) => update({ padTextLength: Number(e.target.value) })} /></label>
                <label className="field"><span>填充字符：</span><input value={draft.padTextChar ?? ' '} onChange={(e) => update({ padTextChar: e.target.value })} maxLength={1} /></label>
              </div>
              <label className="field"><span>填充方向：</span><select value={draft.padSide ?? 'left'} onChange={(e) => update({ padSide: e.target.value as 'left' | 'right' })}><option value="left">左</option><option value="right">右</option></select></label>
            </>
          )}

          {/* 序列化 */}
          {draft.type === 'serialize' && (
            <>
              <div className="editor-field-row three">
                <label className="field"><span>起始值：</span><input type="number" value={draft.serStart ?? 1} onChange={(e) => update({ serStart: Number(e.target.value) })} /></label>
                <label className="field"><span>增量：</span><input type="number" value={draft.serStep ?? 1} onChange={(e) => update({ serStep: Number(e.target.value) })} /></label>
                <label className="field"><span>重复数：</span><input type="number" min={1} value={draft.serRepeat ?? 1} onChange={(e) => update({ serRepeat: Number(e.target.value) })} /></label>
              </div>
              <div className="editor-field-row">
                <label className="field"><span>补零长度：</span><input type="number" min={0} value={draft.serPad ?? 0} onChange={(e) => update({ serPad: Number(e.target.value) })} /></label>
                <label className="field"><span>序列符号：</span><select value={draft.serSystem ?? 'numbers'} onChange={(e) => update({ serSystem: e.target.value as 'numbers' | 'letters-lower' | 'letters-upper' | 'custom' })}><option value="numbers">数字 (1,2,3)</option><option value="letters-lower">小写字母 (a,b,c)</option><option value="letters-upper">大写字母 (A,B,C)</option><option value="custom">自定义</option></select></label>
              </div>
              {draft.serSystem === 'custom' && <label className="field"><span>自定义序号：</span><input value={draft.serCustom ?? ''} onChange={(e) => update({ serCustom: e.target.value })} placeholder="例如：0123456789" /></label>}
              <label className="field"><span>模板（{'{n}'} 为数字）：</span><input value={draft.text ?? '{n}'} onChange={(e) => update({ text: e.target.value })} placeholder="{n}" /></label>
              <label className="field"><span>插入位置：</span><select value={draft.serWhere ?? 'prefix'} onChange={(e) => update({ serWhere: e.target.value as 'prefix' | 'suffix' | 'position' | 'replace' })}><option value="prefix">前缀</option><option value="suffix">后缀</option><option value="position">指定位置</option><option value="replace">替换当前名称</option></select></label>
              {(draft.serWhere === 'prefix' || draft.serWhere === 'suffix') && <label className="field"><span>分隔符（可选）：</span><input value={draft.anchorText ?? ''} onChange={(e) => update({ anchorText: e.target.value })} placeholder="例如：_ 或 -" /></label>}
              <div className="editor-options">
                <label className="field small"><span>重置间隔：</span><input type="number" min={0} value={draft.serResetEvery ?? 0} onChange={(e) => update({ serResetEvery: Number(e.target.value) })} /></label>
                <label className="check-label"><input type="checkbox" checked={!!draft.serResetOnFolder} onChange={(e) => update({ serResetOnFolder: e.target.checked })} />文件夹变更时重置</label>
              </div>
            </>
          )}

          {/* 正则 */}
          {draft.type === 'regex' && (
            <>
              <label className="field"><span>表达式：</span><input value={draft.pattern ?? ''} onChange={(e) => update({ pattern: e.target.value })} placeholder="正则表达式" /></label>
              <label className="field"><span>替换：</span><MetaInput value={draft.regexReplacement ?? ''} onChange={(v) => update({ regexReplacement: v })} placeholder="使用 $1..$9 反向引用" /></label>
              <label className="check-label"><input type="checkbox" checked={!!draft.regexCaseSensitive} onChange={(e) => update({ regexCaseSensitive: e.target.checked })} />区分大小写</label>
              <p className="editor-hint">提示：使用 $1..$9 来引用捕获组。</p>
            </>
          )}

          {/* 扩展名 */}
          {draft.type === 'extension' && (
            <>
              <label className="field"><span>新扩展名（无需点号）：</span><input value={draft.newExt ?? ''} onChange={(e) => update({ newExt: e.target.value })} placeholder="例如：jpg" /></label>
              <label className="check-label"><input type="checkbox" checked={!!draft.extAppend} onChange={(e) => update({ extAppend: e.target.checked })} />添加到原始扩展名后</label>
            </>
          )}

          {/* Clean Up */}
          {draft.type === 'cleanup' && (
            <div className="editor-options wrap">
              <label className="check-label"><input type="checkbox" checked={!!draft.cleanNormalizeSpaces} onChange={(e) => update({ cleanNormalizeSpaces: e.target.checked })} />归一化空格</label>
              <label className="check-label"><input type="checkbox" checked={!!draft.cleanSpaceBeforeCapitals} onChange={(e) => update({ cleanSpaceBeforeCapitals: e.target.checked })} />大写字母前插入空格</label>
              <label className="check-label"><input type="checkbox" checked={!!draft.cleanFixSpaces} onChange={(e) => update({ cleanFixSpaces: e.target.checked })} />修正空格</label>
              <label className="check-label"><input type="checkbox" checked={!!draft.cleanRemoveBrackets} onChange={(e) => update({ cleanRemoveBrackets: e.target.checked })} />去除括号内容</label>
              <label className="check-label"><input type="checkbox" checked={!!draft.cleanSkipVersions} onChange={(e) => update({ cleanSkipVersions: e.target.checked })} />忽略版本号</label>
            </div>
          )}

          {/* 重排 */}
          {draft.type === 'rearrange' && (
            <>
              <label className="field"><span>模式：</span><select value={draft.rearrangeMode ?? 'delimiters'} onChange={(e) => update({ rearrangeMode: e.target.value as 'delimiters' | 'positions' | 'exact' })}><option value="delimiters">分隔符</option><option value="positions">位置</option><option value="exact">精确分隔符</option></select></label>
              <label className="field"><span>{draft.rearrangeMode === 'positions' ? '位置（逗号分隔）：' : '分隔符：'}</span><input value={draft.delimiters ?? '_'} onChange={(e) => update({ delimiters: e.target.value })} placeholder="_ 或 3,6,9" /></label>
              <label className="field"><span>新模板（{'{1}'} {'{2}'} 为片段）：</span><MetaInput value={draft.rearrangeTemplate ?? ''} onChange={(v) => update({ rearrangeTemplate: v })} placeholder="{2} - {1}" /></label>
              <label className="check-label"><input type="checkbox" checked={!!draft.rearrangeRightToLeft} onChange={(e) => update({ rearrangeRightToLeft: e.target.checked })} />从右到左</label>
            </>
          )}

          {/* 随机化 */}
          {draft.type === 'randomize' && (
            <>
              <label className="field"><span>随机序列长度：</span><input type="number" min={1} value={draft.randLength ?? 5} onChange={(e) => update({ randLength: Number(e.target.value) })} /></label>
              <div className="editor-options wrap">
                <label className="check-label"><input type="checkbox" checked={!!draft.randDigits} onChange={(e) => update({ randDigits: e.target.checked })} />数字 (0..9)</label>
                <label className="check-label"><input type="checkbox" checked={!!draft.randLetters} onChange={(e) => update({ randLetters: e.target.checked })} />英文字母 (a..z)</label>
                <label className="check-label"><input type="checkbox" checked={!!draft.randUserDefined} onChange={(e) => update({ randUserDefined: e.target.checked })} />用户定义</label>
              </div>
              {draft.randUserDefined && <label className="field"><span>自定义字符：</span><input value={draft.randChars ?? ''} onChange={(e) => update({ randChars: e.target.value })} /></label>}
              <label className="field"><span>插入位置：</span><select value={draft.randWhere ?? 'prefix'} onChange={(e) => update({ randWhere: e.target.value as 'prefix' | 'suffix' | 'position' | 'replace' })}><option value="prefix">前缀</option><option value="suffix">后缀</option><option value="position">指定位置</option><option value="replace">替换当前名称</option></select></label>
            </>
          )}

          {/* 日期格式重转 */}
          {draft.type === 'reformatdate' && (
            <>
              <label className="field"><span>日期/时间查找格式（每行一个）：</span><textarea rows={2} value={draft.dateInputFormats ?? 'yyyy-mm-dd'} onChange={(e) => update({ dateInputFormats: e.target.value })} placeholder="yyyy-mm-dd" /></label>
              <label className="field"><span>转换到格式：</span><input value={draft.dateOutputFormat ?? 'yyyymmdd'} onChange={(e) => update({ dateOutputFormat: e.target.value })} placeholder="yyyymmdd" /></label>
              <p className="editor-hint">格式符：yyyy 年、mm 月、dd 日、hh 时、nn 分、ss 秒。</p>
            </>
          )}

          {/* 音译 */}
          {draft.type === 'translit' && (
            <>
              <label className="field"><span>音译表（每行 原字符=目标字符）：</span><textarea rows={5} value={draft.translitTable ?? ''} onChange={(e) => update({ translitTable: e.target.value })} placeholder={'А=A\nБ=B\nВ=V'} /></label>
              <label className="check-label"><input type="checkbox" checked={draft.translitForward !== false} onChange={(e) => update({ translitForward: e.target.checked })} />向前转换（取消则反向）</label>
            </>
          )}

          {/* 用户输入 */}
          {draft.type === 'userinput' && (
            <>
              <label className="field"><span>输入新的文件名（每行一个，按顺序对应文件）：</span><textarea rows={6} value={draft.userNames ?? ''} onChange={(e) => update({ userNames: e.target.value })} placeholder="新名称1\n新名称2\n新名称3" /></label>
              <label className="field"><span>位置：</span><select value={draft.userWhere ?? 'replace'} onChange={(e) => update({ userWhere: e.target.value as 'replace' | 'front' | 'back' })}><option value="replace">替换当前名称</option><option value="front">插入到当前名称前</option><option value="back">插入到当前名称后</option></select></label>
            </>
          )}

          <label className="field"><span>规则说明（可选）：</span><input value={draft.comment ?? ''} onChange={(e) => update({ comment: e.target.value })} placeholder="这条规则的用途备注" /></label>
        </div>

        <div className="editor-foot">
          <button className="btn secondary" onClick={onClose}>取消</button>
          <button className="btn primary" onClick={() => onSave(draft)}>确定</button>
        </div>
      </div>
    </div>
  )
}
