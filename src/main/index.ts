import { app, shell, BrowserWindow, ipcMain, dialog } from 'electron'
import { join, basename, dirname } from 'path'
import { promises as fs, statSync } from 'fs'
import { randomUUID } from 'crypto'
import type { FileItem, RenameRule, PreviewItem, ExecuteResult, RenameRecord } from '../shared/types'
import { analyzeRenames, splitName } from '../shared/rules'

const isDev = !app.isPackaged

function createWindow(): void {
  const mainWindow = new BrowserWindow({
    width: 1320,
    height: 880,
    minWidth: 960,
    minHeight: 640,
    show: false,
    autoHideMenuBar: true,
    // macOS 使用原生红绿灯按钮；Windows 用自绘标题栏按钮
    ...(process.platform === 'darwin'
      ? { titleBarStyle: 'default' as const }
      : { titleBarStyle: 'hidden' as const }),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false,
      contextIsolation: true
    }
  })

  mainWindow.on('ready-to-show', () => mainWindow.show())

  mainWindow.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url)
    return { action: 'deny' }
  })

  if (isDev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

/** 窗口控制：供渲染层自绘的标题栏按钮调用 */
ipcMain.handle('window:minimize', () => BrowserWindow.getFocusedWindow()?.minimize())
ipcMain.handle('window:maximize', () => {
  const win = BrowserWindow.getFocusedWindow()
  if (!win) return
  if (win.isMaximized()) win.unmaximize()
  else win.maximize()
})
ipcMain.handle('window:close', () => BrowserWindow.getFocusedWindow()?.close())

/** 递归扫描目录，返回其中的文件与文件夹条目 */
async function scanDirectory(dirPath: string, recursive: boolean): Promise<FileItem[]> {
  const results: FileItem[] = []
  async function walk(dir: string): Promise<void> {
    const dirents = await fs.readdir(dir, { withFileTypes: true }).catch(() => [])
    for (const dent of dirents) {
      const full = join(dir, dent.name)
      const isDir = dent.isDirectory()
      let size = 0
      let mtime = 0
      let ctime = 0
      try {
        const st = await fs.stat(full)
        size = st.size
        mtime = st.mtimeMs
        ctime = st.birthtimeMs || st.ctimeMs
      } catch {
        // 忽略无法访问的项目
      }
      const { base, ext } = splitName(dent.name)
      results.push({ path: full, dir, name: dent.name, base, ext, isDir, size, mtime, ctime, marked: true, manualName: null })
      if (isDir && recursive) {
        await walk(full)
      }
    }
  }
  await walk(dirPath)
  return results
}

function fileFromPath(filePath: string): FileItem {
  const name = basename(filePath)
  const dir = dirname(filePath)
  const { base, ext } = splitName(name)
  let size = 0
  let mtime = 0
  let ctime = 0
  try {
    const st = statSync(filePath)
    size = st.size
    mtime = st.mtimeMs
    ctime = st.birthtimeMs || st.ctimeMs
  } catch {
    // 忽略
  }
  return { path: filePath, dir, name, base, ext, isDir: false, size, mtime, ctime, marked: true, manualName: null }
}

/** 检查目标路径是否已存在于文件系统（不区分大小写） */
async function pathExistsInsensitive(targetPath: string): Promise<boolean> {
  const dir = dirname(targetPath)
  const name = basename(targetPath).toLowerCase()
  const entries = await fs.readdir(dir).catch(() => [] as string[])
  return entries.some((e) => e.toLowerCase() === name)
}

app.whenReady().then(() => {
  app.setAppUserModelId('com.workbuddy.renamestudio')

  // 选择文件（多选）
  ipcMain.handle('file:pick-files', async () => {
    const result = await dialog.showOpenDialog({
      title: '选择要重命名的文件（可多选）',
      properties: ['openFile', 'multiSelections']
    })
    if (result.canceled) return []
    return result.filePaths.map(fileFromPath)
  })

  // 选择文件夹并扫描
  ipcMain.handle('file:pick-folder', async (_e, recursive: boolean) => {
    const result = await dialog.showOpenDialog({
      title: '选择要重命名的文件夹',
      properties: ['openDirectory']
    })
    if (result.canceled || result.filePaths.length === 0) return []
    return await scanDirectory(result.filePaths[0], recursive)
  })

  // 对已选文件夹重新扫描（切换递归选项时）
  ipcMain.handle('file:scan', async (_e, dirPath: string, recursive: boolean) => {
    return await scanDirectory(dirPath, recursive)
  })

  // 从路径列表添加（拖放用）：自动区分文件与文件夹
  ipcMain.handle('file:add-paths', async (_e, paths: string[], recursive: boolean) => {
    const results: FileItem[] = []
    for (const p of paths) {
      try {
        const st = await fs.stat(p)
        if (st.isDirectory()) {
          results.push(...(await scanDirectory(p, recursive)))
        } else {
          results.push(fileFromPath(p))
        }
      } catch {
        // 忽略无法访问的路径
      }
    }
    // 去重（同一路径只保留一次）
    const seen = new Set<string>()
    return results.filter((item) => {
      const key = item.path.toLowerCase()
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
  })

  // 预览（主进程复核，渲染层也会本地预览，此处用于执行前的最终校验）
  ipcMain.handle('file:preview', async (_e, items: FileItem[], rules: RenameRule[]) => {
    const previews = analyzeRenames(items, rules, process.platform)
    // 文件系统实际冲突检测
    for (const preview of previews) {
      if (preview.error || !preview.changed) continue
      const target = join(preview.item.dir, preview.newName)
      if (await pathExistsInsensitive(target)) {
        // 若目标是本次要改名掉的某个源文件，则不算冲突（两阶段重命名会处理）
        const isSource = previews.some(
          (p) => p.changed && p.item.path.toLowerCase() === target.toLowerCase()
        )
        if (!isSource) preview.error = '目标位置已存在同名文件'
      }
    }
    return previews
  })

  // 执行批量重命名（两阶段：先全部改为临时名，再改为目标名，避免交换/链式冲突）
  ipcMain.handle('file:execute', async (_e, items: FileItem[], rules: RenameRule[]) => {
    const previews: PreviewItem[] = analyzeRenames(items, rules, process.platform)
    const errors: ExecuteResult['errors'] = []
    const valid: Array<{ item: FileItem; newName: string }> = []

    // 执行前最终校验（只处理标记项）
    for (const preview of previews) {
      if (!preview.item.marked) continue
      if (preview.error) {
        errors.push({ from: preview.item.name, to: preview.newName, message: preview.error })
        continue
      }
      if (!preview.changed) continue
      const target = join(preview.item.dir, preview.newName)
      if (await pathExistsInsensitive(target)) {
        const isSource = previews.some(
          (p) => p.changed && p.item.path.toLowerCase() === target.toLowerCase()
        )
        if (!isSource) {
          errors.push({ from: preview.item.name, to: preview.newName, message: '目标位置已存在同名文件' })
          continue
        }
      }
      valid.push({ item: preview.item, newName: preview.newName })
    }

    // 阶段一：全部改为临时名
    const staged: Array<{ tempPath: string; finalPath: string; originalPath: string }> = []
    for (const { item, newName } of valid) {
      const tempName = `.__rename_tmp_${randomUUID()}__`
      const tempPath = join(item.dir, tempName)
      try {
        await fs.rename(item.path, tempPath)
        staged.push({ tempPath, finalPath: join(item.dir, newName), originalPath: item.path })
      } catch (error) {
        errors.push({
          from: item.name,
          to: newName,
          message: error instanceof Error ? error.message : String(error)
        })
      }
    }

    // 阶段二：临时名改为目标名；失败的回滚到原名
    const committed: Array<{ from: string; to: string }> = []
    for (const stage of staged) {
      try {
        await fs.rename(stage.tempPath, stage.finalPath)
        committed.push({ from: stage.originalPath, to: stage.finalPath })
      } catch (error) {
        errors.push({
          from: basename(stage.originalPath),
          to: basename(stage.finalPath),
          message: error instanceof Error ? error.message : String(error)
        })
        try {
          await fs.rename(stage.tempPath, stage.originalPath)
        } catch {
          // 极端情况：临时名回滚失败，记录以便人工处理
          errors.push({
            from: basename(stage.tempPath),
            to: basename(stage.originalPath),
            message: '回滚失败，请手动恢复该文件'
          })
        }
      }
    }

    const result: ExecuteResult = {
      success: committed.length,
      failed: errors.length,
      errors,
      record: committed.length > 0 ? { entries: committed, createdAt: Date.now() } : null
    }
    return result
  })

  // 撤销上一次重命名
  ipcMain.handle('file:undo', async (_e, record: RenameRecord) => {
    const errors: ExecuteResult['errors'] = []
    const staged: Array<{ tempPath: string; originalPath: string; currentPath: string }> = []

    for (const entry of record.entries) {
      const tempName = `.__undo_tmp_${randomUUID()}__`
      const tempPath = join(dirname(entry.to), tempName)
      try {
        await fs.rename(entry.to, tempPath)
        staged.push({ tempPath, originalPath: entry.from, currentPath: entry.to })
      } catch (error) {
        errors.push({
          from: basename(entry.to),
          to: basename(entry.from),
          message: error instanceof Error ? error.message : String(error)
        })
      }
    }

    let success = 0
    for (const stage of staged) {
      try {
        await fs.rename(stage.tempPath, stage.originalPath)
        success++
      } catch (error) {
        errors.push({
          from: basename(stage.currentPath),
          to: basename(stage.originalPath),
          message: error instanceof Error ? error.message : String(error)
        })
        try {
          await fs.rename(stage.tempPath, stage.currentPath)
        } catch {
          errors.push({
            from: basename(stage.tempPath),
            to: basename(stage.currentPath),
            message: '撤销回滚失败，请手动恢复该文件'
          })
        }
      }
    }
    return { success, failed: errors.length, errors }
  })

  // 在系统文件管理器中显示文件
  ipcMain.handle('file:show', async (_e, filePath: string) => {
    shell.showItemInFolder(filePath)
  })

  createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
