import type { ReactElement, ReactNode } from 'react';

import { defineMessages, type IntlShape } from '@codaco/app-i18n/messages';

import type { DynamicValueChoice } from '../../localization/dynamicValueCatalog.ts';

/**
 * The logic a dynamic attribute or a logic block can have, as the Logic
 * control lists it. `if` and `ifNot` are both `conditions`, with the first
 * row's rules met or not met.
 */
export type LogicOption = 'if' | 'ifNot' | 'answers' | 'number';

export const LOGIC_OPTIONS: readonly LogicOption[] = [
  'if',
  'ifNot',
  'answers',
  'number',
];

/** What the logic chooses: a word or phrase in a sentence, or content. */
export type LogicSubject = 'wording' | 'content';

export const logicMessages = defineMessages({
  logicLabel: {
    id: 'protocolBuilder.logic.logicLabel',
    defaultMessage: 'Logic',
    description:
      'Label of the control where a researcher chooses how a dynamic attribute or a logic block chooses which version to show: by rules, by the answer to an attribute, or by a number.',
  },
  if: {
    id: 'protocolBuilder.dynamicText.logicIf',
    defaultMessage: 'If … else',
    description:
      'Choice of logic for a dynamic attribute or a logic block: one version is shown when rules that the researcher sets are met, and another version otherwise. The ellipsis stands for the rules.',
  },
  ifNot: {
    id: 'protocolBuilder.dynamicText.logicIfNot',
    defaultMessage: 'If not … else',
    description:
      'Choice of logic for a dynamic attribute or a logic block: one version is shown when rules that the researcher sets are NOT met, and another version otherwise. The ellipsis stands for the rules.',
  },
  answersWording: {
    id: 'protocolBuilder.dynamicText.byAnswer',
    defaultMessage: 'Different wording for each answer',
    description:
      'Choice of logic for a dynamic attribute (a short word or phrase in a sentence that changes): one version of the wording for each answer to a categorical, ordinal or Boolean attribute.',
  },
  answersContent: {
    id: 'protocolBuilder.logic.answersContent',
    defaultMessage: 'Different content for each answer',
    description:
      'Choice of logic for a logic block (a part of a page or form that changes): one version of the content for each answer to a categorical, ordinal or Boolean attribute.',
  },
  numberWording: {
    id: 'protocolBuilder.logic.numberWording',
    defaultMessage: 'Wording for singular or plural numbers',
    description:
      'Choice of logic for a dynamic attribute: wording that suits the number in an attribute, such as “1 child” or “3 children”.',
  },
  numberContent: {
    id: 'protocolBuilder.logic.numberContent',
    defaultMessage: 'Content for singular or plural numbers',
    description:
      'Choice of logic for a logic block: content that suits the number in an attribute, with one version for each number form that the language distinguishes.',
  },
  ifWordingDescription: {
    id: 'protocolBuilder.logic.ifWordingDescription',
    defaultMessage:
      'One version of the wording when the rules that you set are met, and another version otherwise.',
    description:
      'Explains the “If … else” logic of a dynamic attribute, under the Logic control.',
  },
  ifContentDescription: {
    id: 'protocolBuilder.logic.ifContentDescription',
    defaultMessage:
      'One version of the content when the rules that you set are met, and another version otherwise.',
    description:
      'Explains the “If … else” logic of a logic block, under the Logic control.',
  },
  ifNotWordingDescription: {
    id: 'protocolBuilder.logic.ifNotWordingDescription',
    defaultMessage:
      'One version of the wording when the rules that you set are not met, and another version otherwise.',
    description:
      'Explains the “If not … else” logic of a dynamic attribute, under the Logic control.',
  },
  ifNotContentDescription: {
    id: 'protocolBuilder.logic.ifNotContentDescription',
    defaultMessage:
      'One version of the content when the rules that you set are not met, and another version otherwise.',
    description:
      'Explains the “If not … else” logic of a logic block, under the Logic control.',
  },
  answersDescription: {
    id: 'protocolBuilder.logic.answersOrCasesDescription',
    defaultMessage:
      'One version for each answer to a categorical, ordinal or Boolean attribute, or for each case of a contextual attribute.',
    description:
      'Explains the logic that gives one version for each answer to an attribute, under the Logic control of a dynamic attribute or a logic block. A contextual attribute is a value that Network Canvas supplies where built-in wording is shown, such as whether a person is the participant; some contextual attributes have cases.',
  },
  numberDescription: {
    id: 'protocolBuilder.logic.numberDescription',
    defaultMessage:
      'One version for each number form in the language that this wording is written in, such as “1 child” and “3 children”.',
    description:
      'Explains the logic that gives one version for each plural form of a number, under the Logic control of a dynamic attribute or a logic block. Each language of the protocol has its own logic, so the number forms are those of the language in which the wording that contains the logic is written. A number form is a grammatical number form, such as singular or plural; it is not a numeral.',
  },
  noRulesUnavailable: {
    id: 'protocolBuilder.logic.noRulesUnavailable',
    defaultMessage:
      'Rules cannot be used here, because there is no participant, node or edge for them to test.',
    description:
      'Why the “If … else” logic cannot be chosen for a piece of text: the text is shown where there is no participant, node or edge that a rule could test.',
  },
  noAnswersUnavailable: {
    id: 'protocolBuilder.logic.noAnswersOrCasesUnavailable',
    defaultMessage:
      'No categorical, ordinal or Boolean attribute, and no contextual attribute with cases, can be used here.',
    description:
      'Why the logic that gives one version for each answer cannot be chosen: no attribute with a fixed set of answers, and no contextual attribute with cases (a value that Network Canvas supplies, such as whether a person is the participant), is available where the text is shown.',
  },
  noNumbersUnavailable: {
    id: 'protocolBuilder.logic.noNumbersUnavailable',
    defaultMessage: 'No number attribute can be used here.',
    description:
      'Why the logic for singular or plural numbers cannot be chosen: no number attribute is available where the text is shown.',
  },
  logicOnAttribute: {
    id: 'protocolBuilder.logic.logicOnAttribute',
    defaultMessage: '{logic}: {attribute}',
    description:
      'Heading of a logic block whose logic chooses by an attribute. The same heading is used in the printable summary, where inline logic is listed with each of its versions. logic is the name of the logic, such as “Different content for each answer” or “Content for singular or plural numbers”. attribute is the attribute that the logic chooses by, drawn as a pill with its name.',
  },
  emptyBranch: {
    id: 'protocolBuilder.logicBlock.emptyBranch',
    defaultMessage: 'Nothing is shown.',
    description:
      'Shown in a version of a logic block that has no content: in that case, the participant sees nothing in its place.',
  },
});

/** What the Logic control calls `option`, for wording or for content. */
export const logicOptionLabel = (
  intl: IntlShape,
  option: LogicOption,
  subject: LogicSubject,
): string => {
  switch (option) {
    case 'if':
      return intl.formatMessage(logicMessages.if);
    case 'ifNot':
      return intl.formatMessage(logicMessages.ifNot);
    case 'answers':
      return intl.formatMessage(
        subject === 'wording'
          ? logicMessages.answersWording
          : logicMessages.answersContent,
      );
    case 'number':
    default:
      return intl.formatMessage(
        subject === 'wording'
          ? logicMessages.numberWording
          : logicMessages.numberContent,
      );
  }
};

/**
 * What a logic block's heading says: the name of its logic (as the Logic
 * control calls it) and, for logic that chooses by an attribute, the
 * attribute's pill after it, both in one message, so that a translation
 * places them and the punctuation between them.
 */
export const logicHeading = (
  intl: IntlShape,
  option: LogicOption,
  subject: LogicSubject,
  attribute: ReactElement | null,
): ReactNode => {
  const logic = logicOptionLabel(intl, option, subject);
  return attribute === null
    ? logic
    : intl.formatMessage(logicMessages.logicOnAttribute, { logic, attribute });
};

/** The sentence under the Logic control that explains `option`. */
export const logicOptionDescription = (
  intl: IntlShape,
  option: LogicOption,
  subject: LogicSubject,
): string => {
  const wording = subject === 'wording';
  switch (option) {
    case 'if':
      return intl.formatMessage(
        wording
          ? logicMessages.ifWordingDescription
          : logicMessages.ifContentDescription,
      );
    case 'ifNot':
      return intl.formatMessage(
        wording
          ? logicMessages.ifNotWordingDescription
          : logicMessages.ifNotContentDescription,
      );
    case 'answers':
      return intl.formatMessage(logicMessages.answersDescription);
    case 'number':
    default:
      return intl.formatMessage(logicMessages.numberDescription);
  }
};

/** What decides which logic options a place can have. */
type LogicAvailabilityInputs = Readonly<{
  /** Whether conditions can be written here (see `writesConditions`). */
  writesConditions: boolean;
  /** What text here can show. */
  choices: readonly DynamicValueChoice[];
}>;

/**
 * The values whose answers text here can choose by: categorical, ordinal and
 * Boolean attributes and dynamic attributes, and the Boolean and categorical
 * contextual values of built-in wording.
 */
export const answerChoices = (
  choices: readonly DynamicValueChoice[],
): DynamicValueChoice[] =>
  choices.filter(
    (choice) =>
      (choice.kind === 'attribute' ||
        choice.kind === 'dynamicAttribute' ||
        choice.kind === 'contextual') &&
      choice.options.length > 0,
  );

/**
 * The numbers text here can choose by: number attributes and dynamic
 * attributes, the uses of
 * functions whose result is a number (such as Number of nodes), and the
 * contextual numbers of built-in wording (such as the minimum number of
 * nodes).
 */
export const numberChoices = (
  choices: readonly DynamicValueChoice[],
): DynamicValueChoice[] =>
  choices.filter(
    (choice) =>
      (choice.kind === 'attribute' ||
        choice.kind === 'dynamicAttribute' ||
        choice.kind === 'function' ||
        choice.kind === 'contextual') &&
      choice.numeric,
  );

/**
 * Why `option` cannot be chosen here, as a sentence, or undefined when it
 * can (see DESIGN §1.3: the same rules for dynamic attributes and logic
 * blocks).
 */
export const logicOptionUnavailableReason = (
  intl: IntlShape,
  option: LogicOption,
  { writesConditions, choices }: LogicAvailabilityInputs,
): string | undefined => {
  switch (option) {
    case 'if':
    case 'ifNot':
      return writesConditions
        ? undefined
        : intl.formatMessage(logicMessages.noRulesUnavailable);
    case 'answers':
      return answerChoices(choices).length > 0
        ? undefined
        : intl.formatMessage(logicMessages.noAnswersUnavailable);
    case 'number':
    default:
      return numberChoices(choices).length > 0
        ? undefined
        : intl.formatMessage(logicMessages.noNumbersUnavailable);
  }
};

/** The first option that can be chosen here, for something new. */
export const firstAvailableLogicOption = (
  intl: IntlShape,
  inputs: LogicAvailabilityInputs,
): LogicOption | undefined =>
  LOGIC_OPTIONS.find(
    (option) =>
      logicOptionUnavailableReason(intl, option, inputs) === undefined,
  );

export const isLogicOption = (value: unknown): value is LogicOption =>
  LOGIC_OPTIONS.some((option) => option === value);
