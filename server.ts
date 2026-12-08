import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import { getServerEnv } from './server/config/env.ts';
import { createApiApp } from './server/index.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export async function startServer(): Promise<void> {
  const env = getServerEnv();
  const app = createApiApp();

  if (env.nodeEnv !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir, { index: false }));
    app.get('*', (_req, res) => {
      const indexFile = path.resolve(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(env.port, '0.0.0.0', () => {
    console.log(
      `[Silly Farms UK] Server listening on http://0.0.0.0:${env.port} (previewMode=${String(env.previewMode)})`
    );
  });
}

const isDirectEntrypoint =
  typeof process.argv[1] === 'string' &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isDirectEntrypoint) {
  startServer().catch((error: unknown) => {
    console.error('[Silly Farms UK] Failed to start server:', error);
    process.exit(1);
  });
}
