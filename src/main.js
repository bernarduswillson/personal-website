import '@fontsource/baskervville/latin-400.css';
import './styles.css';
import { drawCover } from './book/cover.js';

const desktop = document.querySelector('.desktop');
const stage = desktop.querySelector('.book-stage');
const canvas = stage.querySelector('.book-canvas');
const fallback = stage.querySelector('.book-fallback');
const contact = stage.querySelector('.contact');
const hint = stage.querySelector('.scroll-hint span');
const mobile = matchMedia('(max-width: 767px), (hover: none) and (pointer: coarse)');
const motion = matchMedia('(prefers-reduced-motion: reduce)');

const biography = document.querySelector('#biography').textContent.trim();
document.querySelector('#accessible-bio').textContent = biography;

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
    hint.textContent = open ? 'Scroll up to close' : 'Scroll to open';
  }

  if (!book || canvas.hidden) return;
  book.pose(motion.matches ? Number(open) : progress, stage.clientWidth, stage.clientHeight);
  if (open) {
    const { x, y, angle, size } = book.getContactLayout();
    contact.style.setProperty('--contact-x', `${x}px`);
    contact.style.setProperty('--contact-y', `${y}px`);
    contact.style.setProperty('--contact-angle', `${angle}rad`);
    contact.style.setProperty('--contact-size', `${size}px`);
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
    if (!coverArt.hasAttribute('data-ready')) {
      await drawCover(coverArt);
      coverArt.dataset.ready = '';
    }
    if (mobile.matches) return;
    const context = canvas.getContext('webgl2', { alpha: true, antialias: true });
    if (!context) return;
    const { mountBook } = await import('./book/scene.js');
    if (mobile.matches) return;

    book = await mountBook(canvas, context, biography, coverArt);
    new ResizeObserver(queueUpdate).observe(stage);
    canvas.hidden = false;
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
    console.warn('Using the illustrated book instead.', error);
  } finally {
    loading = false;
  }
}

function adapt() {
  queueUpdate();
  void loadBook().then(queueUpdate);
}

window.addEventListener('scroll', queueUpdate, { passive: true });
window.addEventListener('resize', queueUpdate);
mobile.addEventListener('change', adapt);
motion.addEventListener('change', queueUpdate);
adapt();
