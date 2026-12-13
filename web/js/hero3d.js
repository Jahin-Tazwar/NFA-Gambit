// Hero scene: a lit 3D board where the real engine (black) plays a random mover (white).
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Engine, TYPE, FLAG, WHITE, BLACK, from, to, flag, promo, file, rank, pieceColor, pieceType, san } from './engine.js';

const V = (x, y) => new THREE.Vector2(x, y);
const BASE = [[0.001, 0], [0.4, 0], [0.41, 0.04], [0.39, 0.08], [0.34, 0.1], [0.34, 0.13], [0.3, 0.16]];

const PROFILES = {
  [TYPE.Pawn]: { pts: [...BASE, [0.2, 0.2], [0.13, 0.32], [0.1, 0.44], [0.18, 0.47], [0.18, 0.5], [0.1, 0.52], [0.001, 0.52]], ball: [0.64, 0.16] },
  [TYPE.Rook]: { pts: [...BASE, [0.27, 0.2], [0.23, 0.28], [0.22, 0.62], [0.3, 0.66], [0.3, 0.88], [0.22, 0.88], [0.22, 0.81], [0.001, 0.81]] },
  [TYPE.Bishop]: { pts: [...BASE, [0.22, 0.2], [0.14, 0.36], [0.12, 0.6], [0.21, 0.63], [0.21, 0.66], [0.12, 0.68], [0.16, 0.76], [0.175, 0.86], [0.13, 0.98], [0.05, 1.06], [0.001, 1.08]], ball: [1.11, 0.045] },
  [TYPE.Queen]: { pts: [...BASE, [0.25, 0.2], [0.15, 0.42], [0.13, 0.8], [0.25, 0.85], [0.25, 0.88], [0.14, 0.9], [0.2, 1.0], [0.25, 1.12], [0.17, 1.14], [0.001, 1.16]], ball: [1.22, 0.07] },
  [TYPE.King]: { pts: [...BASE, [0.26, 0.2], [0.16, 0.44], [0.14, 0.86], [0.26, 0.91], [0.26, 0.94], [0.15, 0.96], [0.21, 1.08], [0.22, 1.2], [0.001, 1.22]], cross: true },
  [TYPE.Knight]: { pts: [...BASE, [0.3, 0.2], [0.001, 0.2]], head: true },
};

function knightHead() {
  const s = new THREE.Shape();
  const p = [[-0.27, 0], [0.24, 0], [0.22, 0.14], [0.12, 0.3], [0.3, 0.42], [0.36, 0.52], [0.3, 0.62], [0.12, 0.72], [0.05, 0.8], [-0.02, 0.88], [-0.08, 0.77], [-0.2, 0.66], [-0.28, 0.44], [-0.3, 0.2]];
  s.moveTo(...p[0]);
  s.splineThru(p.slice(1).map(([x, y]) => V(x, y)));
  s.lineTo(...p[0]);
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.2, bevelEnabled: true, bevelThickness: 0.07, bevelSize: 0.05, bevelSegments: 4, curveSegments: 24 });
  g.translate(0, 0, -0.1);
  return g;
}

function buildGeometries() {
  const geos = {};
  for (const [type, prof] of Object.entries(PROFILES)) {
    const parts = [new THREE.LatheGeometry(prof.pts.map(([x, y]) => V(x, y)), 48)];
    if (prof.ball) parts.push(new THREE.SphereGeometry(prof.ball[1], 32, 16).translate(0, prof.ball[0], 0));
    if (prof.cross) {
      parts.push(new THREE.BoxGeometry(0.07, 0.26, 0.07).translate(0, 1.33, 0));
      parts.push(new THREE.BoxGeometry(0.22, 0.07, 0.07).translate(0, 1.35, 0));
    }
    if (prof.head) parts.push(knightHead().translate(0, 0.18, 0));
    geos[type] = parts;
  }
  return geos;
}

const sqPos = (sq) => new THREE.Vector3(file(sq) - 3.5, 0.1, 3.5 - rank(sq));

export async function initHero(canvas, ticker, { reduced = false } = {}) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  } catch (e) {
    canvas.closest('.hero')?.classList.add('no-gl');
    return null;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x121317);
  scene.fog = new THREE.Fog(0x121317, 16, 30);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.35;

  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);

  // Lights: warm key, ember rim from behind black's side
  const key = new THREE.DirectionalLight(0xfff1dc, 2.6);
  key.position.set(-6, 12, 7);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 1, far: 40 });
  key.shadow.bias = -0.0004;
  key.shadow.radius = 4;
  scene.add(key);
  const rim = new THREE.PointLight(0xff5b1f, 60, 22, 1.6);
  rim.position.set(4, 3, -7);
  scene.add(rim);
  const fill = new THREE.PointLight(0xffb27a, 12, 18, 2);
  fill.position.set(6, 2.5, 5);
  scene.add(fill);

  // Board
  const world = new THREE.Group();
  scene.add(world);
  const lightMat = new THREE.MeshPhysicalMaterial({ color: 0xd8ccb6, roughness: 0.42, clearcoat: 0.6, clearcoatRoughness: 0.25 });
  const darkMat = new THREE.MeshPhysicalMaterial({ color: 0x2c2520, roughness: 0.35, clearcoat: 0.8, clearcoatRoughness: 0.2 });
  const tile = new THREE.BoxGeometry(1, 0.2, 1);
  for (let sq = 0; sq < 64; sq++) {
    const m = new THREE.Mesh(tile, (file(sq) + rank(sq)) % 2 ? lightMat : darkMat);
    m.position.copy(sqPos(sq)).setY(0);
    m.receiveShadow = true;
    world.add(m);
  }
  const frame = new THREE.Mesh(
    new THREE.BoxGeometry(8.9, 0.34, 8.9),
    new THREE.MeshPhysicalMaterial({ color: 0x15110e, roughness: 0.5, clearcoat: 0.5 })
  );
  frame.position.y = -0.09;
  frame.receiveShadow = true;
  world.add(frame);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.ShadowMaterial({ opacity: 0.5 }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.26;
  ground.receiveShadow = true;
  world.add(ground);

  // Pieces
  const geos = buildGeometries();
  const pieceMats = [
    new THREE.MeshPhysicalMaterial({ color: 0xf1e8d8, roughness: 0.3, clearcoat: 0.7, clearcoatRoughness: 0.15, sheen: 0.3 }),
    new THREE.MeshPhysicalMaterial({ color: 0x161311, roughness: 0.22, metalness: 0.05, clearcoat: 1, clearcoatRoughness: 0.08 }),
  ];
  const meshes = new Map(); // square -> Group

  function makePiece(code) {
    const g = new THREE.Group();
    const color = pieceColor(code), type = pieceType(code);
    for (const geo of geos[type]) {
      const m = new THREE.Mesh(geo, pieceMats[color].clone());
      m.castShadow = true;
      m.receiveShadow = true;
      g.add(m);
    }
    if (type === TYPE.Knight) g.rotation.y = color === WHITE ? 0.35 : Math.PI + 0.35; // side-on, so the head reads
    g.userData.code = code;
    return g;
  }

  function setOpacity(g, o) {
    g.traverse((m) => { if (m.material) { m.material.transparent = o < 1; m.material.opacity = o; } });
  }

  const anims = [];
  const tween = (dur, fn, done) => anims.push({ t0: performance.now(), dur, fn, done });
  const ease = (t) => 1 - Math.pow(1 - t, 3);

  function setBoard(board, drop = false) {
    for (const g of meshes.values()) world.remove(g);
    meshes.clear();
    board.forEach((code, sq) => {
      if (code < 0) return;
      const g = makePiece(code);
      const p = sqPos(sq);
      g.position.copy(p);
      world.add(g);
      meshes.set(sq, g);
      if (drop && !reduced) {
        const delay = (rank(sq) + file(sq) * 0.5) * 40 + (pieceColor(code) ? 200 : 0);
        g.position.y = 3;
        setOpacity(g, 0);
        setTimeout(() => tween(700, (t) => {
          const e = ease(t);
          g.position.y = 0.1 + (1 - e) * 3;
          setOpacity(g, Math.min(1, t * 2));
        }), delay);
      }
    });
  }

  function slide(g, target, lift = 0.6, dur = 650) {
    const start = g.position.clone();
    tween(dur, (t) => {
      const e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      g.position.lerpVectors(start, target, e);
      g.position.y = 0.1 + Math.sin(Math.PI * e) * lift;
    });
  }

  function capture(sq) {
    const g = meshes.get(sq);
    if (!g) return;
    meshes.delete(sq);
    tween(500, (t) => {
      g.position.y = 0.1 - ease(t) * 0.5;
      g.scale.setScalar(1 - ease(t) * 0.4);
      setOpacity(g, 1 - t);
    }, () => world.remove(g));
  }

  function animateMove(code) {
    const s = from(code), e = to(code), f = flag(code);
    if (f === FLAG.EnPassant) capture(rank(s) * 8 + file(e));
    if (meshes.has(e)) capture(e);
    const g = meshes.get(s);
    if (!g) return;
    meshes.delete(s);
    meshes.set(e, g);
    slide(g, sqPos(e), pieceType(g.userData.code) === TYPE.Knight ? 1.1 : 0.5);
    if (f === FLAG.Castling) {
      const kingside = file(e) === 6;
      const rs = rank(s) * 8 + (kingside ? 7 : 0), re = rank(s) * 8 + (kingside ? 5 : 3);
      const r = meshes.get(rs);
      if (r) { meshes.delete(rs); meshes.set(re, r); setTimeout(() => slide(r, sqPos(re), 0.9), 160); }
    }
    if (f === FLAG.Promotion) {
      setTimeout(() => {
        const color = pieceColor(g.userData.code);
        const ng = makePiece(color * 8 + promo(code));
        ng.position.copy(sqPos(e));
        world.remove(g);
        world.add(ng);
        meshes.set(e, ng);
      }, 680);
    }
  }

  // Layout & camera
  const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  let wide = true, side = false, panX = 0;
  // Same query as the large-screen hero in style.css: text on the left, so the board moves right
  const sideMq = matchMedia('(min-width: 1101px) and (min-aspect-ratio: 23/20)');
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    wide = w / h > 1.15;
    side = sideMq.matches;
    camera.fov = side ? 40 : wide ? 30 : 44;
    // pan sideways in proportion to the visible width, so the board sits near 70% across at any aspect
    panX = side ? -3.4 * camera.aspect : 0;
    camera.updateProjectionMatrix();
    world.position.set(wide ? 2.4 : 0, 0, wide ? -2.6 : -1.2);
    world.rotation.y = wide ? -0.42 : -0.25;
  }
  resize();
  window.addEventListener('resize', resize);
  window.addEventListener('pointermove', (e) => {
    pointer.tx = e.clientX / window.innerWidth - 0.5;
    pointer.ty = e.clientY / window.innerHeight - 0.5;
  }, { passive: true });

  let visible = true, running = true;
  const clock = new THREE.Clock();
  function frameLoop() {
    if (!running) return;
    requestAnimationFrame(frameLoop);
    if (!visible) return;
    const now = performance.now();
    for (let i = anims.length - 1; i >= 0; i--) {
      const a = anims[i];
      const t = Math.min(1, (now - a.t0) / a.dur);
      a.fn(t);
      if (t >= 1) { anims.splice(i, 1); a.done?.(); }
    }
    const time = clock.getElapsedTime();
    pointer.x += (pointer.tx - pointer.x) * 0.04;
    pointer.y += (pointer.ty - pointer.y) * 0.04;
    const drift = reduced ? 0 : Math.sin(time * 0.12) * 0.6;
    camera.position.set(
      (wide ? -0.5 : 0) + panX + drift + pointer.x * 1.6,
      (side ? 12.5 : wide ? 10.5 : 13.5) - pointer.y * 0.9,
      wide ? 15.5 : 15
    );
    camera.lookAt((wide ? 2.6 : 0) + panX, side ? 2 : 0, wide ? -0.2 : -0.6);
    rim.intensity = 55 + Math.sin(time * 1.3) * 8;
    renderer.render(scene, camera);
  }
  frameLoop();

  new IntersectionObserver(([e]) => { visible = e.isIntersecting; }, { threshold: 0 }).observe(canvas);
  document.addEventListener('visibilitychange', () => { visible = !document.hidden; });

  // Self-play: engine is black (its search minimises), white plays random legal moves, preferring captures.
  const engine = new Engine();
  let st = await engine.newGame();
  setBoard(st.board, true);
  let ply = 0;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  async function loop() {
    await wait(2200);
    while (running) {
      if (!visible) { await wait(400); continue; }
      if (st.status >= 2 || ply > 140) {
        if (ticker) ticker.textContent = st.status === 2 ? (st.turn === WHITE ? 'Checkmate · black wins' : 'Checkmate · white wins') : 'Draw';
        await wait(3200);
        st = await engine.newGame();
        ply = 0;
        setBoard(st.board, true);
        await wait(2000);
        continue;
      }
      let move;
      if (st.turn === BLACK) {
        const t0 = performance.now();
        move = (await engine.think(2)).move;
        await wait(Math.max(0, 900 - (performance.now() - t0)));
      } else {
        const caps = st.legal.filter((c) => st.board[to(c)] !== -1);
        const pool = caps.length && Math.random() < 0.6 ? caps : st.legal;
        move = pool[(Math.random() * pool.length) | 0];
        await wait(900);
      }
      if (move < 0) { st.status = 3; continue; }
      const before = st;
      st = await engine.play(move);
      ply++;
      animateMove(move);
      if (ticker) {
        const n = Math.ceil(ply / 2);
        ticker.textContent = `${n}.${before.turn === BLACK ? '..' : ''} ${san(before.board, move, before.legal, st.status)}`;
      }
    }
  }
  if (!reduced) loop();

  return { engine };
}
