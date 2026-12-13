import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig } from 'vite';
import serveCv from './api/cv.js';

function registerRoutes(server, staticDir) {
  const missingPage = readFileSync(resolve(staticDir, '404.html'));
  server.middlewares.use((req, res, next) => {
    const path = req.url.split('?')[0];
    if (path === '/CV_Bernardus%20Willson.pdf') {
      res.writeHead(308, { Location: '/cv' }).end();
      return;
    }
    if (path === '/cv' || path === '/cv/') return serveCv(req, res);
    next();
  });

  return () => server.middlewares.use((req, res, next) => {
    // Vite transforms the homepage after the static-file middleware has run.
    if (req.url.split('?')[0] === '/index.html') return next();
    res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(req.method === 'HEAD' ? undefined : missingPage);
  });
}

export default defineConfig({
  appType: 'mpa',
  plugins: [{
    name: 'site-routes',
    configureServer: server => registerRoutes(server, server.config.publicDir),
    configurePreviewServer: server => registerRoutes(server, resolve(server.config.root, server.config.build.outDir)),
  }],
});
