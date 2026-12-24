import { Schema } from 'effect';
import * as Rpc from 'effect/rpc/Rpc';
import * as RpcGroup from 'effect/rpc/RpcGroup';

import { ProtocolBuilderGroup } from '@codaco/protocol-builder-core/contract';
import { ProtocolEditingGroup } from '@codaco/protocol-builder-core/contract/editingGroup';
import { ProtocolNotFound } from '@codaco/protocol-builder-core/contract/errors';
import {
  ProtocolIdSchema,
  ProtocolScopedInputSchema,
  ResourceContentKindSchema,
  resourceResult,
  SectionIdSchema,
  StagedResourceSchema,
  StageResourceInputSchema,
} from '@codaco/protocol-builder-core/contract/schemas';
import { HostSession } from '@codaco/protocol-builder-core/contract/session';
import { isSafeAssetSource } from '@codaco/protocol-validation';

const NonEmptyString = Schema.String.check(Schema.isMinLength(1));

/** `LeaseState`, as it crosses the wire. */
const LeaseStateSchema = Schema.Struct({
  holder: Schema.NullOr(
    Schema.Struct({
      userId: Schema.String,
      username: Schema.String,
      isYou: Schema.Boolean,
      sameTab: Schema.Boolean,
    }),
  ),
  expiresInMs: Schema.Finite,
  idleMs: Schema.Finite,
  openSectionId: Schema.NullOr(Schema.String),
  savedAt: Schema.NullOr(Schema.DateFromString),
  canStartNow: Schema.Boolean,
  request: Schema.NullOr(
    Schema.Struct({
      userId: Schema.String,
      username: Schema.String,
      isYou: Schema.Boolean,
      state: Schema.Literals(['waiting', 'kept']),
      requestedAt: Schema.DateFromString,
    }),
  ),
});

/**
 * Who can edit after the call. `fence` is the number of the lease, and `null`
 * for every tab that does not have it. The server actions that publish and
 * import ask for it, and every request that changes the draft or the lease has
 * it in the header `x-fresco-editor-fence`. A new number means that somebody
 * else may have changed the draft, so what was read before must be read again
 * before it is sent with the new number.
 */
const LeaseAnswerSchema = Schema.Struct({
  lease: LeaseStateSchema,
  fence: Schema.NullOr(Schema.BigInt),
});

export type LeaseAnswer = typeof LeaseAnswerSchema.Type;

/** What only Fresco has: one lease for a whole draft, and files in storage. */
export class FrescoEditingGroup extends RpcGroup.make(
  Rpc.make('AcquireLease', {
    payload: { protocolId: ProtocolIdSchema, takeOver: Schema.Boolean },
    success: LeaseAnswerSchema,
    error: ProtocolNotFound,
  }),

  /** Also tells a tab without the lease who has it. */
  Rpc.make('RenewLease', {
    payload: {
      protocolId: ProtocolIdSchema,
      /** Whether the person did anything since the last call. */
      active: Schema.Boolean,
      openSectionId: Schema.optionalKey(Schema.NullOr(SectionIdSchema)),
    },
    success: LeaseAnswerSchema,
    error: ProtocolNotFound,
  }),

  Rpc.make('ReleaseLease', {
    payload: ProtocolScopedInputSchema,
    success: LeaseAnswerSchema,
    error: ProtocolNotFound,
  }),

  Rpc.make('RequestLease', {
    payload: ProtocolScopedInputSchema,
    success: LeaseAnswerSchema,
    error: ProtocolNotFound,
  }),

  Rpc.make('AnswerLeaseRequest', {
    payload: {
      protocolId: ProtocolIdSchema,
      /** The request that the person saw. A later one is not answered. */
      request: Schema.Struct({
        userId: Schema.String,
        requestedAt: Schema.DateFromString,
      }),
      answer: Schema.Literals(['handOver', 'keep']),
    },
    success: LeaseAnswerSchema,
    error: ProtocolNotFound,
  }),

  /**
   * Stages a file that the browser has sent to storage. It takes the place of
   * `ResourcesStage` for a file, because a hosting service can limit the size
   * of a request.
   */
  Rpc.make('StageUpload', {
    payload: {
      protocolId: ProtocolIdSchema,
      editId: StageResourceInputSchema.fields.editId,
      requestId: StageResourceInputSchema.fields.requestId,
      key: NonEmptyString,
      contentKind: ResourceContentKindSchema,
      name: Schema.RedactedFromValue(NonEmptyString),
      /** The name of the file, whose extension the stored name keeps. */
      source: Schema.RedactedFromValue(
        Schema.String.check(
          Schema.makeFilter(isSafeAssetSource, {
            message: 'not a file name without a path',
          }),
        ),
      ),
      contentType: NonEmptyString,
    },
    success: resourceResult(StagedResourceSchema),
    error: ProtocolNotFound,
  }),
).middleware(HostSession) {}

/** Every procedure of `/api/protocol-editing/rpc`. */
export const FrescoRpcGroup = ProtocolBuilderGroup.merge(
  ProtocolEditingGroup,
  FrescoEditingGroup,
);
