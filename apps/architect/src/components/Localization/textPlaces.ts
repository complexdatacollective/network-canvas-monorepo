import { defineMessages, type IntlShape } from '@codaco/app-i18n/messages';
import { interfaceDisplayName } from '@codaco/protocol-builder/interfaces/interfaceNames';
import { resolveDeclaredTranslation } from '@codaco/protocol-builder/localization/localizedText';
import { nameLocalizedText } from '@codaco/protocol-builder/localization/localizedTextNames';
import type { CurrentProtocol, LocaleTag } from '@codaco/protocol-validation';
import { codebookHref } from '~/components/Codebook/codebookLinks';
import type { TranslationPlace, TranslationRow } from '~/selectors/issues';

const messages = defineMessages({
  stagePosition: {
    id: 'architect.localization.textPlaces.stagePosition',
    defaultMessage: 'Stage {position, number}',
    description:
      'Begins the heading of a group of rows in the translation table whose localized strings belong to a stage, before the stage’s name, as in “Stage 4 · Welcome · Information”. It also names the stage in the message shown when saving the translations is refused. position is the stage’s place in the protocol, counting from 1.',
  },
  codebook: {
    id: 'architect.localization.textPlaces.codebook',
    defaultMessage: 'Codebook',
    description:
      'Begins the heading of a group of rows in the translation table whose localized strings belong to an entry of the codebook: a node type, an edge type or the participant. The name of the entry follows it.',
  },
  nodeTypeDetail: {
    id: 'architect.localization.textPlaces.nodeTypeDetail',
    defaultMessage: 'node type',
    description:
      'Ends the heading of a group of rows in the translation table, after the name of the codebook entry whose localized strings the rows contain, when that entry is a node type. Written in lower case because it follows the name, as in “Codebook · Person · node type”.',
  },
  edgeTypeDetail: {
    id: 'architect.localization.textPlaces.edgeTypeDetail',
    defaultMessage: 'edge type',
    description:
      'Ends the heading of a group of rows in the translation table, after the name of the codebook entry whose localized strings the rows contain, when that entry is an edge type. Written in lower case because it follows the name, as in “Codebook · Knows · edge type”.',
  },
  participant: {
    id: 'architect.localization.textPlaces.participant',
    defaultMessage: 'Participant',
    description:
      'Names the participant in the heading of the group of rows in the translation table whose localized strings belong to the participant in the codebook, such as the participant’s dynamic attributes. It follows “Codebook”, as in “Codebook · Participant”.',
  },
  nodeType: {
    id: 'architect.localization.textPlaces.nodeType',
    defaultMessage: 'Node type',
    description:
      'Names the kind of place in the message shown when saving the translation table is refused, before the name of the place, as in “Saving these translations would leave a problem in Node type, “Person”, so nothing was saved.”: a node type in the codebook. It is not a heading in the translation table.',
  },
  edgeType: {
    id: 'architect.localization.textPlaces.edgeType',
    defaultMessage: 'Edge type',
    description:
      'Names the kind of place in the message shown when saving the translation table is refused, before the name of the place, as in “Saving these translations would leave a problem in Edge type, “Knows”, so nothing was saved.”: an edge type in the codebook. It is not a heading in the translation table.',
  },
  ego: {
    id: 'architect.localization.textPlaces.ego',
    defaultMessage: 'Ego',
    description:
      'Names the place in the message shown when saving the translation table is refused, as in “Saving these translations would leave a problem in Ego, so nothing was saved.”: the ego (the participant) in the codebook. The codebook page uses the same word as a heading. It is not a heading in the translation table.',
  },
  protocol: {
    id: 'architect.localization.textPlaces.protocol',
    defaultMessage: 'Protocol',
    description:
      'Heading of the group of rows in the translation table whose localized strings belong to the protocol itself rather than to a stage or codebook entry. It also names that place in the message shown when saving the translations is refused.',
  },
  interface: {
    id: 'architect.localization.textPlaces.interface',
    defaultMessage: 'Interview text',
    description:
      'Heading of the group of rows in the translation table that contains the wording the interview itself shows, such as its buttons and messages, rather than wording written for a stage or codebook entry.',
  },
  unnamed: {
    id: 'architect.localization.textPlaces.unnamed',
    defaultMessage: 'Untitled',
    description:
      'Shown in the translation table in place of the name of a stage or type that has no name.',
  },
});

type FieldPath = TranslationRow['field'];

type PlaceName = Readonly<{ text: string; lang: LocaleTag | null }>;

/**
 * How the heading of the place's group of rows in the translation table
 * reads: "Stage 4 · Welcome · Information", "Codebook · Person · node type",
 * "Codebook · Participant", "Interview text".
 */
export type PlaceHeading = Readonly<{
  /** What the heading begins with, such as "Stage 4" or "Codebook". */
  place: string;
  /** The name that follows it, which links to the place; null for none. */
  name: PlaceName | null;
  /** What the heading ends with, such as "Information" or "node type". */
  detail: string | null;
}>;

export type PlaceDetails = {
  /**
   * What kind of place it is, such as "Stage 4" or "Node type", as the
   * messages about a refused save name it. The table's headings use
   * `heading` instead.
   */
  kind: string;
  /**
   * A stage's name, in the protocol's default language, or a type's name;
   * null where `kind` says it all.
   */
  name: PlaceName | null;
  heading: PlaceHeading;
  href: string | null;
  variableNames: (id: string) => string | undefined;
};

export const describePlace = (
  intl: IntlShape,
  protocol: CurrentProtocol,
  place: TranslationPlace,
): PlaceDetails => {
  const { codebook } = protocol;
  const unnamed = intl.formatMessage(messages.unnamed);
  switch (place.kind) {
    case 'stage': {
      const index = protocol.stages.findIndex(({ id }) => id === place.stageId);
      const stage = protocol.stages[index];
      const label = resolveDeclaredTranslation(
        stage?.label,
        protocol.localization,
      );
      const name =
        label === undefined || label.text === ''
          ? { text: unnamed, lang: null }
          : { text: label.text, lang: label.lang };
      const kind = intl.formatMessage(messages.stagePosition, {
        position: index + 1,
      });
      return {
        kind,
        name,
        heading: {
          place: kind,
          name,
          detail: (stage && interfaceDisplayName(stage.type, intl)) ?? unnamed,
        },
        href: `/protocol/stage/${place.stageId}`,
        variableNames: () => undefined,
      };
    }
    case 'codebook': {
      const definition = codebook[place.entity]?.[place.entityType];
      const isNode = place.entity === 'node';
      const name = { text: definition?.name || unnamed, lang: null };
      return {
        kind: intl.formatMessage(
          isNode ? messages.nodeType : messages.edgeType,
        ),
        name,
        heading: {
          place: intl.formatMessage(messages.codebook),
          name,
          detail: intl.formatMessage(
            isNode ? messages.nodeTypeDetail : messages.edgeTypeDetail,
          ),
        },
        href: codebookHref({ entity: place.entity, type: place.entityType }),
        variableNames: (id) => definition?.variables?.[id]?.name,
      };
    }
    case 'ego':
      return {
        kind: intl.formatMessage(messages.ego),
        name: null,
        heading: {
          place: intl.formatMessage(messages.codebook),
          name: { text: intl.formatMessage(messages.participant), lang: null },
          detail: null,
        },
        href: codebookHref(),
        variableNames: (id) => codebook.ego?.variables?.[id]?.name,
      };
    case 'interface': {
      const kind = intl.formatMessage(messages.interface);
      return {
        kind,
        name: null,
        heading: { place: kind, name: null, detail: null },
        href: null,
        variableNames: () => undefined,
      };
    }
    case 'protocol': {
      const kind = intl.formatMessage(messages.protocol);
      return {
        kind,
        name: null,
        heading: { place: kind, name: null, detail: null },
        href: null,
        variableNames: () => undefined,
      };
    }
    default: {
      const unhandled: never = place;
      throw new Error('Unhandled translation place', { cause: unhandled });
    }
  }
};

/**
 * One step of a string's path, as researchers know it: an index counted from
 * 1, and a variable's name in place of its id. Only for a text Architect has
 * no name for.
 */
const formatSegment = (
  intl: IntlShape,
  field: FieldPath,
  index: number,
  variableNames: PlaceDetails['variableNames'],
) => {
  const segment = field[index];
  if (typeof segment === 'number') return intl.formatNumber(segment + 1);
  if (segment === undefined) return '';
  return field[index - 1] === 'variables'
    ? (variableNames(segment) ?? segment)
    : segment;
};

/**
 * The steps from a text's place down to the text, named by what each is,
 * such as "Prompt 2" then "Text". A text with no known name falls back to its
 * path, which reads as code.
 */
export const textSteps = (
  intl: IntlShape,
  protocol: CurrentProtocol,
  row: Pick<TranslationRow, 'path' | 'field'>,
  details: PlaceDetails,
): Readonly<{ steps: readonly string[]; raw: boolean }> => {
  const named = nameLocalizedText(intl, protocol, row.path);
  if (named !== undefined) {
    return { steps: named.map(({ label }) => label), raw: false };
  }
  return {
    steps: row.field.map((_, index) =>
      formatSegment(intl, row.field, index, details.variableNames),
    ),
    raw: true,
  };
};
