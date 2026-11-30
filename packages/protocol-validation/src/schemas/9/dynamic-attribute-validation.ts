import { isRecord, valueAtPath } from '@codaco/shared-consts';

import { localesShowingDynamicAttribute } from '../../localization/dynamicAttributeLocales.ts';
import { dynamicValueNamesIn } from '../../localization/dynamicValueMessages.ts';
import { getLocaleMetadata } from '../../localization/localeMetadata.ts';
import type { Logic } from '../../localization/logic.ts';
import { messageStructure } from '../../localization/messageStructure.ts';
import { resolveLocalizedString } from '../../localization/resolveLocalizedString.ts';
import { ownTextNames } from '../../utils/ownTextNames.ts';
import { codebookOwnerOf, textOwnersOf } from '../../utils/textOwners.ts';
import { isOwnTextOf, textPlaceOf } from '../../utils/textPlace.ts';
import {
  codebookDefinitionsOf,
  codebookTextOf,
  definitionKeysIn,
  type DynamicAttributeOwner,
  DynamicAttributeSchema,
  dynamicAttributesShownBy,
  type DynamicAttributeVersion,
  dynamicAttributeVersions,
  isDefaultNodeLabel,
  LABEL_DEFINITION_KEY,
  logicOfDynamicAttribute,
  NUMBER_WORDING_COUNT,
} from './dynamic-attributes.ts';
import {
  dynamicValueNameFor,
  parseDynamicValueName,
} from './dynamic-value-names.ts';
import {
  functionsContextOf,
  stageDynamicValueContext,
} from './dynamic-value-validation.ts';
import {
  CASED_VARIABLE_TYPES,
  type DynamicValueSiteContext,
  dynamicValueStatus,
  NUMERIC_VARIABLE_TYPES,
} from './dynamic-values.ts';
import { nodeLabelValueContext } from './node-label.ts';

type Path = (string | number)[];

type DynamicAttributeProblem = Readonly<{
  path: Path;
  message: string;
  /**
   * What a host may need to explain the problem in its own words: for a
   * version without wording (`VERSION_WITHOUT_WORDING`), the rule and the
   * language that needs the wording.
   */
  params?: Readonly<{ rule: string; locale: string }>;
}>;

/**
 * LEGACY(W3-E): the rule that a version's wording of a stage's own dynamic
 * attribute is in each language in which the dynamic attribute is shown, or
 * in the language that it falls back to, as the issue of a version without
 * it carries the rule.
 */
export const VERSION_WITHOUT_WORDING = 'versionWithoutWording';

type TextHit = Readonly<{
  path: Path;
  value: Readonly<Record<string, string>>;
}>;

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
}>;

/**
 * LEGACY(W3-E): a stage or a node type's own label, whose dynamic attributes
 * are used only by its own text.
 */
type LegacyOwner = Readonly<{
  path: Path;
  /** How a problem names the owner: "on this stage", "in this label". */
  where: string;
  conditions: unknown;
  definitions: Readonly<Record<string, unknown>>;
  context: DynamicValueSiteContext;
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
      },
    ];
  });

const legacyOwnersOf = (
  protocol: Readonly<{ codebook: unknown; stages: readonly unknown[] }>,
): LegacyOwner[] =>
  textOwnersOf(protocol).flatMap((path): LegacyOwner[] => {
    const owner = valueAtPath(protocol, path);
    if (
      codebookOwnerOf(path) !== undefined ||
      !isRecord(owner) ||
      !isRecord(owner.dynamicAttributes)
    ) {
      return [];
    }
    if (path[0] === 'stages') {
      return [
        {
          path: [...path],
          where: 'on this stage',
          conditions: owner.conditions,
          definitions: owner.dynamicAttributes,
          context: stageDynamicValueContext({
            codebook: protocol.codebook,
            stage: owner,
          }),
        },
      ];
    }
    const [, , nodeType] = path;
    if (typeof nodeType !== 'string') return [];
    return [
      {
        path: [...path],
        where: 'in this label',
        conditions: owner.conditions,
        definitions: owner.dynamicAttributes,
        context: nodeLabelValueContext({
          codebook: protocol.codebook,
          nodeType,
          conditions: owner.conditions,
          dynamicAttributes: owner.dynamicAttributes,
        }),
      },
    ];
  });

/** A protocol's languages, when it declares them as the schema requires. */
const localizationOf = (
  localization:
    | Readonly<{ defaultLocale?: unknown; locales?: unknown }>
    | undefined,
) => {
  const defaultLocale = localization?.defaultLocale;
  const locales = localization?.locales;
  if (typeof defaultLocale !== 'string' || !Array.isArray(locales)) {
    return undefined;
  }
  return {
    defaultLocale,
    locales: locales.filter(
      (locale): locale is string => typeof locale === 'string',
    ),
  };
};

/** The English name of a language, or its tag when it has none. */
const languageName = (locale: string): string => {
  try {
    return getLocaleMetadata(locale, 'en').label;
  } catch {
    return locale;
  }
};

/**
 * LEGACY(W3-E): the problems with the value whose answers or number a
 * stage's dynamic attribute reads. `versions` are the dynamic attribute's
 * (`dynamicAttributeVersions`). A value that the stage's text cannot read
 * is reported where the text shows the dynamic attribute.
 */
const valueProblems = (
  logic: Extract<Logic<unknown>, { kind: 'answers' | 'number' }>,
  versions: readonly DynamicAttributeVersion<unknown>[],
  context: DynamicValueSiteContext,
  path: Path,
): DynamicAttributeProblem[] => {
  const parsed = parseDynamicValueName(logic.value);
  const wanted =
    logic.kind === 'answers'
      ? 'Only a categorical, ordinal or Boolean attribute can have a different wording for each answer.'
      : 'Only a number or scalar attribute can have wording for singular or plural numbers.';
  const valuePath = [...path, 'value'];
  if (parsed?.kind !== 'attribute') {
    return [{ path: valuePath, message: wanted }];
  }
  const status = dynamicValueStatus(parsed, context, [], logic.value);
  if (status.status === 'unknown') {
    return [
      {
        path: valuePath,
        message: `This dynamic attribute ${status.problem}.`,
      },
    ];
  }
  if (status.status !== 'available') return [];
  const variables = context.variablesFor(parsed.role);
  const type =
    variables !== undefined && Object.hasOwn(variables, parsed.variableId)
      ? variables[parsed.variableId]?.type
      : undefined;
  const types =
    logic.kind === 'answers' ? CASED_VARIABLE_TYPES : NUMERIC_VARIABLE_TYPES;
  if (type === undefined || !types.has(type)) {
    return [{ path: valuePath, message: wanted }];
  }
  if (logic.kind !== 'answers') return [];
  const problems: DynamicAttributeProblem[] = [];
  const seen = new Set<string>();
  for (const { role, key: answer, keyPath } of versions) {
    if (role !== 'answer' || answer === undefined || keyPath === undefined)
      continue;
    const answerPath = [...path, ...keyPath];
    if (seen.has(answer)) {
      problems.push({
        path: answerPath,
        message: 'This answer already has a version.',
      });
    }
    seen.add(answer);
    const own = dynamicValueStatus(parsed, context, [answer], logic.value);
    if (own.status !== 'available') {
      problems.push({
        path: answerPath,
        message:
          'This version is for an answer that the attribute does not have.',
      });
    }
  }
  return problems;
};

const SHOWS_ITSELF =
  'A dynamic attribute cannot show itself. Remove it from its own text.';
const SHOWS_ITSELF_THROUGH =
  'This text shows a dynamic attribute whose text shows this dynamic attribute. A dynamic attribute cannot show itself, either directly or through another dynamic attribute.';
const LEGACY_SHOWS_ITSELF =
  'A dynamic attribute cannot show itself. Remove it from the wording of its own version.';
const LEGACY_SHOWS_ITSELF_THROUGH =
  'This wording shows a dynamic attribute whose wording shows this dynamic attribute. A dynamic attribute cannot show itself, either directly or through another dynamic attribute.';
const CONTAINS_LOGIC =
  'A version of a dynamic attribute cannot contain logic. Give the dynamic attribute a version for each case instead.';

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
  definitionOwner: DynamicAttributeOwner | undefined,
  { itself, through }: Readonly<{ itself: string; through: string }>,
): string | undefined => {
  const shown = definitionKeysIn(dynamicValueNamesIn(message), definitionOwner);
  if (shown.includes(key)) return itself;
  return shown.some((other) =>
    dynamicAttributesShownBy(other, definitions, definitionOwner).has(key),
  )
    ? through
    : undefined;
};

/**
 * The problems of the definitions of a codebook entity type: the text of
 * a dynamic attribute or of a node type's own Label that shows itself, in
 * any language. The default Label is Network Canvas's wording, which reads
 * none of its owner's definitions. Everything else about the text (what it
 * may show, its inline logic, its languages) is checked as any text's is.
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
          const problem = showsItselfProblem(
            key,
            message,
            owner.definitions,
            owner.definitionOwner,
            { itself: SHOWS_ITSELF, through: SHOWS_ITSELF_THROUGH },
          );
          return problem === undefined
            ? []
            : [{ path: [...textPath, locale], message: problem }];
        },
      );
    },
  );

/**
 * LEGACY(W3-E): the messages of a version of a stage's dynamic attribute,
 * each with its language.
 */
const versionMessages = (
  wording: unknown,
): readonly Readonly<{ at: string; message: string }>[] =>
  isRecord(wording)
    ? Object.entries(wording).flatMap(([at, message]) =>
        typeof message === 'string' ? [{ at, message }] : [],
      )
    : [];

/**
 * LEGACY(W3-E): the versions of a stage's dynamic attribute whose wording
 * contains logic: a choice between versions inside one version, which the
 * dynamic attribute's own logic makes instead. Number wording is one plural
 * message on the number it is worded for, which may contain no other
 * choice.
 */
const logicProblems = (
  versions: readonly DynamicAttributeVersion<unknown>[],
  path: Path,
): DynamicAttributeProblem[] =>
  versions.flatMap((version) =>
    versionMessages(version.wording).flatMap(
      ({ at, message }): DynamicAttributeProblem[] => {
        const structure = messageStructure(message);
        if (!('nodes' in structure)) return [];
        const containsLogic = structure.nodes.some(
          (node) =>
            node.kind === 'switch' &&
            !(
              version.role === 'number' &&
              node.type === 'plural' &&
              node.argument === NUMBER_WORDING_COUNT &&
              node.versions.every(({ nodes }) =>
                nodes.every((inner) => inner.kind !== 'switch'),
              )
            ),
        );
        return containsLogic
          ? [{ path: [...path, ...version.path, at], message: CONTAINS_LOGIC }]
          : [];
      },
    ),
  );

/**
 * LEGACY(W3-E): the problems of the dynamic attributes of a stage or of a
 * node type's own label:
 * - each is shown by at least one text of its owner, in some language;
 * - a `conditions` dynamic attribute's cases name conditions of its owner;
 * - an `answers` dynamic attribute reads a categorical, ordinal or Boolean
 *   attribute, and each of its answers is one of the attribute's, once;
 * - a `number` dynamic attribute reads a number or scalar attribute;
 * - no version contains logic, and no version's wording shows the dynamic
 *   attribute itself, directly or through the wording of the owner's other
 *   dynamic attributes;
 * - in each language in which a text of its owner shows it
 *   (`localesShowingDynamicAttribute`), each version has wording, or wording
 *   in the language that language falls back to (`resolveLocalizedString`).
 *   An empty version (`""`) is written, and shows nothing; a language with
 *   no key has not been written yet. A version written in no language at
 *   all is reported in every language that shows it. A language in which no
 *   text shows it needs no wording for it.
 */
const legacyProblems = (
  owner: LegacyOwner,
  protocol: Readonly<{ codebook: unknown; stages: readonly unknown[] }>,
  localization: ReturnType<typeof localizationOf>,
  placed: readonly (TextHit &
    Readonly<{ place: ReturnType<typeof textPlaceOf> }>)[],
): DynamicAttributeProblem[] => {
  const problems: DynamicAttributeProblem[] = [];
  const ownTexts = placed.filter((hit) => isOwnTextOf(hit.place, owner.path));
  const names = ownTextNames(ownTexts, owner.path, owner.definitions);
  for (const [id, raw] of Object.entries(owner.definitions)) {
    const path = [...owner.path, 'dynamicAttributes', id];
    // A dynamic attribute that the schema refuses is reported by the schema.
    const parsed = DynamicAttributeSchema.safeParse(raw);
    if (!parsed.success) continue;
    const logic = logicOfDynamicAttribute(parsed.data);
    const versions = dynamicAttributeVersions(parsed.data);

    if (!names.has(dynamicValueNameFor({ kind: 'dynamicAttribute', id }))) {
      problems.push({
        path,
        message: `This dynamic attribute is not used anywhere ${owner.where}.`,
      });
    }

    for (const { role, key: conditionId, keyPath } of versions) {
      if (
        role === 'condition' &&
        conditionId !== undefined &&
        keyPath !== undefined &&
        valueAtPath(owner.conditions, [conditionId]) === undefined
      ) {
        problems.push({
          path: [...path, ...keyPath],
          message: 'The rules that choose this version no longer exist.',
        });
      }
    }
    if (logic.kind === 'answers' || logic.kind === 'number') {
      problems.push(...valueProblems(logic, versions, owner.context, path));
    }
    problems.push(...logicProblems(versions, path));
    for (const version of versions) {
      for (const { at, message } of versionMessages(version.wording)) {
        const problem = showsItselfProblem(
          id,
          message,
          owner.definitions,
          undefined,
          { itself: LEGACY_SHOWS_ITSELF, through: LEGACY_SHOWS_ITSELF_THROUGH },
        );
        if (problem !== undefined) {
          problems.push({
            path: [...path, ...version.path, at],
            message: problem,
          });
        }
      }
    }

    if (localization === undefined) continue;
    const shownIn = localesShowingDynamicAttribute(
      dynamicValueNameFor({ kind: 'dynamicAttribute', id }),
      ownTexts,
      protocol,
      localization,
      owner.definitions,
    );
    for (const version of versions) {
      const { wording } = version;
      if (!isRecord(wording)) continue;
      const messages: Record<string, string> = {};
      for (const locale of localization.locales) {
        const message = wording[locale];
        if (typeof message === 'string') messages[locale] = message;
      }
      // A version with no wording in any of the protocol's languages (`{}`)
      // was never written, and no language can fall back to it: it is
      // reported in every language that shows the dynamic attribute. The
      // schema alone accepts it, and so does the stage's schema, which
      // hosts check a stage with; the protocol's check of text without
      // translations leaves it to this one (`findEmptyTextPaths`).
      const written = Object.keys(messages).length > 0;
      for (const locale of shownIn) {
        // Wording in the language, or in the language it falls back to.
        if (
          written &&
          resolveLocalizedString(messages, localization, [locale]).matchedBy !==
            'any'
        ) {
          continue;
        }
        problems.push({
          path: [...path, ...version.path, locale],
          message: `Write this version in ${languageName(locale)}.`,
          params: { rule: VERSION_WITHOUT_WORDING, locale },
        });
      }
    }
  }
  return problems;
};

/**
 * Every problem with the dynamic attributes of the protocol's codebook
 * entity types (a node type's own Label among them) and, LEGACY(W3-E), of
 * its stages and node type labels:
 * - the text of a codebook entity type's dynamic attribute or of a node
 *   type's own Label never shows itself, directly, through the text of the
 *   type's other definitions, or through the values that the type's
 *   functions read. Its text is otherwise checked as any text is: what it
 *   shows by `findDynamicValueProblems`, at the `codebookDefinition` site
 *   of its entity type, and its languages as any text's are. A codebook
 *   entity type's dynamic attributes are never refused for being unused:
 *   text anywhere in the protocol may show them;
 * - a stage's and a node label's own (LEGACY) as `legacyProblems` says.
 *
 * `hits` are the protocol's localized strings (`collectLocalizedStrings`).
 */
export const findDynamicAttributeProblems = (
  protocol: Readonly<{
    codebook: unknown;
    stages: readonly unknown[];
    localization?: Readonly<{ defaultLocale?: unknown; locales?: unknown }>;
  }>,
  hits: readonly TextHit[],
): DynamicAttributeProblem[] => {
  const localization = localizationOf(protocol.localization);
  const placed = hits.map((hit) => ({ ...hit, place: textPlaceOf(hit.path) }));
  return [
    ...codebookOwnersOf(protocol).flatMap(codebookDefinitionProblems),
    ...legacyOwnersOf(protocol).flatMap((owner) =>
      legacyProblems(owner, protocol, localization, placed),
    ),
  ];
};
