import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';

// El nombre de la app vive en un solo lugar: src/i18n/es.json -> app.name
const es = JSON.parse(fs.readFileSync('src/i18n/es.json', 'utf8'));
const name: string = es.app.name;
const manifest = {
  name,
  short_name: name,
  lang: 'es',
  start_url: '/',
  scope: '/',
  display: 'standalone',
  background_color: '#0F0F0F',
  theme_color: '#0F0F0F',
  icons: [
    { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
    { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
    { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
  ],
};

const brand = () => ({
  name: 'brand',
  transformIndexHtml: (html: string) => html.replace(/%APP_NAME%/g, name),
  generateBundle() {
    (this as any).emitFile({ type: 'asset', fileName: 'manifest.webmanifest', source: JSON.stringify(manifest) });
  },
  configureServer(server: any) {
    server.middlewares.use('/manifest.webmanifest', (_req: any, res: any) => {
      res.setHeader('Content-Type', 'application/manifest+json');
      res.end(JSON.stringify(manifest));
    });
  },
});

export default defineConfig({ plugins: [react(), brand()] });
