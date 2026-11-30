import { isRecord } from '@codaco/shared-consts';

import {
  codebookDefinitionsOf,
  isEveryLanguageWording,
  LABEL_DEFINITION_KEY,
  readDynamicAttributeLogic,
  valueNamesReadThrough,
} from '../schemas/9/dynamic-attributes.ts';
import {
  type AttributeDynamicValueRole,
  type DynamicValueName,
  dynamicValueNameFor,
} from '../schemas/9/dynamic-value-names.ts';
import { heldTranslations } from '../schemas/9/localized-string.ts';
import { dynamicValueNamesIn } from './dynamicValueMessages.ts';
import { localesPlacingFieldText } from './formFieldLocales.ts';
import type { LocaleTag } from './localeTag.ts';
import { logicVersions } from './logic.ts';
import { resolveLocalizedString } from './resolveLocalizedString.ts';

type Localization = Readonly<{
  defaultLocale: LocaleTag;
  locales: readonly LocaleTag[];
}>;

/**
 * LEGACY(W3-E): the languages in which a stage's own dynamic attribute (or
 * one of a node type's own label) is shown: those in which a text
 * of its owner (its stage, or its node label) names it, as a participant
 * reading that language sees the text. Where a text has no translation in a
 * language, that language is shown the translation the interview falls back
 * to (`resolveLocalizedString`). A form field's question or hint is shown
 * only in the languages whose form document places the field
 * (`localesPlacingFieldText`). `name` is the dynamic attribute's name in a
 * message (`dynamicValueNameFor`); each text's `path` is from the root of
 * `protocol`.
 *
 * The wording of the owner's other dynamic attributes (`dynamicAttributes`)
 * shows it as well, in each language in which that dynamic attribute is
 * shown and its wording, as read in that language, names it. `showing` are
 * the dynamic attributes already being followed, so that wording that shows
 * itself is not followed for ever.
 *
 * A language in which no text shows the dynamic attribute needs no wording
 * for it: each language's text may use dynamic attributes that the others do
 * not.
 */
export const localesShowingDynamicAttribute = (
  name: DynamicValueName,
  texts: readonly Readonly<{
    path: readonly (string | number)[];
    value: Readonly<Record<string, unknown>>;
  }>[],
  protocol: unknown,
  localization: Localization,
  dynamicAttributes: Readonly<Record<string, unknown>> = {},
  showing: ReadonlySet<string> = new Set(),
): readonly LocaleTag[] => {
  const direct = localesOfTexts(name, texts, protocol, localization);
  // The wording of another dynamic attribute of the owner may show it too,
  // in each language in which that one is shown and its wording, as read in
  // that language, names it.
  const throughOthers = new Set<LocaleTag>();
  for (const [id, definition] of Object.entries(dynamicAttributes)) {
    const otherName = dynamicValueNameFor({ kind: 'dynamicAttribute', id });
    if (otherName === name || showing.has(otherName)) continue;
    const logic = readDynamicAttributeLogic(definition);
    if (logic === undefined) continue;
    const wordings = logicVersions(logic).map(({ content }) =>
      heldTranslations(content),
    );
    if (
      !wordings.some((wording) =>
        Object.values(wording).some((message) =>
          dynamicValueNamesIn(message).includes(name),
        ),
      )
    ) {
      continue;
    }
    const shownIn = localesShowingDynamicAttribute(
      otherName,
      texts,
      protocol,
      localization,
      dynamicAttributes,
      new Set([...showing, name]),
    );
    for (const locale of shownIn) {
      if (
        wordings.some((wording) =>
          dynamicValueNamesIn(
            resolveLocalizedString(wording, localization, [locale]).text,
          ).includes(name),
        )
      ) {
        throughOthers.add(locale);
      }
    }
  }
  return localization.locales.filter(
    (locale) => direct.includes(locale) || throughOthers.has(locale),
  );
};

/** The languages in which one of `texts` names `name`, as it is read there. */
const localesOfTexts = (
  name: DynamicValueName,
  texts: readonly Readonly<{
    path: readonly (string | number)[];
    value: Readonly<Record<string, unknown>>;
  }>[],
  protocol: unknown,
  localization: Localization,
): readonly LocaleTag[] =>
  localesOfTextsNaming(
    () => (names) => names.includes(name),
    texts,
    protocol,
    localization,
  );

/**
 * The languages in which one of `texts`, as it is read there, names values
 * that `shows` (given for the text at its path) accepts. A text for which
 * `shows` gives undefined shows nothing.
 */
const localesOfTextsNaming = (
  shows: (
    path: readonly (string | number)[],
  ) => ((names: readonly string[]) => boolean) | undefined,
  texts: readonly Readonly<{
    path: readonly (string | number)[];
    value: Readonly<Record<string, unknown>>;
  }>[],
  protocol: unknown,
  localization: Localization,
): readonly LocaleTag[] => {
  const translated = texts.flatMap(({ path, value }) => {
    const messages: Record<LocaleTag, string> = {};
    for (const locale of localization.locales) {
      const message = value[locale];
      if (typeof message === 'string') messages[locale] = message;
    }
    if (Object.keys(messages).length === 0) return [];
    const named = shows(path);
    if (named === undefined) return [];
    const shownIn =
      localesPlacingFieldText(path, protocol, localization) ??
      localization.locales;
    return [{ messages, shownIn, named }];
  });
  return localization.locales.filter((locale) =>
    translated.some(
      ({ messages, shownIn, named }) =>
        shownIn.includes(locale) &&
        named(
          dynamicValueNamesIn(
            resolveLocalizedString(messages, localization, [locale]).text,
          ),
        ),
    ),
  );
};

/** A dynamic attribute of a codebook entity type, or a node type's Label. */
export type CodebookDefinitionRef = Readonly<
  | { entity: 'node' | 'edge'; type: string; id: string }
  | { entity: 'ego'; type?: undefined; id: string }
>;

/** The roles that read a node type's values on a stage about a node. */
const NODE_ROLES: readonly AttributeDynamicValueRole[] = [
  'node',
  'dyadSource',
  'dyadTarget',
  'focal',
];

/**
 * The roles by which the text of `stage` reads the values of the codebook
 * entity type of `definition`: the participant everywhere, and the stage's
 * own node or edge type by the roles of its subject. Read leniently.
 */
const rolesReading = (
  stage: unknown,
  definition: CodebookDefinitionRef,
): readonly AttributeDynamicValueRole[] => {
  if (definition.entity === 'ego') return ['ego'];
  if (!isRecord(stage) || stage.type === 'EgoForm') return [];
  const subject = stage.subject;
  if (
    !isRecord(subject) ||
    subject.entity !== definition.entity ||
    subject.type !== definition.type
  ) {
    return [];
  }
  return definition.entity === 'edge' ? ['edge'] : NODE_ROLES;
};

/** The codebook entity type of `definition`, read leniently. */
const entityTypeOf = (
  protocol: unknown,
  definition: CodebookDefinitionRef,
): unknown => {
  const codebook = isRecord(protocol) ? protocol.codebook : undefined;
  if (!isRecord(codebook)) return undefined;
  if (definition.entity === 'ego') return codebook.ego;
  const types = codebook[definition.entity];
  return isRecord(types) ? types[definition.type] : undefined;
};

/**
 * The names that `names` show: themselves, and the values that the uses of
 * functions among them read (First letters' and Initials' parameter),
 * through any number of functions of `functions`.
 */
const namesShownThroughFunctions = (
  names: readonly string[],
  functions: unknown,
): readonly string[] => valueNamesReadThrough(names, {}, { functions });

/**
 * The languages in which a dynamic attribute of a codebook entity type is
 * shown: a node type's Label in every one of the protocol's languages,
 * because every node of the type shows it; any other in each language in
 * which a text names it (`<role>_dynamic_<id>`, for a role whose entity is
 * of that type, see `rolesReading`), as a participant reading that language
 * sees the text. Where a text has no translation in a language, that
 * language is shown the translation that the interview falls back to, and a
 * form field's question or hint is shown only in the languages whose form
 * document places the field, as for a stage's own dynamic attribute.
 *
 * A text that shows a function whose parameter is the dynamic attribute
 * (First letters or Initials of it, directly or through other functions)
 * shows it too: a stage's text through the stage's functions, and the
 * versions of the entity type's other definitions through the type's.
 *
 * The Label and the other dynamic attributes of the same entity type show
 * it too, in each language in which they are shown and their version, as it
 * is read in that language, names it. `texts` are the protocol's localized
 * strings, each with its path from the root of `protocol`; `showing` are the
 * dynamic attributes already being followed.
 */
export const localesShowingCodebookDynamicAttribute = (
  protocol: unknown,
  definition: CodebookDefinitionRef,
  texts: readonly Readonly<{
    path: readonly (string | number)[];
    value: Readonly<Record<string, unknown>>;
  }>[],
  localization: Localization,
  showing: ReadonlySet<string> = new Set(),
): readonly LocaleTag[] => {
  if (definition.id === LABEL_DEFINITION_KEY) return localization.locales;
  const stages =
    isRecord(protocol) && Array.isArray(protocol.stages) ? protocol.stages : [];
  const direct = localesOfTextsNaming(
    (path) => {
      const [root, index] = path;
      if (root !== 'stages' || typeof index !== 'number') return undefined;
      const stage: unknown = stages[index];
      const named = new Set<string>(
        rolesReading(stage, definition).map((role) =>
          dynamicValueNameFor({
            kind: 'dynamicAttribute',
            role,
            id: definition.id,
          }),
        ),
      );
      if (named.size === 0) return undefined;
      const functions = isRecord(stage) ? stage.functions : undefined;
      return (names) =>
        namesShownThroughFunctions(names, functions).some((shown) =>
          named.has(shown),
        );
    },
    texts,
    protocol,
    localization,
  );
  const self = definition.entity;
  const name = dynamicValueNameFor({
    kind: 'dynamicAttribute',
    role: self,
    id: definition.id,
  });
  const throughOthers = new Set<LocaleTag>();
  const entityType = entityTypeOf(protocol, definition);
  const functions = isRecord(entityType) ? entityType.functions : undefined;
  const names = (message: string) =>
    namesShownThroughFunctions(
      dynamicValueNamesIn(message),
      functions,
    ).includes(name);
  for (const [id, other] of Object.entries(codebookDefinitionsOf(entityType))) {
    if (id === definition.id || showing.has(id)) continue;
    const logic = readDynamicAttributeLogic(other);
    if (logic === undefined) continue;
    const versions = logicVersions(logic).map(({ content }) => content);
    const shows = versions.some((version) =>
      isEveryLanguageWording(version)
        ? names(version.everyLanguage)
        : Object.values(heldTranslations(version)).some(names),
    );
    if (!shows) continue;
    const shownIn = localesShowingCodebookDynamicAttribute(
      protocol,
      { ...definition, id },
      texts,
      localization,
      new Set([...showing, definition.id]),
    );
    for (const locale of shownIn) {
      if (
        versions.some((version) =>
          isEveryLanguageWording(version)
            ? names(version.everyLanguage)
            : names(
                resolveLocalizedString(
                  heldTranslations(version),
                  localization,
                  [locale],
                ).text,
              ),
        )
      ) {
        throughOthers.add(locale);
      }
    }
  }
  return localization.locales.filter(
    (locale) => direct.includes(locale) || throughOthers.has(locale),
  );
};
