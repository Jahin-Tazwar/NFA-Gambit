// Promise wrapper around engine.worker.js + shared chess helpers for the UI.

export const TYPE = { Pawn: 0, Bishop: 1, Knight: 2, Rook: 3, Queen: 4, King: 5, None: 6 };
export const FLAG = { Normal: 0, Double: 1, EnPassant: 2, Castling: 3, Promotion: 4 };
export const WHITE = 0, BLACK = 1;

const TYPE_NAMES = ['pawn', 'bishop', 'knight', 'rook', 'queen', 'king'];
const LETTER = ['', 'B', 'N', 'R', 'Q', 'K'];

export const pieceColor = (p) => (p >> 3);
export const pieceType = (p) => (p & 7);
export const pieceSrc = (p) =>
  `assets/pieces/${pieceColor(p) === WHITE ? 'white' : 'black'}-${TYPE_NAMES[pieceType(p)]}.png`;

export const from = (c) => c & 63;
export const to = (c) => (c >> 6) & 63;
export const flag = (c) => (c >> 12) & 7;
export const promo = (c) => (c >> 15) & 7;

export const file = (sq) => sq % 8;
export const rank = (sq) => (sq / 8) | 0;
export const sqName = (sq) => 'abcdefgh'[file(sq)] + (rank(sq) + 1);

// Short algebraic notation, computed from the position before the move.
export function san(board, code, legal, statusAfter) {
  const s = from(code), e = to(code), p = board[s], t = pieceType(p);
  let out;
  if (flag(code) === FLAG.Castling) out = file(e) === 6 ? 'O-O' : 'O-O-O';
  else {
    const capture = board[e] !== -1 || flag(code) === FLAG.EnPassant;
    if (t === TYPE.Pawn) {
      out = (capture ? 'abcdefgh'[file(s)] + 'x' : '') + sqName(e);
      if (flag(code) === FLAG.Promotion) out += '=' + LETTER[promo(code)];
    } else {
      const rivals = legal.filter((c) => to(c) === e && from(c) !== s && board[from(c)] === p);
      let dis = '';
      if (rivals.length) {
        const sameFile = rivals.some((c) => file(from(c)) === file(s));
        const sameRank = rivals.some((c) => rank(from(c)) === rank(s));
        dis = !sameFile ? 'abcdefgh'[file(s)] : !sameRank ? String(rank(s) + 1) : sqName(s);
      }
      out = LETTER[t] + dis + (capture ? 'x' : '') + sqName(e);
    }
  }
  if (statusAfter === 2) out += '#';
  else if (statusAfter === 1) out += '+';
  return out;
}

export class Engine {
  constructor() {
    this.worker = new Worker(new URL('./engine.worker.js', import.meta.url), { type: 'module' });
    this.seq = 0;
    this.pending = new Map();
    this.worker.onmessage = ({ data }) => {
      const p = this.pending.get(data.id);
      if (!p) return;
      this.pending.delete(data.id);
      data.error ? p.reject(new Error(data.error)) : p.resolve(data.result);
    };
  }
  call(cmd, ...args) {
    const id = ++this.seq;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.worker.postMessage({ id, cmd, args });
    });
  }
  newGame() { return this.call('newGame'); }
  setPosition(pieces) { return this.call('setPosition', pieces); }
  state() { return this.call('state'); }
  legalFor(sq) { return this.call('legalFor', sq); }
  pseudoFor(sq) { return this.call('pseudoFor', sq); }
  play(code) { return this.call('play', code); }
  undo(times) { return this.call('undo', times); }
  think(depth) { return this.call('think', depth); }
  bench(depth) { return this.call('bench', depth); }
}
