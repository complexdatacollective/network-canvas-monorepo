import { Redacted } from 'effect';

import type {
  Presence,
  ProtocolEvent,
} from '@codaco/protocol-builder-core/contract/schemas';
import {
  contentHash,
  type SectionDoc,
} from '@codaco/protocol-builder-core/sections/apply';
import {
  parseSectionId,
  sectionId,
  type ProtocolSectionId,
} from '@codaco/protocol-builder-core/sections/taxonomy';
import { prisma } from '~/lib/db';
import {
  hasDraft,
  readDraft,
  readEventsAfter,
} from '~/lib/protocol-draft/draftStore';
import { type LeaseHolder, readHolder } from '~/lib/protocol-draft/lease';
import type { Person } from '~/lib/protocol-draft/types';

type RevisionEvent = Extract<ProtocolEvent, { type: 'revision' }>;

/**
 * Names one tab of one person. Everybody who follows a draft is sent it, so it
 * must never be made from the id of a login session, which is a password.
 */
export const connectionIdOf = ({
  userId,
  tabId,
}: Pick<Person, 'userId' | 'tabId'>) => `${userId}:${tabId}`;

const SEQUENCE = /^\d{1,18}$/;

const revisionEvent = (
  id: ProtocolSectionId,
  sequence: bigint,
  before: SectionDoc | null,
  after: SectionDoc | null,
): RevisionEvent => ({
  type: 'revision',
  sectionId: id,
  revision: { sequence, contentHash: contentHash(after ?? before ?? {}) },
  ...(after === null ? {} : { document: Redacted.make(after) }),
});

/**
 * Only the last event moves the client on. An answer that breaks off between
 * two sections of one write is then read again from the start of that write.
 */
const withCursor = (
  events: readonly RevisionEvent[],
  sequence: bigint,
): RevisionEvent[] =>
  events.map((event, index) =>
    index === events.length - 1
      ? { ...event, cursor: String(sequence) }
      : event,
  );

/** The latest removal of each section that the stored changes tell about. */
const readRemovals = (lineageId: string) =>
  prisma.$queryRaw<
    { sectionId: string; sequence: bigint; before: SectionDoc | null }[]
  >`
    SELECT DISTINCT ON (change->>'sectionId')
           change->>'sectionId' AS "sectionId", e.sequence,
           change->'before' AS before
    FROM "ProtocolDraftEvent" e, jsonb_array_elements(e.changes) AS change
    WHERE e."lineageId" = ${lineageId}
      AND change->'after' = 'null'::jsonb
    ORDER BY change->>'sectionId', e.sequence DESC`;

async function everySection(lineageId: string): Promise<RevisionEvent[]> {
  const draft = await readDraft(lineageId);
  if (!draft) return [];
  const removals = await readRemovals(lineageId);
  return withCursor(
    [
      ...removals
        .filter((removed) => !Object.hasOwn(draft.sections, removed.sectionId))
        .map((removed) =>
          revisionEvent(
            sectionId(parseSectionId(removed.sectionId)),
            removed.sequence,
            removed.before,
            null,
          ),
        ),
      ...Object.entries(draft.sections).map(([id, { document, sequence }]) =>
        revisionEvent(
          sectionId(parseSectionId(id)),
          BigInt(sequence),
          null,
          document,
        ),
      ),
    ],
    draft.sequence,
  );
}

async function revisionsAfter(
  lineageId: string,
  since: string | undefined,
): Promise<RevisionEvent[]> {
  if (since === undefined || !SEQUENCE.test(since)) {
    return everySection(lineageId);
  }
  const { events, gap } = await readEventsAfter(lineageId, BigInt(since));
  if (gap) return everySection(lineageId);
  return events.flatMap(({ sequence, changes }) =>
    withCursor(
      changes.map((change) =>
        revisionEvent(change.sectionId, sequence, change.before, change.after),
      ),
      sequence,
    ),
  );
}

/** The person who has the lease, as the editor of a protocol shows them. */
export const presenceOf = (holder: LeaseHolder): Presence => ({
  sessionId: connectionIdOf(holder),
  userId: holder.userId,
  displayName: Redacted.make(holder.username),
  mode: 'editing',
  ...(holder.openSectionId === null
    ? {}
    : { sectionId: sectionId(parseSectionId(holder.openSectionId)) }),
});

async function presenceIn(lineageId: string): Promise<ProtocolEvent> {
  const holder = await readHolder(lineageId);
  return {
    type: 'presence',
    present: holder ? [presenceOf(holder)] : [],
  };
}

/**
 * What changed after the position `since`, and who is editing now. It answers
 * at once: a client that follows a draft asks again from the last cursor.
 * `null` when the protocol has no draft.
 */
export async function watchDraft({
  lineageId,
  since,
}: {
  lineageId: string;
  since: string | undefined;
}): Promise<readonly ProtocolEvent[] | null> {
  if (!(await hasDraft(lineageId))) return null;
  return [
    ...(await revisionsAfter(lineageId, since)),
    await presenceIn(lineageId),
  ];
}
