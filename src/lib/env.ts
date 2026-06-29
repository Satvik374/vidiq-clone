import { z } from 'zod';

const schema = z.object({
  GOOGLE_CLIENT_ID: z.string().min(1),
  GOOGLE_CLIENT_SECRET: z.string().min(1),
  GOOGLE_REDIRECT_URI: z.url(),
  AI_BASE_URL: z.url(),
  AI_API_KEY: z.string().min(1),
  AI_MODEL_ID: z.string().min(1),
  APP_SECRET: z.string().min(32, 'APP_SECRET must be at least 32 chars'),
  DATABASE_URL: z.string().min(1),
});

export interface Env {
  googleClientId: string;
  googleClientSecret: string;
  googleRedirectUri: string;
  aiBaseUrl: string;
  aiApiKey: string;
  aiModelId: string;
  appSecret: string;
  databaseUrl: string;
}

export function parseEnv(raw: Record<string, string | undefined>): Env {
  const r = schema.safeParse(raw);
  if (!r.success) {
    const keys = r.error.issues.map((i) => i.path.join('.')).join(', ');
    throw new Error(`Invalid/missing environment variables: ${keys}`);
  }
  const e = r.data;
  return {
    googleClientId: e.GOOGLE_CLIENT_ID,
    googleClientSecret: e.GOOGLE_CLIENT_SECRET,
    googleRedirectUri: e.GOOGLE_REDIRECT_URI,
    aiBaseUrl: e.AI_BASE_URL,
    aiApiKey: e.AI_API_KEY,
    aiModelId: e.AI_MODEL_ID,
    appSecret: e.APP_SECRET,
    databaseUrl: e.DATABASE_URL,
  };
}

let cached: Env | null = null;
export function getEnv(): Env {
  return (cached ??= parseEnv(process.env));
}
