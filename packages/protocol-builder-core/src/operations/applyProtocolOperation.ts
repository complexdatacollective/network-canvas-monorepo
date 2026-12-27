import { isEqual } from 'es-toolkit';

import {
  collectProtocolObjectIds,
  type CurrentProtocol,
  deterministicProtocolObjectId,
  freshenProtocolFragmentIds,
  isBlankText,
  ProtocolObjectIdSchema,
  stageSchema,
} from '@codaco/protocol-validation';
import { hasXmlIllegalCharacters } from '@codaco/shared-consts';

import { serializeProtocolReviewSettings } from '../review/settings.ts';
import { stagesBlockingMove } from '../stages/stageGuards.ts';
import {
  addLocales,
  changeLocale,
  type LocaleOperationResult,
  removeLocale,
  setDefaultLocale,
  setFallbackLocale,
  setTranslations,
} from './localeOperations.ts';
import { normalizeAfterChange } from './normalizeAfterChange.ts';
import { withResourceReplaced } from './resourceOperations.ts';
import type {
  OperationRefusal,
  OperationResult,
  ProtocolOperation,
} from './types.ts';

type Attempt = CurrentProtocol | Readonly<{ refusal: OperationRefusal }>;

type OperationOf<Type extends ProtocolOperation['type']> = Extract<
  ProtocolOperation,
  { type: Type }
>;

const refuse = (refusal: OperationRefusal): Attempt => ({ refusal });

const ofLocaleResult = (result: LocaleOperationResult): Attempt =>
  result.ok
    ? result.protocol
    : refuse({ kind: 'language', reason: result.reason });

const setDetails = (
  protocol: CurrentProtocol,
  { name, description }: OperationOf<'setDetails'>,
): Attempt => {
  if (
    name !== undefined &&
    (isBlankText(name) || hasXmlIllegalCharacters(name))
  ) {
    return refuse({ kind: 'invalidDetails', field: 'name' });
  }
  if (description !== undefined && hasXmlIllegalCharacters(description)) {
    return refuse({ kind: 'invalidDetails', field: 'description' });
  }
  return {
    ...protocol,
    ...(name !== undefined && { name }),
    ...(description !== undefined && { description }),
  };
};

// The study details go with the experiment, and a protocol left with no
// experiments stores none.
const disableProtocolReview = (protocol: CurrentProtocol): CurrentProtocol => {
  const { experiments = {}, ...rest } = protocol;
  if (!Object.hasOwn(experiments, 'protocolReview')) return protocol;
  const { protocolReview: _removed, ...others } = experiments;
  return Object.keys(others).length > 0
    ? { ...rest, experiments: others }
    : rest;
};

const moveStage = (
  protocol: CurrentProtocol,
  { stageId, beforeStageId }: OperationOf<'moveStage'>,
): Attempt => {
  const { stages } = protocol;
  const moved = stages.find(({ id }) => id === stageId);
  if (moved === undefined) return refuse({ kind: 'stageNotFound', stageId });
  if (beforeStageId === stageId) return protocol;
  const others = stages.filter((stage) => stage !== moved);
  const index =
    beforeStageId === null
      ? others.length
      : others.findIndex(({ id }) => id === beforeStageId);
  if (beforeStageId !== null && index === -1) {
    return refuse({ kind: 'stageNotFound', stageId: beforeStageId });
  }
  const reordered = others.toSpliced(index, 0, moved);
  const stageIds = stagesBlockingMove(stages, reordered);
  return stageIds.length > 0
    ? refuse({ kind: 'stageMoveBlocked', stageIds })
    : { ...protocol, stages: reordered };
};

/** Every id that a copy of a stage must not repeat. */
const takenIds = (protocol: CurrentProtocol): string[] => [
  ...collectProtocolObjectIds(protocol).map(({ id }) => id),
  // The conditions and functions of a stage are keyed by their ids.
  ...protocol.stages.flatMap((stage) => [
    ...Object.keys(stage.conditions ?? {}),
    ...Object.keys(stage.functions ?? {}),
  ]),
];

// Each id inside the copy is worked out from the copy's own id, so that a
// repeated request makes the same copy.
const duplicateStage = (
  protocol: CurrentProtocol,
  { stageId, newStageId, label }: OperationOf<'duplicateStage'>,
): Attempt => {
  const { stages } = protocol;
  const index = stages.findIndex(({ id }) => id === stageId);
  const source = stages[index];
  if (source === undefined) return refuse({ kind: 'stageNotFound', stageId });
  if (stages.some(({ id }) => id === newStageId)) return protocol;
  const idInCopy = deterministicProtocolObjectId(newStageId);
  let created = 0;
  const { fragment } = freshenProtocolFragmentIds(
    source,
    takenIds(protocol),
    undefined,
    () => idInCopy(String(created++)),
  );
  const copy = {
    ...fragment,
    id: ProtocolObjectIdSchema.parse(newStageId),
    label,
  };
  // Only the name is checked: a stage that is not finished can be copied.
  const { error } = stageSchema.safeParse(copy);
  return error?.issues.some(({ path }) => path[0] === 'label')
    ? refuse({ kind: 'invalidStageLabel' })
    : { ...protocol, stages: stages.toSpliced(index + 1, 0, copy) };
};

const removeResource = (
  protocol: CurrentProtocol,
  { resourceId }: OperationOf<'removeResource'>,
): Attempt => {
  const { assetManifest = {} } = protocol;
  if (!Object.hasOwn(assetManifest, resourceId)) {
    return refuse({ kind: 'resourceNotFound', resourceId });
  }
  const { [resourceId]: _removed, ...others } = assetManifest;
  return { ...protocol, assetManifest: others };
};

const replaceResource = (
  protocol: CurrentProtocol,
  { resourceId, replacementId }: OperationOf<'replaceResource'>,
): Attempt => {
  const { assetManifest = {} } = protocol;
  const resourceOf = (id: string) =>
    Object.hasOwn(assetManifest, id) ? assetManifest[id] : undefined;
  const previous = resourceOf(resourceId);
  if (previous === undefined) {
    return refuse({ kind: 'resourceNotFound', resourceId });
  }
  const replacement = resourceOf(replacementId);
  if (replacement === undefined) {
    return refuse({ kind: 'resourceNotFound', resourceId: replacementId });
  }
  return previous.type === replacement.type
    ? withResourceReplaced(protocol, resourceId, replacementId)
    : refuse({
        kind: 'resourceTypeMismatch',
        expected: previous.type,
        found: replacement.type,
      });
};

const attempt = (
  protocol: CurrentProtocol,
  operation: ProtocolOperation,
  { revision }: Readonly<{ revision: string }>,
): Attempt => {
  switch (operation.type) {
    case 'addLocales':
      return ofLocaleResult(addLocales(protocol, operation.locales));
    case 'removeLocale':
      return ofLocaleResult(removeLocale(protocol, operation.locale));
    case 'changeLocale':
      return ofLocaleResult(
        changeLocale(protocol, operation.from, operation.to),
      );
    case 'setDefaultLocale':
      return ofLocaleResult(setDefaultLocale(protocol, operation.locale));
    case 'setFallbackLocale':
      return ofLocaleResult(setFallbackLocale(protocol, operation.locale));
    case 'setLocalizedStrings':
      return ofLocaleResult(
        setTranslations(protocol, {
          definitions: operation.definitions ?? [],
          updates: operation.updates,
        }),
      );
    case 'setDetails':
      return setDetails(protocol, operation);
    case 'enableProtocolReview':
      return {
        ...protocol,
        experiments: {
          ...protocol.experiments,
          protocolReview: protocol.experiments?.protocolReview ?? {},
        },
      };
    case 'disableProtocolReview':
      return disableProtocolReview(protocol);
    case 'setReviewStudyContext':
      return {
        ...protocol,
        experiments: {
          ...protocol.experiments,
          protocolReview: {
            ...protocol.experiments?.protocolReview,
            ...serializeProtocolReviewSettings(operation.studyContext),
          },
        },
      };
    case 'moveStage':
      return moveStage(protocol, operation);
    case 'duplicateStage':
      return duplicateStage(protocol, operation);
    case 'removeResource':
      return removeResource(protocol, operation);
    case 'replaceResource':
      return replaceResource(protocol, operation);
    case 'replaceProtocol':
    default:
      return operation.base === revision
        ? operation.protocol
        : refuse({ kind: 'stale' });
  }
};

/**
 * One change to a whole protocol, as every host makes it: the same request
 * gives the same protocol wherever it is applied. `protocol` is not changed.
 * `context.revision` names the state that `protocol` is in, in whatever way
 * the host names one, and is what `replaceProtocol` is checked against.
 */
export function applyProtocolOperation(
  protocol: CurrentProtocol,
  operation: ProtocolOperation,
  context: Readonly<{ revision: string }>,
): OperationResult {
  const result = attempt(protocol, operation, context);
  if ('refusal' in result) {
    return { status: 'refused', refusal: result.refusal };
  }
  const next =
    result === protocol ? protocol : normalizeAfterChange(protocol, result);
  return isEqual(next, protocol)
    ? { status: 'unchanged', protocol }
    : { status: 'changed', protocol: next };
}
