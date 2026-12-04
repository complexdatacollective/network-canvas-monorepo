import { createMessageError, defineMessages } from '@codaco/app-i18n/messages';
import type {
  LocaleTag,
  LocalizationDeclaration,
} from '@codaco/protocol-validation';

import { declaredTranslationText } from '../../localization/localizedText.ts';

/** A part of the protocol outside the open stage that a problem is in. */
export type ElsewherePlace =
  | Readonly<{
      kind: 'stage';
      stageId: string;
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

const stageIdAt = (protocol: Protocol, index: number): string | undefined => {
  const stage = stagesOf(protocol)[index];
  return isRecord(stage) && typeof stage.id === 'string' ? stage.id : undefined;
};

/** The key of one shared word, as `wordingKey` names it in a save. */
export const wordingKey = (group: string, key: string): string =>
  JSON.stringify([group, key]);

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
    localization,
    locale,
  }: Readonly<{
    protocol: Protocol;
    stageIndex: number;
    /** The stored order does not contain the open stage: see `StageDraftProtocol`. */
    inserted: boolean;
    wording: ReadonlySet<string>;
    localization: LocalizationDeclaration | undefined;
    locale: LocaleTag | undefined;
  }>,
): ProblemAnchor {
  const [root, second, third, ...inside] = path;
  if (root === 'stages') {
    if (typeof second !== 'number') {
      return { kind: 'elsewhere', place: { kind: 'stageOrder' } };
    }
    if (second === stageIndex) {
      return { kind: 'stage', path: path.slice(2) };
    }
    const stage = stagesOf(protocol)[second];
    const stageId = stageIdAt(protocol, second);
    if (stageId === undefined) {
      return { kind: 'elsewhere', place: { kind: 'stageOrder' } };
    }
    const label = isRecord(stage)
      ? declaredTranslationText(stage.label, localization, locale)
      : '';
    return {
      kind: 'elsewhere',
      place: {
        kind: 'stage',
        stageId,
        position: inserted && second > stageIndex ? second : second + 1,
        label: label === '' ? undefined : label,
      },
    };
  }
  if (
    root === 'interfaceText' &&
    typeof second === 'string' &&
    typeof third === 'string' &&
    wording.has(wordingKey(second, third))
  ) {
    return { kind: 'wording', group: second, key: third, rest: inside };
  }
  if (root === 'codebook') {
    if (second === 'ego') {
      return { kind: 'elsewhere', place: { kind: 'codebookEgo' } };
    }
    if ((second === 'node' || second === 'edge') && typeof third === 'string') {
      const entity = isRecord(protocol.codebook)
        ? protocol.codebook[second]
        : undefined;
      const definition = isRecord(entity) ? entity[third] : undefined;
      const name =
        isRecord(definition) && typeof definition.name === 'string'
          ? definition.name
          : undefined;
      return {
        kind: 'elsewhere',
        place: { kind: 'codebook', entity: second, type: third, name },
      };
    }
  }
  if (root === 'assetManifest') {
    return { kind: 'elsewhere', place: { kind: 'resources' } };
  }
  return { kind: 'elsewhere', place: { kind: 'settings' } };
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

/** The encoded name of a place outside the open stage, for every host's frame. */
export function placeName(place: ElsewherePlace): string {
  switch (place.kind) {
    case 'stage':
      return place.label === undefined
        ? createMessageError(messages.placeStageUnnamed, {
            position: place.position,
          })
        : createMessageError(messages.placeStage, {
            position: place.position,
            stageName: place.label,
          });
    case 'codebook':
      return createMessageError(messages.placeCodebookType, {
        typeName: place.name ?? place.type,
      });
    case 'codebookEgo':
      return createMessageError(messages.placeCodebookEgo);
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
  placeCodebookType: {
    id: 'protocolBuilder.stageCheck.placeCodebookType',
    defaultMessage: '{typeName} in the codebook',
    description:
      'Names a node type or edge type in the codebook, in a list of problems that the open stage’s unsaved changes cause. typeName is the researcher’s name for the type.',
  },
  placeCodebookEgo: {
    id: 'protocolBuilder.stageCheck.placeCodebookEgo',
    defaultMessage: 'The ego in the codebook',
    description:
      'Names the ego’s part of the codebook in a list of problems that the open stage’s unsaved changes cause. Ego is the glossary term for the participant at the centre of the network.',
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
