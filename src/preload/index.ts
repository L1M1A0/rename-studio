import { contextBridge, ipcRenderer, webUtils } from 'electron'
import type {
  FileItem,
  RenameRule,
  PreviewItem,
  ExecuteResult,
  RenameRecord
} from '../shared/types'

const api = {
  platform: process.platform,
  pickFiles: (): Promise<FileItem[]> => ipcRenderer.invoke('file:pick-files'),
  pickFolder: (recursive: boolean): Promise<FileItem[]> =>
    ipcRenderer.invoke('file:pick-folder', recursive),
  scan: (dirPath: string, recursive: boolean): Promise<FileItem[]> =>
    ipcRenderer.invoke('file:scan', dirPath, recursive),
  addPaths: (paths: string[], recursive: boolean): Promise<FileItem[]> =>
    ipcRenderer.invoke('file:add-paths', paths, recursive),
  preview: (items: FileItem[], rules: RenameRule[]): Promise<PreviewItem[]> =>
    ipcRenderer.invoke('file:preview', items, rules),
  execute: (items: FileItem[], rules: RenameRule[]): Promise<ExecuteResult> =>
    ipcRenderer.invoke('file:execute', items, rules),
  undo: (record: RenameRecord): Promise<ExecuteResult> =>
    ipcRenderer.invoke('file:undo', record),
  showInFolder: (filePath: string): Promise<void> =>
    ipcRenderer.invoke('file:show', filePath),
  windowMinimize: (): Promise<void> => ipcRenderer.invoke('window:minimize'),
  windowMaximize: (): Promise<void> => ipcRenderer.invoke('window:maximize'),
  windowClose: (): Promise<void> => ipcRenderer.invoke('window:close'),
  /** 从拖放的 File 对象取本地路径（Electron 32+ File.path 已移除） */
  getFilePath: (file: File): string => webUtils.getPathForFile(file)
}

contextBridge.exposeInMainWorld('api', api)
