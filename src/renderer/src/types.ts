import type {
  FileItem,
  RenameRule,
  PreviewItem,
  ExecuteResult,
  RenameRecord,
  RuleType,
  CaseMode,
  CaseExtMode,
  Occurrence,
  InsertWhere
} from '../../shared/types'

declare global {
  interface Window {
    api: {
      platform: string
      pickFiles: () => Promise<FileItem[]>
      pickFolder: (recursive: boolean) => Promise<FileItem[]>
      scan: (dirPath: string, recursive: boolean) => Promise<FileItem[]>
      addPaths: (paths: string[], recursive: boolean) => Promise<FileItem[]>
      preview: (items: FileItem[], rules: RenameRule[]) => Promise<PreviewItem[]>
      execute: (items: FileItem[], rules: RenameRule[]) => Promise<ExecuteResult>
      undo: (record: RenameRecord) => Promise<ExecuteResult>
      showInFolder: (filePath: string) => Promise<void>
      windowMinimize: () => Promise<void>
      windowMaximize: () => Promise<void>
      windowClose: () => Promise<void>
      getFilePath: (file: File) => string
    }
  }
}

export type {
  FileItem,
  RenameRule,
  PreviewItem,
  ExecuteResult,
  RenameRecord,
  RuleType,
  CaseMode,
  CaseExtMode,
  Occurrence,
  InsertWhere
}
