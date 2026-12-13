import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { attachLiveWebSocketServer } from './server/ai/live.ts';
import adminRouter from './server/routes/admin.ts';
import apiRouter from './server/routes/api.ts';
import paymentsRouter from './server/routes/payments.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export async function createClavionApp(options?: { enableViteDev?: boolean }) {
  const app = express();
  const isProd = process.env.NODE_ENV === 'production';
  const useVite = options?.enableViteDev ?? !isProd;

  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(self), geolocation=(self), microphone=(self)');
    next();
  });

  app.use(
    express.json({
      limit: '25mb',
      verify: (req, _res, buf) => {
        (req as Request & { rawBody?: string }).rawBody = buf.toString('utf8');
      },
    }),
  );
  const setVendorCors = (res: Response) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Cache-Control', 'public, max-age=86400');
  };
  const threeDir = path.resolve(__dirname, 'node_modules/three');
  if (fs.existsSync(threeDir)) {
    app.use('/vendor/three', express.static(threeDir, { setHeaders: setVendorCors }));
  }
  const chartDir = path.resolve(__dirname, 'node_modules/chart.js/dist');
  if (fs.existsSync(chartDir)) {
    app.use('/vendor/chartjs', express.static(chartDir, { setHeaders: setVendorCors }));
  }

  app.use('/api/admin', adminRouter);
  app.use('/api/payments', paymentsRouter);
  app.use('/api', apiRouter);

  // Clean JSON errors for malformed JSON or oversized payloads on API routes
  app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
    if (!req.path.startsWith('/api')) {
      next(err);
      return;
    }
    const e = err as { type?: string; status?: number; message?: string };
    if (e?.type === 'entity.too.large' || e?.status === 413) {
      res.status(413).json({ error: 'Request payload exceeds the 25 MB server limit.' });
      return;
    }
    if (e?.type === 'entity.parse.failed' || e?.status === 400) {
      res.status(400).json({ error: 'Malformed JSON request body.' });
      return;
    }
    res.status(500).json({ error: 'Unexpected server error.' });
  });

  if (useVite) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });

    // Prevent /@vite/client from attempting an unreachable HMR WebSocket connection in AI Studio proxy
    let cachedNoWsViteClient: string | null = null;
    app.get('/@vite/client', async (req, res, next) => {
      try {
        if (!cachedNoWsViteClient) {
          const transformed = await vite.transformRequest(req.originalUrl || '/@vite/client');
          if (transformed?.code) {
            cachedNoWsViteClient = transformed.code
              .replace(
                /transport\.connect\s*\(\s*createHMRHandler\s*\([^)]*\)\s*\)\s*;?/g,
                '/* HMR WebSocket disabled in AI Studio preview */',
              )
              .replace(
                /else\s+throw\s+new\s+SendBeforeConnectError\([^)]*\);?/g,
                'else return;',
              )
              .replace(
                /console\.debug\("\[vite\] connecting\.\.\."\);?/g,
                '',
              );
          }
        }
        if (cachedNoWsViteClient) {
          res.status(200).type('application/javascript').send(cachedNoWsViteClient);
          return;
        }
      } catch {
        // Fall through to Vite default handler if transform fails
      }
      next();
    });

    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(
      express.static(distDir, {
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('.webmanifest')) {
            res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
            res.setHeader('Cache-Control', 'no-cache');
          } else if (path.basename(filePath) === 'sw.js' || path.basename(filePath) === 'registerSW.js') {
            res.setHeader('Cache-Control', 'no-cache');
          }
        },
      }),
    );
    app.use((_req, res) => {
      const indexPath = path.join(distDir, 'index.html');
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  return app;
}

const isDirectExecution =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);

if (isDirectExecution) {
  const port = Number(process.env.PORT || 3000);
  createClavionApp()
    .then((app) => {
      const server = http.createServer(app);
      attachLiveWebSocketServer(server);
      server.listen(port, '0.0.0.0', () => {
        console.log(`Clavion AI server listening on http://0.0.0.0:${port}`);
      });
    })
    .catch((err) => {
      console.error('Failed to start Clavion AI server:', err);
      process.exit(1);
    });
}
