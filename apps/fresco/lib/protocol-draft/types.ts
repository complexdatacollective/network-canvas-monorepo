import { z } from 'zod/mini';

import type { SectionDoc } from '@codaco/protocol-builder-core/sections/apply';
import {
  parseSectionId,
  sectionId,
} from '@codaco/protocol-builder-core/sections/taxonomy';
import { isRecord } from '@codaco/shared-consts';

export type Person = Readonly<{
  userId: string;
  username: string;
  tabId: string;
}>;

/** The person who has the lease, and the number of that lease. */
export type Editor = Person & Readonly<{ fence: bigint }>;

const SectionIdSchema = z.pipe(
  z.string(),
  z.transform((id) => sectionId(parseSectionId(id))),
);

const SectionDocSchema = z.custom<SectionDoc>(isRecord);

export const StoredSectionsSchema = z.record(
  SectionIdSchema,
  z.object({ document: SectionDocSchema, sequence: z.string() }),
);

/** Each section, with the sequence of the write that last changed it. */
export type StoredSections = z.infer<typeof StoredSectionsSchema>;

export const SectionChangesSchema = z.array(
  z.object({
    sectionId: SectionIdSchema,
    before: z.nullable(SectionDocSchema),
    after: z.nullable(SectionDocSchema),
  }),
);

/** `null` stands for a section that does not exist. */
export type SectionChange = z.infer<typeof SectionChangesSchema>[number];

export const DraftOperationSchema = z.enum([
  'submit',
  'create',
  'delete',
  'deleteVariable',
  'deleteEntityType',
  'setEdgeTypeDirection',
  'apply',
  'undo',
  'redo',
  'publish',
  'open',
  'replace',
  'discard',
]);

export type DraftOperation = z.infer<typeof DraftOperationSchema>;

// JSON has no bigint, so a stored sequence is a string.
const StoredRevisionSchema = z.object({
  sequence: z.pipe(
    z.string(),
    z.transform((sequence) => BigInt(sequence)),
  ),
  contentHash: z.string(),
});

export const WriteResultSchema = z.object({
  revision: StoredRevisionSchema,
  changedSections: z.array(SectionIdSchema),
  sectionId: z.optional(SectionIdSchema),
  details: z.optional(z.record(z.string(), z.unknown())),
});

export type WriteResult = z.infer<typeof WriteResultSchema>;

export const HistoryResultSchema = z.object({
  revision: StoredRevisionSchema,
  changedSections: z.array(SectionIdSchema),
  canUndo: z.boolean(),
  canRedo: z.boolean(),
});

export type HistoryResult = z.infer<typeof HistoryResultSchema>;

/** Told only when a draft is made, so that a person hears it once. */
export type LostNames = Readonly<{
  /** The resources have the names of their stored files. */
  namesLost?: true;
}>;
