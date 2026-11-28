# Cell Lab EVO — Zig (WebAssembly) Edition

Ядро симуляции (`config`, `world`, `physics`, `genetics`) переписано на **Zig** и компилируется в `wasm/cell_lab.wasm` (`wasm32-freestanding`, `-O ReleaseFast`).

Весь интерфейс, редактор генома, справочник и рендер на Canvas остаются в браузере (работает и на ПК, и на телефоне через Termux). Пока `wasm/cell_lab.wasm` не собран, приложение автоматически работает на JS-движке без ошибок.

## Быстрый запуск в Termux (Android)

1. Установите Zig:
   ```bash
   pkg update && pkg install zig
   ```
2. Распакуйте файлы проекта в `~/cell-lab` (сохраняя структуру папок `zig/`, `js/`, `css/`, `wasm/`).
3. Соберите WebAssembly-модуль:
   ```bash
   cd ~/cell-lab
   bash zig/build.sh
   ```
   В папке `wasm/` появится файл `cell_lab.wasm` (~30–50 КБ).
4. Запустите локальный сервер (`cell-run`) и откройте `http://127.0.0.1:8082`.
   В карточке статистики слева вверху появится строка **`Ядро: Zig WASM ⚡`**.
5. Отправьте обновлённый проект на Google Диск через `cell-push`.

## Сборка на ПК (Windows PowerShell)

1. Установите Zig (`winget install zig.zig` или с https://ziglang.org/download/).
2. В папке проекта выполните:
   ```powershell
   .\zig\build.ps1
   ```

## Структура Zig-ядра

- `zig/src/rng.zig` — автономный Xoshiro256++ PRNG (не зависит от версии `std.Random` в Zig 0.13 / 0.14 / 0.15).
- `zig/src/config.zig` — все 20 типов клеток, `Mode` (C-ABI, 84 байта), `EnvConfig`, математика.
- `zig/src/world.zig` — плоские статические буферы (до 10 000 клеток, 40 000 связей), пул геномов с ref-counting, пространственная сетка на связных списках без аллокаций и zero-copy буферы `RenderCell` / `RenderLink`.
- `zig/src/genetics.zig` — `divideCellAt`, `mutateGenomeRandom`, `mutateGenomeSmart` (все 4 стратегии, 8 архитектур, `configureLogicalMode`, `autoWireReceivers`, `isViableGenome`), `spawnPrimordialSoup`.
- `zig/src/physics.zig` — физика всех 20 типов клеток, 4 раздельных канала Миоцита, броня Кератиноцита и её ремонт/стачивание, шипы Спиноцита, затенение Фотоцитов, сетка для Цилиоцита и сенсоров.
- `zig/src/wasm_api.zig` — экспорт C-ABI функций для `js/wasm_bridge.js`.
- `js/wasm_bridge.js` — загрузка `wasm/cell_lab.wasm`, упаковка/распаковка геномов и zero-copy рендер напрямую из линейной памяти WASM.
