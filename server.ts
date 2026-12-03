import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import { SERVER_CONFIG } from './server/config.ts';
import { initDatabase } from './server/dbService.ts';
import { createApiRouter } from './server/routes.ts';

async function startServer() {
  initDatabase();

  const app = express();
  app.use(express.json({ limit: '2mb' }));
  app.use('/api', createApiRouter());

  const isProd = process.env.NODE_ENV === 'production';

  if (isProd) {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(SERVER_CONFIG.port, '0.0.0.0', () => {
    console.log(`VisionVoice server listening on http://localhost:${SERVER_CONFIG.port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start VisionVoice server:', err);
  process.exit(1);
});
