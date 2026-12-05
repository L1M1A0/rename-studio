# 批量重命名工坊

一个本地运行的批量文件重命名桌面工具。通过组合多条规则，实时预览重命名结果，支持撤销，全程本地处理、文件不上传。基于 Electron + React + TypeScript 构建，支持 Windows 与 macOS。

## 截图

**主界面** — 拖放或选择文件，下方配置规则，中间实时对照新文件名：

![主界面](docs/images/01-main-empty.png)

**规则编辑** — 16 种规则可配置，输入框支持插入元标签（文件名、大小、创建/修改日期等）：

![规则编辑与元标签](docs/images/02-rule-editor.png)

**批量预览** — 文件表格显示原文名、新文件名、修改时间、创建时间，勾选标记后执行：

![批量预览](docs/images/03-preview.png)

## 功能特性

- **16 种可组合规则**，按顺序依次作用于文件名：
  替换、插入、删除、移除、去除、大小写、填充、序列化、正则、扩展名、清理、重排、随机化、日期格式重转、音译、用户输入
- **元标签系统**：`%:BaseName:` `%:Extension:` `%:DateModified:` `%:SizeKB:` 等，可在替换/插入规则中引用，日期支持精确到时分秒的多种格式
- **实时预览**：规则或文件任意变化后立即重算新文件名，冲突、非法字符、重名高亮提示
- **安全执行**：两阶段重命名（先改临时名再改目标名，避免交换冲突），失败自动回滚，完成后可一键撤销
- **规则模板**：把整套规则保存为命名模板，一键切换、重命名、删除，本地持久化
- **灵活的表格**：右键选择显示的元信息列，拖拽调整列宽；规则表列宽与面板高度均可自由调节
- **手动命名**：双击新文件名单元格可直接修改，覆盖规则结果
- **跨平台**：Windows 与 macOS 均采用各自的文件名校验与窗口样式

## 快速开始

### 下载安装
从本仓库 [Releases](../../releases) 下载对应平台的安装包：

- **Windows**：`批量重命名工坊 Setup x.x.x.exe`（安装版）或 `win-unpacked` 内的免安装版
- **macOS**：`.dmg`（Universal，同时支持 Intel 与 Apple Silicon）

> 应用未签名。Windows 首次安装可能出现 SmartScreen 提示；macOS 首次打开需右键 → 打开。

### 使用流程
1. 点击「添加文件 / 添加文件夹」或直接把文件拖入窗口
2. 在下方规则区点击「添加规则」，选择规则类型并配置参数
3. 中间表格实时显示原名 → 新名，确认无误后勾选要改的文件
4. 点击「重命名」执行；如有误操作，点「撤销」还原

## 从源码构建

环境要求：Node.js 18+

```bash
npm install
npm run typecheck   # 类型检查
npm run build       # 构建
npm run electron:dev  # 开发模式（如已配置）
```

打包 Windows 版：

```bash
npx electron-builder --win
```

打包 macOS 版（**必须在 macOS 上执行**，electron-builder 不支持跨平台构建 macOS 包）：

```bash
chmod +x build-mac.sh && ./build-mac.sh
```

或使用仓库内置的 [GitHub Actions 工作流](.github/workflows/build.yml)，在云端同时构建 Windows 与 macOS 安装包。

## 技术栈

Electron 35 · React 18 · TypeScript 5 · Vite 5 · electron-vite · electron-builder
