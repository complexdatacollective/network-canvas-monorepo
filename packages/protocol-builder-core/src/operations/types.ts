import type { CurrentProtocol } from '@codaco/protocol-validation';
import type { StudyContext } from '@codaco/shared-consts';

import type {
  LocaleOperationFailure,
  OwnerTextDefinitions,
} from './localeOperations.ts';

export type ProtocolPath = readonly (string | number)[];

export type LocalizedStringUpdate = Readonly<{
  path: ProtocolPath;
  /** `undefined` removes the string. On the wire, the key is absent. */
  value?: Readonly<Record<string, string>>;
}>;

export type ProtocolOperation =
  | Readonly<{ type: 'addLocales'; locales: readonly string[] }>
  | Readonly<{ type: 'removeLocale'; locale: string }>
  | Readonly<{ type: 'changeLocale'; from: string; to: string }>
  | Readonly<{ type: 'setDefaultLocale'; locale: string }>
  | Readonly<{ type: 'setFallbackLocale'; locale: string | null }>
  | Readonly<{
      type: 'setLocalizedStrings';
      updates: readonly LocalizedStringUpdate[];
      definitions?: readonly OwnerTextDefinitions[];
    }>
  | Readonly<{ type: 'setDetails'; name?: string; description?: string }>
  | Readonly<{ type: 'enableProtocolReview' }>
  | Readonly<{ type: 'disableProtocolReview' }>
  | Readonly<{ type: 'setReviewStudyContext'; studyContext: StudyContext }>
  /** `beforeStageId: null` moves the stage to the end. */
  | Readonly<{
      type: 'moveStage';
      stageId: string;
      beforeStageId: string | null;
    }>
  /** The new id is supplied, so that a repeated request is the same write. */
  | Readonly<{
      type: 'duplicateStage';
      stageId: string;
      newStageId: string;
      label: string;
    }>
  | Readonly<{ type: 'removeResource'; resourceId: string }>
  /** A changed file is a new asset; every reference moves in the same write. */
  | Readonly<{
      type: 'replaceResource';
      resourceId: string;
      replacementId: string;
    }>
  /** A review fix. Refused as `stale` unless the protocol is still at `base`. */
  | Readonly<{
      type: 'replaceProtocol';
      base: string;
      protocol: CurrentProtocol;
    }>;

export type OperationRefusal =
  | Readonly<{ kind: 'language'; reason: LocaleOperationFailure }>
  | Readonly<{ kind: 'stageNotFound'; stageId: string }>
  | Readonly<{ kind: 'stageMoveBlocked'; stageIds: readonly string[] }>
  | Readonly<{ kind: 'resourceNotFound'; resourceId: string }>
  | Readonly<{ kind: 'resourceTypeMismatch'; expected: string; found: string }>
  | Readonly<{ kind: 'invalidDetails'; field: 'name' | 'description' }>
  | Readonly<{ kind: 'invalidStageLabel' }>
  | Readonly<{ kind: 'stale' }>;

export type OperationResult =
  | Readonly<{ status: 'changed'; protocol: CurrentProtocol }>
  | Readonly<{ status: 'unchanged'; protocol: CurrentProtocol }>
  | Readonly<{ status: 'refused'; refusal: OperationRefusal }>;
