import { Context, Effect, Redacted } from 'effect';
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
import {
  type LeaseHolder,
  type LeaseState,
  readHolder,
} from '~/lib/protocol-draft/lease';
import type { Editor, Person, WriteResult } from '~/lib/protocol-draft/types';
import { presenceOf } from '~/lib/protocol-draft/watchDraft';
import { personOf } from '~/lib/protocol-editing/hostCaller';
import { resourceFailure } from '~/lib/protocol-editing/resourceFailure';
import { runOnServer } from '~/lib/protocol-editing/runOnServer';

export const callingPerson = Effect.map(HostCaller, personOf);

/**
 * The number of the lease under which the browser prepared the request, or
 * `NO_LEASE`. The number of the current lease must not take its place: a tab
 * that lost the lease and got it again would then overwrite what somebody else
 * changed in between.
 */
export class RequestFence extends Context.Service<RequestFence, bigint>()(
  'fresco/protocol-editing/RequestFence',
) {}

/** No lease ever has this number. */
export const NO_LEASE = 0n;

export const callingEditor = Effect.gen(function* () {
  const person = yield* callingPerson;
  const editor: Editor = { ...person, fence: yield* RequestFence };
  return editor;
});

const isTabOf = (person: Person, holder: LeaseHolder) =>
  holder.userId === person.userId && holder.tabId === person.tabId;

/** The lease of the calling tab, or `null` when it does not have the lease. */
export const ownLease = Effect.fnUntraced(function* (lineageId: string) {
  const person = yield* callingPerson;
  const holder = yield* runOnServer(() => readHolder(lineageId));
  return holder && isTabOf(person, holder) ? holder : null;
});

/**
 * Who has the lease, for a refusal that names them. It names nobody when the
 * calling tab has a newer lease than the one of the request.
 */
export const holderOf = Effect.fnUntraced(function* (lineageId: string) {
  const person = yield* callingPerson;
  const holder = yield* runOnServer(() => readHolder(lineageId));
  return holder && !isTabOf(person, holder)
    ? { holder: presenceOf(holder) }
    : {};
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
  const reason: ReadOnlyReason =
    holder?.isYou && !holder.sameTab
      ? { kind: 'ownOtherTab' }
      : {
          kind: 'leaseLost',
          ...(holder && !holder.isYou
            ? { displayName: Redacted.make(holder.username) }
            : {}),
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
    leaseLost: (lease: LeaseState) => Effect.Effect<never, E2, HostCaller>;
    promotionFailed: (resourceId: string) => Effect.Effect<never, E3>;
  },
): Effect.Effect<WriteResult, ProtocolNotFound | E1 | E2 | E3, HostCaller> =>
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
