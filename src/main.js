import '@fontsource/baskervville/latin-400.css';
import { printSpread } from './book/spread.js';
import { enableBookScroll } from './book/scroll.js';

const desktop = document.querySelector('.desktop');
const stage = desktop.querySelector('.book-stage');
const canvas = stage.querySelector('.book-canvas');
const fallback = stage.querySelector('.book-fallback');
const contact = desktop.querySelector('.contact');
const hint = stage.querySelector('.scroll-hint');
const mobile = matchMedia('(max-width: 767px), (hover: none) and (pointer: coarse)');
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const intro = document.querySelector('.book-intro');
const introStart = performance.now();
intro.hidden = mobile.matches;
desktop.inert = !intro.hidden;
let revealing = false;
// Let the illustrated edition remain usable if a 3D asset request stalls.
const introDeadline = setTimeout(revealBook, 8000);

async function revealBook() {
  clearTimeout(introDeadline);
  if (mobile.matches) {
    intro.hidden = true;
    desktop.inert = false;
  }
  if (intro.hidden || revealing) return;
  revealing = true;
  try {
    if (!motion.matches) {
      // Give the browser a paint between preparing the scene and fading the title page.
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      await intro.animate([{ opacity: 1 }, { opacity: 0 }], {
        duration: 650,
        delay: Math.max(0, 650 - (performance.now() - introStart)),
        easing: 'ease-in-out',
        fill: 'forwards',
      }).finished;
    }
  } finally {
    intro.hidden = true;
    desktop.inert = false;
  }
}

const authorPage = document.querySelector('#author-page');
const storyPage = document.querySelector('#story-page');

let book;
let loading = false;
let frame = 0;
let open = false;

function update() {
  frame = 0;
  if (mobile.matches) return;

  const distance = desktop.offsetHeight - stage.offsetHeight;
  const progress = Math.min(1, Math.max(0, -desktop.getBoundingClientRect().top / Math.max(1, distance)));
  const isOpen = progress >= (motion.matches || canvas.hidden ? 0.55 : 0.96);
  stage.classList.toggle('is-turning', progress > 0.12 && !isOpen && !canvas.hidden && !motion.matches);
  if (open !== isOpen) {
    open = isOpen;
    stage.dataset.open = String(open);
    contact.hidden = !open;
    hint.setAttribute('aria-expanded', String(open));
    hint.querySelector('span').textContent = open ? 'Scroll up or click to close' : 'Scroll or click to open';
  }

  const threeVisible = book && !canvas.hidden;
  if (threeVisible) book.pose(motion.matches ? Number(open) : progress, stage.clientWidth, stage.clientHeight);
  if (!open) return;

  let bounds;
  if (threeVisible) {
    bounds = book.getSpreadBounds();
  } else {
    const left = authorPage.getBoundingClientRect();
    const right = storyPage.getBoundingClientRect();
    bounds = { left: left.left, top: left.top, width: right.right - left.left, height: left.height };
  }
  for (const [property, value] of Object.entries(bounds)) {
    contact.style[property] = `${value}px`;
  }
}

function queueUpdate() {
  if (!frame && !mobile.matches) frame = requestAnimationFrame(update);
}

async function loadBook() {
  if (mobile.matches || loading || book) return;
  loading = true;

  try {
    const coverArt = fallback.querySelector('.cover-art');
    const printed = printSpread(authorPage, storyPage,
      document.querySelector('#biography').textContent,
      document.querySelector('#author-aside').textContent,
      document.querySelector('#invitation').textContent);
    const context = canvas.getContext('webgl2', { alpha: true, antialias: true });
    if (!context) {
      await printed;
      return;
    }
    const [{ mountBook }] = await Promise.all([import('./book/scene.js'), coverArt.decode(), printed]);
    if (mobile.matches) return;

    book = await mountBook(canvas, context, coverArt, authorPage, storyPage);
    new ResizeObserver(queueUpdate).observe(stage);
    canvas.hidden = false;
    update();
    fallback.hidden = true;

    canvas.addEventListener('webglcontextlost', (event) => {
      event.preventDefault();
      canvas.hidden = true;
      fallback.hidden = false;
      queueUpdate();
    });

    canvas.addEventListener('webglcontextrestored', () => {
      canvas.hidden = false;
      fallback.hidden = true;
      queueUpdate();
    });
  } catch (error) {
    canvas.hidden = true;
    fallback.hidden = false;
    console.warn('Using the illustrated book instead.', error);
  } finally {
    loading = false;
    void revealBook();
  }
}

function adapt() {
  if (mobile.matches) void revealBook();
  queueUpdate();
  void loadBook().then(queueUpdate);
}

const turnBook = enableBookScroll(desktop, stage, mobile, motion);
hint.addEventListener('click', () => turnBook(open ? 0 : 1));
document.body.addEventListener('scroll', queueUpdate, { passive: true });
window.addEventListener('resize', queueUpdate);
mobile.addEventListener('change', adapt);
motion.addEventListener('change', queueUpdate);
adapt();
