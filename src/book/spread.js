import vignetteUrl from '../assets/terminal-vignette.webp';
import '@fontsource/baskervville/latin-400-italic.css';

const serif = 'Baskervville, Georgia, serif';
const ink = '#302b26';
const quietInk = '#595148';
const width = 768;
const height = 1024;

function wrapText(ctx, text, x, y, measure, leading) {
  let line = '';
  for (const word of text.split(/\s+/)) {
    const next = line ? line + ' ' + word : word;
    if (line && ctx.measureText(next).width > measure) {
      ctx.fillText(line, x, y);
      y += leading;
      line = word;
    } else {
      line = next;
    }
  }
  ctx.fillText(line, x, y);
}

function printPage(canvas, left, paint) {
  canvas.width = width * 2;
  canvas.height = height * 2;
  const ctx = canvas.getContext('2d');
  ctx.scale(2, 2);
  const paper = ctx.createLinearGradient(left ? width : 0, 0, left ? 0 : width, 0);
  paper.addColorStop(0, '#cdc5b8');
  paper.addColorStop(0.14, '#f0eadf');
  paper.addColorStop(1, '#f7f2e9');
  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, width, height);

  const start = left ? 80 : 108;
  const end = left ? 660 : 688;
  ctx.fillStyle = quietInk;
  ctx.font = '500 19px Helvetica, Arial, sans-serif';
  ctx.letterSpacing = '3px';
  ctx.fillText(left ? 'ABOUT THE AUTHOR' : 'THE FULL STORY', start, 99);
  ctx.letterSpacing = '0px';
  ctx.fillStyle = '#a99d8c';
  ctx.fillRect(start, 121, end - start, 1);
  ctx.fillRect(start, 844, end - start, 1);

  ctx.fillStyle = ink;
  paint(ctx, start);

  ctx.fillStyle = quietInk;
  ctx.font = '24px ' + serif;
  ctx.textAlign = 'right';
  ctx.fillText(left ? '2' : '3', end, 100);
}

function printAuthor(ctx, x, biography, aside, image) {
  if (image.naturalWidth) {
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    ctx.drawImage(image, 186, 139, 363, 242);
    ctx.restore();
  }
  ctx.font = '65px ' + serif;
  ctx.fillText('Before the first line.', x - 2, 464);
  ctx.font = '36px ' + serif;
  wrapText(ctx, biography, x, 545, 580, 47);
  ctx.fillStyle = quietInk;
  ctx.font = 'italic 32px ' + serif;
  wrapText(ctx, aside, x, 791, 580, 40);
}

function printExcerpt(ctx, x, y, fragments) {
  ctx.fillStyle = ink;
  ctx.font = '36px ' + serif;
  for (const fragment of fragments) {
    if (typeof fragment === 'number') {
      ctx.fillRect(x, y - 24, fragment, 24);
      x += fragment;
    } else {
      ctx.fillText(fragment, x, y);
      x += ctx.measureText(fragment).width;
    }
  }
}

export async function printSpread(left, right, biography, aside, invitation) {
  const image = new Image();
  image.src = vignetteUrl;
  // Keep the text edition available even when the plate or a font fails to load.
  await Promise.allSettled([image.decode(), document.fonts.load('36px Baskervville'),
    document.fonts.load('italic 68px Baskervville')]);
  printPage(left, true, (ctx, x) => printAuthor(ctx, x, biography, aside, image));
  printPage(right, false, (ctx, x) => {
    ctx.font = 'italic 88px ' + serif;
    ctx.fillText('Beneath', x - 3, 300);
    ctx.fillText('the ink.', x - 3, 389);

    printExcerpt(ctx, x, 505, ['I crossed out ', 148, '.']);
    ctx.fillText('A page later, my thumb still knew', x, 587);
    ctx.fillText('the shape of the letters.', x, 638);

    ctx.font = 'italic 32px ' + serif;
    ctx.fillStyle = quietInk;
    wrapText(ctx, invitation, x, 791, 570, 42);
  });
}
