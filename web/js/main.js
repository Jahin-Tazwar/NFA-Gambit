import { initPlay } from './play.js';
import { initHow } from './how.js';
import { Engine } from './engine.js';

const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

document.body.classList.add('is-booting');

/* ---------- Strip of source lines: doubled for a seamless loop ---------- */
const set = $('.strip__set');
if (set) { const c = set.cloneNode(true); c.setAttribute('aria-hidden', 'true'); set.after(c); }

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

  // The walkthrough gets its own engine, after the first paint
  initHow(new Engine(), { reduced }).catch((e) => { console.error(e); $('#how').classList.add('is-offline'); });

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
  const caret = title.querySelector('.caret');
  caret?.remove(); // taken out before the split, so revert() doesn't bring back a second one
  const split = SplitText.create(title.querySelectorAll('.hero__line'), { type: 'chars' });
  const tl = gsap.timeline();
  gsap.set(split.chars, { autoAlpha: 0 });
  split.chars.forEach((ch, i) => {
    tl.set(ch, { autoAlpha: 1 }, 0.25 + i * 0.028);
    if (caret) tl.call(() => ch.after(caret), null, 0.25 + i * 0.028);
  });
  tl.call(() => { split.revert(); if (caret) title.querySelector('.hero__line:last-child').append(caret); })
    .from('[data-hero]', { y: 20, autoAlpha: 0, duration: 1, ease: 'expo.out' }, 0.6)
    .from('#hero-gl', { autoAlpha: 0, scale: 1.05, duration: 2.2, ease: 'power2.out' }, 0);
}

/* ---------- Scroll choreography ---------- */
function scrollScenes() {
  if (!window.gsap) return;
  gsap.registerPlugin(ScrollTrigger, SplitText);

  if (reduced) return;

  // The quote lights up word by word as you read
  const statement = $('[data-words]');
  const words = SplitText.create(statement, { type: 'words', wordsClass: 'word' }).words;
  gsap.to(words, {
    opacity: 1, stagger: 0.08, ease: 'none',
    scrollTrigger: { trigger: statement, start: 'top 80%', end: 'bottom 50%', scrub: 0.6 },
  });

  // The project's rules deal in, one after another
  gsap.from('.rule', { y: 40, autoAlpha: 0, duration: 1, stagger: 0.1, ease: 'expo.out', scrollTrigger: { trigger: '.rules', start: 'top 85%', once: true } });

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

  // Journey entries deal in as the section arrives
  gsap.from('.leg', { y: 60, autoAlpha: 0, duration: 1.1, stagger: 0.08, ease: 'expo.out', scrollTrigger: { trigger: '.journey', start: 'top 70%', once: true } });

  // The walkthrough board rises into place
  gsap.from('.walk', { y: 50, rotateX: 14, transformPerspective: 1400, autoAlpha: 0, duration: 1.3, ease: 'expo.out', scrollTrigger: { trigger: '.how', start: 'top 70%', once: true } });

  // The roadmap ticks itself off
  gsap.from('.road li', { x: -16, autoAlpha: 0, duration: 0.7, stagger: 0.05, ease: 'expo.out', scrollTrigger: { trigger: '.road', start: 'top 82%', once: true } });

  // The board rises into place
  gsap.from('.board-wrap', { y: 60, rotateX: 18, transformPerspective: 1400, autoAlpha: 0, duration: 1.4, ease: 'expo.out', scrollTrigger: { trigger: '.arena', start: 'top 80%', once: true } });
  gsap.from('.panel > *', { x: 30, autoAlpha: 0, duration: 0.9, stagger: 0.06, ease: 'expo.out', scrollTrigger: { trigger: '.arena', start: 'top 75%', once: true } });

  // Footer word slides apart as it arrives
  gsap.from('.foot__word', { xPercent: -8, autoAlpha: 0, duration: 1.4, ease: 'expo.out', scrollTrigger: { trigger: '.foot', start: 'top 85%', once: true } });
}

/* ---------- Nav ---------- */
// In-page links glide here instead of through CSS scroll-behavior, which breaks ScrollTrigger's refresh
document.addEventListener('click', (e) => {
  const a = e.target.closest('a[href^="#"]');
  if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey) return;
  const id = a.getAttribute('href').slice(1);
  const target = id ? document.getElementById(id) : document.body;
  if (!target) return;
  e.preventDefault();
  target.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' });
  history.replaceState(null, '', `#${id}`);
  if (a.classList.contains('skip')) document.getElementById('board')?.focus({ preventScroll: true });
});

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
  ['why', 'how', 'journey', 'play'].forEach((id) => io.observe(document.getElementById(id)));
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
  hero();
  await whenGsap();
  if (window.gsap) gsap.registerPlugin(ScrollTrigger, SplitText);
  await document.fonts?.ready;
  scrollScenes();
  await boot(heroEnter);
})();
