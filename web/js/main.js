import { initPlay } from './play.js';
import { initLegality, initHeatmap, initBench } from './lab.js';
import { Engine } from './engine.js';

const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

document.body.classList.add('is-booting');

/* ---------- Phase illustrations (small animated SVGs) ---------- */
const ART = {
  grid() {
    let s = '';
    for (let r = 0; r < 3; r++) for (let f = 0; f < 8; f++) {
      const x = 8 + f * 38, y = 10 + r * 34, n = (2 - r) * 8 + f + 24;
      s += `<rect x="${x}" y="${y}" width="34" height="30" rx="4" fill="${(r + f) % 2 ? '#2a2520' : '#1d1a17'}"/><text x="${x + 17}" y="${y + 19}" fill="#6f695f" font-size="10" text-anchor="middle" font-family="Geist Mono">${n}</text>`;
    }
    return `<svg viewBox="0 0 320 120">${s}<rect width="34" height="30" rx="4" fill="none" stroke="#ff5b1f" stroke-width="2"><animate attributeName="x" values="8;122;160;274;8" dur="4s" repeatCount="indefinite" calcMode="discrete"/><animate attributeName="y" values="10;44;78;44;10" dur="4s" repeatCount="indefinite" calcMode="discrete"/></rect></svg>`;
  },
  knight() {
    const dots = [[-1, -2], [1, -2], [2, -1], [2, 1], [1, 2], [-1, 2], [-2, 1], [-2, -1]];
    let s = '';
    for (let r = 0; r < 5; r++) for (let f = 0; f < 9; f++) s += `<rect x="${f * 36 - 2}" y="${r * 24}" width="36" height="24" fill="${(r + f) % 2 ? '#2a2520' : '#1d1a17'}"/>`;
    dots.forEach(([dx, dy], i) => {
      s += `<circle cx="${160 + dx * 36}" cy="${60 + dy * 24}" r="5" fill="#ff5b1f"><animate attributeName="opacity" values="0.15;1;0.15" dur="2.4s" begin="${i * 0.3}s" repeatCount="indefinite"/></circle>`;
    });
    return `<svg viewBox="0 0 320 120" preserveAspectRatio="xMidYMid slice">${s}<text x="160" y="69" fill="#ece4d6" font-size="26" text-anchor="middle" font-family="Instrument Serif">♞</text></svg>`;
  },
  check() {
    return `<svg viewBox="0 0 320 120"><text x="40" y="82" fill="#ece4d6" font-size="54" font-family="Instrument Serif">♔</text><text x="248" y="82" fill="#6f695f" font-size="50" font-family="Instrument Serif">♝</text><line x1="96" y1="64" x2="240" y2="64" stroke="#ff5b1f" stroke-width="2" stroke-dasharray="6 6"><animate attributeName="stroke-dashoffset" values="0;-24" dur="0.8s" repeatCount="indefinite"/></line><circle cx="70" cy="64" r="40" fill="none" stroke="#ff3214" stroke-width="2"><animate attributeName="r" values="30;46;30" dur="1.6s" repeatCount="indefinite"/><animate attributeName="opacity" values="0.9;0;0.9" dur="1.6s" repeatCount="indefinite"/></circle></svg>`;
  },
  gui() {
    let s = '';
    for (let r = 0; r < 4; r++) for (let f = 0; f < 4; f++) s += `<rect x="${124 + f * 18}" y="${30 + r * 18}" width="18" height="18" fill="${(r + f) % 2 ? '#9c7f61' : '#e9dfcb'}"/>`;
    return `<svg viewBox="0 0 320 120"><rect x="100" y="8" width="120" height="110" rx="8" fill="#1d1a17" stroke="#3a342d"/><circle cx="112" cy="18" r="3" fill="#ff5b1f"/><circle cx="122" cy="18" r="3" fill="#6f695f"/>${s}<path d="M0 0l12 4-5 2-2 5z" fill="#ece4d6"><animateMotion dur="3.5s" repeatCount="indefinite" path="M150 50 L186 86 L150 86 Z"/></path></svg>`;
  },
  commit() {
    return `<svg viewBox="0 0 320 120"><line x1="20" y1="60" x2="300" y2="60" stroke="#3a342d" stroke-width="2"/>${[40, 110, 180, 250].map((x, i) => `<circle cx="${x}" cy="60" r="8" fill="#12100e" stroke="${i === 0 ? '#ff5b1f' : '#6f695f'}" stroke-width="2.5"><animate attributeName="r" values="8;11;8" dur="2s" begin="${i * 0.4}s" repeatCount="indefinite"/></circle>`).join('')}<text x="40" y="96" fill="#ff8b52" font-size="10" text-anchor="middle" font-family="Geist Mono">ff10b8e</text><text x="250" y="96" fill="#6f695f" font-size="10" text-anchor="middle" font-family="Geist Mono">fc438c1</text></svg>`;
  },
  tree() {
    const lv = [[160], [70, 160, 250], [40, 100, 130, 190, 220, 280]];
    let s = '';
    lv[1].forEach((x) => { s += `<line x1="160" y1="16" x2="${x}" y2="58" stroke="#5a5249" stroke-width="1.5"/>`; });
    lv[2].forEach((x, i) => {
      const p = lv[1][(i / 2) | 0], pruned = i === 3 || i === 5;
      s += `<line x1="${p}" y1="58" x2="${x}" y2="100" stroke="${pruned ? '#ff5b1f' : '#5a5249'}" stroke-width="1.5" ${pruned ? 'stroke-dasharray="4 4"' : ''}>${pruned ? '<animate attributeName="opacity" values="1;0.2;1" dur="2s" repeatCount="indefinite"/>' : ''}</line>`;
      s += `<circle cx="${x}" cy="104" r="5" fill="${pruned ? 'none' : '#ece4d6'}" stroke="${pruned ? '#ff5b1f' : 'none'}"/>`;
    });
    lv[1].forEach((x) => { s += `<circle cx="${x}" cy="58" r="6" fill="#a39b8d"/>`; });
    return `<svg viewBox="0 0 320 120">${s}<circle cx="160" cy="14" r="7" fill="#ff5b1f"/></svg>`;
  },
};
$$('.phase__art').forEach((el) => {
  const k = [...el.classList].find((c) => c.startsWith('phase__art--'))?.slice(12);
  if (ART[k]) el.innerHTML = ART[k]();
});

/* ---------- Boot: real engine load ---------- */
async function boot(onReveal) {
  const bootEl = $('#boot');
  const line = (k, ok) => { const el = $(`[data-boot="${k}"]`); el.classList.add('is-on'); if (ok) el.classList.add('is-ok'); };
  const bar = $('.boot__bar span');
  const t0 = performance.now();
  line('wasm');
  bar.style.width = '30%';

  let playEngine;
  try {
    const playReady = initPlay();
    await wait(260);
    line('wasm', true);
    line('moves');
    bar.style.width = '65%';
    playEngine = await playReady;
    line('moves', true);
  } catch (e) {
    console.error(e);
    $('#status').textContent = 'The engine could not load in this browser.';
  }
  line('ready', true);
  bar.style.width = '100%';
  await wait(Math.max(0, 1100 - (performance.now() - t0)));

  // Labs and hero engine load after the first paint
  const lab = new Engine();
  initLegality(lab).catch(console.error);
  initHeatmap();
  initBench();

  if (window.gsap && !reduced) {
    setTimeout(onReveal, 350);
    await gsap.to(bootEl, { clipPath: 'inset(0 0 100% 0)', duration: 0.9, ease: 'expo.inOut' });
  }
  else onReveal();
  bootEl.remove();
  document.body.classList.remove('is-booting');
  ScrollTriggerSafe('refresh');
  return playEngine;
}

function ScrollTriggerSafe(fn) { if (window.ScrollTrigger) ScrollTrigger[fn](); }

/* ---------- Hero ---------- */
async function hero() {
  const canvas = $('#hero-gl');
  import('./hero3d.js')
    .then(({ initHero }) => initHero(canvas, $('#hero-ticker'), { reduced }))
    .catch((e) => { console.warn('3D hero unavailable', e); canvas.closest('.hero').classList.add('no-gl'); });
}

function heroEnter() {
  if (!window.gsap || reduced) return;
  const title = $('[data-hero-title]');
  const split = SplitText.create(title.querySelectorAll('.hero__line'), { type: 'chars', mask: 'chars' });
  const tl = gsap.timeline({ defaults: { ease: 'expo.out' } });
  tl.from(split.chars, { yPercent: 115, rotate: 8, duration: 1.4, stagger: 0.045 })
    .from('[data-hero]', { y: 24, autoAlpha: 0, duration: 1, stagger: 0.1 }, 0.35)
    .from('#hero-gl', { autoAlpha: 0, scale: 1.06, duration: 2.2, ease: 'power2.out' }, 0);
}

/* ---------- Scroll choreography ---------- */
function scrollScenes() {
  if (!window.gsap) return;
  gsap.registerPlugin(ScrollTrigger, SplitText);

  // Counters
  $$('[data-count]').forEach((el) => {
    const end = +el.dataset.count;
    const fmt = (v) => Math.round(v).toLocaleString('en-US');
    if (reduced) { el.textContent = fmt(end); return; }
    const o = { v: 0 };
    ScrollTrigger.create({
      trigger: el, start: 'top 85%', once: true,
      onEnter: () => gsap.to(o, { v: end, duration: end > 100 ? 2.2 : 1.4, ease: 'power3.out', onUpdate: () => { el.textContent = fmt(o.v); } }),
    });
  });

  if (reduced) return;

  // Manifesto: words light up as you read
  const statement = $('[data-words]');
  const words = SplitText.create(statement, { type: 'words', wordsClass: 'word' }).words;
  gsap.to(words, {
    opacity: 1, stagger: 0.08, ease: 'none',
    scrollTrigger: { trigger: statement, start: 'top 78%', end: 'bottom 42%', scrub: 0.6 },
  });

  // Section headings: lines rise in once
  $$('.h2').forEach((h) => {
    SplitText.create(h, {
      type: 'lines', mask: 'lines', autoSplit: true,
      onSplit: (self) => gsap.from(self.lines, { yPercent: 105, duration: 1.1, ease: 'expo.out', stagger: 0.08, scrollTrigger: { trigger: h, start: 'top 85%', once: true } }),
    });
  });

  // Journey: pinned horizontal track on wide screens
  const mm = gsap.matchMedia();
  mm.add('(min-width: 821px)', () => {
    const track = $('#journey-track');
    const dist = () => track.scrollWidth - window.innerWidth;
    const tween = gsap.to(track, {
      x: () => -dist(), ease: 'none',
      scrollTrigger: {
        trigger: '.journey', pin: '.journey__pin', start: 'top top', end: () => `+=${dist()}`,
        scrub: 0.8, invalidateOnRefresh: true, anticipatePin: 1,
      },
    });
    gsap.to('.journey__progress span', { scaleX: 1, ease: 'none', scrollTrigger: { trigger: '.journey', start: 'top top', end: () => `+=${dist()}`, scrub: true } });
    return () => tween.kill();
  });

  // Journey cards deal in as the section arrives
  gsap.from('.phase', { y: 70, autoAlpha: 0, duration: 1.1, stagger: 0.09, ease: 'expo.out', scrollTrigger: { trigger: '.journey', start: 'top 70%', once: true } });

  // Architecture nodes assemble
  gsap.from('.arch__node', { y: 40, autoAlpha: 0, duration: 1, stagger: 0.15, ease: 'expo.out', scrollTrigger: { trigger: '.arch', start: 'top 80%', once: true } });
  gsap.from('.arch__wire', { scaleX: 0, transformOrigin: 'left', duration: 0.9, stagger: 0.15, delay: 0.3, ease: 'expo.inOut', scrollTrigger: { trigger: '.arch', start: 'top 80%', once: true } });

  // The board rises into place
  gsap.from('.board-wrap', { y: 60, rotateX: 18, transformPerspective: 1400, autoAlpha: 0, duration: 1.4, ease: 'expo.out', scrollTrigger: { trigger: '.arena', start: 'top 80%', once: true } });
  gsap.from('.panel > *', { x: 30, autoAlpha: 0, duration: 0.9, stagger: 0.06, ease: 'expo.out', scrollTrigger: { trigger: '.arena', start: 'top 75%', once: true } });

  // Footer word slides apart as it arrives
  gsap.from('.foot__word span', { xPercent: -30, autoAlpha: 0, duration: 1.4, ease: 'expo.out', scrollTrigger: { trigger: '.foot', start: 'top 85%', once: true } });
  gsap.from('.foot__word em', { xPercent: 30, autoAlpha: 0, duration: 1.4, ease: 'expo.out', scrollTrigger: { trigger: '.foot', start: 'top 85%', once: true } });
}

/* ---------- Nav ---------- */
function nav() {
  const navEl = $('#nav');
  let lastY = scrollY;
  addEventListener('scroll', () => {
    const y = scrollY;
    navEl.classList.toggle('is-scrolled', y > 40);
    navEl.classList.toggle('is-hidden', y > lastY && y > 600 && !navEl.contains(document.activeElement));
    lastY = y;
  }, { passive: true });
  const links = $$('.nav__links a');
  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (e.isIntersecting) links.forEach((a) => a.classList.toggle('is-active', a.getAttribute('href') === `#${e.target.id}`));
    });
  }, { rootMargin: '-45% 0px -50% 0px' });
  ['why', 'journey', 'inside', 'play'].forEach((id) => io.observe(document.getElementById(id)));
}

/* ---------- Pointer niceties ---------- */
function pointerFx() {
  if (reduced || matchMedia('(hover: none)').matches) return;
  $$('[data-magnetic]').forEach((el) => {
    el.addEventListener('pointermove', (e) => {
      const r = el.getBoundingClientRect();
      const x = (e.clientX - r.left - r.width / 2) * 0.18, y = (e.clientY - r.top - r.height / 2) * 0.28;
      el.style.translate = `${x}px ${y}px`;
    });
    el.addEventListener('pointerleave', () => { el.style.translate = ''; });
  });
  $$('.phase, .lab__card, .road__col, .arch__node').forEach((el) => {
    el.classList.add('has-spot');
    el.addEventListener('pointermove', (e) => {
      const r = el.getBoundingClientRect();
      el.style.setProperty('--mx', `${e.clientX - r.left}px`);
      el.style.setProperty('--my', `${e.clientY - r.top}px`);
    });
  });
}

/* ---------- Go ---------- */
function whenGsap() {
  return new Promise((res) => {
    if (window.gsap && window.ScrollTrigger && window.SplitText) return res();
    addEventListener('load', res, { once: true });
  });
}

(async () => {
  nav();
  pointerFx();
  hero();
  await whenGsap();
  if (window.gsap) gsap.registerPlugin(ScrollTrigger, SplitText);
  await document.fonts?.ready;
  scrollScenes();
  await boot(heroEnter);
})();
