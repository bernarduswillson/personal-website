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

function drawMarbling(ctx, width, height) {
  ctx.save();
  ctx.translate(-width, 0);
  const swirls = [
    [0.25 * width, 0.20 * height, 125, 2.1],
    [1.22 * width, 0.05 * height, 155, -1.8],
    [0.93 * width, 0.57 * height, 176, 2.3],
    [0.06 * width, 0.91 * height, 155, -1.9],
    [1.86 * width, 0.84 * height, 180, -2.1],
  ];
  for (let line = 0; line < 72; line++) {
    const baseline = line * 16 - 240 + 3 * Math.sin(line * 1.7);
    ctx.beginPath();
    for (let u = -160; u <= width * 2 + 160; u += 5) {
      let x = u;
      let y = baseline + u * 0.12 + 20 * Math.sin(u / 86 + baseline / 125);
      for (const [cx, cy, radius, twist] of swirls) {
        const dx = x - cx;
        const dy = y - cy;
        const angle = twist * Math.exp(-(dx * dx + dy * dy) / (radius * radius));
        x = cx + dx * Math.cos(angle) - dy * Math.sin(angle);
        y = cy + dx * Math.sin(angle) + dy * Math.cos(angle);
      }
      if (u === -160) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = 'rgba(116, 94, 69, 0.17)';
    ctx.lineWidth = 1 + 0.45 * Math.cos(line);
    ctx.stroke();
  }
  ctx.restore();
}

export function pageTexture(side) {
  return makeTexture(512, 704, (ctx, width, height) => {
    const left = side === 'endpaper';
    const paper = ctx.createLinearGradient(left ? width : 0, 0, left ? 0 : width, 0);
    paper.addColorStop(0, '#cdc5b8');
    paper.addColorStop(0.14, '#f0eadf');
    paper.addColorStop(1, '#f7f2e9');
    ctx.fillStyle = paper;
    ctx.fillRect(0, 0, width, height);
    if (side === 'blank') drawMarbling(ctx, width, height);
  }, 3);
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
