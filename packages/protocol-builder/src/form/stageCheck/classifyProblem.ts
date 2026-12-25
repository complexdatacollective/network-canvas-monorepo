import { createMessageError, defineMessages } from '@codaco/app-i18n/messages';

/** A part of the protocol that a problem is in. */
export type ElsewherePlace =
  | Readonly<{
      kind: 'stage';
      /** Undefined for a stage of an invalid protocol that has no id. */
      stageId: string | undefined;
      /**
       * The stage's place in the interview as the protocol stores it, counted
       * from 1: a stage being created is not counted, because it is not in
       * the interview until it is saved.
       */
      position: number;
      label: string | undefined;
    }>
  | Readonly<{
      kind: 'codebook';
      entity: 'node' | 'edge';
      type: string;
      name: string | undefined;
    }>
  | Readonly<{ kind: 'codebookEgo' }>
  | Readonly<{ kind: 'codebookInterview' }>
  | Readonly<{ kind: 'stageOrder' }>
  | Readonly<{ kind: 'resources' }>
  | Readonly<{ kind: 'settings' }>;

/** A problem outside the open stage that the draft causes. */
export type ElsewhereProblem = Readonly<{
  /** The problem's key (`problemKey`), for React keys and de-duplication. */
  key: string;
  place: ElsewherePlace;
  /** An encoded descriptor naming the place, which a host decodes. */
  placeName: string;
  /**
   * The problem, as a whole sentence: the validator's own words for a rule
   * written for a researcher, otherwise an encoded descriptor.
   */
  problem: string;
}>;

/** Where one problem the protocol found is said. */
export type ProblemAnchor =
  /** Inside the open stage, at `path` relative to the stage document. */
  | Readonly<{ kind: 'stage'; path: (string | number)[] }>
  /** At one of the shared words that this save writes. */
  | Readonly<{
      kind: 'wording';
      group: string;
      key: string;
      rest: (string | number)[];
    }>
  /** Anywhere else in the protocol. */
  | Readonly<{ kind: 'elsewhere'; place: ElsewherePlace }>;

type Protocol = Readonly<Record<string, unknown>>;

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const stagesOf = (protocol: Protocol): readonly unknown[] =>
  Array.isArray(protocol.stages) ? protocol.stages : [];

/** A name with something in it, or undefined. */
const nameIn = (value: unknown, key: string): string | undefined => {
  const name = isRecord(value) ? value[key] : undefined;
  return typeof name === 'string' && name.trim() !== '' ? name : undefined;
};

const stageIdAt = (protocol: Protocol, index: number): string | undefined => {
  const stage = stagesOf(protocol)[index];
  return isRecord(stage) && typeof stage.id === 'string' ? stage.id : undefined;
};

/** The key of one shared word, as `wordingKey` names it in a save. */
export const wordingKey = (group: string, key: string): string =>
  JSON.stringify([group, key]);

/**
 * The part of the protocol that `path` (from the protocol's root) is in. The
 * protocol need not be valid: a part is named by as much of it as can be read.
 */
export function placeAt(
  path: readonly (string | number)[],
  protocol: Protocol,
): ElsewherePlace {
  const [root, second, third] = path;
  if (root === 'stages') {
    if (typeof second !== 'number') return { kind: 'stageOrder' };
    return {
      kind: 'stage',
      stageId: stageIdAt(protocol, second),
      position: second + 1,
      label: nameIn(stagesOf(protocol)[second], 'label'),
    };
  }
  if (root === 'codebook') {
    if (second === 'ego') return { kind: 'codebookEgo' };
    if (second === 'interview') return { kind: 'codebookInterview' };
    if ((second === 'node' || second === 'edge') && typeof third === 'string') {
      const entity = isRecord(protocol.codebook)
        ? protocol.codebook[second]
        : undefined;
      return {
        kind: 'codebook',
        entity: second,
        type: third,
        name: nameIn(isRecord(entity) ? entity[third] : undefined, 'name'),
      };
    }
  }
  if (root === 'assetManifest') return { kind: 'resources' };
  return { kind: 'settings' };
}

/**
 * Where a problem at `path` (from the protocol's root) is said.
 *
 * Inside the open stage (at `stageIndex` in `protocol`), at the path inside
 * it. At a shared word this save writes (`wording`), at that word, so the
 * field holding it answers for it. Anywhere else, at the part of the protocol
 * it is in, named so the researcher can find it. Another stage is numbered
 * by its place in the stored order, which is the number the researcher finds
 * it by: for a stage being created, which `protocol` contains at
 * `stageIndex` and the stored order does not (`inserted`), the stages after
 * it are counted without it.
 */
export function anchorOf(
  path: readonly (string | number)[],
  {
    protocol,
    stageIndex,
    inserted,
    wording,
  }: Readonly<{
    protocol: Protocol;
    stageIndex: number;
    /** The stored order does not contain the open stage: see `StageDraftProtocol`. */
    inserted: boolean;
    wording: ReadonlySet<string>;
  }>,
): ProblemAnchor {
  const [root, second, third, ...inside] = path;
  if (root === 'stages' && second === stageIndex) {
    return { kind: 'stage', path: path.slice(2) };
  }
  if (
    root === 'interfaceText' &&
    typeof second === 'string' &&
    typeof third === 'string' &&
    wording.has(wordingKey(second, third))
  ) {
    return { kind: 'wording', group: second, key: third, rest: inside };
  }
  const place = placeAt(path, protocol);
  if (
    place.kind === 'stage' &&
    inserted &&
    typeof second === 'number' &&
    second > stageIndex
  ) {
    return {
      kind: 'elsewhere',
      place: { ...place, position: place.position - 1 },
    };
  }
  return { kind: 'elsewhere', place };
}

/**
 * What tells one problem from another across two readings of the protocol:
 * its path, its code and its words. A stage is named by its id rather than
 * its index, so a stage inserted before another does not make that stage's
 * problems look new.
 */
export function problemKey(
  issue: Readonly<{
    path: readonly (string | number)[];
    code: string;
    message: string;
  }>,
  protocol: Protocol,
): string {
  const [root, index, ...rest] = issue.path;
  const path =
    root === 'stages' && typeof index === 'number'
      ? ['stage', stageIdAt(protocol, index) ?? `#${index}`, ...rest]
      : issue.path;
  return JSON.stringify([path, issue.code, issue.message]);
}

/** The encoded name of a part of the protocol, for every host's frame. */
export function placeName(place: ElsewherePlace, stageNumbers = true): string {
  switch (place.kind) {
    case 'stage':
      if (!stageNumbers) {
        return place.label === undefined
          ? createMessageError(messages.placeStageWithoutName)
          : createMessageError(messages.placeStageByName, {
              stageName: place.label,
            });
      }
      return place.label === undefined
        ? createMessageError(messages.placeStageUnnamed, {
            position: place.position,
          })
        : createMessageError(messages.placeStage, {
            position: place.position,
            stageName: place.label,
          });
    case 'codebook':
      if (place.name === undefined) {
        return createMessageError(
          place.entity === 'node'
            ? messages.placeNodeTypeUnnamed
            : messages.placeEdgeTypeUnnamed,
        );
      }
      return createMessageError(
        place.entity === 'node'
          ? messages.placeNodeType
          : messages.placeEdgeType,
        { typeName: place.name },
      );
    case 'codebookEgo':
      return createMessageError(messages.placeCodebookEgo);
    case 'codebookInterview':
      return createMessageError(messages.placeCodebookInterview);
    case 'stageOrder':
      return createMessageError(messages.placeStageOrder);
    case 'resources':
      return createMessageError(messages.placeResources);
    case 'settings':
      return createMessageError(messages.placeSettings);
  }
  // Unreachable: every kind of place is named above.
  return createMessageError(messages.placeSettings);
}

const messages = defineMessages({
  placeStage: {
    id: 'protocolBuilder.stageCheck.placeStage',
    defaultMessage: 'Stage {position, number}: {stageName}',
    description:
      'Names another stage of the interview in a list of problems that the open stage’s unsaved changes cause. position is the stage’s place in the interview, counted from 1; stageName is its name in the language being edited. A stage is one step of an interview.',
  },
  placeStageUnnamed: {
    id: 'protocolBuilder.stageCheck.placeStageUnnamed',
    defaultMessage: 'Stage {position, number}',
    description:
      'As placeStage, for a stage that has no name. position is the stage’s place in the interview, counted from 1.',
  },
  placeStageByName: {
    id: 'protocolBuilder.stageCheck.placeStageByName',
    defaultMessage: 'Stage “{stageName}”',
    description:
      'As placeStage, in an app that shows no numbers on its stages. stageName is the stage’s name.',
  },
  placeStageWithoutName: {
    id: 'protocolBuilder.stageCheck.placeStageWithoutName',
    defaultMessage: 'A stage without a name',
    description: 'As placeStageByName, for a stage that has no name.',
  },
  placeNodeType: {
    id: 'protocolBuilder.stageCheck.placeNodeType',
    defaultMessage: 'Node type “{typeName}” in the codebook',
    description:
      'Names a node type in the codebook, as the heading of the problems that were found in it. typeName is the researcher’s name for the node type.',
  },
  placeEdgeType: {
    id: 'protocolBuilder.stageCheck.placeEdgeType',
    defaultMessage: 'Edge type “{typeName}” in the codebook',
    description:
      'Names an edge type in the codebook, as the heading of the problems that were found in it. typeName is the researcher’s name for the edge type.',
  },
  placeNodeTypeUnnamed: {
    id: 'protocolBuilder.stageCheck.placeNodeTypeUnnamed',
    defaultMessage: 'A node type without a name in the codebook',
    description:
      'As placeNodeType, for a node type in the codebook that has no name.',
  },
  placeEdgeTypeUnnamed: {
    id: 'protocolBuilder.stageCheck.placeEdgeTypeUnnamed',
    defaultMessage: 'An edge type without a name in the codebook',
    description:
      'As placeEdgeType, for an edge type in the codebook that has no name.',
  },
  placeCodebookEgo: {
    id: 'protocolBuilder.stageCheck.placeCodebookEgo',
    defaultMessage: 'The ego in the codebook',
    description:
      'Names the ego’s part of the codebook in a list of problems that the open stage’s unsaved changes cause. Ego is the glossary term for the participant at the centre of the network.',
  },
  placeCodebookInterview: {
    id: 'protocolBuilder.stageCheck.placeCodebookInterview',
    defaultMessage: 'The interview in the codebook',
    description:
      'Names the interview’s part of the codebook, which contains its dynamic attributes, as the heading of the problems that were found in it.',
  },
  placeStageOrder: {
    id: 'protocolBuilder.stageCheck.placeStageOrder',
    defaultMessage: 'The order of the stages',
    description:
      'Names the order of the interview’s stages in a list of problems that the open stage’s unsaved changes cause.',
  },
  placeResources: {
    id: 'protocolBuilder.stageCheck.placeResources',
    defaultMessage: 'Resources',
    description:
      'Names the protocol’s resources (images, audio, video and data files) in a list of problems that the open stage’s unsaved changes cause. Use the same word as the Resources page of Architect.',
  },
  placeSettings: {
    id: 'protocolBuilder.stageCheck.placeSettings',
    defaultMessage: 'The protocol’s settings',
    description:
      'Names the protocol’s own settings (its languages and shared wording, for example) in a list of problems that the open stage’s unsaved changes cause.',
  },
});
