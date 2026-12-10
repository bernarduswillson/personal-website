import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from 'three';

function makeTexture(width, height, paint, grain = 0) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  paint(ctx, width, height);

  if (grain) {
    const image = ctx.getImageData(0, 0, width, height);
    let seed = 143;
    for (let i = 0; i < image.data.length; i += 4) {
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
      const variation = ((seed >>> 24) / 255 - 0.5) * grain;
      image.data[i] += variation;
      image.data[i + 1] += variation;
      image.data[i + 2] += variation;
    }
    ctx.putImageData(image, 0, 0);
  }

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

const ink = '#212121';
const secondaryInk = '#4a4a4a';

function drawPortraitPlaceholder(ctx) {
  ctx.save();
  ctx.translate(80, 351);
  ctx.fillStyle = '#bcbcbc';
  ctx.fillRect(0, 0, 308, 241);
  ctx.beginPath();
  ctx.rect(0, 0, 308, 241);
  ctx.clip();
  ctx.fillStyle = '#7a7a7a';
  ctx.beginPath();
  ctx.arc(154, 91, 45, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(154, 242, 99, 97, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#eeeeee85';
  for (let y = 0; y < 241; y += 5) {
    for (let x = y % 2 * 2; x < 308; x += 5) ctx.fillRect(x, y, 1.5, 1.5);
  }
  ctx.restore();
  ctx.fillStyle = '#555555';
  ctx.font = '24px Helvetica, Arial, sans-serif';
  ctx.fillText('Portrait pending', 80, 627);
}

function drawParagraph(ctx, text, y) {
  ctx.font = '39px Georgia, serif';
  ctx.fillStyle = ink;
  let line = '';
  for (const word of text.split(' ')) {
    const candidate = line ? line + ' ' + word : word;
    if (line && ctx.measureText(candidate).width > 590) {
      ctx.fillText(line, 80, y);
      y += 50;
      line = word;
    } else {
      line = candidate;
    }
  }
  ctx.fillText(line, 80, y);
}

export function pageTexture(side, biography) {
  const left = side === 'left' || side === 'endpaper';
  return makeTexture(1020, 1360, (ctx, width, height) => {
    ctx.scale(width / 768, height / 1024);
    const paper = ctx.createLinearGradient(left ? 768 : 0, 0, left ? 0 : 768, 0);
    paper.addColorStop(0, '#afafaf');
    paper.addColorStop(0.13, '#e4e4e4');
    paper.addColorStop(0.46, '#f5f5f5');
    paper.addColorStop(1, '#e8e8e8');
    ctx.fillStyle = paper;
    ctx.fillRect(0, 0, 768, 1024);
    if (side === 'blank' || side === 'endpaper') return;

    ctx.fillStyle = secondaryInk;
    ctx.font = 'bold 28px Helvetica, Arial, sans-serif';
    ctx.fillText(left ? 'About me' : 'The full story', 80, 100);
    ctx.fillStyle = ink;
    ctx.fillRect(80, 129, 608, 1.5);
    if (left) {
      ctx.font = '80px Georgia, serif';
      ctx.fillText('Bernardus', 76, 220);
      ctx.fillText('Willson', 76, 299);
      drawPortraitPlaceholder(ctx);
      drawParagraph(ctx, biography, 711);
      return;
    }

    ctx.font = 'italic 99px Georgia, serif';
    ctx.fillText('Classified.', 74, 254);
    ctx.fillStyle = ink;
    const lines = [[0, 460], [1, 578], [2, 340], [4, 504], [5, 390]];
    for (const [row, length] of lines) ctx.fillRect(80, 344 + 48 * row, length, 23);
    ctx.fillStyle = secondaryInk;
    ctx.fillRect(439, 440, 198, 23);
    ctx.fillStyle = ink;
    ctx.font = '40px Georgia, serif';
    ctx.fillText('Want the unredacted version?', 80, 755);
  }, 9);
}

export function edgeTexture() {
  return makeTexture(128, 128, (ctx, width, height) => {
    ctx.fillStyle = '#c8c8c8';
    ctx.fillRect(0, 0, width, height);
    for (let line = 1; line < 30; line++) {
      ctx.fillStyle = line % 3 ? '#a2a2a2' : '#dedede';
      ctx.fillRect(0, line * 4.3, width, line % 3 ? 1 : 2);
    }
  }, 14);
}

export function windowTransmission() {
  return makeTexture(512, 512, (ctx) => {
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, 512, 512);
    ctx.translate(256, 256);
    ctx.rotate(-0.23);
    ctx.filter = 'blur(4px)';
    ctx.fillStyle = '#fff';
    for (const x of [-153, 5]) {
      for (const y of [-174, 5]) ctx.fillRect(x, y, 148, 169);
    }
  });
}

export function shadowTexture() {
  return makeTexture(256, 256, (ctx) => {
    ctx.shadowColor = 'rgba(46, 40, 34, 0.32)';
    ctx.shadowBlur = 11;
    // Draw off-canvas so the texture contains just the soft shadow.
    ctx.shadowOffsetX = 256;
    ctx.fillRect(24 - 256, 24, 208, 208);
  });
}

export function ribbonTexture(repeats) {
  const texture = makeTexture(64, 64, (ctx, width, height) => {
    ctx.fillStyle = '#42403f';
    ctx.fillRect(0, 0, width, height);
    for (let y = 0; y < height; y += 4) {
      for (let x = (y / 2) % 8 - 8; x < width; x += 8) {
        ctx.fillStyle = '#535150';
        ctx.fillRect(x, y, 6, 2);
        ctx.fillStyle = '#353433';
        ctx.fillRect(x + 2, y + 2, 4, 1);
      }
    }
    ctx.fillStyle = '#686563';
    ctx.fillRect(2, 0, 2, height);
    ctx.fillRect(width - 4, 0, 2, height);
  });
  texture.wrapT = RepeatWrapping;
  texture.repeat.y = repeats;
  return texture;
}
