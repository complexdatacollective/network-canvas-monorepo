import { isRecord, readOwnProperty, valueAtPath } from '@codaco/shared-consts';

import { dynamicValueNamesIn } from '../../localization/dynamicValueMessages.ts';
import { codebookOwnerOf, textOwnersOf } from '../../utils/textOwners.ts';
import {
  codebookDefinitionsOf,
  codebookTextOf,
  definitionKeysIn,
  type DynamicAttributeOwner,
  dynamicAttributesShownBy,
  isDefaultNodeLabel,
  LABEL_DEFINITION_KEY,
  valueNamesReadThrough,
} from './dynamic-attributes.ts';
import { parseDynamicValueName } from './dynamic-value-names.ts';
import { functionsContextOf } from './dynamic-values.ts';

type Path = (string | number)[];

type DynamicAttributeProblem = Readonly<{ path: Path; message: string }>;

/**
 * A codebook entity type (a node type, an edge type or the participant),
 * whose definitions are its dynamic attributes and, for a node type, its
 * Label: each one line of text, which reads the entity itself, named by
 * `definitionOwner.self`.
 */
type CodebookOwner = Readonly<{
  path: Path;
  definitions: Readonly<Record<string, unknown>>;
  /** How the owner's text names its definitions (`DynamicAttributeOwner`). */
  definitionOwner: DynamicAttributeOwner;
  /** The owner's conditions, by id, as the protocol stores them. */
  conditions: unknown;
}>;

const codebookOwnersOf = (
  protocol: Readonly<{ codebook: unknown; stages: readonly unknown[] }>,
): CodebookOwner[] =>
  textOwnersOf(protocol).flatMap((path): CodebookOwner[] => {
    const entityType = codebookOwnerOf(path);
    const owner = valueAtPath(protocol, path);
    if (entityType === undefined || !isRecord(owner)) return [];
    return [
      {
        path: [...path],
        definitions: codebookDefinitionsOf(owner),
        definitionOwner: {
          self: entityType.entity,
          functions: functionsContextOf(owner.functions) ?? {},
        },
        conditions: owner.conditions,
      },
    ];
  });

const SHOWS_ITSELF =
  'A dynamic attribute cannot show itself. Remove it from its own value.';
const SHOWS_ITSELF_THROUGH =
  'This dynamic attribute shows another dynamic attribute that shows it. A dynamic attribute cannot show itself, either directly or through another dynamic attribute.';

/**
 * Why `message`, the text of the definition `key` of an owner, would never
 * finish being shown, or undefined when it would: it shows the definition
 * itself, or another of the owner's definitions that shows it, directly or
 * through others (`dynamicAttributesShownBy`), the Label and the values
 * that the owner's functions read included.
 */
const showsItselfProblem = (
  key: string,
  message: string,
  definitions: Readonly<Record<string, unknown>>,
  definitionOwner: DynamicAttributeOwner,
): string | undefined => {
  const shown = definitionKeysIn(dynamicValueNamesIn(message), definitionOwner);
  if (shown.includes(key)) return SHOWS_ITSELF;
  return shown.some((other) =>
    dynamicAttributesShownBy(other, definitions, definitionOwner).has(key),
  )
    ? SHOWS_ITSELF_THROUGH
    : undefined;
};

const LABEL_ASKS_PARTICIPANT =
  'The Label cannot use logic whose rules ask whether the node is the participant. The Label is shown wherever the node appears, and whether a node is the participant is known only in a Family Pedigree stage’s person form.';

/**
 * Whether `message`, the text of a node type's Label, uses a condition with
 * a rule that asks whether the node is the participant (`ParticipantRule`),
 * directly or through the dynamic attributes and functions it shows
 * (`valueNamesReadThrough`). A Label is read wherever its node appears, and
 * never knows whether the node is the participant.
 */
const labelAsksParticipant = (message: string, owner: CodebookOwner): boolean =>
  valueNamesReadThrough(
    dynamicValueNamesIn(message),
    owner.definitions,
    owner.definitionOwner,
  ).some((name) => {
    const parsed = parseDynamicValueName(name);
    if (parsed?.kind !== 'condition' || !isRecord(owner.conditions)) {
      return false;
    }
    const condition = readOwnProperty(owner.conditions, parsed.conditionId);
    return (
      isRecord(condition) &&
      Array.isArray(condition.rules) &&
      condition.rules.some(
        (rule) => isRecord(rule) && rule.type === 'participant',
      )
    );
  });

/**
 * The problems of the definitions of a codebook entity type: the text of
 * a dynamic attribute or of a node type's own Label that shows itself, in
 * any language. The default Label is Network Canvas's wording, which reads
 * none of its owner's definitions. A node type's own Label may not ask
 * whether the node is the participant (`labelAsksParticipant`). Everything
 * else about the text (what it may show, its inline logic, its languages)
 * is checked as any text's is.
 */
const codebookDefinitionProblems = (
  owner: CodebookOwner,
): DynamicAttributeProblem[] =>
  Object.entries(owner.definitions).flatMap(
    ([key, definition]): DynamicAttributeProblem[] => {
      if (
        key === LABEL_DEFINITION_KEY &&
        isDefaultNodeLabel({ label: definition })
      ) {
        return [];
      }
      const textPath =
        key === LABEL_DEFINITION_KEY
          ? [...owner.path, LABEL_DEFINITION_KEY]
          : [...owner.path, 'dynamicAttributes', key, 'text'];
      return Object.entries(codebookTextOf(definition)).flatMap(
        ([locale, message]): DynamicAttributeProblem[] => {
          const path = [...textPath, locale];
          const problem = showsItselfProblem(
            key,
            message,
            owner.definitions,
            owner.definitionOwner,
          );
          const asksParticipant =
            key === LABEL_DEFINITION_KEY &&
            labelAsksParticipant(message, owner);
          return [
            ...(problem === undefined ? [] : [{ path, message: problem }]),
            ...(asksParticipant
              ? [{ path, message: LABEL_ASKS_PARTICIPANT }]
              : []),
          ];
        },
      );
    },
  );

/**
 * Every problem with the dynamic attributes of the protocol's codebook
 * entity types, a node type's own Label among them: the text of one that
 * shows itself, directly, through the text of the type's other definitions,
 * or through the values that the type's functions read. Its text is
 * otherwise checked as any text is: what it shows by
 * `findDynamicValueProblems`, at the `codebookDefinition` site of its entity
 * type, and its languages as any text's are. A codebook entity type's
 * dynamic attributes are never refused for being unused: text anywhere in
 * the protocol may show them.
 */
export const findDynamicAttributeProblems = (
  protocol: Readonly<{ codebook: unknown; stages: readonly unknown[] }>,
): DynamicAttributeProblem[] =>
  codebookOwnersOf(protocol).flatMap(codebookDefinitionProblems);
