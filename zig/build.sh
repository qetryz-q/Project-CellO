#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"
mkdir -p ../wasm

echo "🔨 Сборка Cell Lab EVO (Zig → WebAssembly ReleaseFast)..."
zig version

zig build-exe src/wasm_api.zig \
  -target wasm32-freestanding \
  -O ReleaseFast \
  -fno-entry \
  -rdynamic \
  -femit-bin=../wasm/cell_lab.wasm

ls -lh ../wasm/cell_lab.wasm
echo "✅ Готово! Файл создан: wasm/cell_lab.wasm"
echo "   Запустите локальный сервер (cell-run) и обновите страницу в браузере."
