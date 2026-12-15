import fs from 'fs';
import path from 'path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const LIVE_SITE = 'https://portfolio-rohan03.vercel.app';

// /api/views is a Vercel function, so `vite dev` can't run it and the footer
// counter would stay hidden locally. In dev, answer it with the live count instead.
// Always a GET, so local visits never bump the real counter.
const devViewsCounter = (): Plugin => ({
  name: 'dev-views-counter',
  apply: 'serve',
  configureServer(server) {
    server.middlewares.use('/api/views', async (_req, res) => {
      try {
        const live = await fetch(`${LIVE_SITE}/api/views`);
        res.statusCode = live.status;
        res.setHeader('Content-Type', 'application/json');
        res.end(await live.text());
      } catch {
        res.statusCode = 502;
        res.end();
      }
    });
  },
});

// The classic site is a built page in public/classic/. Dev would answer
// /classic/ with this page instead (Vercel serves the folder's index.html).
const devClassic = (): Plugin => ({
  name: 'dev-classic',
  apply: 'serve',
  configureServer(server) {
    server.middlewares.use((req, res, next) => {
      if (!/^\/classic\/?(\?|$)/.test(req.url ?? '')) return next();
      res.setHeader('Content-Type', 'text/html');
      res.end(fs.readFileSync(path.resolve(__dirname, 'public/classic/index.html')));
    });
  },
});

export default defineConfig({
  base: '/',
  server: {
    port: 3000,
    host: '0.0.0.0',
  },
  plugins: [
    react(),
    tailwindcss(),
    devViewsCounter(),
    devClassic(),
  ],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, '.'),
    }
  }
});
