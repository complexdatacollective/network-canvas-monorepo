import { Redacted, Schema } from 'effect';

import {
  type Conditions,
  ConditionsSchema,
  type CurrentProtocol,
  type Functions,
  FunctionsSchema,
  isProtocolObjectId,
} from '@codaco/protocol-validation';
import {
  isRecord,
  type StudyContext,
  StudyContextSchema as StudyContextZodSchema,
} from '@codaco/shared-consts';

import type { ProtocolOperation } from '../operations/types.ts';
import {
  DocumentPathSchema,
  ProtocolIdSchema,
  RequestIdSchema,
  ResourcePromotionRequestSchema,
  RevisionSchema,
  SectionIdSchema,
} from './schemas.ts';

const isRecordOfRecords = (value: unknown) =>
  value === undefined ||
  (isRecord(value) && Object.values(value).every(isRecord));

/**
 * Whether `value` has the parts that split a protocol into sections. The host
 * judges the contents of each section that the operation changes.
 */
const isProtocolDocument = (value: unknown): value is CurrentProtocol =>
  isRecord(value) &&
  value.schemaVersion === 9 &&
  isRecord(value.localization) &&
  isRecord(value.codebook) &&
  isRecordOfRecords(value.codebook.node) &&
  isRecordOfRecords(value.codebook.edge) &&
  isRecordOfRecords(value.codebook.layouts) &&
  (value.codebook.ego === undefined || isRecord(value.codebook.ego)) &&
  (value.codebook.interview === undefined ||
    isRecord(value.codebook.interview)) &&
  Array.isArray(value.stages) &&
  value.stages.every(
    (stage) => isRecord(stage) && typeof stage.id === 'string',
  ) &&
  isRecordOfRecords(value.assetManifest);

const ProtocolDocumentSchema = Schema.Unknown.pipe(
  Schema.refine(isProtocolDocument, {
    message: 'not a protocol of the current schema',
  }),
);

const StudyContextSchema = Schema.Unknown.pipe(
  Schema.refine(
    (value): value is StudyContext =>
      StudyContextZodSchema.safeParse(value).success,
    { message: 'not the details of a study' },
  ),
);

const TextOwnerPathSchema = Schema.Union([
  Schema.Tuple([Schema.Literal('stages'), Schema.Int]),
  Schema.Tuple([
    Schema.Literal('codebook'),
    Schema.Literals(['node', 'edge']),
    Schema.String,
  ]),
  Schema.Tuple([
    Schema.Literal('codebook'),
    Schema.Literals(['ego', 'interview']),
  ]),
]);

const TextDefinitionsSchema = Schema.Union([
  Schema.Struct({
    owner: TextOwnerPathSchema,
    key: Schema.Literal('conditions'),
    value: Schema.Unknown.pipe(
      Schema.refine(
        (value): value is Conditions =>
          ConditionsSchema.safeParse(value).success,
        { message: 'not conditions' },
      ),
    ),
  }),
  Schema.Struct({
    owner: TextOwnerPathSchema,
    key: Schema.Literal('functions'),
    value: Schema.Unknown.pipe(
      Schema.refine(
        (value): value is Functions => FunctionsSchema.safeParse(value).success,
        { message: 'not uses of functions' },
      ),
    ),
  }),
]);

const NewStageIdSchema = Schema.String.check(
  Schema.makeFilter((value) => isProtocolObjectId(value), {
    message: 'not a protocol object id',
  }),
);

/**
 * Every `ProtocolOperation`, as it crosses the wire. `protocolOperationOf`
 * gives the operation to apply.
 */
export const ProtocolOperationSchema = Schema.Union([
  Schema.Struct({
    type: Schema.Literal('addLocales'),
    locales: Schema.Array(Schema.String),
  }),
  Schema.Struct({
    type: Schema.Literal('removeLocale'),
    locale: Schema.String,
  }),
  Schema.Struct({
    type: Schema.Literal('changeLocale'),
    from: Schema.String,
    to: Schema.String,
  }),
  Schema.Struct({
    type: Schema.Literal('setDefaultLocale'),
    locale: Schema.String,
  }),
  Schema.Struct({
    type: Schema.Literal('setFallbackLocale'),
    locale: Schema.NullOr(Schema.String),
  }),
  Schema.Struct({
    type: Schema.Literal('setLocalizedStrings'),
    updates: Schema.Array(
      Schema.Struct({
        path: DocumentPathSchema,
        value: Schema.optional(Schema.Record(Schema.String, Schema.String)),
      }),
    ),
    definitions: Schema.optional(Schema.Array(TextDefinitionsSchema)),
  }),
  Schema.Struct({
    type: Schema.Literal('setDetails'),
    name: Schema.optional(Schema.String),
    description: Schema.optional(Schema.String),
  }),
  Schema.Struct({ type: Schema.Literal('enableProtocolReview') }),
  Schema.Struct({ type: Schema.Literal('disableProtocolReview') }),
  Schema.Struct({
    type: Schema.Literal('setReviewStudyContext'),
    studyContext: StudyContextSchema,
  }),
  Schema.Struct({
    type: Schema.Literal('moveStage'),
    stageId: Schema.String,
    beforeStageId: Schema.NullOr(Schema.String),
  }),
  Schema.Struct({
    type: Schema.Literal('duplicateStage'),
    stageId: Schema.String,
    newStageId: NewStageIdSchema,
    label: Schema.String,
  }),
  Schema.Struct({
    type: Schema.Literal('removeResource'),
    resourceId: Schema.String,
  }),
  Schema.Struct({
    type: Schema.Literal('replaceResource'),
    resourceId: Schema.String,
    replacementId: Schema.String,
  }),
  Schema.Struct({
    type: Schema.Literal('replaceProtocol'),
    base: Schema.String,
    protocol: Schema.RedactedFromValue(ProtocolDocumentSchema),
  }),
]);

/** The operation that a host applies for one that crossed the wire. */
export const protocolOperationOf = (
  operation: typeof ProtocolOperationSchema.Type,
): ProtocolOperation =>
  operation.type === 'replaceProtocol'
    ? { ...operation, protocol: Redacted.value(operation.protocol) }
    : operation;

export const OperationRefusalSchema = Schema.Union([
  Schema.Struct({
    kind: Schema.Literal('language'),
    reason: Schema.Literals([
      'invalid-tag',
      'already-declared',
      'not-declared',
      'default-locale',
      'would-empty',
      'not-localized-string',
      'blank-text',
      'not-fallback-choice',
    ]),
  }),
  Schema.Struct({
    kind: Schema.Literal('stageNotFound'),
    stageId: Schema.String,
  }),
  Schema.Struct({
    kind: Schema.Literal('stageMoveBlocked'),
    stageIds: Schema.Array(Schema.String),
  }),
  Schema.Struct({
    kind: Schema.Literal('resourceNotFound'),
    resourceId: Schema.String,
  }),
  Schema.Struct({
    kind: Schema.Literal('resourceTypeMismatch'),
    expected: Schema.String,
    found: Schema.String,
  }),
  Schema.Struct({
    kind: Schema.Literal('invalidDetails'),
    field: Schema.Literals(['name', 'description']),
  }),
  Schema.Struct({ kind: Schema.Literal('invalidStageLabel') }),
  Schema.Struct({ kind: Schema.Literal('stale') }),
]);

/**
 * Adds staged resources to the protocol without a stage that uses them. It is
 * not a `ProtocolOperation`, because only the host has the stored files.
 */
const CommitResourcesSchema = Schema.Struct({
  type: Schema.Literal('commitResources'),
  ...ResourcePromotionRequestSchema.fields,
});

export const ApplyInputSchema = Schema.Struct({
  protocolId: ProtocolIdSchema,
  requestId: RequestIdSchema,
  operation: Schema.Union([ProtocolOperationSchema, CommitResourcesSchema]),
});

/**
 * `revision` names the state of the protocol after the operation, and its
 * `sequence` is a base for `replaceProtocol`. `changedSections` is empty when
 * the operation changed nothing.
 */
export const ApplyResultSchema = Schema.Struct({
  revision: RevisionSchema,
  changedSections: Schema.Array(SectionIdSchema),
});

export type ApplyResult = typeof ApplyResultSchema.Type;

export const HistoryInputSchema = Schema.Struct({
  protocolId: ProtocolIdSchema,
  requestId: RequestIdSchema,
});

export const HistoryStateSchema = Schema.Struct({
  canUndo: Schema.Boolean,
  canRedo: Schema.Boolean,
});

/** `applied` is false when there was nothing to undo or redo. */
export const HistoryResultSchema = Schema.Struct({
  applied: Schema.Boolean,
  changedSections: Schema.Array(SectionIdSchema),
  canUndo: Schema.Boolean,
  canRedo: Schema.Boolean,
});

export type HistoryResult = typeof HistoryResultSchema.Type;
