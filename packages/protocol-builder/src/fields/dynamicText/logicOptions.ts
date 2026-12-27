import { defineMessages, type IntlShape } from '@codaco/app-i18n/messages';

import type { DynamicValueChoice } from '../../localization/dynamicValueCatalog.ts';

/**
 * What the cases of conditional text, of a conditional section or of a
 * dynamic attribute can depend on: rules of their own, the answer to one
 * attribute, or a number. Whether the rules of a case are to be met or not
 * met belongs to that case.
 */
export type LogicKind = 'rules' | 'answers' | 'number';

const LOGIC_KINDS: readonly LogicKind[] = ['rules', 'answers', 'number'];

export const isLogicKind = (value: unknown): value is LogicKind =>
  LOGIC_KINDS.some((kind) => kind === value);

/** What the cases choose: a word or phrase in a sentence, or content. */
export type LogicSubject = 'wording' | 'content';

export const logicMessages = defineMessages({
  logicLabel: {
    id: 'protocolBuilder.logic.logicLabel',
    defaultMessage: 'Cases depend on',
    description:
      'Label of the control where a researcher chooses what decides which case of conditional text, of a conditional section or of a dynamic attribute applies: rules, the answer to one question, or a number. The choices are “Rules”, “An answer” and “A number”.',
  },
  kindRules: {
    id: 'protocolBuilder.logic.kindRules',
    defaultMessage: 'Rules',
    description:
      'Choice in the “Cases depend on” control: each case has rules about the answers, and applies when they are met.',
  },
  kindAnswer: {
    id: 'protocolBuilder.logic.kindAnswer',
    defaultMessage: 'An answer',
    description:
      'Choice in the “Cases depend on” control: there is a case for each answer to one question.',
  },
  kindNumber: {
    id: 'protocolBuilder.logic.kindNumber',
    defaultMessage: 'A number',
    description:
      'Choice in the “Cases depend on” control: there is a case for a singular number and a case for a plural number.',
  },
  rulesWordingDescription: {
    id: 'protocolBuilder.logic.rulesWordingDescription',
    defaultMessage:
      'Show different words when rules about the answers are met.',
    description:
      'Explains the choice “Rules” in the “Cases depend on” control, for conditional text: words inside a sentence that change with the case.',
  },
  answerWordingDescription: {
    id: 'protocolBuilder.logic.answerWordingDescription',
    defaultMessage: 'Show different words for each answer to one question.',
    description:
      'Explains the choice “An answer” in the “Cases depend on” control, for conditional text: words inside a sentence that change with the case.',
  },
  numberWordingDescription: {
    id: 'protocolBuilder.logic.numberWordingDescription',
    defaultMessage: 'Show singular or plural words for a number.',
    description:
      'Explains the choice “A number” in the “Cases depend on” control, for conditional text: words inside a sentence that change with the case.',
  },
  rulesContentDescription: {
    id: 'protocolBuilder.logic.rulesContentDescription',
    defaultMessage:
      'Show different content when rules about the answers are met.',
    description:
      'Explains the choice “Rules” in the “Cases depend on” control, for a conditional section: paragraphs or questions that are shown only in some cases.',
  },
  answerContentDescription: {
    id: 'protocolBuilder.logic.answerContentDescription',
    defaultMessage: 'Show different content for each answer to one question.',
    description:
      'Explains the choice “An answer” in the “Cases depend on” control, for a conditional section: paragraphs or questions that are shown only in some cases.',
  },
  numberContentDescription: {
    id: 'protocolBuilder.logic.numberContentDescription',
    defaultMessage: 'Show different content for singular and plural numbers.',
    description:
      'Explains the choice “A number” in the “Cases depend on” control, for a conditional section: paragraphs or questions that are shown only in some cases.',
  },
  noRulesUnavailable: {
    id: 'protocolBuilder.logic.noRulesUnavailable',
    defaultMessage:
      'Rules cannot be used here, because there is no participant, node or edge for them to test.',
    description:
      'Why “Rules” cannot be chosen in the “Cases depend on” control: the text is shown where there is no participant, node or edge that a rule could test.',
  },
  noAnswersUnavailable: {
    id: 'protocolBuilder.logic.noAnswersOrCasesUnavailable',
    defaultMessage:
      'No categorical, ordinal or Boolean attribute, and no contextual attribute with cases, can be used here.',
    description:
      'Why “An answer” cannot be chosen in the “Cases depend on” control: no attribute with a fixed set of answers, and no contextual attribute with cases (a value that Network Canvas supplies, such as whether a person is the participant), is available where the text is shown.',
  },
  noNumbersUnavailable: {
    id: 'protocolBuilder.logic.noNumbersUnavailable',
    defaultMessage: 'No number attribute can be used here.',
    description:
      'Why “A number” cannot be chosen in the “Cases depend on” control: no number attribute is available where the text is shown.',
  },
  emptyCase: {
    id: 'protocolBuilder.logicBlock.emptyBranch',
    defaultMessage: 'Nothing is shown',
    description:
      'Shown beside the caption of a case of a conditional section that has no content: in that case, the participant sees nothing in its place.',
  },
});

const KIND_MESSAGES = {
  rules: {
    label: logicMessages.kindRules,
    wording: logicMessages.rulesWordingDescription,
    content: logicMessages.rulesContentDescription,
  },
  answers: {
    label: logicMessages.kindAnswer,
    wording: logicMessages.answerWordingDescription,
    content: logicMessages.answerContentDescription,
  },
  number: {
    label: logicMessages.kindNumber,
    wording: logicMessages.numberWordingDescription,
    content: logicMessages.numberContentDescription,
  },
} as const;

/** What decides which kinds of logic a place can have. */
type LogicAvailabilityInputs = Readonly<{
  /** Whether conditions can be written here (see `writesConditions`). */
  writesConditions: boolean;
  /** What text here can show. */
  choices: readonly DynamicValueChoice[];
}>;

/**
 * The values whose answers text here can choose by: categorical, ordinal and
 * Boolean attributes and dynamic attributes, the node type of a node, and the
 * Boolean and categorical contextual values of built-in wording.
 */
export const answerChoices = (
  choices: readonly DynamicValueChoice[],
): DynamicValueChoice[] =>
  choices.filter(
    (choice) =>
      (choice.kind === 'attribute' ||
        choice.kind === 'dynamicAttribute' ||
        choice.kind === 'contextualAttribute' ||
        choice.kind === 'contextual') &&
      choice.refusal === undefined &&
      choice.options.length > 0,
  );

/**
 * What the attribute list of “An answer” contains: the values that can be chosen
 * (`answerChoices`), and the node type of a node where it cannot be used, which
 * is listed with the reason. The interview language is not listed, because it
 * never has cases.
 */
export const listedAnswerChoices = (
  choices: readonly DynamicValueChoice[],
): DynamicValueChoice[] => [
  ...answerChoices(choices),
  ...choices.filter(
    ({ kind, variableId, refusal }) =>
      kind === 'contextualAttribute' &&
      variableId === 'nodeType' &&
      refusal !== undefined,
  ),
];

/**
 * The numbers text here can choose by: number attributes and dynamic
 * attributes, the node number of a node, the uses of functions whose result is a
 * number (such as Number of nodes), and the contextual numbers of built-in wording (such as the
 * minimum number of nodes).
 */
export const numberChoices = (
  choices: readonly DynamicValueChoice[],
): DynamicValueChoice[] =>
  choices.filter(
    (choice) =>
      (choice.kind === 'attribute' ||
        choice.kind === 'dynamicAttribute' ||
        choice.kind === 'function' ||
        choice.kind === 'contextualAttribute' ||
        choice.kind === 'contextual') &&
      choice.numeric,
  );

/** Why `kind` cannot be chosen here, or undefined when it can. */
const unavailableReason = (
  kind: LogicKind,
  { writesConditions, choices }: LogicAvailabilityInputs,
) => {
  switch (kind) {
    case 'rules':
      return writesConditions ? undefined : logicMessages.noRulesUnavailable;
    case 'answers':
      return answerChoices(choices).length > 0
        ? undefined
        : logicMessages.noAnswersUnavailable;
    case 'number':
    default:
      return numberChoices(choices).length > 0
        ? undefined
        : logicMessages.noNumbersUnavailable;
  }
};

/**
 * The kinds of logic as a control offers them: each with what it does, or
 * why it cannot be chosen here. The one chosen already (`current`) can be.
 */
export const logicKindChoices = (
  intl: IntlShape,
  subject: LogicSubject,
  inputs: LogicAvailabilityInputs,
  current?: LogicKind,
) =>
  LOGIC_KINDS.map((kind) => {
    const unavailable =
      kind === current ? undefined : unavailableReason(kind, inputs);
    return {
      value: kind,
      label: intl.formatMessage(KIND_MESSAGES[kind].label),
      description: intl.formatMessage(
        unavailable ?? KIND_MESSAGES[kind][subject],
      ),
      disabled: unavailable !== undefined,
    };
  });

/** The first kind that can be chosen here, for something new. */
export const firstAvailableLogicKind = (
  inputs: LogicAvailabilityInputs,
): LogicKind | undefined =>
  LOGIC_KINDS.find((kind) => unavailableReason(kind, inputs) === undefined);
