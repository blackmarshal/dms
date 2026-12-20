import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { env } from '@/config/env';
import { errorHandler } from '@/middleware/errorHandler';
import { logger } from '@/lib/logger';

// ─── BigInt JSON Serialization Fix ──────────────────────────────────────────
// Prisma uses BigInt for sizeBytes columns. Native JSON.stringify throws
// TypeError: Do not know how to serialize a BigInt without this handler.
(BigInt.prototype as unknown as { toJSON: () => string }).toJSON = function () {
  return this.toString();
};

// ─── Route Imports ─────────────────────────────────────────────────────────
import { authRouter } from '@/features/auth/auth.routes';
import { folderRouter } from '@/features/folders/folder.routes';
import { documentRouter } from '@/features/documents/document.routes';
import { searchRouter } from '@/features/search/search.routes';
import { adminRouter } from '@/features/admin/admin.routes';

export function createApp() {
  const app = express();

  // ─── Security Headers (§11) ─────────────────────────────────────────────
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: [
            "'self'",
            'data:',
            // Allow images from S3/MinIO — replace with real CDN domain in production
            env.S3_ENDPOINT ?? 'https://s3.amazonaws.com',
          ],
          connectSrc: [
            "'self'",
            // Allow direct S3 uploads from the browser (presigned URLs)
            env.S3_ENDPOINT ?? 'https://s3.amazonaws.com',
          ],
          fontSrc: ["'self'", 'https://fonts.gstatic.com'],
          objectSrc: ["'none'"],
          upgradeInsecureRequests:
            env.NODE_ENV === 'production' ? [] : null,
        },
      },
      crossOriginEmbedderPolicy: false, // Required for presigned URL uploads
    })
  );

  // ─── CORS (§11) — credentials:true, restricted to frontend origin ───────
  app.use(
    cors({
      origin: env.FRONTEND_ORIGIN,
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization'],
    })
  );

  // ─── Body Parsing ────────────────────────────────────────────────────────
  // File bytes go directly to S3 via presigned URLs, not through this server
  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: true }));
  app.use(cookieParser());

  // ─── Health Check ─────────────────────────────────────────────────────────
  app.get('/health', (req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
  });

  // ─── API Routes ──────────────────────────────────────────────────────────
  app.use('/auth', authRouter);
  app.use('/folders', folderRouter);
  app.use('/documents', documentRouter);
  app.use('/search', searchRouter);
  app.use('/admin', adminRouter);

  // ─── 404 Handler ─────────────────────────────────────────────────────────
  app.use((req, res) => {
    logger.warn({ path: req.path, method: req.method }, 'Route not found');
    res.status(404).json({ error: 'Route not found', code: 'NOT_FOUND' });
  });

  // ─── Global Error Handler (MUST be last) ─────────────────────────────────
  app.use(errorHandler);

  return app;
}
