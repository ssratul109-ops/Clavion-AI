import 'dotenv/config';
import compression from 'compression';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { attachLiveWebSocketServer } from './server/ai/live.ts';
import adminRouter from './server/routes/admin.ts';
import agentRouter from './server/routes/agent.ts';
import agentStudioRouter from './server/routes/agentStudio.ts';
import apiRouter, { handleApkDownloadRequest } from './server/routes/api.ts';
import paymentsRouter from './server/routes/payments.ts';
import { startAgentWorker, stopAgentWorker } from './server/agent/worker.ts';
import { resolveDigitalAssetLinksPayload } from './server/store/apkDistribution.ts';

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

  // Gzip/deflate compression for static assets and API payloads (bypasses SSE streams)
  app.use(
    compression({
      threshold: 1024,
      filter: (req, res) => {
        if (
          req.headers['accept']?.includes('text/event-stream') ||
          req.path.endsWith('/stream') ||
          res.getHeader('Content-Type')?.toString().includes('text/event-stream')
        ) {
          return false;
        }
        return compression.filter(req, res);
      },
    }),
  );

  app.use(
    express.json({
      limit: '300mb',
      verify: (req, _res, buf) => {
        const originalUrl = (req as Request).originalUrl || req.url || '';
        if (originalUrl.startsWith('/api/payments/webhook')) {
          (req as Request & { rawBody?: string }).rawBody = buf.toString('utf8');
        }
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

  app.get('/.well-known/assetlinks.json', (_req: Request, res: Response) => {
    const payload = resolveDigitalAssetLinksPayload();
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Cache-Control', 'public, max-age=60, must-revalidate');
    res.json(payload.statements);
  });

  const sendWebManifest = (_req: Request, res: Response) => {
    res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache');
    res.json({
      id: '/',
      name: 'Clavion AI',
      short_name: 'Clavion',
      description:
        'An intelligent, structured all-in-one AI assistant with deep analysis, live web research, memory, and multimodal reasoning.',
      lang: 'en',
      dir: 'ltr',
      theme_color: '#FFFFFF',
      background_color: '#FFFFFF',
      display: 'standalone',
      display_override: ['standalone'],
      prefer_related_applications: false,
      orientation: 'any',
      start_url: '/',
      scope: '/',
      categories: ['productivity', 'utilities'],
      shortcuts: [
        {
          name: 'New Chat',
          short_name: 'New Chat',
          url: '/',
          icons: [{ src: '/pwa-192x192.png?v=20261227', sizes: '192x192', type: 'image/png' }],
        },
        {
          name: 'Web Research',
          short_name: 'Research',
          url: '/?mode=research',
          icons: [{ src: '/pwa-192x192.png?v=20261227', sizes: '192x192', type: 'image/png' }],
        },
        {
          name: 'Live Voice Studio',
          short_name: 'Live Studio',
          url: '/?studio=1',
          icons: [{ src: '/pwa-192x192.png?v=20261227', sizes: '192x192', type: 'image/png' }],
        },
      ],
      icons: [
        { src: '/pwa-192x192.png?v=20261227', sizes: '192x192', type: 'image/png', purpose: 'any' },
        { src: '/pwa-512x512.png?v=20261227', sizes: '512x512', type: 'image/png', purpose: 'any' },
        { src: '/pwa-maskable-512x512.png?v=20261227', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      ],
    });
  };

  app.use((req: Request, res: Response, next: NextFunction) => {
    const base = path.basename(req.path);
    if (
      /^(favicon\.(ico|svg)|favicon-\d+x\d+\.png|icon\.svg|apple-touch-icon\.png|pwa-(192x192|512x512|maskable-512x512)\.png)$/i.test(
        base,
      )
    ) {
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');
    }
    next();
  });

  app.get('/manifest.json', sendWebManifest);
  app.get('/manifest.webmanifest', sendWebManifest);

  app.get('/downloads/clavion-ai.apk', handleApkDownloadRequest);

  app.use('/api/admin', adminRouter);
  app.use('/api/payments', paymentsRouter);
  app.use('/api/agent-tasks', agentRouter);
  app.use('/api/agent-studio', agentStudioRouter);
  app.use('/api', apiRouter);

  // Clean JSON errors for malformed JSON or oversized payloads on API routes
  app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
    if (res.headersSent) {
      next(err);
      return;
    }
    if (!req.path.startsWith('/api')) {
      next(err);
      return;
    }
    const e = err as { type?: string; status?: number; message?: string };
    if (e?.type === 'entity.too.large' || e?.status === 413) {
      res.status(413).json({ error: 'Request payload exceeds the 300 MB server limit.' });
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
          const base = path.basename(filePath);
          const isBrandIcon =
            /^(favicon\.(ico|svg)|favicon-\d+x\d+\.png|icon\.svg|apple-touch-icon\.png|pwa-(192x192|512x512|maskable-512x512)\.png)$/i.test(
              base,
            );
          if (filePath.endsWith('.webmanifest')) {
            res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
            res.setHeader('Pragma', 'no-cache');
            res.setHeader('Expires', '0');
          } else if (base === 'index.html' || base === 'sw.js' || base === 'registerSW.js' || isBrandIcon) {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
            res.setHeader('Pragma', 'no-cache');
            res.setHeader('Expires', '0');
          } else if (filePath.includes(`${path.sep}assets${path.sep}`) || filePath.includes('/assets/')) {
            // Hashed bundle chunks and stylesheets: immutable 1 year cache
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          } else {
            // Other public assets: cached with revalidation
            res.setHeader('Cache-Control', 'public, max-age=86400, stale-while-revalidate=604800');
          }
        },
      }),
    );
    app.use((_req, res) => {
      const indexPath = path.join(distDir, 'index.html');
      if (fs.existsSync(indexPath)) {
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        res.setHeader('Pragma', 'no-cache');
        res.setHeader('Expires', '0');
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

function resolveListenPort(): number {
  const portFlagIdx = process.argv.indexOf('--port');
  if (portFlagIdx !== -1 && process.argv[portFlagIdx + 1]) {
    const parsed = Number(process.argv[portFlagIdx + 1]);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  const envPort = Number(process.env.PORT || 3000);
  return Number.isFinite(envPort) && envPort > 0 ? envPort : 3000;
}

if (isDirectExecution) {
  process.on('unhandledRejection', (reason) => {
    console.error('Unhandled Promise Rejection in Clavion AI server:', reason);
  });

  process.on('uncaughtException', (err) => {
    console.error('Uncaught Exception in Clavion AI server:', err);
  });

  const port = resolveListenPort();
  createClavionApp()
    .then((app) => {
      const server = http.createServer(app);
      attachLiveWebSocketServer(server);
      server.on('error', (err) => {
        console.error('HTTP server error:', err);
        process.exit(1);
      });
      server.listen(port, '0.0.0.0', () => {
        console.log(`Clavion AI server listening on http://0.0.0.0:${port}`);
        startAgentWorker(4000);
      });

      const shutdown = () => {
        stopAgentWorker();
        server.close(() => process.exit(0));
        setTimeout(() => process.exit(0), 2500).unref();
      };
      process.on('SIGTERM', shutdown);
      process.on('SIGINT', shutdown);
    })
    .catch((err) => {
      console.error('Failed to start Clavion AI server:', err);
      process.exit(1);
    });
}
