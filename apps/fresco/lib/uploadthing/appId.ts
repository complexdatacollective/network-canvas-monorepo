import { z } from 'zod/mini';

const tokenSchema = z.object({ appId: z.string().check(z.minLength(1)) });

/** The UploadThing app that a token belongs to, or null for a damaged token. */
export function getUploadThingAppId(token: string): string | null {
  try {
    const decoded = Buffer.from(token, 'base64').toString('utf-8');
    return tokenSchema.parse(JSON.parse(decoded)).appId;
  } catch {
    return null;
  }
}
