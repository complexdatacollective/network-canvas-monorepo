import { createMessageError, defineMessages } from '@codaco/app-i18n/messages';
import {
  codebookDefinitionsOf,
  dynamicAttributeValueNames,
  findDynamicAttributeProblems,
  isBlankMessage,
  LABEL_DEFINITION_KEY,
  parseDynamicValueName,
} from '@codaco/protocol-validation';

import type { CodebookSubject } from '../protocol-context.ts';

const messages = defineMessages({
  showsItself: {
    id: 'protocolBuilder.dynamicAttributeProblem.showsItself',
    defaultMessage:
      'A dynamic attribute cannot show itself, either directly or through another dynamic attribute.',
    description:
      'Shown under the value of a dynamic attribute, or of a node type’s label, whose wording shows that same dynamic attribute, either directly or through the wording of another dynamic attribute that shows it. A dynamic attribute is a value that the codebook defines for a node type, an edge type or the participant; every node type has one called Label.',
  },
  valueRequired: {
    id: 'protocolBuilder.dynamicAttributeProblem.valueRequired',
    defaultMessage: 'Enter a value.',
    description:
      'Shown under the value of a dynamic attribute when it is empty in every language.',
  },
  labelRequired: {
    id: 'protocolBuilder.dynamicAttributeProblem.labelRequired',
    defaultMessage: 'Enter the label, or use the default label.',
    description:
      'Shown under the editor of a node type’s own label when it is empty in every language. “Use the default label” is the button that gives the node type the label that Network Canvas provides.',
  },
  rulesRequired: {
    id: 'protocolBuilder.dynamicAttributeProblem.rulesRequired',
    defaultMessage:
      'Each “If” needs at least one rule. Select the logic to open its settings, then add a rule or delete the logic.',
    description:
      'Shown under the value of a dynamic attribute, or of a node type’s label, that contains logic with an “If” that has no rules. Logic is wording that changes with the participant’s answers; selecting it opens its settings, where rules are added. “Delete logic” is a button in those settings.',
  },
  labelProblem: {
    id: 'protocolBuilder.dynamicAttributeProblem.labelProblem',
    defaultMessage: 'Label of {type} nodes: {problem}',
    description:
      'Names a problem with the label of a node type, in the list of problems of the node type editor. type is the name of the node type, such as “Person”. problem is a whole sentence saying what is wrong.',
  },
  dynamicAttributeProblem: {
    id: 'protocolBuilder.dynamicAttributeProblem.dynamicAttributeProblem',
    defaultMessage:
      '{entity, select, node {Dynamic attribute “{name}” of {type} nodes: {problem}} edge {Dynamic attribute “{name}” of {type} edges: {problem}} other {Dynamic attribute “{name}” of the participant: {problem}}}',
    description:
      'Names a problem with one dynamic attribute, in the list of problems of the codebook editor. entity is node, edge or ego (the participant). name is the dynamic attribute’s name; type is the name of the node or edge type, such as “Person” or “Friends”. problem is a whole sentence saying what is wrong.',
  },
});

/**
 * A problem with one of a codebook entity type's definitions (its Label, or
 * one of its dynamic attributes): the definition's key (`LABEL_DEFINITION_KEY`
 * or the dynamic attribute's id), the language whose wording has it (absent
 * for text that has no wording in any language), and the sentence for it,
 * encoded (`createMessageError`).
 */
export type CodebookDefinitionProblem = Readonly<{
  key: string;
  locale?: string;
  message: string;
}>;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** The text of a definition as it is stored, or undefined for the default Label. */
const textOf = (
  key: string,
  definition: unknown,
): Readonly<Record<string, unknown>> | undefined => {
  if (key === LABEL_DEFINITION_KEY) {
    return isRecord(definition) ? definition : undefined;
  }
  return isRecord(definition) && isRecord(definition.text)
    ? definition.text
    : {};
};

/**
 * The definitions of one codebook entity type whose text has no wording in
 * any language: a dynamic attribute's value, or a node type's own Label
 * (never the default). The protocol refuses such text, so the editors refuse
 * to keep it and say what to do instead.
 */
const blankDefinitionProblems = (
  entityDefinition: unknown,
): CodebookDefinitionProblem[] =>
  Object.entries(codebookDefinitionsOf(entityDefinition)).flatMap(
    ([key, definition]): CodebookDefinitionProblem[] => {
      const text = textOf(key, definition);
      if (text === undefined) return [];
      const hasWording = Object.values(text).some(
        (message) => typeof message === 'string' && !isBlankMessage(message),
      );
      if (hasWording) return [];
      return [
        {
          key,
          message: createMessageError(
            key === LABEL_DEFINITION_KEY
              ? messages.labelRequired
              : messages.valueRequired,
          ),
        },
      ];
    },
  );

/** The ids of the conditions of an entity type that have no rules. */
const conditionsWithoutRules = (
  entityDefinition: Readonly<Record<string, unknown>>,
): ReadonlySet<string> => {
  const { conditions } = entityDefinition;
  if (!isRecord(conditions)) return new Set();
  return new Set(
    Object.entries(conditions).flatMap(([id, condition]) =>
      isRecord(condition) &&
      (!Array.isArray(condition.rules) || condition.rules.length === 0)
        ? [id]
        : [],
    ),
  );
};

/**
 * The definitions whose text, in any language, has an “If” whose condition
 * has no rules. The Logic tool creates an “If” without rules, and the
 * protocol refuses a condition that has none.
 */
const rulelessConditionProblems = (
  entityDefinition: Readonly<Record<string, unknown>>,
): CodebookDefinitionProblem[] => {
  const ruleless = conditionsWithoutRules(entityDefinition);
  if (ruleless.size === 0) return [];
  return Object.entries(codebookDefinitionsOf(entityDefinition)).flatMap(
    ([key, definition]): CodebookDefinitionProblem[] =>
      dynamicAttributeValueNames(definition).some((name) => {
        const parsed = parseDynamicValueName(name);
        return parsed?.kind === 'condition' && ruleless.has(parsed.conditionId);
      })
        ? [{ key, message: createMessageError(messages.rulesRequired) }]
        : [],
  );
};

/**
 * The definitions whose wording shows itself, directly or through the type's
 * other definitions (`findDynamicAttributeProblems`), by key and language.
 */
const selfShowingProblems = (
  subject: CodebookSubject,
  entityDefinition: Readonly<Record<string, unknown>>,
): CodebookDefinitionProblem[] => {
  const codebook =
    subject.entity === 'ego'
      ? { ego: entityDefinition }
      : { [subject.entity]: { [subject.type]: entityDefinition } };
  const ownerLength = subject.entity === 'ego' ? 2 : 3;
  return findDynamicAttributeProblems({ codebook, stages: [] }).flatMap(
    ({ path }): CodebookDefinitionProblem[] => {
      const rest = path.slice(ownerLength);
      const message = createMessageError(messages.showsItself);
      if (rest[0] === LABEL_DEFINITION_KEY && typeof rest[1] === 'string') {
        return [{ key: LABEL_DEFINITION_KEY, locale: rest[1], message }];
      }
      if (
        rest[0] === 'dynamicAttributes' &&
        typeof rest[1] === 'string' &&
        typeof rest[3] === 'string'
      ) {
        return [{ key: rest[1], locale: rest[3], message }];
      }
      return [];
    },
  );
};

/**
 * The problems of the definitions of one codebook entity type, read from
 * `entityDefinition` as it is being edited: text that has no wording in any
 * language, text with an “If” that has no rules (both said under the
 * definition's value, so under no language), and the wording of a Label or
 * a dynamic attribute that shows itself, directly or through the type's
 * other definitions (`findDynamicAttributeProblems`). Everything else about
 * the wording is said by its editor, as for any text.
 */
export const codebookDefinitionProblems = (
  subject: CodebookSubject,
  entityDefinition: unknown,
): CodebookDefinitionProblem[] => {
  if (!isRecord(entityDefinition)) return [];
  return [
    ...blankDefinitionProblems(entityDefinition),
    ...rulelessConditionProblems(entityDefinition),
    ...selfShowingProblems(subject, entityDefinition),
  ];
};

/**
 * A problem of a definition, named by what it belongs to, for a list of
 * problems that is not beside the definition: the Label of a node type, or a
 * dynamic attribute by its name under its entity type. Encoded, so that it
 * is read in the language of the interface where it is shown.
 */
export const namedCodebookDefinitionProblem = ({
  subject,
  typeName,
  entityDefinition,
  problem,
}: Readonly<{
  subject: CodebookSubject;
  /** The node or edge type's name; not read for the participant. */
  typeName: string;
  entityDefinition: unknown;
  problem: CodebookDefinitionProblem;
}>): string => {
  // Encoded words are read in the language of the interface where the
  // problem is shown.
  const sentence = { messageError: problem.message };
  if (problem.key === LABEL_DEFINITION_KEY) {
    return createMessageError(messages.labelProblem, {
      type: typeName,
      problem: sentence,
    });
  }
  const dynamicAttributes = isRecord(entityDefinition)
    ? entityDefinition.dynamicAttributes
    : undefined;
  const definition = isRecord(dynamicAttributes)
    ? dynamicAttributes[problem.key]
    : undefined;
  const name =
    isRecord(definition) && typeof definition.name === 'string'
      ? definition.name
      : '';
  return createMessageError(messages.dynamicAttributeProblem, {
    entity: subject.entity,
    name,
    type: typeName,
    problem: sentence,
  });
};
