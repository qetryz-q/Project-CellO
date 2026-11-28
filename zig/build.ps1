$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot
New-Item -ItemType Directory -Force -Path "..\wasm" | Out-Null

Write-Host "Сборка Cell Lab EVO (Zig -> WebAssembly ReleaseFast)..." -ForegroundColor Cyan
zig version

zig build-exe src\wasm_api.zig `
  -target wasm32-freestanding `
  -O ReleaseFast `
  -fno-entry `
  -rdynamic `
  -femit-bin=..\wasm\cell_lab.wasm

Get-Item "..\wasm\cell_lab.wasm" | Select-Object Name, Length
Write-Host "Готово! Файл создан: wasm\cell_lab.wasm" -ForegroundColor Green
