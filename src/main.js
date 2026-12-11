import '@fontsource/baskervville/latin-400.css';
import { printSpread } from './book/spread.js';
import { enableBookScroll } from './book/scroll.js';

const desktop = document.querySelector('.desktop');
const stage = desktop.querySelector('.book-stage');
const canvas = stage.querySelector('.book-canvas');
const fallback = stage.querySelector('.book-fallback');
const contact = desktop.querySelector('.contact');
const hint = stage.querySelector('.scroll-hint');
const hintLabel = hint.querySelector('span');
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
let hintClosesBook = false;

function updateHint(progress) {
  // Change the instruction in the quiet middle of the turn, while its ink is faded.
  const closesBook = progress >= 0.5;
  if (closesBook !== hintClosesBook) {
    hintClosesBook = closesBook;
    hintLabel.textContent = closesBook ? 'Scroll up or click to close' : 'Scroll or click to open';
  }
  const fade = Math.max(0, 1 - 3 * Math.min(progress, 1 - progress));
  const ink = fade * fade * (3 - 2 * fade);
  hint.style.setProperty('--hint-ink', ink);
  hint.style.setProperty('--hint-shift', `${(closesBook ? 1 : -1) * 5 * (1 - ink)}px`);
  hint.style.setProperty('--hint-stroke-position', `${100 * progress}%`);
}

function update() {
  frame = 0;
  if (mobile.matches) return;

  const pages = desktop.getBoundingClientRect();
  const viewport = stage.getBoundingClientRect();
  const distance = Math.max(1, pages.height - viewport.height);
  const offset = viewport.top - pages.top;
  // At fractional display scales the last reachable scroll position can be a pixel short.
  const progress = offset >= distance - 1 ? 1 : Math.max(0, offset / distance);
  const isOpen = progress >= (motion.matches || canvas.hidden ? 0.55 : 0.96);
  updateHint(motion.matches ? Number(isOpen) : progress);
  if (open !== isOpen) {
    open = isOpen;
    stage.dataset.open = String(open);
    hint.setAttribute('aria-expanded', String(open));
  }

  const threeVisible = book && !canvas.hidden;
  if (threeVisible) book.pose(motion.matches ? Number(open) : progress, stage.clientWidth, stage.clientHeight);
  const clip = threeVisible ? book.getControlClip() : (open ? 'none' : null);
  const turningOverLinks = clip !== 'none';
  if (turningOverLinks && contact.contains(document.activeElement)) hint.focus({ preventScroll: true });
  contact.inert = turningOverLinks;
  contact.hidden = clip === null;
  if (contact.hidden) return;
  contact.style.clipPath = clip;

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

    const footprint = contact.querySelector('#bookmark-shape');
    function showBookmarkShape(shape) {
      if (footprint.getAttribute('d') === shape) return;
      footprint.setAttribute('d', shape);
      contact.toggleAttribute('data-ribbon', Boolean(shape));
    }
    book = await mountBook(canvas, context, coverArt, authorPage, storyPage, showBookmarkShape);
    new ResizeObserver(queueUpdate).observe(stage);
    canvas.hidden = false;
    update();
    fallback.hidden = true;

    canvas.addEventListener('webglcontextlost', (event) => {
      event.preventDefault();
      showBookmarkShape('');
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
hint.addEventListener('click', () => turnBook(hintClosesBook ? 0 : 1));
document.body.addEventListener('scroll', queueUpdate, { passive: true });
window.addEventListener('resize', queueUpdate);
mobile.addEventListener('change', adapt);
motion.addEventListener('change', queueUpdate);
adapt();
