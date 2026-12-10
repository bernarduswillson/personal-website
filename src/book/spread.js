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
    ctx.drawImage(image, 206, 169, 330, 220);
    ctx.restore();
  }
  ctx.font = '65px ' + serif;
  ctx.fillText('Before the first line.', x - 2, 510);
  ctx.font = '36px ' + serif;
  wrapText(ctx, biography, x, 592, 580, 50);
  ctx.fillStyle = quietInk;
  ctx.font = 'italic 32px ' + serif;
  wrapText(ctx, aside, x, 898, 580, 40);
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
    ctx.fillText('Beneath', x - 3, 266);
    ctx.fillText('the ink.', x - 3, 355);

    ctx.font = '36px ' + serif;
    ctx.fillText('These pages end before', x, 447);
    ctx.fillText('my story does.', x, 494);
    ctx.fillText('A few lines from the missing chapters', x, 561);
    ctx.fillText('found their way into my CV.', x, 608);

    ctx.font = 'italic 32px ' + serif;
    ctx.fillStyle = quietInk;
    wrapText(ctx, invitation, x, 765, 575, 42);
  });
}
