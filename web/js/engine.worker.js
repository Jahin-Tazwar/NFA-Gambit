// Hosts one instance of the C++ engine (WebAssembly) off the main thread.
import createModule from '../engine/gambit.js';

const ready = createModule();
let m;

function moves(count) {
  const ptr = m._ng_move_buffer() >> 2;
  return Array.from(m.HEAP32.subarray(ptr, ptr + count));
}

function state() {
  const board = new Array(64);
  for (let i = 0; i < 64; i++) board[i] = m._ng_piece_at(i);
  return {
    board,
    turn: m._ng_active_color(),
    status: m._ng_status(),
    eval: m._ng_eval(),
    legal: moves(m._ng_legal_all()),
  };
}

const commands = {
  newGame() { m._ng_new_game(); return state(); },
  setPosition(pieces) {
    m._ng_clear();
    for (const [type, color, sq] of pieces) m._ng_place(type, color, sq);
    return state();
  },
  state,
  legalFor(sq) { return moves(m._ng_legal_for_square(sq)); },
  pseudoFor(sq) { return moves(m._ng_pseudo_for_square(sq)); },
  play(code) { const ok = m._ng_play(code) === 1; return { ok, ...state() }; },
  undo(times = 1) { for (let i = 0; i < times; i++) m._ng_undo(); return state(); },
  think(depth) {
    const t0 = performance.now();
    const move = m._ng_best_move(depth);
    return { move, ms: performance.now() - t0 };
  },
  bench(depth) {
    m._ng_new_game();
    const t0 = performance.now();
    m._ng_best_move(depth);
    return performance.now() - t0;
  },
};

self.onmessage = async ({ data }) => {
  m = m || (await ready);
  const { id, cmd, args = [] } = data;
  try {
    self.postMessage({ id, result: commands[cmd](...args) });
  } catch (err) {
    self.postMessage({ id, error: String(err) });
  }
};
