import { normalizeAfterChange } from '@codaco/protocol-builder-core/operations/normalizeAfterChange';
import { assembledCurrentProtocol } from '@codaco/protocol-builder-core/planning/assembledCurrentProtocol';
import { documentsAfter } from '@codaco/protocol-builder-core/planning/documentsAfter';
import { changedSections } from '@codaco/protocol-builder-core/planning/operationPlans';
import type {
  PlanContext,
  SectionWrite,
} from '@codaco/protocol-builder-core/planning/types';
import {
  ASSETS_SECTION,
  protocolSections,
} from '@codaco/protocol-builder-core/sections/protocol-sections';
import type { CurrentProtocol } from '@codaco/protocol-validation';

import type { ProtocolRevisions } from './protocolRevisions.ts';

/**
 * The open protocol and this tab's locks, for core's planning. Every lock is
 * the tab's own, so one blocks a write only when the write does not own it.
 */
export const planContextOf = (
  protocol: CurrentProtocol,
  revisions: ProtocolRevisions,
): PlanContext => ({
  documents: Object.fromEntries(protocolSections(protocol)),
  access: {
    callerHolds: (id) => revisions.holderOf(id) !== undefined,
    blockedBy: (ids, owned) =>
      ids.flatMap((id) => {
        const holder = owned.has(id) ? undefined : revisions.holderOf(id);
        return holder === undefined ? [] : [{ sectionId: id, holder }];
      }),
  },
});

/** The entries of the manifest for `resourceIds`, which it has once staged. */
export const manifestEntriesOf = (
  { documents }: PlanContext,
  resourceIds: readonly string[],
): Readonly<Record<string, unknown>> => {
  const manifest = documents[ASSETS_SECTION] ?? {};
  return Object.fromEntries(
    resourceIds.flatMap((id) =>
      Object.hasOwn(manifest, id) ? [[id, manifest[id]] as const] : [],
    ),
  );
};

/**
 * The protocol as `writes` leave it, or `undefined` when no section of it has
 * other content. A protocol that is assembled again leaves out the empty parts
 * of its codebook, so storing one that has the same content would record a
 * change that nobody made.
 */
export function protocolAfter(
  protocol: CurrentProtocol,
  { documents }: PlanContext,
  writes: readonly SectionWrite[],
): CurrentProtocol | undefined {
  const next = normalizeAfterChange(
    protocol,
    assembledCurrentProtocol(documentsAfter(documents, writes)),
  );
  return changedSections(protocolSections(protocol), protocolSections(next))
    .length === 0
    ? undefined
    : next;
}
