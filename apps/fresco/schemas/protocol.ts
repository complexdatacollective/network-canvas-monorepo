import 'server-only';
import { z } from 'zod';

/** Only looked at far enough to choose the schema that validates it. */
const documentSchema = z.looseObject({ schemaVersion: z.number() });

const assetIdSchema = z.string().min(1);

/** What the browser says about each resource of the protocol that is a file. */
const inspectedFileSchema = z.union([
  z.object({
    assetId: assetIdSchema,
    /** `null` when the browser cannot compute it. */
    sha256: z.string().nullable(),
  }),
  /** The protocol file does not contain it. */
  z.object({ assetId: assetIdSchema, missing: z.literal(true) }),
]);

export const inspectImportSchema = z.object({
  protocol: documentSchema,
  files: z.array(inspectedFileSchema),
});

export type InspectImportRequest = z.input<typeof inspectImportSchema>;

const importFileSchema = z.discriminatedUnion('source', [
  z.object({
    source: z.literal('uploaded'),
    assetId: assetIdSchema,
    key: z.string().min(1),
    size: z.number().int().nonnegative(),
  }),
  /** `inspectImport` did not ask for it, because Fresco has it already. */
  z.object({
    source: z.literal('stored'),
    assetId: assetIdSchema,
    sha256: z.string(),
  }),
  /** The protocol file does not contain it. */
  z.object({ source: z.literal('missing'), assetId: assetIdSchema }),
]);

export type ImportFile = z.infer<typeof importFileSchema>;

const importTargetSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('separate'),
    /** Identifies the import, so that a repeat of it makes no second draft. */
    requestId: z.string().min(1),
    /** Not needed for a protocol that can only be a draft, or without storage. */
    originalFileKey: z.string().min(1).optional(),
  }),
  z.object({
    kind: z.literal('nextVersion'),
    lineageId: z.string().min(1),
    tabId: z.string().min(1),
    /**
     * Of the person's lease, to replace the draft. Without it, the import only
     * makes a draft for a protocol that has none.
     */
    fence: z.bigint().optional(),
    /** Identifies the import, so that a repeat of it changes nothing. */
    requestId: z.string().min(1),
    /** The language of the text of a schema 8 protocol, which is migrated. */
    authoringLocale: z.string().min(1).optional(),
  }),
]);

export const importProtocolSchema = z.object({
  protocol: documentSchema,
  files: z.array(importFileSchema),
  target: importTargetSchema,
});

export type ImportProtocolRequest = z.input<typeof importProtocolSchema>;

export const blankProtocolSchema = z.object({
  name: z.string().trim().min(1),
  locales: z.array(z.string()).min(1),
  defaultLocale: z.string(),
});

export type BlankProtocolRequest = z.input<typeof blankProtocolSchema>;

export const fromTemplateSchema = z.object({
  templateId: z.string(),
  name: z.string().trim().min(1),
});

export type FromTemplateRequest = z.input<typeof fromTemplateSchema>;
