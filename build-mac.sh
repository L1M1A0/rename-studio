#!/bin/bash
# 在 macOS 上运行此脚本，构建 Universal 版（同时支持 Intel 与 Apple Silicon）
# 用法：把整个 rename-studio 文件夹拷到 Mac 上，终端进入该目录后执行：
#   chmod +x build-mac.sh && ./build-mac.sh

set -e

echo "== 1/3 检查 Node.js =="
if ! command -v node >/dev/null 2>&1; then
  echo "未找到 Node.js，请先安装：https://nodejs.org （建议 20 LTS）"
  exit 1
fi
node -v

echo "== 2/3 安装依赖 =="
npm install --registry=https://registry.npmmirror.com

echo "== 3/3 构建 macOS Universal 版（dmg + zip）=="
npm run build
npx electron-builder --mac --universal

echo ""
echo "构建完成！产物在 dist-v6/ 目录下："
echo "  - 批量重命名工坊 2.4.0.dmg"
echo "  - 批量重命名工坊 2.4.0-universal.zip"
echo ""
echo "首次打开若提示「无法验证开发者」，右键 > 打开 即可（未签名应用的正常提示）。"
