import portraitUrl from './bernardus-portrait.webp';

function drawReview(ctx, x, lines, reviewer) {
  const firstBaseline = 494;
  const lineHeight = 33;
  ctx.fillStyle = '#242424';
  ctx.letterSpacing = '0px';
  ctx.font = '29px Baskervville, Georgia, serif';
  lines.forEach((line, index) => ctx.fillText(line, x, firstBaseline + index * lineHeight));

  ctx.fillStyle = '#4a4a4a';
  ctx.font = '19px Helvetica, Arial, sans-serif';
  ctx.letterSpacing = '1.6px';
  ctx.fillText(reviewer, x, firstBaseline + (lines.length - 1) * lineHeight + 39);
}

// Master artwork for exporting the full-size and preview WebPs used by the site.
export async function drawCover(canvas) {
  const portrait = new Image();
  portrait.src = portraitUrl;
  await Promise.all([portrait.decode(), document.fonts.load('100px Baskervville')]);

  canvas.width = 1500;
  canvas.height = 2000;
  const ctx = canvas.getContext('2d');
  ctx.scale(canvas.width / 750, canvas.height / 1000);

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 750, 1000);

  // Place the hairline just below the subtitle and bleed the shoulders off the cover.
  const cropWidth = portrait.naturalWidth * 0.75;
  const scale = 750 / cropWidth;
  ctx.drawImage(portrait, (750 - portrait.naturalWidth * scale) / 2, 161,
    portrait.naturalWidth * scale, portrait.naturalHeight * scale);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#151515';
  ctx.font = '19px Helvetica, Arial, sans-serif';
  ctx.letterSpacing = '2px';
  ctx.fillText('THE FAMILY GROUP CHAT’S #1 BESTSELLER', 375, 45);

  ctx.font = '98px Baskervville, Georgia, serif';
  ctx.letterSpacing = '5px';
  ctx.fillText('OFF THE', 375, 144);
  ctx.fillText('RECORD', 375, 235);
  ctx.letterSpacing = '0px';
  ctx.font = '30px Baskervville, Georgia, serif';
  ctx.fillStyle = '#454545';
  ctx.fillText('A Software Engineer', 375, 283);

  drawReview(ctx, 115, ['“Bill Gates', 'reminds me', 'of him.”'], 'HIS MUM');
  drawReview(ctx, 635, ['“I do most', 'of the work.”'], 'HIS LAPTOP');

  ctx.font = '52px Baskervville, Georgia, serif';
  ctx.letterSpacing = '2px';
  ctx.fillStyle = '#ffffff';
  ctx.fillText('Bernardus Willson', 375, 943);

  // Tint the whole print so the white in the portrait matches the stock at its edges.
  ctx.globalCompositeOperation = 'multiply';
  ctx.fillStyle = '#e9e4da';
  ctx.fillRect(0, 0, 750, 1000);
  ctx.globalCompositeOperation = 'source-over';
}
