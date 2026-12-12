// The playable board: human (white) vs the C++ engine (black), or two humans.
import { Engine, TYPE, FLAG, WHITE, BLACK, from, to, flag, promo, file, rank, sqName, pieceColor, pieceType, pieceSrc, san } from './engine.js';

const $ = (id) => document.getElementById(id);
const DEPTH_LABEL = { 1: '1 · a glance', 2: '2 · casual', 3: '3 · club', 4: '4 · desktop default', 5: '5 · deep, slower' };
const START_COUNT = { [TYPE.Pawn]: 8, [TYPE.Knight]: 2, [TYPE.Bishop]: 2, [TYPE.Rook]: 2, [TYPE.Queen]: 1 };
const TYPE_WORD = ['pawn', 'bishop', 'knight', 'rook', 'queen', 'king'];

/* ---------- Sound: tiny WebAudio synth, no files ---------- */
const sound = {
  on: true, ctx: null,
  ensure() { if (!this.ctx) this.ctx = new (window.AudioContext || window.webkitAudioContext)(); },
  tone(freq, dur, type = 'sine', gain = 0.12, when = 0) {
    if (!this.on || !this.ctx) return;
    const t = this.ctx.currentTime + when;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    o.frequency.exponentialRampToValueAtTime(freq * 0.6, t + dur);
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.ctx.destination); o.start(t); o.stop(t + dur);
  },
  move() { this.tone(520, 0.09, 'triangle', 0.1); },
  capture() { this.tone(180, 0.18, 'square', 0.06); this.tone(320, 0.1, 'triangle', 0.08); },
  check() { this.tone(660, 0.12, 'triangle', 0.09); this.tone(880, 0.16, 'triangle', 0.08, 0.09); },
  end() { [523, 659, 784].forEach((f, i) => this.tone(f, 0.35, 'triangle', 0.08, i * 0.12)); },
};

export async function initPlay() {
  const boardEl = $('board');
  const engine = new Engine();
  let st = await engine.newGame();
  let mode = 'engine', depth = 4, thinking = false;
  let selected = -1, lastMove = null, cursor = 12;
  let history = []; // { san, capture }
  const els = new Map(); // square -> piece element

  /* ---------- Build squares ---------- */
  const squares = [];
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      const sq = (7 - row) * 8 + col;
      const d = document.createElement('div');
      d.className = 'sq ' + ((row + col) % 2 ? 'sq--d' : 'sq--l');
      d.setAttribute('role', 'gridcell');
      d.dataset.sq = sq;
      if (col === 0) d.insertAdjacentHTML('beforeend', `<span class="coord coord--r">${8 - row}</span>`);
      if (row === 7) d.insertAdjacentHTML('beforeend', `<span class="coord coord--f">${'abcdefgh'[col]}</span>`);
      boardEl.appendChild(d);
      squares[sq] = d;
    }
  }
  const layer = document.createElement('div');
  layer.className = 'pieces';
  boardEl.appendChild(layer);
  boardEl.tabIndex = 0;

  const xf = (sq) => `translate(${file(sq) * 100}%, ${(7 - rank(sq)) * 100}%)`;

  function makeEl(code, sq) {
    const el = document.createElement('div');
    el.className = 'pc';
    el.innerHTML = `<img src="${pieceSrc(code)}" alt="" draggable="false">`;
    el.style.transform = xf(sq);
    el.dataset.code = code;
    layer.appendChild(el);
    return el;
  }

  function rebuild(drop) {
    layer.innerHTML = '';
    els.clear();
    st.board.forEach((code, sq) => {
      if (code < 0) return;
      const el = makeEl(code, sq);
      if (drop) { el.classList.add('is-new'); el.style.setProperty('--d', `${(rank(sq) < 4 ? rank(sq) : 7 - rank(sq)) * 0.06 + file(sq) * 0.02}s`); }
      els.set(sq, el);
    });
  }

  function removeEl(sq) {
    const el = els.get(sq);
    if (!el) return;
    els.delete(sq);
    el.style.setProperty('--t', el.style.transform);
    el.classList.add('is-gone');
    setTimeout(() => el.remove(), 320);
  }

  function animate(code) {
    const s = from(code), e = to(code), f = flag(code);
    if (f === FLAG.EnPassant) removeEl(rank(s) * 8 + file(e));
    if (els.has(e)) removeEl(e);
    const el = els.get(s);
    if (el) {
      els.delete(s); els.set(e, el);
      el.classList.remove('is-drag');
      el.style.transform = xf(e);
      if (f === FLAG.Promotion) {
        const color = pieceColor(+el.dataset.code);
        el.dataset.code = color * 8 + promo(code);
        setTimeout(() => { el.querySelector('img').src = pieceSrc(+el.dataset.code); }, 160);
      }
    }
    if (f === FLAG.Castling) {
      const ks = file(e) === 6, rs = rank(s) * 8 + (ks ? 7 : 0), re = rank(s) * 8 + (ks ? 5 : 3);
      const r = els.get(rs);
      if (r) { els.delete(rs); els.set(re, r); setTimeout(() => { r.style.transform = xf(re); }, 90); }
    }
  }

  /* ---------- Paint state ---------- */
  function paint() {
    squares.forEach((d, sq) => {
      d.classList.remove('is-sel', 'is-target', 'has-piece', 'is-last', 'is-check', 'is-hover');
      d.setAttribute('aria-label', `${sqName(sq)}${st.board[sq] >= 0 ? ', ' + (pieceColor(st.board[sq]) ? 'black ' : 'white ') + TYPE_WORD[pieceType(st.board[sq])] : ''}`);
    });
    if (lastMove != null) { squares[from(lastMove)].classList.add('is-last'); squares[to(lastMove)].classList.add('is-last'); }
    if (selected >= 0) {
      squares[selected].classList.add('is-sel');
      for (const c of st.legal) if (from(c) === selected) {
        squares[to(c)].classList.add('is-target');
        if (st.board[to(c)] >= 0) squares[to(c)].classList.add('has-piece');
      }
    }
    if (st.status === 1 || st.status === 2) {
      const k = st.board.findIndex((p) => p >= 0 && pieceType(p) === TYPE.King && pieceColor(p) === st.turn);
      if (k >= 0) squares[k].classList.add('is-check');
    }
    if (boardEl.matches(':focus-visible')) squares[cursor].classList.add('is-hover');

    // Eval bar (white's perspective, centipawns)
    const ev = st.eval;
    $('evalbar-fill').style.height = `${50 + 50 * Math.tanh(ev / 700)}%`;
    $('evalbar-num').textContent = (ev > 0 ? '+' : '') + (ev / 100).toFixed(1);

    // Moves
    const list = $('moves');
    list.innerHTML = '';
    for (let i = 0; i < history.length; i += 2) {
      const li = document.createElement('li');
      li.innerHTML = `<span class="n">${i / 2 + 1}.</span><span class="m">${history[i].san}</span><span class="m">${history[i + 1]?.san ?? ''}</span>`;
      list.appendChild(li);
    }
    const all = list.querySelectorAll('.m');
    const latest = [...all].filter((m) => m.textContent).pop();
    latest?.classList.add('is-latest');
    list.scrollTop = list.scrollHeight;

    // Captured pieces, from material on the board
    for (const color of [WHITE, BLACK]) {
      const box = $(color === WHITE ? 'cap-black' : 'cap-white'); // pieces taken FROM color
      const have = {};
      st.board.forEach((p) => { if (p >= 0 && pieceColor(p) === color) have[pieceType(p)] = (have[pieceType(p)] || 0) + 1; });
      let html = '';
      for (const t of [TYPE.Queen, TYPE.Rook, TYPE.Bishop, TYPE.Knight, TYPE.Pawn]) {
        const missing = Math.max(0, START_COUNT[t] - (have[t] || 0));
        for (let i = 0; i < missing; i++) html += `<img src="${pieceSrc(color * 8 + t)}" alt="${color ? 'black' : 'white'} ${TYPE_WORD[t]} captured">`;
      }
      if (box.dataset.html !== html) { box.innerHTML = html; box.dataset.html = html; }
    }

    $('undo').disabled = thinking || history.length === 0;
    $('new').disabled = thinking;

    // Status line
    const statusEl = $('status');
    if (st.status === 2 || st.status === 3) {
      statusEl.textContent = st.status === 2 ? 'Checkmate' : 'Stalemate';
      showOver();
    } else if (!thinking) {
      const who = st.turn === WHITE ? 'White' : 'Black';
      statusEl.textContent = mode === 'engine'
        ? (st.turn === WHITE ? (st.status === 1 ? 'Check. Your move' : 'Your move') : 'Thinking…')
        : `${who} to move${st.status === 1 ? ', in check' : ''}`;
    }
  }

  function showOver() {
    const over = $('over');
    if (!over.hidden) return;
    const mate = st.status === 2;
    const winner = st.turn === WHITE ? 'Black' : 'White';
    $('over-title').textContent = mate ? 'Checkmate' : 'Stalemate';
    $('over-tag').textContent = mate
      ? (mode === 'engine' ? (winner === 'White' ? 'You beat the engine' : 'The engine wins') : `${winner} wins`)
      : 'Draw';
    setTimeout(() => { over.hidden = false; sound.end(); }, 650);
  }

  /* ---------- Moves ---------- */
  async function commit(code) {
    const before = st;
    st = await engine.play(code);
    if (!st.ok) { st = before; return false; }
    const captured = before.board[to(code)] >= 0 || flag(code) === FLAG.EnPassant;
    history.push({ san: san(before.board, code, before.legal, st.status) });
    lastMove = code;
    selected = -1;
    animate(code);
    if (st.status >= 1) sound.check(); else if (captured) sound.capture(); else sound.move();
    paint();
    return true;
  }

  async function engineTurn() {
    if (mode !== 'engine' || st.turn !== BLACK || st.status >= 2 || thinking) return;
    thinking = true;
    $('think').classList.add('is-on');
    $('status').textContent = `Searching ${depth} move${depth > 1 ? 's' : ''} ahead…`;
    paint();
    const t0 = performance.now();
    const { move, ms } = await engine.think(depth);
    await new Promise((r) => setTimeout(r, Math.max(0, 420 - (performance.now() - t0))));
    thinking = false;
    $('think').classList.remove('is-on');
    if (move >= 0) await commit(move);
    paint();
    if (move >= 0 && st.status < 2) $('status').textContent = `Played ${history.at(-1).san} in ${ms < 10 ? ms.toFixed(1) : Math.round(ms)} ms`;
  }

  function humanCanMove() {
    return !thinking && st.status < 2 && $('promo').hidden && (mode === 'human' || st.turn === WHITE);
  }

  function targetsFrom(sq) { return st.legal.filter((c) => from(c) === sq); }

  async function tryMove(s, e) {
    const cands = st.legal.filter((c) => from(c) === s && to(c) === e);
    if (!cands.length) return false;
    let code = cands[0];
    if (flag(code) === FLAG.Promotion) {
      code = await pickPromotion(cands, pieceColor(st.board[s]));
      if (code == null) { selected = -1; rebuild(false); paint(); return true; }
    }
    await commit(code);
    engineTurn();
    return true;
  }

  function pickPromotion(cands, color) {
    return new Promise((resolve) => {
      const box = $('promo'), row = $('promo-row');
      row.innerHTML = '';
      for (const t of [TYPE.Queen, TYPE.Rook, TYPE.Bishop, TYPE.Knight]) {
        const b = document.createElement('button');
        b.innerHTML = `<img src="${pieceSrc(color * 8 + t)}" alt="">`;
        b.setAttribute('aria-label', `Promote to ${TYPE_WORD[t]}`);
        b.onclick = () => { box.hidden = true; resolve(cands.find((c) => promo(c) === t)); };
        row.appendChild(b);
      }
      box.hidden = false;
      row.firstChild.focus();
      box.onkeydown = (ev) => { if (ev.key === 'Escape') { box.hidden = true; resolve(null); } };
    });
  }

  /* ---------- Pointer: click and drag ---------- */
  const sqAt = (x, y) => {
    const r = boardEl.getBoundingClientRect();
    const f = Math.floor(((x - r.left) / r.width) * 8), rw = Math.floor(((y - r.top) / r.height) * 8);
    return f < 0 || f > 7 || rw < 0 || rw > 7 ? -1 : (7 - rw) * 8 + f;
  };
  let drag = null;

  boardEl.addEventListener('pointerdown', async (ev) => {
    sound.ensure();
    if (!humanCanMove()) return;
    const sq = sqAt(ev.clientX, ev.clientY);
    if (sq < 0) return;
    const p = st.board[sq];
    if (selected >= 0 && sq !== selected && targetsFrom(selected).some((c) => to(c) === sq)) {
      await tryMove(selected, sq);
      return;
    }
    if (p >= 0 && pieceColor(p) === st.turn) {
      selected = sq;
      paint();
      const el = els.get(sq);
      const r = boardEl.getBoundingClientRect();
      drag = { sq, el, x0: ev.clientX, y0: ev.clientY, moved: false, size: r.width / 8, rect: r };
      boardEl.setPointerCapture(ev.pointerId);
    } else {
      selected = -1;
      paint();
    }
  });

  boardEl.addEventListener('pointermove', (ev) => {
    if (!drag) return;
    const dx = ev.clientX - drag.x0, dy = ev.clientY - drag.y0;
    if (!drag.moved && Math.hypot(dx, dy) < 5) return;
    drag.moved = true;
    drag.el.classList.add('is-drag');
    const x = ev.clientX - drag.rect.left - drag.size / 2, y = ev.clientY - drag.rect.top - drag.size / 2;
    drag.el.style.transform = `translate(${x}px, ${y}px)`;
    const over = sqAt(ev.clientX, ev.clientY);
    squares.forEach((d) => d.classList.remove('is-hover'));
    if (over >= 0) squares[over].classList.add('is-hover');
  });

  async function endDrag(ev) {
    if (!drag) return;
    const d = drag;
    drag = null;
    squares.forEach((s) => s.classList.remove('is-hover'));
    if (!d.moved) return;
    const target = sqAt(ev.clientX, ev.clientY);
    const moved = target >= 0 && target !== d.sq && (await tryMove(d.sq, target));
    if (!moved) {
      d.el.classList.remove('is-drag');
      d.el.style.transform = xf(d.sq);
    }
  }
  boardEl.addEventListener('pointerup', endDrag);
  boardEl.addEventListener('pointercancel', endDrag);

  /* ---------- Keyboard: arrows move a cursor, Enter selects ---------- */
  boardEl.addEventListener('keydown', async (ev) => {
    const k = ev.key;
    const step = { ArrowUp: 8, ArrowDown: -8, ArrowLeft: -1, ArrowRight: 1 }[k];
    if (step) {
      ev.preventDefault();
      const n = cursor + step;
      if (n >= 0 && n < 64 && !(Math.abs(step) === 1 && rank(n) !== rank(cursor))) cursor = n;
      paint();
    } else if (k === 'Enter' || k === ' ') {
      ev.preventDefault();
      sound.ensure();
      if (!humanCanMove()) return;
      if (selected >= 0 && (await tryMove(selected, cursor))) return;
      const p = st.board[cursor];
      selected = p >= 0 && pieceColor(p) === st.turn ? cursor : -1;
      paint();
      if (selected >= 0) $('status').textContent = `${TYPE_WORD[pieceType(p)]} on ${sqName(cursor)}: ${targetsFrom(cursor).length} moves`;
    } else if (k === 'Escape') { selected = -1; paint(); }
  });
  boardEl.addEventListener('focus', paint);
  boardEl.addEventListener('blur', paint);

  /* ---------- Controls ---------- */
  function radio(groupId, attr, onPick) {
    const g = $(groupId);
    g.addEventListener('click', (ev) => {
      const b = ev.target.closest('button');
      if (!b || thinking) return;
      g.querySelectorAll('button').forEach((x) => x.setAttribute('aria-checked', String(x === b)));
      onPick(b.dataset[attr]);
    });
  }
  radio('mode', 'mode', (m) => {
    mode = m;
    $('depth-group').style.opacity = m === 'engine' ? 1 : 0.35;
    $('depth-group').inert = m !== 'engine';
    paint();
    engineTurn();
  });
  radio('depth', 'depth', (d) => { depth = +d; $('depth-label').textContent = DEPTH_LABEL[depth]; });

  $('undo').addEventListener('click', async () => {
    if (thinking || !history.length) return;
    let n = 1;
    if (mode === 'engine' && st.turn === WHITE && history.length >= 2) n = 2;
    st = await engine.undo(n);
    history = history.slice(0, -n);
    lastMove = null;
    selected = -1;
    $('over').hidden = true;
    rebuild(false);
    paint();
  });

  async function newGame() {
    if (thinking) return;
    st = await engine.newGame();
    history = []; lastMove = null; selected = -1;
    $('over').hidden = true;
    rebuild(true);
    paint();
  }
  $('new').addEventListener('click', newGame);
  $('over-again').addEventListener('click', newGame);

  $('sound').addEventListener('click', (ev) => {
    sound.ensure();
    sound.on = !sound.on;
    ev.currentTarget.setAttribute('aria-pressed', String(sound.on));
    ev.currentTarget.setAttribute('aria-label', sound.on ? 'Sound on' : 'Sound off');
  });

  // Drop the pieces in the first time the board scrolls into view.
  rebuild(false);
  layer.style.visibility = 'hidden';
  paint();
  new IntersectionObserver(([e], obs) => {
    if (!e.isIntersecting) return;
    obs.disconnect();
    layer.style.visibility = '';
    rebuild(true);
  }, { threshold: 0.25 }).observe(boardEl);

  return engine;
}
