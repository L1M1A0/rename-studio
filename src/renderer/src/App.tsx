import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Files, FolderOpen, Trash2, Play, Undo2, ChevronUp, ChevronDown, X, Plus,
  ArrowRight, AlertTriangle, CheckCircle2, Info, Sparkles, Folder, FileText, ExternalLink,
  Search, Copy, Pencil, ArrowUpDown, GripVertical, Minus, Square,
  Save, Layers, ChevronDown as ChevronDown2, Columns3, RotateCcw
} from 'lucide-react'
import type { FileItem, RenameRule, PreviewItem, RenameRecord, ExecuteResult, RuleType } from './types'
import { analyzeRenames } from '../../shared/rules'
import RuleEditor from './RuleEditor'
import { RULE_LABELS, describeRule, makeRule } from './rulesMeta'
import {
  loadTemplates, saveTemplates, makeTemplateId, type RuleTemplate
} from './templateStore'
import {
  loadConfig, saveConfig, defaultConfig, columnDef,
  type ColumnKey, type ColumnConfig
} from './columns'
import {
  loadRulesTableConfig, saveRulesTableConfig, ruleColumnDef, ruleColWidth,
  RULE_COLUMNS, MIN_PANEL_HEIGHT,
  type RuleColumnKey, type RulesTableConfig
} from './rulesTableConfig'

interface Toast { kind: 'success' | 'error' | 'info'; message: string }
type SortKey = 'name' | 'newName' | 'path' | 'size' | 'mtime' | 'ctime' | 'ext'

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}
function formatTime(ts: number): string {
  if (!ts) return '-'
  const d = new Date(ts)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`
}

export default function App() {
  const [items, setItems] = useState<FileItem[]>([])
  const [rules, setRules] = useState<RenameRule[]>([makeRule('replace')])
  const [recursive, setRecursive] = useState(true)
  const [lastRecord, setLastRecord] = useState<RenameRecord | null>(null)
  const [busy, setBusy] = useState(false)
  const [toast, setToast] = useState<Toast | null>(null)
  const [dragging, setDragging] = useState(false)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [editingRule, setEditingRule] = useState<RenameRule | null>(null)
  const [sortKey, setSortKey] = useState<SortKey>('name')
  const [sortAsc, setSortAsc] = useState(true)
  const [filter, setFilter] = useState('')
  const [selectedRules, setSelectedRules] = useState<Set<string>>(new Set())
  const dragDepth = useRef(0)

  // 规则模板
  const [templates, setTemplates] = useState<RuleTemplate[]>(() => loadTemplates())
  const [activeTemplateId, setActiveTemplateId] = useState<string | null>(null)
  const [tplMenuOpen, setTplMenuOpen] = useState(false)
  const [tplNameDraft, setTplNameDraft] = useState('')
  const [renamingTplId, setRenamingTplId] = useState<string | null>(null)

  // 列配置 & 右键菜单
  const [colConfig, setColConfig] = useState<ColumnConfig>(() => loadConfig())
  const [colMenu, setColMenu] = useState<{ x: number; y: number } | null>(null)
  const resizeRef = useRef<{ key: ColumnKey; startX: number; startW: number } | null>(null)

  // 规则表布局（列宽 + 面板高度）
  const [rulesLayout, setRulesLayout] = useState<RulesTableConfig>(() => loadRulesTableConfig())
  const ruleResizeRef = useRef<{ key: RuleColumnKey; startX: number; startW: number } | null>(null)
  const panelResizeRef = useRef<{ startY: number; startH: number } | null>(null)

  useEffect(() => { saveTemplates(templates) }, [templates])
  useEffect(() => { saveConfig(colConfig) }, [colConfig])
  useEffect(() => { saveRulesTableConfig(rulesLayout) }, [rulesLayout])
  useEffect(() => {
    const onClick = () => { setColMenu(null); setTplMenuOpen(false) }
    window.addEventListener('click', onClick)
    return () => window.removeEventListener('click', onClick)
  }, [])

  const showToast = useCallback((kind: Toast['kind'], message: string) => {
    setToast({ kind, message })
    window.setTimeout(() => setToast(null), 4200)
  }, [])

  // 规则或文件变化都会即时重算预览；规则变化时清掉手动命名，确保新规则生效
  const previews: PreviewItem[] = useMemo(
    () => analyzeRenames(items, rules, window.api.platform),
    [items, rules]
  )

  const visibleColumns = useMemo(
    () => colConfig.order.filter((k) => colConfig.visible.includes(k)),
    [colConfig]
  )

  const displayItems = useMemo(() => {
    const filtered = filter
      ? previews.filter((p) => p.item.name.toLowerCase().includes(filter.toLowerCase()) || p.newName.toLowerCase().includes(filter.toLowerCase()))
      : previews
    const sorted = [...filtered].sort((a, b) => {
      let cmp = 0
      switch (sortKey) {
        case 'name': cmp = a.item.name.localeCompare(b.item.name, 'zh-CN', { numeric: true }); break
        case 'newName': cmp = a.newName.localeCompare(b.newName, 'zh-CN', { numeric: true }); break
        case 'path': cmp = a.item.path.localeCompare(b.item.path, 'zh-CN', { numeric: true }); break
        case 'size': cmp = a.item.size - b.item.size; break
        case 'mtime': cmp = a.item.mtime - b.item.mtime; break
        case 'ctime': cmp = a.item.ctime - b.item.ctime; break
        case 'ext': cmp = a.item.ext.localeCompare(b.item.ext); break
      }
      return sortAsc ? cmp : -cmp
    })
    return sorted
  }, [previews, filter, sortKey, sortAsc])

  const markedCount = items.filter((i) => i.marked).length
  const changedCount = previews.filter((p) => p.item.marked && p.changed && !p.error).length
  const errorCount = previews.filter((p) => p.item.marked && p.error).length

  /** 规则发生任何变化：清掉手动命名并取消撤销，使预览即时按新规则刷新 */
  const rulesChanged = useCallback(() => {
    setItems((prev) => prev.some((i) => i.manualName !== null)
      ? prev.map((i) => ({ ...i, manualName: null }))
      : prev)
    setLastRecord(null)
    setActiveTemplateId(null) // 规则已与模板不同步
  }, [])

  const addItems = useCallback((newItems: FileItem[]) => {
    if (newItems.length === 0) return
    setItems((prev) => {
      const seen = new Set(prev.map((i) => i.path.toLowerCase()))
      const merged = [...prev]
      for (const item of newItems) {
        if (!seen.has(item.path.toLowerCase())) { seen.add(item.path.toLowerCase()); merged.push(item) }
      }
      return merged
    })
    setLastRecord(null)
  }, [])

  const handlePickFiles = async () => addItems(await window.api.pickFiles())
  const handlePickFolder = async () => {
    const picked = await window.api.pickFolder(recursive)
    if (picked.length === 0) showToast('info', '文件夹内没有可重命名的项目')
    else { addItems(picked); showToast('success', `已添加 ${picked.length} 个项目，已按现有规则预览`) }
  }

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault(); dragDepth.current = 0; setDragging(false)
    if (busy) return
    const paths = Array.from(e.dataTransfer.files).map((f) => window.api.getFilePath(f))
    if (paths.length === 0) return
    const added = await window.api.addPaths(paths, recursive)
    addItems(added)
    showToast('success', `已添加 ${added.length} 个项目，已按现有规则预览`)
  }

  const updateItem = (index: number, patch: Partial<FileItem>) => {
    setItems((prev) => prev.map((item, i) => (i === index ? { ...item, ...patch } : item)))
    setLastRecord(null)
  }

  const updateRule = (id: string, patch: Partial<RenameRule>) => {
    setRules((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)))
    rulesChanged()
  }
  const removeRule = (id: string) => {
    setRules((prev) => prev.filter((r) => r.id !== id))
    setSelectedRules((prev) => { const n = new Set(prev); n.delete(id); return n })
    rulesChanged()
  }
  const removeSelectedRules = () => {
    if (selectedRules.size === 0) return
    setRules((prev) => prev.filter((r) => !selectedRules.has(r.id)))
    showToast('success', `已移除 ${selectedRules.size} 条规则`)
    setSelectedRules(new Set())
    rulesChanged()
  }
  const toggleRuleSelected = (id: string) => {
    setSelectedRules((prev) => {
      const n = new Set(prev)
      if (n.has(id)) n.delete(id); else n.add(id)
      return n
    })
  }
  const duplicateRule = (rule: RenameRule) => {
    setRules((prev) => [...prev, { ...rule, id: `rule-${Date.now()}-${Math.random()}` }])
    rulesChanged()
  }
  const moveRule = (index: number, dir: -1 | 1) => {
    setRules((prev) => {
      const t = index + dir
      if (t < 0 || t >= prev.length) return prev
      const next = [...prev]; [next[index], next[t]] = [next[t], next[index]]
      return next
    })
    rulesChanged()
  }

  const handleSaveRule = (rule: RenameRule) => {
    if (rules.some((r) => r.id === rule.id)) updateRule(rule.id, rule)
    else { setRules((prev) => [...prev, rule]); rulesChanged() }
    setEditingRule(null)
  }

  // ---- 模板操作 ----
  const saveAsTemplate = (name: string) => {
    const trimmed = name.trim() || `方案 ${templates.length + 1}`
    const tpl: RuleTemplate = { id: makeTemplateId(), name: trimmed, rules: rules.map((r) => ({ ...r })), createdAt: Date.now() }
    setTemplates((prev) => [...prev, tpl])
    setActiveTemplateId(tpl.id)
    setTplNameDraft('')
    showToast('success', `已保存规则模板「${trimmed}」`)
  }
  const applyTemplate = (tpl: RuleTemplate) => {
    setRules(tpl.rules.map((r) => ({ ...r })))
    setSelectedRules(new Set())
    setActiveTemplateId(tpl.id)
    setTplMenuOpen(false)
    setItems((prev) => prev.map((i) => ({ ...i, manualName: null })))
    setLastRecord(null)
    showToast('success', `已切换到模板「${tpl.name}」`)
  }
  const renameTemplate = (id: string, name: string) => {
    const trimmed = name.trim()
    if (!trimmed) return
    setTemplates((prev) => prev.map((t) => (t.id === id ? { ...t, name: trimmed } : t)))
    setRenamingTplId(null)
    showToast('success', '模板已重命名')
  }
  const deleteTemplate = (id: string) => {
    setTemplates((prev) => prev.filter((t) => t.id !== id))
    if (activeTemplateId === id) setActiveTemplateId(null)
    showToast('info', '模板已删除')
  }

  const handleExecute = async () => {
    setConfirmOpen(false); setBusy(true)
    try {
      const result: ExecuteResult = await window.api.execute(items, rules)
      if (result.success > 0) {
        setLastRecord(result.record)
        const renamedMap = new Map((result.record?.entries ?? []).map((e) => [e.from, e.to]))
        setItems((prev) => prev.map((item) => {
          const to = renamedMap.get(item.path)
          if (!to) return item
          const name = to.split(/[\\/]/).pop()!
          const dot = name.lastIndexOf('.')
          return { ...item, path: to, name, base: dot > 0 ? name.slice(0, dot) : name, ext: dot > 0 ? name.slice(dot) : '', manualName: null }
        }))
        showToast('success', `成功重命名 ${result.success} 个${result.failed > 0 ? `，${result.failed} 个失败` : ''}`)
      } else showToast('error', `重命名失败${result.errors[0] ? `：${result.errors[0].message}` : ''}`)
    } catch (error) {
      showToast('error', `执行失败：${error instanceof Error ? error.message : String(error)}`)
    } finally { setBusy(false) }
  }

  const handleUndo = async () => {
    if (!lastRecord) return
    setBusy(true)
    try {
      const result = await window.api.undo(lastRecord)
      if (result.success > 0) {
        setLastRecord(null)
        const restored = await window.api.addPaths(lastRecord.entries.map((e) => e.from), false)
        setItems((prev) => {
          const toRemove = new Set(lastRecord.entries.map((e) => e.to.toLowerCase()))
          return [...prev.filter((i) => !toRemove.has(i.path.toLowerCase())), ...restored]
        })
        showToast('success', `已撤销 ${result.success} 项重命名`)
      } else showToast('error', `撤销失败`)
    } catch (error) {
      showToast('error', `撤销失败：${error instanceof Error ? error.message : String(error)}`)
    } finally { setBusy(false) }
  }

  const sortBy = (key: SortKey) => {
    if (sortKey === key) setSortAsc((v) => !v)
    else { setSortKey(key); setSortAsc(true) }
  }

  // ---- 列配置 ----
  const toggleColumn = (key: ColumnKey) => {
    setColConfig((prev) => {
      const locked = columnDef(key).locked
      if (locked) return prev
      const visible = prev.visible.includes(key)
        ? prev.visible.filter((k) => k !== key)
        : [...prev.visible, key]
      return { ...prev, visible }
    })
  }
  const resetColumns = () => { setColConfig(defaultConfig()); setColMenu(null) }

  // 表头拖拽开始
  const startResize = (e: React.MouseEvent, key: ColumnKey) => {
    e.preventDefault(); e.stopPropagation()
    resizeRef.current = { key, startX: e.clientX, startW: colConfig.widths[key] ?? columnDef(key).width }
    const onMove = (ev: MouseEvent) => {
      const r = resizeRef.current
      if (!r) return
      const w = Math.max(48, r.startW + (ev.clientX - r.startX))
      setColConfig((prev) => ({ ...prev, widths: { ...prev.widths, [r.key]: w } }))
    }
    const onUp = () => {
      resizeRef.current = null
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('mouseup', onUp)
    }
    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseup', onUp)
  }

  // 规则表列宽拖拽（仅非固定列）
  const startRuleResize = (e: React.MouseEvent, key: RuleColumnKey) => {
    e.preventDefault(); e.stopPropagation()
    ruleResizeRef.current = { key, startX: e.clientX, startW: ruleColWidth(key, rulesLayout) }
    const onMove = (ev: MouseEvent) => {
      const r = ruleResizeRef.current
      if (!r) return
      const min = ruleColumnDef(r.key).minWidth
      const w = Math.max(min, r.startW + (ev.clientX - r.startX))
      setRulesLayout((prev) => ({ ...prev, widths: { ...prev.widths, [r.key]: w } }))
    }
    const onUp = () => {
      ruleResizeRef.current = null
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('mouseup', onUp)
    }
    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseup', onUp)
  }

  // 规则区顶边拖拽调整高度（向上拖增大，向下拖减小）
  const startPanelResize = (e: React.MouseEvent) => {
    e.preventDefault()
    panelResizeRef.current = { startY: e.clientY, startH: rulesLayout.panelHeight }
    const onMove = (ev: MouseEvent) => {
      const r = panelResizeRef.current
      if (!r) return
      const h = Math.max(MIN_PANEL_HEIGHT, Math.min(window.innerHeight - 220, r.startH - (ev.clientY - r.startY)))
      setRulesLayout((prev) => ({ ...prev, panelHeight: h }))
    }
    const onUp = () => {
      panelResizeRef.current = null
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('mouseup', onUp)
    }
    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseup', onUp)
  }

  // 渲染单个单元格内容
  const renderCell = (key: ColumnKey, p: PreviewItem, idx: number) => {
    switch (key) {
      case 'mark':
        return <td className="col-mark" key={key}><input type="checkbox" checked={p.item.marked} onChange={(e) => updateItem(idx, { marked: e.target.checked })} /></td>
      case 'num':
        return <td className="col-num" key={key}>{idx + 1}</td>
      case 'name':
        return <td className="old-name" key={key} title={p.item.name}>
          {p.item.isDir ? <Folder size={13} /> : <FileText size={13} />} {p.item.name}
        </td>
      case 'newName':
        return <td className="new-name-cell" key={key}>
          <div className="new-name-display" title={p.newName} onDoubleClick={(e) => {
            const input = e.currentTarget.nextElementSibling as HTMLInputElement
            if (input) { input.style.display = 'block'; input.focus(); e.currentTarget.style.display = 'none' }
          }}>
            {p.changed ? <><ArrowRight size={12} className="arrow" /> <span>{p.newName}</span></> : <span className="dim">不变</span>}
            {p.error && <span className="cell-error"><AlertTriangle size={11} /> {p.error}</span>}
          </div>
          <input className="new-name-input" style={{ display: 'none' }} defaultValue={p.newName}
            onBlur={(e) => { updateItem(idx, { manualName: e.target.value }); e.currentTarget.style.display = 'none'; (e.currentTarget.previousElementSibling as HTMLElement).style.display = 'flex' }}
            onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') { e.currentTarget.value = p.newName; e.currentTarget.blur() } }}
          />
        </td>
      case 'path':
        return <td className="path-cell" key={key} title={p.item.dir}>{p.item.dir}</td>
      case 'size':
        return <td className="size-cell" key={key}>{formatSize(p.item.size)}</td>
      case 'mtime':
        return <td className="time-cell" key={key}>{formatTime(p.item.mtime)}</td>
      case 'ctime':
        return <td className="time-cell" key={key}>{formatTime(p.item.ctime)}</td>
      case 'ext':
        return <td className="ext-cell" key={key}>{p.item.ext || '-'}</td>
      case 'ops':
        return <td className="col-ops" key={key}>
          <button className="icon-btn tiny" title="在文件夹中显示" onClick={() => window.api.showInFolder(p.item.path)}><ExternalLink size={13} /></button>
          <button className="icon-btn tiny danger" title="移除" onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}><X size={13} /></button>
        </td>
      default:
        return null
    }
  }

  const headerLabel = (key: ColumnKey): string => columnDef(key).label

  const isMac = window.api.platform === 'darwin'
  return (
    <div className={`app ${isMac ? 'is-mac' : ''}`}>
      {/* 顶部工具栏 */}
      <header className="toolbar">
        <div className="brand"><div className="brand-icon"><Sparkles size={18} /></div><span>批量重命名工坊</span><small>本地批量重命名工具</small></div>
        <div className="toolbar-actions">
          <button className="btn ghost" onClick={handlePickFiles} disabled={busy}><Files size={15} /> 添加文件</button>
          <button className="btn ghost" onClick={handlePickFolder} disabled={busy}><FolderOpen size={15} /> 添加文件夹</button>
          <label className="check-label"><input type="checkbox" checked={recursive} onChange={(e) => setRecursive(e.target.checked)} />包含子文件夹</label>
          <span className="toolbar-sep" />
          <button className="btn primary" onClick={() => setConfirmOpen(true)} disabled={changedCount === 0 || busy || errorCount > 0}><Play size={15} /> 重命名 ({changedCount})</button>
          <button className="btn secondary" onClick={handleUndo} disabled={!lastRecord || busy}><Undo2 size={15} /> 撤销</button>
        </div>
        {window.api.platform !== 'darwin' && (
          <div className="window-controls">
            <button title="最小化" onClick={() => window.api.windowMinimize()}><Minus size={15} /></button>
            <button title="最大化/还原" onClick={() => window.api.windowMaximize()}><Square size={12} /></button>
            <button className="close" title="关闭" onClick={() => window.api.windowClose()}><X size={16} /></button>
          </div>
        )}
      </header>

      {/* 文件表格 */}
      <section className="files-section">
        <div className="section-head">
          <div className="section-title"><FileText size={16} /> 文件列表 <span className="count-badge">{items.length}</span><span className="dim">（已标记 {markedCount}）</span></div>
          <div className="section-tools">
            <div className="search-box"><Search size={14} /><input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="筛选文件名…" /></div>
            <button className="text-btn" onClick={() => setItems((prev) => prev.map((i) => ({ ...i, marked: true })))}>全选</button>
            <button className="text-btn" onClick={() => setItems((prev) => prev.map((i) => ({ ...i, marked: false })))}>取消全选</button>
            <button className="text-btn" onClick={() => setItems((prev) => prev.map((i) => ({ ...i, marked: !i.marked })))}>反向标记</button>
            <button className="text-btn" title="选择显示的列 / 调整列宽" onClick={(e) => { e.stopPropagation(); setColMenu({ x: (e.target as HTMLElement).getBoundingClientRect().left, y: (e.target as HTMLElement).getBoundingClientRect().bottom + 4 }) }}><Columns3 size={14} /> 列</button>
            <button className="icon-btn danger" title="清空文件列表" onClick={() => setItems([])}><Trash2 size={15} /></button>
          </div>
        </div>

        <div className={`table-wrap ${dragging ? 'dragging' : ''}`}
          onDragEnter={(e) => { e.preventDefault(); dragDepth.current++; setDragging(true) }}
          onDragOver={(e) => e.preventDefault()}
          onDragLeave={(e) => { e.preventDefault(); dragDepth.current--; if (dragDepth.current <= 0) { dragDepth.current = 0; setDragging(false) } }}
          onDrop={handleDrop}
        >
          {items.length === 0 ? (
            <div className="empty-state">
              <div className="empty-icon"><FolderOpen size={38} /></div>
              <h3>拖放文件或文件夹到这里</h3>
              <p>先添加文件，再配置规则，导入后立即按现有规则预览</p>
              <div className="empty-actions"><button className="btn primary" onClick={handlePickFiles}>添加文件</button><button className="btn secondary" onClick={handlePickFolder}>添加文件夹</button></div>
            </div>
          ) : (
            <table className="file-table" style={{ tableLayout: 'fixed' }}>
              <colgroup>
                {visibleColumns.map((key) => <col key={key} style={{ width: colConfig.widths[key] ?? columnDef(key).width }} />)}
              </colgroup>
              <thead><tr onContextMenu={(e) => { e.preventDefault(); setColMenu({ x: e.clientX, y: e.clientY }) }}>
                {visibleColumns.map((key) => {
                  const def = columnDef(key)
                  return (
                    <th key={key}
                      className={key === 'mark' || key === 'num' || key === 'ops' ? `col-${key}` : ''}
                      onClick={() => def.sortable && sortBy(key as SortKey)}
                    >
                      <span>{headerLabel(key)}{def.sortable && <ArrowUpDown size={12} />}</span>
                      <span className="col-resizer" onMouseDown={(e) => startResize(e, key)} onClick={(e) => e.stopPropagation()} />
                    </th>
                  )
                })}
              </tr></thead>
              <tbody>
                {displayItems.map((preview) => {
                  const idx = items.findIndex((i) => i.path === preview.item.path)
                  return (
                    <tr key={preview.item.path} className={`${preview.item.marked ? '' : 'unmarked'} ${preview.error ? 'has-error' : ''} ${preview.changed ? 'changed' : ''}`}>
                      {visibleColumns.map((key) => renderCell(key, preview, idx))}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
        </div>
      </section>

      {/* 规则列表 */}
      <div className="rules-panel-resizer" title="拖拽调整规则区高度" onMouseDown={startPanelResize}><span /></div>
      <section className="rules-section" style={{ flex: `0 0 ${rulesLayout.panelHeight}px` }}>
        <div className="section-head">
          <div className="section-title"><GripVertical size={16} /> 规则 <span className="count-badge">{rules.filter((r) => r.enabled).length}</span><span className="dim">（从上到下依次执行，双击编辑）</span></div>
          <div className="section-tools">
            {/* 模板选择器 */}
            <div className="tpl-select" onClick={(e) => e.stopPropagation()}>
              <button className="btn ghost small" onClick={() => setTplMenuOpen((v) => !v)}><Layers size={14} /> {activeTemplateId ? (templates.find((t) => t.id === activeTemplateId)?.name ?? '模板') : '规则模板'} <ChevronDown2 size={13} /></button>
              {tplMenuOpen && (
                <div className="tpl-menu">
                  <div className="tpl-menu-title">规则模板 / 方案</div>
                  {templates.length === 0 && <div className="tpl-empty">还没有保存的模板</div>}
                  {templates.map((tpl) => (
                    <div key={tpl.id} className={`tpl-row ${activeTemplateId === tpl.id ? 'active' : ''}`}>
                      {renamingTplId === tpl.id ? (
                        <input className="tpl-rename-input" autoFocus defaultValue={tpl.name}
                          onBlur={(e) => renameTemplate(tpl.id, e.target.value)}
                          onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') setRenamingTplId(null) }}
                        />
                      ) : (
                        <button className="tpl-apply" onClick={() => applyTemplate(tpl)} title="点击切换到此模板">{tpl.name} <small>{tpl.rules.length} 条</small></button>
                      )}
                      <button className="icon-btn tiny" title="重命名" onClick={() => setRenamingTplId(tpl.id)}><Pencil size={12} /></button>
                      <button className="icon-btn tiny danger" title="删除" onClick={() => deleteTemplate(tpl.id)}><X size={13} /></button>
                    </div>
                  ))}
                  <div className="tpl-save-row">
                    <input value={tplNameDraft} onChange={(e) => setTplNameDraft(e.target.value)} placeholder="新模板名称" onKeyDown={(e) => { if (e.key === 'Enter') saveAsTemplate(tplNameDraft) }} />
                    <button className="btn mini" onClick={() => saveAsTemplate(tplNameDraft)}><Save size={12} /> 保存</button>
                  </div>
                </div>
              )}
            </div>
            <span className="toolbar-sep" />
            <button className="text-btn" onClick={() => { setRules((prev) => prev.map((r) => ({ ...r, enabled: true }))); rulesChanged() }}>标记全部</button>
            <button className="text-btn" onClick={() => { setRules((prev) => prev.map((r) => ({ ...r, enabled: false }))); rulesChanged() }}>取消全部标记</button>
            <button className="text-btn" onClick={() => { setSelectedRules(new Set(rules.map((r) => r.id))); showToast('info', '已选中全部规则，点击「移除选中」删除') }}>选中全部</button>
            <button className="text-btn danger-text" disabled={selectedRules.size === 0} onClick={removeSelectedRules}>移除选中 ({selectedRules.size})</button>
            <button className="text-btn" onClick={() => { setRules([]); setSelectedRules(new Set()); rulesChanged() }}>移除全部</button>
          </div>
        </div>
        <div className="rules-table-wrap">
          {rules.length === 0 ? (
            <div className="rules-empty">点击「添加规则」开始配置</div>
          ) : (
            <table className="rules-table" style={{ tableLayout: 'fixed' }}>
              <colgroup>
                {RULE_COLUMNS.map((def) => <col key={def.key} style={{ width: ruleColWidth(def.key, rulesLayout) }} />)}
              </colgroup>
              <thead><tr>
                {RULE_COLUMNS.map((def) => (
                  <th key={def.key} className={def.key === 'num' || def.key === 'selected' || def.key === 'enabled' || def.key === 'ops' ? `col-${def.key === 'selected' || def.key === 'enabled' ? 'mark' : def.key}` : ''}>
                    <span>{def.label}</span>
                    {!def.fixedWidth && <span className="rule-col-resizer" onMouseDown={(e) => startRuleResize(e, def.key)} onClick={(e) => e.stopPropagation()} />}
                  </th>
                ))}
              </tr></thead>
              <tbody>
                {rules.map((rule, index) => (
                  <tr key={rule.id}
                    className={`${rule.enabled ? '' : 'disabled'} ${selectedRules.has(rule.id) ? 'selected' : ''}`}
                    onDoubleClick={() => setEditingRule(rule)}
                  >
                    <td className="col-num">{index + 1}</td>
                    <td className="col-mark" onClick={(e) => e.stopPropagation()}>
                      <input type="checkbox" title="选中标记，点击上方「移除选中」删除" checked={selectedRules.has(rule.id)} onChange={() => toggleRuleSelected(rule.id)} />
                    </td>
                    <td className="col-mark" onClick={(e) => e.stopPropagation()}>
                      <input type="checkbox" title="启用/禁用此规则" checked={rule.enabled} onChange={(e) => updateRule(rule.id, { enabled: e.target.checked })} />
                    </td>
                    <td><strong>{RULE_LABELS[rule.type]}</strong></td>
                    <td className="rule-desc">{rule.comment || describeRule(rule)}</td>
                    <td className="col-ops">
                      <button className="icon-btn tiny" title="上移" onClick={() => moveRule(index, -1)} disabled={index === 0}><ChevronUp size={14} /></button>
                      <button className="icon-btn tiny" title="下移" onClick={() => moveRule(index, 1)} disabled={index === rules.length - 1}><ChevronDown size={14} /></button>
                      <button className="icon-btn tiny" title="复制规则" onClick={() => duplicateRule(rule)}><Copy size={13} /></button>
                      <button className="icon-btn tiny" title="编辑规则" onClick={() => setEditingRule(rule)}><Pencil size={13} /></button>
                      <button className="icon-btn tiny danger" title="移除规则" onClick={() => removeRule(rule.id)}><X size={14} /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
        <div className="rules-add-bar">
          <button className="btn secondary" onClick={() => setEditingRule(makeRule('replace'))}><Plus size={15} /> 添加规则</button>
          <div className="quick-add">
            {(Object.keys(RULE_LABELS) as RuleType[]).map((type) => (
              <button key={type} onClick={() => { setRules((prev) => [...prev, makeRule(type)]); rulesChanged() }} title={`快速添加：${RULE_LABELS[type]}`}>{RULE_LABELS[type]}</button>
            ))}
          </div>
        </div>
      </section>

      {/* 状态栏 */}
      <footer className="statusbar">
        <span><CheckCircle2 size={13} /> 本地处理</span>
        <span>{items.length} 个文件 · {markedCount} 个已标记 · {changedCount} 个将改变{errorCount > 0 ? ` · ${errorCount} 个错误` : ''}</span>
        <span className="status-hint"><Info size={13} /> 双击新文件名可手动修改 · 右键表头选择列 · 拖拽列边界调整宽度</span>
      </footer>

      {editingRule && <RuleEditor rule={editingRule} onSave={handleSaveRule} onClose={() => setEditingRule(null)} />}

      {colMenu && (
        <div className="col-menu" style={{ left: colMenu.x, top: colMenu.y }} onClick={(e) => e.stopPropagation()}>
          <div className="col-menu-title">显示的列（右键表头可调出）</div>
          {colConfig.order.map((key) => {
            const def = columnDef(key)
            const checked = colConfig.visible.includes(key)
            return (
              <label key={key} className={`col-menu-item ${def.locked ? 'locked' : ''}`}>
                <input type="checkbox" checked={checked} disabled={def.locked} onChange={() => toggleColumn(key)} />
                <span>{def.label}</span>
                {def.locked && <small>固定</small>}
              </label>
            )
          })}
          <button className="col-menu-reset" onClick={resetColumns}><RotateCcw size={12} /> 恢复默认列宽与列</button>
          <p className="col-menu-tip">拖拽表头右侧边界可调整列宽</p>
        </div>
      )}

      {confirmOpen && (
        <div className="modal-backdrop" onClick={() => setConfirmOpen(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-icon"><AlertTriangle size={24} /></div>
            <h3>确认执行重命名？</h3>
            <p>将对 <strong>{changedCount}</strong> 个标记为 ✓ 的文件重命名。完成后可点击「撤销」恢复。</p>
            <div className="modal-actions"><button className="btn secondary" onClick={() => setConfirmOpen(false)}>取消</button><button className="btn primary" onClick={handleExecute}>确认执行</button></div>
          </div>
        </div>
      )}

      {toast && <div className={`toast ${toast.kind}`}>{toast.kind === 'success' ? <CheckCircle2 size={17} /> : toast.kind === 'error' ? <AlertTriangle size={17} /> : <Info size={17} />}<span>{toast.message}</span></div>}
    </div>
  )
}
