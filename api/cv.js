const cvUrl = 'https://raw.githubusercontent.com/bernarduswillson/cv/main/CV_Bernardus%20Willson.pdf';

export default async function serveCv(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { Allow: 'GET, HEAD' }).end();
    return;
  }

  try {
    const upstream = await fetch(cvUrl, { signal: AbortSignal.timeout(8000) });
    if (!upstream.ok) throw new Error(`GitHub returned ${upstream.status}`);

    const pdf = Buffer.from(await upstream.arrayBuffer());
    if (pdf.toString('ascii', 0, 5) !== '%PDF-') throw new Error('Expected a PDF');

    res.writeHead(200, {
      'Content-Type': 'application/pdf',
      'Content-Disposition': 'inline; filename="CV_Bernardus Willson.pdf"',
      'Content-Length': pdf.length,
      'Cache-Control': 'public, max-age=0, must-revalidate',
      Link: '<https://bewe.vercel.app/cv>; rel="canonical"',
    });
    res.end(req.method === 'HEAD' ? undefined : pdf);
  } catch (error) {
    console.error('Could not load CV:', error.message);
    res.writeHead(503, { 'Cache-Control': 'no-store', 'Retry-After': '60' });
    res.end('The CV is temporarily unavailable. Please try again shortly.');
  }
}
