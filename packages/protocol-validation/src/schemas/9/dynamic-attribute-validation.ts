import { isRecord, valueAtPath } from '@codaco/shared-consts';

import {
  localesShowingCodebookDynamicAttribute,
  localesShowingDynamicAttribute,
} from '../../localization/dynamicAttributeLocales.ts';
import {
  dynamicValueNamesIn,
  findDynamicMessageSyntaxProblem,
} from '../../localization/dynamicValueMessages.ts';
import { getLocaleMetadata } from '../../localization/localeMetadata.ts';
import type { Logic } from '../../localization/logic.ts';
import { messageStructure } from '../../localization/messageStructure.ts';
import { resolveLocalizedString } from '../../localization/resolveLocalizedString.ts';
import { ownTextNames } from '../../utils/ownTextNames.ts';
import { codebookOwnerOf, textOwnersOf } from '../../utils/textOwners.ts';
import { isOwnTextOf, textPlaceOf } from '../../utils/textPlace.ts';
import {
  CodebookDynamicAttributeSchema,
  codebookDefinitionsOf,
  type DynamicAttributeOwner,
  DynamicAttributeSchema,
  dynamicAttributesShownBy,
  type DynamicAttributeVersion,
  dynamicAttributeVersions,
  isEveryLanguageWording,
  isInterfaceTextWording,
  LABEL_DEFINITION_KEY,
  LabelSchema,
  logicOfDynamicAttribute,
  NUMBER_WORDING_ARGUMENTS,
  NUMBER_WORDING_COUNT,
  type StoredDynamicAttribute,
} from './dynamic-attributes.ts';
import {
  dynamicValueNameFor,
  parseDynamicValueName,
} from './dynamic-value-names.ts';
import {
  codebookDefinitionValidationContext,
  findSiteMessageProblem,
  functionsContextOf,
  stageDynamicValueContext,
} from './dynamic-value-validation.ts';
import {
  CASED_VARIABLE_TYPES,
  type DynamicValueSiteContext,
  dynamicValueStatus,
  NUMERIC_VARIABLE_TYPES,
} from './dynamic-values.ts';
import {
  FUNCTION_RESULT_TYPES,
  functionInputName,
  type Functions,
} from './functions.ts';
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
 * The rule that a version's wording is in each language in which the
 * dynamic attribute is shown, or in the language that it falls back to, as
 * the issue of a version without it carries the rule.
 */
export const VERSION_WITHOUT_WORDING = 'versionWithoutWording';

type TextHit = Readonly<{
  path: Path;
  value: Readonly<Record<string, string>>;
}>;

/**
 * An owner of dynamic attributes:
 * - `codebook`, a codebook entity type (a node type, an edge type or the
 *   participant), whose definitions are its dynamic attributes and, for a
 *   node type, its Label. They read the entity itself, named by `self`;
 * - LEGACY(W3-E) `legacy`, a stage or a node type's own label, whose
 *   dynamic attributes are used only by its own text.
 */
type Owner = Readonly<{
  path: Path;
  kind: 'codebook' | 'legacy';
  /** How a problem names the owner: "on this stage", "in this label". */
  where: string;
  conditions: unknown;
  functions: Functions;
  definitions: Readonly<Record<string, unknown>>;
  /** How the owner's text names its definitions (`DynamicAttributeOwner`). */
  definitionOwner: DynamicAttributeOwner;
  context: DynamicValueSiteContext;
  /** For a codebook entity type: which one. */
  entityType?: Readonly<
    { entity: 'node' | 'edge'; type: string } | { entity: 'ego' }
  >;
}>;

const ownersOf = (
  protocol: Readonly<{ codebook: unknown; stages: readonly unknown[] }>,
): Owner[] =>
  textOwnersOf(protocol).flatMap((path): Owner[] => {
    const owner = valueAtPath(protocol, path);
    if (!isRecord(owner)) return [];
    const functions = functionsContextOf(owner.functions) ?? {};
    const entityType = codebookOwnerOf(path);
    if (entityType !== undefined) {
      const definitions = codebookDefinitionsOf(owner);
      if (Object.keys(definitions).length === 0) return [];
      return [
        {
          path: [...path],
          kind: 'codebook',
          where: '',
          conditions: owner.conditions,
          functions,
          definitions,
          definitionOwner: { self: entityType.entity, functions },
          context: codebookDefinitionValidationContext(
            protocol.codebook,
            entityType.entity,
            entityType.type,
          ),
          entityType:
            entityType.entity === 'ego'
              ? { entity: 'ego' }
              : { entity: entityType.entity, type: entityType.type },
        },
      ];
    }
    // LEGACY(W3-E): a stage's own dynamic attributes, and a node type's own
    // label's.
    if (!isRecord(owner.dynamicAttributes)) return [];
    if (path[0] === 'stages') {
      return [
        {
          path: [...path],
          kind: 'legacy',
          where: 'on this stage',
          conditions: owner.conditions,
          functions,
          definitions: owner.dynamicAttributes,
          definitionOwner: { functions },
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
        kind: 'legacy',
        where: 'in this label',
        conditions: owner.conditions,
        functions: {},
        definitions: owner.dynamicAttributes,
        definitionOwner: {},
        context: nodeLabelValueContext({
          codebook: protocol.codebook,
          nodeType,
          conditions: owner.conditions,
          dynamicAttributes: owner.dynamicAttributes,
        }),
      },
    ];
  });

/**
 * The definition stored under `key` of the owner, as its schema reads it, or
 * undefined when the schema refuses it (and reports it).
 */
const parsedDefinition = (
  owner: Owner,
  key: string,
  raw: unknown,
): StoredDynamicAttribute<unknown> | undefined => {
  const schema =
    owner.kind === 'legacy'
      ? DynamicAttributeSchema
      : key === LABEL_DEFINITION_KEY
        ? LabelSchema
        : CodebookDynamicAttributeSchema;
  const parsed = schema.safeParse(raw);
  return parsed.success ? parsed.data : undefined;
};

/** Where the definition stored under `key` of the owner sits. */
const definitionPath = (owner: Owner, key: string): Path =>
  owner.kind === 'codebook' && key === LABEL_DEFINITION_KEY
    ? [...owner.path, LABEL_DEFINITION_KEY]
    : [...owner.path, 'dynamicAttributes', key];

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

const ANSWERS_WANTED =
  'Only a categorical, ordinal or Boolean attribute can have a different wording for each answer.';
const NUMBER_WANTED =
  'Only a number or scalar attribute, or a function whose result is a number, can have wording for singular or plural numbers.';
const LEGACY_NUMBER_WANTED =
  'Only a number or scalar attribute can have wording for singular or plural numbers.';

/**
 * The problems with the value whose answers or number a dynamic attribute
 * reads. `versions` are the dynamic attribute's (`dynamicAttributeVersions`).
 * A codebook entity type's definition reads only its own entity, so a value
 * that it cannot read is reported here; a stage's own (LEGACY(W3-E)) is
 * reported where its text shows it.
 */
const valueProblems = (
  logic: Extract<Logic<unknown>, { kind: 'answers' | 'number' }>,
  versions: readonly DynamicAttributeVersion<unknown>[],
  owner: Owner,
  path: Path,
): DynamicAttributeProblem[] => {
  const { context } = owner;
  const parsed = parseDynamicValueName(logic.value);
  const wanted =
    logic.kind === 'answers'
      ? ANSWERS_WANTED
      : owner.kind === 'legacy'
        ? LEGACY_NUMBER_WANTED
        : NUMBER_WANTED;
  const valuePath = [...path, 'value'];
  if (
    logic.kind === 'number' &&
    parsed?.kind === 'function' &&
    owner.kind === 'codebook'
  ) {
    const status = dynamicValueStatus(parsed, context, [], logic.value);
    if (status.status !== 'available') {
      return [
        {
          path: valuePath,
          message: `This dynamic attribute ${status.problem}.`,
        },
      ];
    }
    const use = owner.functions[parsed.id];
    return use !== undefined && FUNCTION_RESULT_TYPES[use.function] === 'number'
      ? []
      : [{ path: valuePath, message: wanted }];
  }
  if (parsed?.kind !== 'attribute') {
    return [{ path: valuePath, message: wanted }];
  }
  const status = dynamicValueStatus(parsed, context, [], logic.value);
  if (
    status.status === 'unknown' ||
    (status.status === 'unavailable' && owner.kind === 'codebook')
  ) {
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
  'A dynamic attribute cannot show itself. Remove it from the wording of its own version.';
const SHOWS_ITSELF_THROUGH =
  'This wording shows a dynamic attribute whose wording shows this dynamic attribute. A dynamic attribute cannot show itself, either directly or through another dynamic attribute.';
const CONTAINS_LOGIC =
  'A version of a dynamic attribute cannot contain logic. Give the dynamic attribute a version for each case instead.';

/**
 * The key, among the owner's definitions, of the one that `name` names: a
 * codebook entity type's own Label (`<self>_label`) or dynamic attribute
 * (`<self>_dynamic_<id>`), or a stage's own dynamic attribute
 * (LEGACY(W3-E): `dynamic_<id>`).
 */
const definitionKeyOf = (name: string, owner: Owner): string | undefined => {
  const parsed = parseDynamicValueName(name);
  const { self } = owner.definitionOwner;
  if (parsed?.kind === 'dynamicAttribute') {
    return parsed.role === self ? parsed.id : undefined;
  }
  return parsed?.kind === 'label' && self !== undefined && parsed.role === self
    ? LABEL_DEFINITION_KEY
    : undefined;
};

/**
 * The keys of the owner's definitions that `names` name, directly or as the
 * value that the owner's functions they name read, through any number of
 * functions.
 */
const definitionKeysShown = (
  names: readonly string[],
  owner: Owner,
): string[] => {
  const keys: string[] = [];
  const seen = new Set<string>();
  const pending = [...names];
  while (pending.length > 0) {
    const name = pending.pop();
    if (name === undefined || seen.has(name)) continue;
    seen.add(name);
    const key = definitionKeyOf(name, owner);
    if (key !== undefined) keys.push(key);
    const parsed = parseDynamicValueName(name);
    const use =
      parsed?.kind === 'function' && Object.hasOwn(owner.functions, parsed.id)
        ? owner.functions[parsed.id]
        : undefined;
    const input = use === undefined ? undefined : functionInputName(use);
    if (input !== undefined) pending.push(input);
  }
  return keys;
};

/**
 * The messages of a version, each with the path of its own (`locale`, or
 * `everyLanguage`) from the version's wording.
 */
const versionMessages = (
  wording: unknown,
): readonly Readonly<{ at: string; message: string }>[] => {
  if (isEveryLanguageWording(wording)) {
    return [{ at: 'everyLanguage', message: wording.everyLanguage }];
  }
  if (!isRecord(wording) || isInterfaceTextWording(wording)) return [];
  return Object.entries(wording).flatMap(([at, message]) =>
    typeof message === 'string' ? [{ at, message }] : [],
  );
};

/**
 * The versions of the definition `key` whose wording shows it again, in
 * each language: itself, or a definition of its owner whose wording shows
 * it, directly or through others (`dynamicAttributesShownBy`), the Label and
 * the values that the owner's functions read included. Such wording could
 * never finish being shown.
 */
const showsItselfProblems = (
  key: string,
  versions: readonly DynamicAttributeVersion<unknown>[],
  owner: Owner,
  path: Path,
): DynamicAttributeProblem[] =>
  versions.flatMap((version) =>
    versionMessages(version.wording).flatMap(
      ({ at, message }): DynamicAttributeProblem[] => {
        const shown = definitionKeysShown(dynamicValueNamesIn(message), owner);
        const shownProblem = shown.includes(key)
          ? SHOWS_ITSELF
          : shown.some((other) =>
                dynamicAttributesShownBy(
                  other,
                  owner.definitions,
                  owner.definitionOwner,
                ).has(key),
              )
            ? SHOWS_ITSELF_THROUGH
            : undefined;
        return shownProblem === undefined
          ? []
          : [{ path: [...path, ...version.path, at], message: shownProblem }];
      },
    ),
  );

/**
 * The versions whose wording contains logic: a choice between versions
 * inside one version, which a dynamic attribute's own logic makes instead.
 * Number wording is one plural message on the number it is worded for, which
 * may contain no other choice.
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
 * The problems with the values that a version written once for every
 * language shows, as `findDynamicValueProblems` finds them for a version
 * written in each language. `locale` decides the plural categories that a
 * number version is checked with.
 */
const everyLanguageValueProblems = (
  versions: readonly DynamicAttributeVersion<unknown>[],
  context: DynamicValueSiteContext,
  locale: string,
  path: Path,
): DynamicAttributeProblem[] =>
  versions.flatMap((version): DynamicAttributeProblem[] => {
    if (!isEveryLanguageWording(version.wording)) return [];
    const message = version.wording.everyLanguage;
    // The schema reports a message that does not parse.
    if (findDynamicMessageSyntaxProblem(message) !== undefined) return [];
    const problem = findSiteMessageProblem(
      message,
      context,
      locale,
      undefined,
      version.role === 'number' ? NUMBER_WORDING_ARGUMENTS : undefined,
    );
    return problem === undefined
      ? []
      : [
          {
            path: [...path, ...version.path, 'everyLanguage'],
            message: problem,
          },
        ];
  });

/**
 * Every problem with the dynamic attributes of the protocol's codebook entity
 * types (a node type's Label among them) and, LEGACY(W3-E), of its stages
 * and node type labels:
 * - a stage's and a node label's own (LEGACY) are shown by at least one text
 *   of its owner, in some language. A codebook entity type's are never
 *   refused for being unused: text anywhere in the protocol may show them;
 * - a `conditions` dynamic attribute's cases name conditions of its owner;
 * - an `answers` dynamic attribute reads a categorical, ordinal or Boolean
 *   attribute, and each of its answers is one of the attribute's, once;
 * - a `number` dynamic attribute reads a number or scalar attribute or, in
 *   the codebook, a function of its owner whose result is a number;
 * - no version contains logic, and no version's wording shows the dynamic
 *   attribute itself, directly, through the wording of the owner's other
 *   definitions, or through the values that the owner's functions read;
 * - a version written once for every language shows only what its owner
 *   can show (a version written in each language is checked with the rest
 *   of the protocol's text, by `findDynamicValueProblems`);
 * - each version written in each language has wording in each language in
 *   which the dynamic attribute is shown, or in the language that it falls
 *   back to (`resolveLocalizedString`): for a node type's Label, every
 *   language of the protocol; for a codebook entity type's other dynamic
 *   attributes, the languages of the text that shows them
 *   (`localesShowingCodebookDynamicAttribute`); for a stage's
 *   (LEGACY), the languages of its own text that shows it
 *   (`localesShowingDynamicAttribute`). An empty version (`""`) is written,
 *   and shows nothing; a language with no key has not been written yet. A
 *   version written in no language at all is reported in every language
 *   that shows it. A language in which no text shows it needs no wording
 *   for it. A version written once for every language, or as Network
 *   Canvas's interface text, needs none.
 *
 * Whether the values that a stage's own dynamic attribute reads can be read
 * where it is shown is checked with each text that shows it
 * (`dynamicValueStatus`, through `findDynamicValueProblems`). `hits` are the
 * protocol's localized strings (`collectLocalizedStrings`).
 */
export const findDynamicAttributeProblems = (
  protocol: Readonly<{
    codebook: unknown;
    stages: readonly unknown[];
    localization?: Readonly<{ defaultLocale?: unknown; locales?: unknown }>;
  }>,
  hits: readonly TextHit[],
): DynamicAttributeProblem[] => {
  const problems: DynamicAttributeProblem[] = [];
  const localization = localizationOf(protocol.localization);
  const placed = hits.map((hit) => ({ ...hit, place: textPlaceOf(hit.path) }));
  for (const owner of ownersOf(protocol)) {
    const ownTexts =
      owner.kind === 'legacy'
        ? placed.filter((hit) => isOwnTextOf(hit.place, owner.path))
        : [];
    const names =
      owner.kind === 'legacy'
        ? ownTextNames(ownTexts, owner.path, owner.definitions)
        : new Set<string>();
    for (const [id, raw] of Object.entries(owner.definitions)) {
      const path = definitionPath(owner, id);
      // A dynamic attribute that the schema refuses is reported by the schema.
      const parsed = parsedDefinition(owner, id, raw);
      if (parsed === undefined) continue;
      const logic = logicOfDynamicAttribute(parsed);
      const versions = dynamicAttributeVersions(parsed);

      // LEGACY(W3-E): a stage's own dynamic attribute is used by its text.
      if (
        owner.kind === 'legacy' &&
        !names.has(dynamicValueNameFor({ kind: 'dynamicAttribute', id }))
      ) {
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
        problems.push(...valueProblems(logic, versions, owner, path));
      }
      problems.push(...logicProblems(versions, path));
      problems.push(...showsItselfProblems(id, versions, owner, path));
      problems.push(
        ...everyLanguageValueProblems(
          versions,
          owner.context,
          localization?.defaultLocale ?? 'en',
          path,
        ),
      );

      if (localization === undefined) continue;
      const shownIn =
        owner.entityType === undefined
          ? localesShowingDynamicAttribute(
              dynamicValueNameFor({ kind: 'dynamicAttribute', id }),
              ownTexts,
              protocol,
              localization,
              owner.definitions,
            )
          : localesShowingCodebookDynamicAttribute(
              protocol,
              { ...owner.entityType, id },
              hits,
              localization,
            );
      for (const version of versions) {
        const { wording } = version;
        // A version written once for every language, or as Network
        // Canvas's interface text, is not translated.
        if (
          !isRecord(wording) ||
          'everyLanguage' in wording ||
          'interfaceText' in wording
        ) {
          continue;
        }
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
            resolveLocalizedString(messages, localization, [locale])
              .matchedBy !== 'any'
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
  }
  return problems;
};
