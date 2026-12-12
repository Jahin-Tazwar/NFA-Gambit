// "Inside the engine" demos, each driven by the real engine where it can be.
import { Engine, TYPE, WHITE, BLACK, from, to, file, rank, sqName, pieceColor, pieceType, pieceSrc } from './engine.js';

const $ = (id) => document.getElementById(id);
const sq = (n) => 'abcdefgh'.indexOf(n[0]) + (n[1] - 1) * 8;
const TYPE_WORD = ['Pawn', 'Bishop', 'Knight', 'Rook', 'Queen', 'King'];

/* ---------- Pseudo-legal vs legal ---------- */
// The white knight on d4 is pinned to its king on b2 by the bishop on f6.
// The rook on c8 also covers c1, c2 and c3, so three king steps are illegal.
const POSITION = [
  [TYPE.King, WHITE, sq('b2')], [TYPE.Knight, WHITE, sq('d4')], [TYPE.Rook, WHITE, sq('h1')],
  [TYPE.Pawn, WHITE, sq('a2')], [TYPE.Pawn, WHITE, sq('g2')],
  [TYPE.King, BLACK, sq('g8')], [TYPE.Bishop, BLACK, sq('f6')], [TYPE.Rook, BLACK, sq('c8')],
  [TYPE.Pawn, BLACK, sq('f7')], [TYPE.Pawn, BLACK, sq('g7')], [TYPE.Pawn, BLACK, sq('h7')],
];
const PIN_LINE = ['b2', 'c3', 'd4', 'e5', 'f6'].map(sq);

export async function initLegality(engine) {
  const el = $('legal-board');
  const st = await engine.setPosition(POSITION);
  const cells = [];
  for (let row = 0; row < 8; row++) for (let col = 0; col < 8; col++) {
    const s = (7 - row) * 8 + col;
    const d = document.createElement('div');
    d.className = 'sq ' + ((row + col) % 2 ? 'sq--d' : 'sq--l');
    const p = st.board[s];
    if (p >= 0) {
      d.innerHTML = `<img src="${pieceSrc(p)}" alt="">`;
      d.dataset.piece = p;
      if (pieceColor(p) === WHITE) {
        d.classList.add('is-mine');
        d.tabIndex = 0;
        d.setAttribute('role', 'button');
        d.setAttribute('aria-label', `White ${TYPE_WORD[pieceType(p)].toLowerCase()} on ${sqName(s)}`);
      }
    }
    el.appendChild(d);
    cells[s] = d;
  }

  async function show(s) {
    const p = st.board[s];
    const [pseudo, legal] = await Promise.all([engine.pseudoFor(s), engine.legalFor(s)]);
    const legalTo = new Set(legal.map(to));
    cells.forEach((c) => c.classList.remove('is-sel', 'is-legal', 'is-pseudo', 'has-piece', 'is-pin'));
    cells[s].classList.add('is-sel');
    const seen = new Set();
    for (const m of pseudo) {
      const t = to(m);
      if (seen.has(t)) continue;
      seen.add(t);
      cells[t].classList.add(legalTo.has(t) ? 'is-legal' : 'is-pseudo');
      if (st.board[t] >= 0) cells[t].classList.add('has-piece');
    }
    const name = TYPE_WORD[pieceType(p)];
    const g = seen.size, l = new Set(legal.map(to)).size;
    let why = '';
    if (pieceType(p) === TYPE.Knight) { PIN_LINE.forEach((x) => cells[x].classList.add('is-pin')); why = ' Every one would open the f6 bishop onto the king.'; }
    else if (pieceType(p) === TYPE.King) why = ' The rook on c8 covers the whole c-file.';
    else if (g === l) why = ' Nothing here touches the king, so the filter keeps them all.';
    $('legal-readout').textContent = `${name} on ${sqName(s)}: ${g} generated, ${l} legal.${why}`;
  }

  el.addEventListener('click', (e) => {
    const c = e.target.closest('.is-mine');
    if (c) show(cells.indexOf(c));
  });
  el.addEventListener('keydown', (e) => {
    const c = e.target.closest('.is-mine');
    if (c && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); show(cells.indexOf(c)); }
  });
  new IntersectionObserver(([e], obs) => {
    if (e.isIntersecting) { obs.disconnect(); setTimeout(() => show(sq('d4')), 500); }
  }, { threshold: 0.5 }).observe(el);
}

/* ---------- Piece-square tables (values copied from src/engine/Board.cpp) ---------- */
const PST = {
  pawn: [0,0,0,0,0,0,0,0, 50,50,50,50,50,50,50,50, 10,10,20,30,30,20,10,10, 5,5,10,25,25,10,5,5, 0,0,0,20,20,0,0,0, 5,-5,-10,0,0,-10,-5,5, 5,10,10,-20,-20,10,10,5, 0,0,0,0,0,0,0,0],
  knight: [-50,-40,-30,-30,-30,-30,-40,-50, -40,-20,0,0,0,0,-20,-40, -30,0,10,15,15,10,0,-30, -30,5,15,20,20,15,5,-30, -30,0,15,20,20,15,0,-30, -30,5,10,15,15,10,5,-30, -40,-20,0,5,5,0,-20,-40, -50,-40,-30,-30,-30,-30,-40,-50],
  bishop: [-20,-10,-10,-10,-10,-10,-10,-20, -10,0,0,0,0,0,0,-10, -10,0,5,10,10,5,0,-10, -10,5,5,10,10,5,5,-10, -10,0,10,10,10,10,0,-10, -10,10,10,10,10,10,10,-10, -10,5,0,0,0,0,5,-10, -20,-10,-10,-10,-10,-10,-10,-20],
  rook: [0,0,0,0,0,0,0,0, 5,10,10,10,10,10,10,5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, 0,0,0,5,5,0,0,0],
  queen: [-20,-10,-10,-5,-5,-10,-10,-20, -10,0,0,0,0,0,0,-10, -10,0,5,5,5,5,0,-10, -5,0,5,5,5,5,0,-5, 0,0,5,5,5,5,0,-5, -10,5,5,5,5,5,0,-10, -10,0,5,0,0,0,0,-10, -20,-10,-10,-5,-5,-10,-10,-20],
  kingMid: [-30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -20,-30,-30,-40,-40,-30,-30,-20, -10,-20,-20,-20,-20,-20,-20,-10, 20,20,0,0,0,0,20,20, 20,30,10,0,0,10,30,20],
  kingEnd: [-50,-40,-30,-20,-20,-30,-40,-50, -30,-20,-10,0,0,-10,-20,-30, -30,-10,20,30,30,20,-10,-30, -30,-10,30,40,40,30,-10,-30, -30,-10,30,40,40,30,-10,-30, -30,-10,20,30,30,20,-10,-30, -30,-30,0,0,0,0,-30,-30, -50,-30,-30,-30,-30,-30,-30,-50],
};
const PST_WORD = { pawn: 'a pawn', knight: 'a knight', bishop: 'a bishop', rook: 'a rook', queen: 'a queen', kingMid: 'the king (middlegame)', kingEnd: 'the king (endgame)' };

function heatColor(v) {
  // -50 deep umber -> 0 warm grey -> +50 ember
  const lerp = (a, b, t) => a.map((x, i) => Math.round(x + (b[i] - x) * t));
  const neg = [34, 29, 25], mid = [112, 98, 82], pos = [255, 91, 31];
  const t = Math.max(-1, Math.min(1, v / 50));
  const c = t < 0 ? lerp(mid, neg, -t) : lerp(mid, pos, t);
  return `rgb(${c})`;
}

export function initHeatmap() {
  const heat = $('pst-heat'), readout = $('pst-readout'), tabs = $('pst-tabs');
  let current = 'knight';
  const cells = [];
  for (let i = 0; i < 64; i++) {
    const d = document.createElement('div');
    const r = (i / 8) | 0, f = i % 8;
    d.dataset.name = 'abcdefgh'[f] + (8 - r);
    d.style.transitionDelay = `${(Math.abs(r - 3.5) + Math.abs(f - 3.5)) * 25}ms`;
    heat.appendChild(d);
    cells.push(d);
  }
  function paint() {
    PST[current].forEach((v, i) => {
      cells[i].style.backgroundColor = heatColor(v);
      cells[i].textContent = v > 0 ? `+${v}` : v;
      cells[i].style.color = v > 15 ? 'rgba(23,8,3,.75)' : 'rgba(236,228,214,.55)';
    });
  }
  heat.addEventListener('pointerover', (e) => {
    const d = e.target.closest('div[data-name]');
    if (!d) return;
    const v = PST[current][cells.indexOf(d)];
    readout.textContent = `${d.dataset.name} · ${v > 0 ? '+' : ''}${v} for ${PST_WORD[current]}, from white's side`;
  });
  tabs.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    tabs.querySelectorAll('button').forEach((x) => x.setAttribute('aria-selected', String(x === b)));
    current = b.dataset.pst;
    paint();
  });
  paint();
}

/* ---------- Depth benchmark on a fresh worker ---------- */
export function initBench() {
  const btn = $('bench-run');
  const rows = [...document.querySelectorAll('#bench li')];
  let engine;
  btn.addEventListener('click', async () => {
    engine ||= new Engine();
    btn.disabled = true;
    btn.textContent = 'Searching…';
    const times = [];
    rows.forEach((r) => { r.querySelector('b').style.width = '0'; r.querySelector('.bench__ms').textContent = '—'; });
    for (let d = 1; d <= 5; d++) {
      const row = rows[d - 1];
      row.classList.add('is-running');
      row.querySelector('.bench__ms').textContent = '…';
      const ms = await engine.bench(d);
      times.push(ms);
      row.classList.remove('is-running');
      row.querySelector('.bench__ms').textContent = ms < 10 ? `${ms.toFixed(1)} ms` : ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(2)} s`;
      const denom = Math.log10(Math.max(...times, 1000) + 1);
      times.forEach((t, i) => { rows[i].querySelector('b').style.width = `${Math.max(3, (Math.log10(t + 1) / denom) * 100)}%`; });
    }
    btn.disabled = false;
    btn.textContent = 'Run it again';
  });
}
