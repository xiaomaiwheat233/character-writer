$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
if (-not (Get-Command npm -ErrorAction SilentlyContinue)) {
  Write-Host '未找到 npm，请先安装 Node.js 18 或更高版本。' -ForegroundColor Red
  Read-Host '按回车退出'
  exit 1
}
if (-not (Test-Path -LiteralPath (Join-Path $PSScriptRoot 'node_modules'))) {
  Write-Host '首次启动，正在安装依赖……' -ForegroundColor Cyan
  npm install
  if ($LASTEXITCODE -ne 0) { Read-Host '安装失败，按回车退出'; exit $LASTEXITCODE }
}
Write-Host '启动开发服务器。浏览器打开 http://localhost:5173/' -ForegroundColor Green
npm run dev
