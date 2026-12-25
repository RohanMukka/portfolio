import path from 'path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { caseStudyPages } from './scripts/pages';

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

// The 3D stage's files are asked for with the page rather than once the main
// script has run, so the hero's dots are there when its intro ends. At low
// priority: the main script still comes first on a slow connection.
const preloadStage = (): Plugin => ({
  name: 'preload-stage',
  apply: 'build',
  transformIndexHtml: {
    order: 'post',
    handler: (_html, { bundle }) => {
      const stage = Object.values(bundle ?? {}).find((c) => c.type === 'chunk' && c.facadeModuleId?.endsWith('/src/stage/scene.ts'));
      if (stage?.type !== 'chunk') throw new Error("preload-stage: the stage's file isn't in the build");
      const main = Object.values(bundle!).find((c) => c.type === 'chunk' && c.isEntry)!.fileName;
      return [stage.fileName, ...stage.imports]
        .filter((file) => file !== main)
        .map((file) => ({ tag: 'link', attrs: { rel: 'modulepreload', crossorigin: true, fetchpriority: 'low', href: `/${file}` }, injectTo: 'head' }));
    },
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
    preloadStage(),
    caseStudyPages(LIVE_SITE),
  ],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, '.'),
    }
  }
});
