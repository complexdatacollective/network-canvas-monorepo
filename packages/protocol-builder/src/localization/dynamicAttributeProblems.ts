import {
  createMessageError,
  defineMessages,
  type MessageDescriptor,
} from '@codaco/app-i18n/messages';
import {
  type Codebook,
  definitionReads,
  type DynamicAttributeProblemCode,
  findDynamicAttributeProblems,
  isBlankMessage,
  labelRef,
  parseDynamicValueName,
  readsReachedFrom,
  valueNamesIn,
} from '@codaco/protocol-validation';

import { codebookWithOwner, recordOf } from '../codebook/codebookOwners.ts';
import type { CodebookSubject } from '../protocol-context.ts';

const messages = defineMessages({
  labelShowsItself: {
    id: 'protocolBuilder.dynamicAttributeProblem.labelShowsItself',
    defaultMessage: 'The label cannot show itself.',
    description:
      'Shown under the label of a node type in the node type editor when the wording of the label shows that same label.',
  },
  labelRequired: {
    id: 'protocolBuilder.dynamicAttributeProblem.labelRequired',
    defaultMessage: 'Enter the label.',
    description:
      'Shown under the label of a node type in the node type editor when it is empty in every language.',
  },
  rulesRequired: {
    id: 'protocolBuilder.dynamicAttributeProblem.labelRulesRequired',
    defaultMessage:
      'Each “If” in the conditional text needs at least one rule. Select the conditional text to open its settings, then add a rule or delete the conditional text.',
    description:
      'Shown under the label of a node type when it contains conditional text with an “If” that has no rules. Conditional text is wording that changes with the participant’s answers; selecting it opens its settings, where rules are added.',
  },
  labelProblem: {
    id: 'protocolBuilder.dynamicAttributeProblem.labelProblem',
    defaultMessage: 'Label of {type} nodes: {problem}',
    description:
      'Names a problem with the label of a node type, in the list of problems of the node type editor. type is the name of the node type, such as “Person”. problem is a whole sentence saying what is wrong.',
  },
  dynamicAttributeProblem: {
    id: 'protocolBuilder.dynamicAttributeProblem.ownedProblem',
    defaultMessage:
      '{entity, select, node {Dynamic attribute “{name}” of {type} nodes: {problem}} edge {Dynamic attribute “{name}” of {type} edges: {problem}} ego {Dynamic attribute “{name}” of the participant: {problem}} other {Dynamic attribute “{name}” of the interview: {problem}}}',
    description:
      'Names a problem with one dynamic attribute, in the list of problems of the codebook editor. entity is node, edge, ego (the participant) or interview. name is the dynamic attribute’s name; type is the name of the node or edge type, such as “Person” or “Friends”. problem is a whole sentence saying what is wrong.',
  },
});

/**
 * What is wrong with a dynamic attribute, by the code of the problem. The
 * sentences follow the name of the dynamic attribute, which is “it”.
 */
const problemMessages = defineMessages({
  valueMissing: {
    id: 'protocolBuilder.dynamicAttributeProblem.valueMissing',
    defaultMessage: 'Part of its value has not been chosen.',
    description:
      'Says what is wrong with a dynamic attribute, after its name: its value, or one of the values that it can have, is empty.',
  },
  valueUnknown: {
    id: 'protocolBuilder.dynamicAttributeProblem.valueUnknown',
    defaultMessage: 'It uses an attribute or a function that no longer exists.',
    description: 'Says what is wrong with a dynamic attribute, after its name.',
  },
  valueOutOfScope: {
    id: 'protocolBuilder.dynamicAttributeProblem.valueOutOfScope',
    defaultMessage: 'It uses an attribute that is not available to it.',
    description:
      'Says what is wrong with a dynamic attribute, after its name: it reads an attribute of something other than its own node, edge or participant, or of the interview.',
  },
  valueType: {
    id: 'protocolBuilder.dynamicAttributeProblem.valueType',
    defaultMessage: 'It uses a value of the wrong type.',
    description:
      'Says what is wrong with a dynamic attribute, after its name: for example, its type is Number and its value is a Text attribute.',
  },
  valueIsLabel: {
    id: 'protocolBuilder.dynamicAttributeProblem.valueIsLabel',
    defaultMessage: 'It uses a label, which a dynamic attribute cannot use.',
    description:
      'Says what is wrong with a dynamic attribute, after its name. A label is what a node shows during the interview.',
  },
  cycle: {
    id: 'protocolBuilder.dynamicAttributeProblem.cycle',
    defaultMessage:
      'It cannot use itself, either directly or through another dynamic attribute.',
    description:
      'Says what is wrong with a dynamic attribute, after its name: its value depends on its own value.',
  },
  optionUnknown: {
    id: 'protocolBuilder.dynamicAttributeProblem.optionUnknown',
    defaultMessage: 'It uses an option that no longer exists.',
    description:
      'Says what is wrong with a Categorical dynamic attribute, after its name: one of the values that it can have is an option that has been deleted.',
  },
  conditionUnknown: {
    id: 'protocolBuilder.dynamicAttributeProblem.conditionUnknown',
    defaultMessage: 'It uses rules that no longer exist.',
    description: 'Says what is wrong with a dynamic attribute, after its name.',
  },
  ruleInvalid: {
    id: 'protocolBuilder.dynamicAttributeProblem.ruleInvalid',
    defaultMessage: 'One of its rules is incomplete or not valid.',
    description: 'Says what is wrong with a dynamic attribute, after its name.',
  },
  functionInvalid: {
    id: 'protocolBuilder.dynamicAttributeProblem.functionInvalid',
    defaultMessage: 'One of its functions is incomplete or not valid.',
    description: 'Says what is wrong with a dynamic attribute, after its name.',
  },
  encryptedControl: {
    id: 'protocolBuilder.dynamicAttributeProblem.encryptedControl',
    defaultMessage:
      'One of its functions uses an encrypted attribute to decide what it reads.',
    description:
      'Says what is wrong with a dynamic attribute, after its name: an encrypted attribute can be a value that a function reads, but it cannot be a parameter that decides what the function reads, such as the number of letters to take.',
  },
}) satisfies Record<DynamicAttributeProblemCode, MessageDescriptor>;

/**
 * A problem with one of the definitions of a codebook owner: which one, the
 * node type's Label (`'label'`) or a dynamic attribute by its id, and the
 * sentence for it, encoded (`createMessageError`).
 */
export type CodebookDefinitionProblem = Readonly<{
  definition: string;
  message: string;
}>;

/** What is wrong with a node type's Label, besides what its editor says. */
const labelProblems = (
  type: string,
  ownerDefinition: Readonly<Record<string, unknown>>,
  codebook: Readonly<Codebook>,
): CodebookDefinitionProblem[] => {
  if (!Object.hasOwn(ownerDefinition, 'label')) return [];
  const { label } = ownerDefinition;
  const conditions = recordOf(ownerDefinition.conditions);
  const hasWording = Object.values(recordOf(label)).some(
    (message) => typeof message === 'string' && !isBlankMessage(message),
  );
  const lacksRules = valueNamesIn(label).some((name) => {
    const parsed = parseDynamicValueName(name);
    if (
      parsed?.kind !== 'condition' ||
      !Object.hasOwn(conditions, parsed.conditionId)
    ) {
      return false;
    }
    const { rules } = recordOf(conditions[parsed.conditionId]);
    return !Array.isArray(rules) || rules.length === 0;
  });
  const showsItself = readsReachedFrom(
    codebook,
    definitionReads(codebook, labelRef(type)),
  ).some(
    (read) =>
      read.kind === 'definition' &&
      read.ref.kind === 'label' &&
      'type' in read.ref.owner &&
      read.ref.owner.type === type,
  );
  return [
    ...(hasWording ? [] : [messages.labelRequired]),
    ...(lacksRules ? [messages.rulesRequired] : []),
    ...(showsItself ? [messages.labelShowsItself] : []),
  ].map((message) => ({
    definition: 'label',
    message: createMessageError(message),
  }));
};

/**
 * The problems of the definitions of one codebook owner, read from
 * `ownerDefinition` as it is being edited, in the codebook that it belongs to:
 * a Label that has no wording in any language, that has an “If” without rules,
 * or that shows itself; and everything that the schema refuses in a dynamic
 * attribute (`findDynamicAttributeProblems`). Everything else about the
 * wording of a Label is said by its editor, as for any text.
 */
export const codebookDefinitionProblems = (
  subject: CodebookSubject,
  ownerDefinition: Readonly<Record<string, unknown>>,
  codebook: Readonly<Codebook> | undefined,
): CodebookDefinitionProblem[] => {
  const edited = codebookWithOwner(codebook, subject, ownerDefinition);
  return [
    ...(subject.entity === 'node'
      ? labelProblems(subject.type, ownerDefinition, edited)
      : []),
    ...Object.keys(recordOf(ownerDefinition.dynamicAttributes)).flatMap((id) =>
      findDynamicAttributeProblems(edited, subject, id).map(({ code }) => ({
        definition: id,
        message: createMessageError(problemMessages[code]),
      })),
    ),
  ];
};

/**
 * A problem of a definition, named by what it belongs to, for a list of
 * problems that is not beside the definition: the Label of a node type, or a
 * dynamic attribute by its name under its owner. Encoded, so that it is read
 * in the language of the interface where it is shown.
 */
export const namedCodebookDefinitionProblem = ({
  subject,
  typeName,
  ownerDefinition,
  problem,
}: Readonly<{
  subject: CodebookSubject;
  /** The node or edge type's name; not read for the others. */
  typeName: string;
  ownerDefinition: Readonly<Record<string, unknown>>;
  problem: CodebookDefinitionProblem;
}>): string => {
  const sentence = { messageError: problem.message };
  if (problem.definition === 'label') {
    return createMessageError(messages.labelProblem, {
      type: typeName,
      problem: sentence,
    });
  }
  const { name } = recordOf(
    recordOf(ownerDefinition.dynamicAttributes)[problem.definition],
  );
  return createMessageError(messages.dynamicAttributeProblem, {
    entity: subject.entity,
    name: typeof name === 'string' ? name : '',
    type: typeName,
    problem: sentence,
  });
};
