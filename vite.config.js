import { defineConfig } from 'vite';
import serveCv from './api/cv.js';

function registerCv(server) {
  server.middlewares.use((req, res, next) => {
    const path = req.url.split('?')[0];
    if (path === '/cv' || path === '/cv/') return serveCv(req, res);
    next();
  });
}

export default defineConfig({
  plugins: [{
    name: 'cv-preview',
    configureServer: registerCv,
    configurePreviewServer: registerCv,
  }],
});
