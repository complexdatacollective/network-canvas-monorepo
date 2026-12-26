import {
  defineMessages,
  type IntlShape,
  type MessageDescriptor,
} from '@codaco/app-i18n/messages';
import {
  type PresentationalText,
  presentationalTextValue,
} from '@codaco/fresco-ui/PresentationalText';
import {
  isPluralCategory,
  type LocaleTag,
  parseDynamicValueName,
  pluralValueExamples,
} from '@codaco/protocol-validation';

import {
  type ConditionVersionMeta,
  conditionVersionKey,
  type ConditionalTextLabels,
  type ConditionalTextMeta,
  type ConditionalSectionMeta,
  MISSING_VERSION,
  OTHERWISE_VERSION,
} from '../../localization/messageDocument.ts';
import {
  type ConditionReading,
  shortConditionSentence,
} from '../../rules/shortRuleSentence.ts';
import { type ValueNaming, valueNamingMessages } from './valueNaming.ts';

const versionLabelMessages = defineMessages({
  title: {
    id: 'protocolBuilder.inlineLogic.title',
    defaultMessage: 'Conditional text',
    description:
      'Name of conditional text: words inside a sentence that change with the case, such as “Are you” for the participant and “Is this person” for anyone else. It is an item of a text editor’s Insert menu, which puts conditional text into a sentence, and the heading of its settings.',
  },
  sectionTitle: {
    id: 'protocolBuilder.logicBlock.title',
    defaultMessage: 'Conditional section',
    description:
      'Name of a conditional section: paragraphs or questions in a text that are shown only in some cases. It is the heading of the section in a text editor and wherever the text is shown with all of its cases.',
  },
  ifRow: {
    id: 'protocolBuilder.dynamicText.ifRow',
    defaultMessage: 'If {rules}',
    description:
      'Caption of the first case of conditional text or of a conditional section: the case applies when its rules are met. rules is those rules as a phrase, such as “Age is at least 18” or “Age is at least 18 and Employed is true”.',
  },
  ifNotRow: {
    id: 'protocolBuilder.dynamicText.ifNotRow',
    defaultMessage: 'If not {rules}',
    description:
      'Caption of the first case of conditional text or of a conditional section: the case applies when its rules are NOT met. rules is those rules as a phrase, such as “Age is at least 18”.',
  },
  elseIfRow: {
    id: 'protocolBuilder.dynamicText.elseIfRow',
    defaultMessage: 'Else if {rules}',
    description:
      'Caption of a later case of conditional text or of a conditional section: the case applies when none of the cases above does and its rules are met. rules is those rules as a phrase, such as “Age is at least 18”.',
  },
  elseIfNotRow: {
    id: 'protocolBuilder.dynamicText.elseIfNotRow',
    defaultMessage: 'Else if not {rules}',
    description:
      'Caption of a later case of conditional text or of a conditional section: the case applies when none of the cases above does and its rules are NOT met. rules is those rules as a phrase, such as “Age is at least 18”.',
  },
  noRules: {
    id: 'protocolBuilder.dynamicText.noRules',
    defaultMessage: '(no rules yet)',
    description:
      'Stands in for the rules of a case that has none yet, in a caption such as “If (no rules yet)”.',
  },
  answerRow: {
    id: 'protocolBuilder.conditionalSection.answer',
    defaultMessage: 'If {attribute} is {answer}',
    description:
      'Caption of a case of conditional text or of a conditional section that applies for one answer to an attribute. attribute is the name of the attribute, such as “Gender”, and answer is the label of the answer, such as “Woman”.',
  },
  otherwise: {
    id: 'protocolBuilder.dynamicText.versionOtherwise',
    defaultMessage: 'Otherwise',
    description:
      'Label of the last case of conditional text, of a conditional section or of a dynamic attribute whose cases depend on rules: the case that applies when none of the cases above does.',
  },
  missing: {
    id: 'protocolBuilder.dynamicText.versionMissing',
    defaultMessage: 'Not known',
    description:
      'Label of the case that applies when the attribute that the cases depend on has no answer, such as when the participant skipped the question.',
  },
  otherAnswer: {
    id: 'protocolBuilder.dynamicText.versionOtherAnswer',
    defaultMessage: 'Any other answer',
    description:
      'Label of the case that applies for each answer that has no case of its own.',
  },
  otherNumber: {
    id: 'protocolBuilder.inlineLogic.otherNumber',
    defaultMessage: 'Any other number',
    description:
      'Label of the case that applies for each number that has no case of its own, such as every number except 1.',
  },
  ifCase: {
    id: 'protocolBuilder.inlineLogic.ifCase',
    defaultMessage: 'If',
    description:
      'Heading of the first case, which applies when its rules are met. The rules are shown beside it. It is also a choice in a control, with “If not”.',
  },
  ifNotCase: {
    id: 'protocolBuilder.inlineLogic.ifNotCase',
    defaultMessage: 'If not',
    description:
      'Heading of the first case, which applies when its rules are NOT met. The rules are shown beside it. It is also a choice in a control, with “If”.',
  },
  elseIfCase: {
    id: 'protocolBuilder.inlineLogic.elseIfCase',
    defaultMessage: 'Else if',
    description:
      'Heading of a later case, which applies when none of the cases above does and its rules are met. The rules are shown beside it. It is also a choice in a control, with “Else if not”.',
  },
  elseIfNotCase: {
    id: 'protocolBuilder.inlineLogic.elseIfNotCase',
    defaultMessage: 'Else if not',
    description:
      'Heading of a later case, which applies when none of the cases above does and its rules are NOT met. The rules are shown beside it. It is also a choice in a control, with “Else if”.',
  },
  numbers: {
    id: 'protocolBuilder.dynamicText.versionNumbers',
    defaultMessage: 'When it is {numbers}',
    description:
      'Label of a case that applies for some numbers. numbers lists examples of those numbers, in the language being edited, such as “1” or “0, 2, 3, …”.',
  },
});

/** The name of conditional text, where it is put in and in its settings. */
export const conditionalTextTitle = versionLabelMessages.title;

/** The name of a conditional section, in its heading. */
export const conditionalSectionTitle = versionLabelMessages.sectionTitle;

/** How many examples a number version's label gives. */
const EXAMPLE_COUNT = 3;

/**
 * “When it is 1”, “When it is 2, 3, 4, …”: a plural category's numbers. The
 * last category is “Any other number” in a language that has others.
 */
const numberVersionLabel = (
  intl: IntlShape,
  locale: LocaleTag,
  category: string,
): string => {
  const examples = pluralValueExamples(locale);
  if (category === 'other' && examples.size > 1) {
    return intl.formatMessage(versionLabelMessages.otherNumber);
  }
  const counts = [...examples].find(([key]) => key === category)?.[1] ?? [];
  const shown = counts
    .slice(0, EXAMPLE_COUNT)
    .map((count) => intl.formatNumber(count));
  return intl.formatMessage(versionLabelMessages.numbers, {
    numbers: intl.formatList(
      counts.length > EXAMPLE_COUNT ? [...shown, '…'] : shown,
      { type: 'unit', style: 'short' },
    ),
  });
};

/** What the label of a case of any kind needs. */
type CaseLabelSources = Readonly<{
  intl: IntlShape;
  naming: ValueNaming;
  locale: LocaleTag;
}>;

/** What the caption of a case needs: its rules as a phrase too. */
export type CaseCaptionSources = CaseLabelSources &
  Readonly<{
    /** The condition's rules, and what they are read with. */
    conditionReading: (conditionId: string) => ConditionReading;
    /** The conditions of the text's owner: a deleted one is not among them. */
    conditions: Readonly<Record<string, unknown>>;
  }>;

/**
 * What the case `key` is called where its cases depend on an attribute: an
 * answer, “Any other answer”, the numbers that it is for, “Any other
 * number”, or “Not known”. An answer is the option's label as the protocol
 * words it, in its own language; the rest are the interface's words.
 */
const valueCaseLabel = (
  { intl, naming, locale }: CaseLabelSources,
  meta: Extract<ConditionalSectionMeta, { value: string }>,
  key: string,
): PresentationalText => {
  if (key === MISSING_VERSION) {
    return intl.formatMessage(versionLabelMessages.missing);
  }
  if (meta.kind === 'answers') {
    return key === OTHERWISE_VERSION
      ? (naming.otherAnswerLabel(meta.value) ??
          intl.formatMessage(versionLabelMessages.otherAnswer))
      : (naming.answerLabel(meta.value, key) ?? key);
  }
  return isPluralCategory(key) ? numberVersionLabel(intl, locale, key) : key;
};

/**
 * When a case applies, in words that need nothing beside them: “If Age is at
 * least 18”, “If Gender is Woman”, “Otherwise”, “Not known”. It is one message
 * and what goes in its places, which `logicCaseCaption` writes and
 * `CaseCaption` draws, or a label that is whole already.
 */
export type CaptionOfCase =
  | Readonly<{ kind: 'label'; label: PresentationalText }>
  | Readonly<{
      kind: 'rules';
      message: MessageDescriptor;
      conditionId: string;
    }>
  | Readonly<{
      kind: 'answer';
      message: MessageDescriptor;
      /** The name of the value whose answer it is. */
      value: string;
      answer: PresentationalText;
    }>;

const sentenceOf = (intl: IntlShape, condition: ConditionReading): string =>
  shortConditionSentence(intl, condition, condition.reading);

/** “If Age is at least 18”, “Else if not …”: the caption of a case by rules. */
const captionOfRules = (
  { intl, conditionReading, conditions }: CaseCaptionSources,
  { conditionId, when }: ConditionVersionMeta,
  index: number,
): CaptionOfCase => {
  const notMet = when === 'notMet';
  const message =
    index === 0
      ? notMet
        ? versionLabelMessages.ifNotRow
        : versionLabelMessages.ifRow
      : notMet
        ? versionLabelMessages.elseIfNotRow
        : versionLabelMessages.elseIfRow;
  const inPlaceOfRules = !Object.hasOwn(conditions, conditionId)
    ? valueNamingMessages.deletedCondition
    : sentenceOf(intl, conditionReading(conditionId)) === ''
      ? versionLabelMessages.noRules
      : undefined;
  return inPlaceOfRules === undefined
    ? { kind: 'rules', message, conditionId }
    : {
        kind: 'label',
        label: intl.formatMessage(message, {
          rules: intl.formatMessage(inPlaceOfRules),
        }),
      };
};

/**
 * The one caption of a case wherever its settings are not shown with it.
 * `conditionVersion` is what a case by rules records, and `index` its place
 * among those cases.
 */
export const captionOfCase = (
  sources: CaseCaptionSources,
  meta: ConditionalSectionMeta,
  key: string,
  conditionVersion: ConditionVersionMeta | undefined,
  index: number,
): CaptionOfCase => {
  if (meta.kind === 'conditions') {
    return conditionVersion === undefined
      ? {
          kind: 'label',
          label: sources.intl.formatMessage(versionLabelMessages.otherwise),
        }
      : captionOfRules(sources, conditionVersion, index);
  }
  const label = valueCaseLabel(sources, meta, key);
  // The cases of a contextual value are named in full already.
  const namesAnswer =
    meta.kind === 'answers' &&
    key !== MISSING_VERSION &&
    key !== OTHERWISE_VERSION &&
    parseDynamicValueName(meta.value)?.kind !== 'contextual';
  return namesAnswer
    ? {
        kind: 'answer',
        message: versionLabelMessages.answerRow,
        value: meta.value,
        answer: label,
      }
    : { kind: 'label', label };
};

/** The caption of a case (`captionOfCase`) as a string. */
const logicCaseCaption = (
  { intl, naming, conditionReading }: CaseCaptionSources,
  caption: CaptionOfCase,
): PresentationalText => {
  switch (caption.kind) {
    case 'rules':
      return intl.formatMessage(caption.message, {
        rules: sentenceOf(intl, conditionReading(caption.conditionId)),
      });
    case 'answer':
      return intl.formatMessage(caption.message, {
        attribute: presentationalTextValue(naming.recordedLabel(caption.value)),
        answer: presentationalTextValue(caption.answer),
      });
    case 'label':
    default:
      return caption.label;
  }
};

/** What selects the case `key` by rules, and its place among such cases. */
const conditionVersionIn = (
  meta: Extract<ConditionalTextMeta, { kind: 'conditions' }>,
  key: string,
) => {
  const index = meta.conditionVersions.findIndex(
    ({ conditionId }) => conditionVersionKey(conditionId) === key,
  );
  return { conditionVersion: meta.conditionVersions[index], index };
};

/**
 * The caption (`captionOfCase`) of the case `key` of conditional text as a
 * string, for the tooltip of its pill, which the editor draws. The text records
 * the conditions of all of its cases in its `meta`.
 */
export const conditionalTextCaseCaption = (
  sources: CaseCaptionSources,
  meta: ConditionalTextMeta,
  key: string,
): PresentationalText => {
  const { conditionVersion, index } =
    meta.kind === 'conditions'
      ? conditionVersionIn(meta, key)
      : { conditionVersion: undefined, index: 0 };
  return logicCaseCaption(
    sources,
    captionOfCase(sources, meta, key, conditionVersion, index),
  );
};

/**
 * What the case of conditional text is called beside its settings: “If”,
 * “Else if not”, “Otherwise”, or what `valueCaseLabel` says. The rules
 * themselves are shown beside it, so it does not repeat them.
 */
const caseHeading = (
  sources: CaseLabelSources,
  meta: ConditionalTextMeta,
  key: string,
): PresentationalText => {
  if (meta.kind !== 'conditions') return valueCaseLabel(sources, meta, key);
  const { conditionVersion, index } = conditionVersionIn(meta, key);
  return conditionVersion === undefined
    ? sources.intl.formatMessage(versionLabelMessages.otherwise)
    : ruleCaseHeading(sources.intl, conditionVersion.when, index);
};

/**
 * “If”, “If not”, “Else if” or “Else if not”: the heading of the case by
 * rules at `index`, and the choices that its settings offer.
 */
export const ruleCaseHeading = (
  intl: IntlShape,
  when: ConditionVersionMeta['when'],
  index: number,
): string =>
  intl.formatMessage(
    index === 0
      ? when === 'notMet'
        ? versionLabelMessages.ifNotCase
        : versionLabelMessages.ifCase
      : when === 'notMet'
        ? versionLabelMessages.elseIfNotCase
        : versionLabelMessages.elseIfCase,
  );

/**
 * What researcher text calls its conditional text (`ConditionalTextLabels`): the name
 * of conditional text, and the heading of each case.
 */
export const conditionalTextLabels = (
  sources: CaseLabelSources,
): ConditionalTextLabels => ({
  logicLabel: () => sources.intl.formatMessage(conditionalTextTitle),
  versionLabel: (meta, key) => caseHeading(sources, meta, key),
});
