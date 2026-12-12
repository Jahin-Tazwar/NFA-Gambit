# Compiles the C++ engine (src/engine) + the bridge into WebAssembly for the website.
# Requires the Emscripten SDK (em++ on PATH, or set $env:EMSDK).
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$out  = Join-Path $PSScriptRoot "engine"
New-Item -ItemType Directory -Force $out | Out-Null

$emxx = "em++"
if ($env:EMSDK) { $emxx = Join-Path $env:EMSDK "upstream/emscripten/em++.bat" }

$exports = @(
  "_ng_new_game","_ng_clear","_ng_place","_ng_piece_at","_ng_active_color",
  "_ng_move_buffer","_ng_legal_for_square","_ng_pseudo_for_square","_ng_legal_all","_ng_play","_ng_undo",
  "_ng_in_check","_ng_status","_ng_eval","_ng_best_move"
) -join ","

& $emxx -std=c++17 -O3 `
  -I "$root/src/engine" `
  "$root/src/engine/Board.cpp" "$root/src/engine/Piece.cpp" "$root/src/engine/Move.cpp" `
  "$PSScriptRoot/bridge/bridge.cpp" `
  "-sMODULARIZE=1" "-sEXPORT_ES6=1" "-sENVIRONMENT=worker,web" `
  "-sALLOW_MEMORY_GROWTH=1" "-sSTACK_SIZE=1048576" `
  "-sEXPORTED_FUNCTIONS=$exports" `
  "-sEXPORTED_RUNTIME_METHODS=HEAP32" `
  -o "$out/gambit.js"

if ($LASTEXITCODE -ne 0) { throw "em++ failed" }
Write-Host "Built $out/gambit.js + gambit.wasm"
