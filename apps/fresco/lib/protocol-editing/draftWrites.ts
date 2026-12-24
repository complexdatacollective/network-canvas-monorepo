import { Effect, Redacted } from 'effect';
import { z } from 'zod/mini';

import {
  NotEditing,
  PromotionFailed,
  ProtocolNotFound,
  SectionsLocked,
} from '@codaco/protocol-builder-core/contract/errors';
import type {
  Presence,
  ReadOnlyReason,
  ResourceDescriptor,
} from '@codaco/protocol-builder-core/contract/schemas';
import { HostCaller } from '@codaco/protocol-builder-core/contract/session';
import type { ProtocolSectionId } from '@codaco/protocol-builder-core/sections/taxonomy';
import type { applyToDraft } from '~/lib/protocol-draft/draftStore';
import { type LeaseState, readHolder } from '~/lib/protocol-draft/lease';
import type { Editor, WriteResult } from '~/lib/protocol-draft/types';
import { presenceOf } from '~/lib/protocol-draft/watchDraft';
import { personOf } from '~/lib/protocol-editing/hostCaller';
import { resourceFailure } from '~/lib/protocol-editing/resourceFailure';
import { runOnServer } from '~/lib/protocol-editing/runOnServer';

export const callingPerson = Effect.map(HostCaller, personOf);

/** No lease ever has this number. */
const NO_LEASE = 0n;

/**
 * The caller with the number of their lease. A caller without the lease gets a
 * number that no lease has, so that the draft store refuses their write but
 * still repeats the answer to one that it made before.
 */
export const callingEditor = Effect.fnUntraced(function* (lineageId: string) {
  const person = yield* callingPerson;
  const holder = yield* runOnServer(() => readHolder(lineageId));
  const isHolder =
    holder?.userId === person.userId && holder.tabId === person.tabId;
  const editor: Editor = {
    ...person,
    fence: isHolder ? holder.fence : NO_LEASE,
  };
  return { editor, isHolder };
});

/** Who has the lease, for a refusal that names them. */
export const holderOf = Effect.fnUntraced(function* (lineageId: string) {
  const holder = yield* runOnServer(() => readHolder(lineageId));
  return holder ? { holder: presenceOf(holder) } : {};
});

/** Refuses a write because the caller does not have the lease. */
export const sectionLocked = Effect.fnUntraced(function* (
  lineageId: string,
  id: ProtocolSectionId,
) {
  const holder: { holder?: Presence } = yield* holderOf(lineageId);
  return yield* new SectionsLocked({ blocked: [{ sectionId: id, ...holder }] });
});

export const notEditing = ({ holder }: LeaseState) => {
  const reason: ReadOnlyReason = holder?.isYou
    ? { kind: 'ownOtherTab' }
    : {
        kind: 'leaseLost',
        ...(holder ? { displayName: Redacted.make(holder.username) } : {}),
      };
  return Effect.fail(new NotEditing({ reason }));
};

export const promotionFailed =
  (id?: ProtocolSectionId) => (resourceId: string) =>
    Effect.fail(
      new PromotionFailed({
        ...(id === undefined ? {} : { sectionId: id }),
        failure: resourceFailure('notFound', resourceId),
      }),
    );

/** For a write that promotes no resource. */
export const promotesNothing = () =>
  Effect.die(new Error('The write names no staged resource'));

type Outcome<Refusal> =
  | Exclude<Awaited<ReturnType<typeof applyToDraft>>, { status: 'refused' }>
  | { status: 'refused'; refusal: Refusal };

/** For an outcome that no request of a correct client leads to. */
export const unexpected = (status: string) =>
  Effect.die(new Error(`The draft store gave: ${status}`));

/** The result of a write, or the refusal that its procedure gives. */
export const settle = <Refusal, E1, E2, E3>(
  protocolId: string,
  write: () => Promise<Outcome<Refusal>>,
  refuse: {
    refused: (refusal: Refusal) => E1;
    leaseLost: (lease: LeaseState) => Effect.Effect<never, E2>;
    promotionFailed: (resourceId: string) => Effect.Effect<never, E3>;
  },
): Effect.Effect<WriteResult, ProtocolNotFound | E1 | E2 | E3> =>
  Effect.gen(function* () {
    const outcome = yield* runOnServer(write);
    if (outcome.status === 'applied' || outcome.status === 'repeated') {
      return outcome.result;
    }
    if (outcome.status === 'refused') {
      return yield* Effect.fail(refuse.refused(outcome.refusal));
    }
    if (outcome.status === 'leaseLost') {
      return yield* refuse.leaseLost(outcome.lease);
    }
    if (outcome.status === 'promotionFailed') {
      return yield* refuse.promotionFailed(outcome.resourceId);
    }
    if (outcome.status === 'noDraft') {
      return yield* new ProtocolNotFound({ protocolId });
    }
    return yield* unexpected(outcome.status);
  });

const PromotedSchema = z.array(
  z.object({
    id: z.string(),
    type: z.enum(['audio', 'geojson', 'image', 'network', 'video', 'apikey']),
    name: z.string(),
    source: z.optional(z.string()),
    size: z.optional(z.number()),
    contentType: z.optional(z.string()),
  }),
);

/** The resources that a write added, as `applyToDraft` stored them with it. */
export function promotedIn({ details }: WriteResult): {
  promoted?: ResourceDescriptor[];
} {
  if (details?.promoted === undefined) return {};
  return {
    promoted: PromotedSchema.parse(details.promoted).map(
      ({ id, type, name, source, size, contentType }) => ({
        id,
        kind: type,
        name: Redacted.make(name),
        status: 'committed',
        ...(source === undefined ? {} : { source: Redacted.make(source) }),
        ...(size === undefined ? {} : { byteLength: size }),
        ...(contentType === undefined ? {} : { contentType }),
      }),
    ),
  };
}
