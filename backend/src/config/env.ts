import { z } from 'zod';

/**
 * Zod schema that validates all required environment variables at startup.
 * The application will refuse to boot if any required variable is missing or invalid.
 */
const envSchema = z.object({
  // App
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().default(4000),
  FRONTEND_ORIGIN: z.string().url(),

  // Database
  DATABASE_URL: z.string().url(),

  // Redis
  REDIS_URL: z.string().url(),

  // JWT
  JWT_ACCESS_SECRET: z.string().min(32),
  JWT_REFRESH_SECRET: z.string().min(32),
  ACCESS_TOKEN_TTL_SECONDS: z.coerce.number().default(900),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().default(7),

  // Bcrypt — cost factor MUST be 12 per spec §2
  BCRYPT_COST: z.coerce.number().default(12),

  // S3 / MinIO
  S3_ENDPOINT: z.string().url().optional(), // undefined = AWS; set for MinIO
  S3_BUCKET: z.string().min(1),
  S3_ACCESS_KEY_ID: z.string().min(1),
  S3_SECRET_ACCESS_KEY: z.string().min(1),
  S3_REGION: z.string().default('us-east-1'),
  S3_FORCE_PATH_STYLE: z
    .string()
    .transform((v) => v === 'true')
    .default('false'),

  // ClamAV
  CLAMAV_HOST: z.string().default('localhost'),
  CLAMAV_PORT: z.coerce.number().default(3310),

  // Email
  SMTP_HOST: z.string().default('localhost'),
  SMTP_PORT: z.coerce.number().default(1025),
  SMTP_SECURE: z
    .string()
    .transform((v) => v === 'true')
    .default('false'),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  SMTP_FROM: z.string().email().default('noreply@dms.internal'),

  // Upload limits
  UPLOAD_SIZE_LIMIT_BYTES: z.coerce.number().default(104_857_600), // 100 MB

  // Presigned URL TTL
  PRESIGNED_DOWNLOAD_TTL_SECONDS: z.coerce.number().default(60),

  // Login security
  LOGIN_LOCKOUT_ATTEMPTS: z.coerce.number().default(5),
  LOGIN_LOCKOUT_DURATION_MINUTES: z.coerce.number().default(15),
});

// Parse and export — throws ZodError at startup if invalid
const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('❌ Invalid environment variables:');
  console.error(parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsed.data;
export type Env = typeof env;
