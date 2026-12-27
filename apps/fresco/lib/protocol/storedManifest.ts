import { z } from 'zod/mini';

// `z.object` drops every field that is not listed, which removes the value of
// an API key.
export const StoredManifestSchema = z.record(
  z.string(),
  z.discriminatedUnion('type', [
    z.object({
      id: z.optional(z.string()),
      name: z.string(),
      type: z.literal('apikey'),
    }),
    z.object({
      id: z.optional(z.string()),
      name: z.string(),
      type: z.enum(['image', 'video', 'audio', 'network', 'geojson']),
      source: z.string(),
    }),
  ]),
);

export type StoredManifest = z.infer<typeof StoredManifestSchema>;
