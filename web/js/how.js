// "How it thinks": one position, followed through the real engine step by step.
import { TYPE, WHITE, BLACK, from, to, file, rank, pieceColor, pieceType, pieceSrc, san } from './engine.js';

const $ = (id) => document.getElementById(id);
const sq = (n) => 'abcdefgh'.indexOf(n[0]) + (n[1] - 1) * 8;
const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'];

// Black's knight on d5 is pinned to its king on b7 by the bishop on f3.
// White starts with a pawn on h2 and plays h3, so black is to move.
const SETUP = [
  [TYPE.King, WHITE, 'g1'], [TYPE.Bishop, WHITE, 'f3'], [TYPE.Rook, WHITE, 'c1'],
  [TYPE.Pawn, WHITE, 'f2'], [TYPE.Pawn, WHITE, 'g2'], [TYPE.Pawn, WHITE, 'h2'],
  [TYPE.King, BLACK, 'b7'], [TYPE.Knight, BLACK, 'd5'], [TYPE.Rook, BLACK, 'h8'],
  [TYPE.Pawn, BLACK, 'a7'], [TYPE.Pawn, BLACK, 'f7'], [TYPE.Pawn, BLACK, 'g7'],
];
const KNIGHT = sq('d5');

/* Piece-square tables, copied from src/engine/Board.cpp, in the same order */
const PST = {
  [TYPE.Pawn]: [0,0,0,0,0,0,0,0, 50,50,50,50,50,50,50,50, 10,10,20,30,30,20,10,10, 5,5,10,25,25,10,5,5, 0,0,0,20,20,0,0,0, 5,-5,-10,0,0,-10,-5,5, 5,10,10,-20,-20,10,10,5, 0,0,0,0,0,0,0,0],
  [TYPE.Knight]: [-50,-40,-30,-30,-30,-30,-40,-50, -40,-20,0,0,0,0,-20,-40, -30,0,10,15,15,10,0,-30, -30,5,15,20,20,15,5,-30, -30,0,15,20,20,15,0,-30, -30,5,10,15,15,10,5,-30, -40,-20,0,5,5,0,-20,-40, -50,-40,-30,-30,-30,-30,-40,-50],
  [TYPE.Bishop]: [-20,-10,-10,-10,-10,-10,-10,-20, -10,0,0,0,0,0,0,-10, -10,0,5,10,10,5,0,-10, -10,5,5,10,10,5,5,-10, -10,0,10,10,10,10,0,-10, -10,10,10,10,10,10,10,-10, -10,5,0,0,0,0,5,-10, -20,-10,-10,-10,-10,-10,-10,-20],
  [TYPE.Rook]: [0,0,0,0,0,0,0,0, 5,10,10,10,10,10,10,5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, 0,0,0,5,5,0,0,0],
  [TYPE.Queen]: [-20,-10,-10,-5,-5,-10,-10,-20, -10,0,0,0,0,0,0,-10, -10,0,5,5,5,5,0,-10, -5,0,5,5,5,5,0,-5, 0,0,5,5,5,5,0,-5, -10,5,5,5,5,5,0,-10, -10,0,5,0,0,0,0,-10, -20,-10,-10,-5,-5,-10,-10,-20],
  kingMid: [-30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -20,-30,-30,-40,-40,-30,-30,-20, -10,-20,-20,-20,-20,-20,-20,-10, 20,20,0,0,0,0,20,20, 20,30,10,0,0,10,30,20],
  kingEnd: [-50,-40,-30,-20,-20,-30,-40,-50, -30,-20,-10,0,0,-10,-20,-30, -30,-10,20,30,30,20,-10,-30, -30,-10,30,40,40,30,-10,-30, -30,-10,30,40,40,30,-10,-30, -30,-10,20,30,30,20,-10,-30, -30,-30,0,0,0,0,-30,-30, -50,-30,-30,-30,-30,-30,-30,-50],
};
const MATERIAL = { [TYPE.Pawn]: 100, [TYPE.Knight]: 300, [TYPE.Bishop]: 300, [TYPE.Rook]: 500, [TYPE.Queen]: 900, [TYPE.King]: 0 };
const mirror = (s) => (7 - rank(s)) * 8 + file(s);

// Each piece's share of Board::eval(), in the same terms: white adds, black subtracts
function contributions(board) {
  let phase = 0;
  board.forEach((p) => {
    if (p < 0) return;
    const t = pieceType(p);
    if (t !== TYPE.King && t !== TYPE.Pawn) phase += MATERIAL[t];
  });
  const out = new Map();
  board.forEach((p, s) => {
    if (p < 0) return;
    const t = pieceType(p), white = pieceColor(p) === WHITE;
    const table = t === TYPE.King ? (phase < 1300 ? PST.kingEnd : PST.kingMid) : PST[t];
    const v = table[white ? mirror(s) : s] + MATERIAL[t];
    out.set(s, white ? v : -v);
  });
  return out;
}

const fmtMs = (ms) => (ms < 10 ? `${ms.toFixed(1)} ms` : ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(2)} s`);

export async function initHow(engine, { reduced = false } = {}) {
  const section = $('how');
  const walk = $('walk');
  const grid = $('walk-grid');
  const arrow = $('walk-arrow');
  const stepper = [...document.querySelectorAll('#stepper li')];
  const steps = [...document.querySelectorAll('#how-copy .step')];
  const ladder = [...document.querySelectorAll('#ladder li')];
  const fill = (k, v) => document.querySelectorAll(`[data-fill="${k}"]`).forEach((el) => { el.textContent = v; });

  /* --- Build the position in the engine --- */
  await engine.setPosition(SETUP.map(([t, c, n]) => [t, c, sq(n)]));
  const start = await engine.state();
  const h3 = start.legal.find((c) => from(c) === sq('h2') && to(c) === sq('h3'));
  const st = await engine.play(h3);

  const [pseudo, legalKnight] = await Promise.all([engine.pseudoFor(KNIGHT), engine.legalFor(KNIGHT)]);
  let pseudoTotal = 0;
  for (let s = 0; s < 64; s++) {
    if (st.board[s] >= 0 && pieceColor(st.board[s]) === BLACK) pseudoTotal += (await engine.pseudoFor(s)).length;
  }
  const depths = [];
  for (let d = 1; d <= 4; d++) {
    const { move, ms } = await engine.think(d);
    depths.push({ d, move, ms, name: san(st.board, move, st.legal) });
  }
  const best = depths[3];

  fill('knight-pseudo', WORDS[pseudo.length] ?? pseudo.length);
  fill('pseudo-total', pseudoTotal);
  fill('legal-total', st.legal.length);
  fill('eval', st.eval > 0 ? `+${st.eval}` : st.eval);
  fill('best', best.name);
  // The note describes what this engine does here; drop it if a build ever behaves differently
  if (!(depths[0].name === 'Rxh3' && depths[1].name !== 'Rxh3')) $('ladder-note').hidden = true;

  /* --- Draw the board --- */
  const contrib = contributions(st.board);
  const evalMatches = [...contrib.values()].reduce((a, b) => a + b, 0) === st.eval;
  const cells = [];
  for (let row = 0; row < 8; row++) for (let col = 0; col < 8; col++) {
    const s = (7 - row) * 8 + col;
    const d = document.createElement('div');
    d.className = 'sq ' + ((row + col) % 2 ? 'sq--d' : 'sq--l');
    let html = `<span class="walk__idx" style="--d:${(row + col) * 18}ms">${s}</span><span class="walk__dot"></span>`;
    const p = st.board[s];
    if (p >= 0) {
      html += `<img src="${pieceSrc(p)}" alt="">`;
      if (evalMatches) {
        const v = contrib.get(s);
        html += `<span class="walk__chip ${v < 0 ? 'is-neg' : ''}" style="--d:${(row + col) * 30}ms">${v > 0 ? '+' : ''}${v}</span>`;
      }
    }
    d.innerHTML = html;
    grid.appendChild(d);
    cells[s] = d;
  }
  const pseudoTo = pseudo.map(to);
  const legalTo = new Set(st.legal.map(to));
  pseudoTo.forEach((t, i) => cells[t].style.setProperty('--d', `${i * 50}ms`));

  const centre = (s) => [file(s) * 100 + 50, (7 - rank(s)) * 100 + 50];
  function point(move, kind) {
    const [x1, y1] = centre(from(move)), [x2, y2] = centre(to(move));
    const len = Math.hypot(x2 - x1, y2 - y1), k = (len - 30) / len;
    arrow.setAttribute('x1', x1); arrow.setAttribute('y1', y1);
    arrow.setAttribute('x2', x1 + (x2 - x1) * k); arrow.setAttribute('y2', y1 + (y2 - y1) * k);
    arrow.classList.add('is-on');
    arrow.classList.toggle('is-move', kind === 'move');
  }

  /* --- The search ladder plays once each time step 5 opens --- */
  const maxLog = Math.log10(Math.max(...depths.map((x) => x.ms)) + 1);
  ladder.forEach((li, i) => {
    li.querySelector('b').textContent = depths[i].name;
    li.querySelector('em').textContent = fmtMs(depths[i].ms);
  });
  let ladderTimers = [];
  function runLadder() {
    ladderTimers.forEach(clearTimeout);
    ladder.forEach((li) => { li.classList.remove('is-on'); li.querySelector('i').style.setProperty('--w', '0%'); });
    depths.forEach((x, i) => {
      ladderTimers.push(setTimeout(() => {
        ladder[i].classList.add('is-on');
        ladder[i].querySelector('i').style.setProperty('--w', `${Math.max(4, (Math.log10(x.ms + 1) / maxLog) * 100)}%`);
        point(x.move, 'search');
      }, reduced ? 0 : 150 + i * 750));
    });
  }

  /* --- Apply a step --- */
  const KIND = ['board', 'gen', 'filter', 'eval', 'search', 'move'];
  const rookImg = cells[from(best.move)].querySelector('img');
  let current = -1;
  function show(n) {
    if (n === current) return;
    current = n;
    stepper.forEach((li, i) => { li.classList.toggle('is-on', i === n); li.classList.toggle('is-done', i < n); });
    steps.forEach((a, i) => a.classList.toggle('is-on', i === n));
    KIND.forEach((k) => walk.classList.toggle(`s-${k}`, KIND[n] === k));

    cells.forEach((c) => c.classList.remove('is-gen', 'is-rej', 'is-legal', 'is-focus'));
    arrow.classList.remove('is-on');
    ladderTimers.forEach(clearTimeout);
    if (n === 1 || n === 2) {
      cells[KNIGHT].classList.add('is-focus');
      cells[KNIGHT].style.setProperty('--c', n === 1 ? 'var(--gen)' : 'var(--no)');
      pseudoTo.forEach((t) => cells[t].classList.add('is-gen'));
      if (n === 2) {
        pseudoTo.forEach((t) => { if (!legalKnight.some((m) => to(m) === t)) cells[t].classList.add('is-rej'); });
        legalTo.forEach((t) => { if (!pseudoTo.includes(t)) cells[t].classList.add('is-legal'); });
      }
    }
    if (n === 4) runLadder();
    if (n === 5) point(best.move, 'move');

    // On the last step the rook actually goes there
    const dx = file(to(best.move)) - file(from(best.move)), dy = rank(from(best.move)) - rank(to(best.move));
    rookImg.style.transform = n === 5 ? `translate(${(dx * 100) / 0.86}%, ${(dy * 100) / 0.86}%)` : '';
  }

  /* --- Scroll drives the step; the stepper jumps to one --- */
  const span = () => section.offsetHeight - innerHeight;
  function onScroll() {
    const top = section.getBoundingClientRect().top;
    const p = Math.min(0.999, Math.max(0, -top / span()));
    show(Math.floor(p * steps.length));
  }
  let ticking = false;
  addEventListener('scroll', () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => { ticking = false; onScroll(); });
  }, { passive: true });
  addEventListener('resize', onScroll);
  document.querySelectorAll('#stepper button').forEach((b) => b.addEventListener('click', () => {
    const i = +b.dataset.step;
    const y = section.getBoundingClientRect().top + scrollY + span() * ((i + 0.5) / steps.length);
    scrollTo({ top: y, behavior: reduced ? 'auto' : 'smooth' });
  }));
  show(0);
  onScroll();
}
