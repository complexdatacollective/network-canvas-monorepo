// What a save leaves out of an owner of text (a stage, or a codebook entity
// type): the form fields, conditions and functions that nothing uses any
// more. Every place that saves an owner writes it through here: the stage
// editor, a codebook entity type in the codebook, the translation table, and
// removing a language.
//
// An owner's "text definitions" are its conditions and its functions
// together: what its text can name besides attributes and dynamic
// attributes, declared beside the text. The term means these and nothing
// else. A codebook entity type's Label and dynamic attributes are never left
// out:
// text anywhere in the protocol may show them, and every node type has a
// Label. The conditions and functions that its text reads are kept; the
// default Label reads none of them (see `default-node-label.ts`), so those
// that only a node type's own Label read are left out once it uses the
// default Label again.

import { isRecord } from '@codaco/shared-consts';

import { dynamicValueNamesIn } from '../localization/dynamicValueMessages.ts';
import { formFieldPossiblePlacement } from '../localization/formFieldLocales.ts';
import type {
  LocaleTag,
  LocalizationDeclaration,
} from '../localization/localeTag.ts';
import { localesThatMayBeShown } from '../localization/resolveLocalizedString.ts';
import {
  codebookDefinitionsOf,
  dynamicAttributeValueNames,
} from '../schemas/9/dynamic-attributes.ts';
import { dynamicValueNameFor } from '../schemas/9/dynamic-value-names.ts';
import {
  functionInputName,
  FunctionUseSchema,
} from '../schemas/9/functions.ts';
import { stageSchema } from '../schemas/9/stages/index.ts';
import { collectLocalizedStringsFromSchema } from './collectLocalizedStrings.ts';

const CONDITIONS = 'conditions';
const FUNCTIONS = 'functions';

type Owner = Readonly<Record<string, unknown>>;

/**
 * Whether `owner` is a stage (it has a `type`), or a codebook entity type (a
 * node type, an edge type or the participant), whose definitions are its
 * Label and dynamic attributes.
 */
const isStage = (owner: Owner): boolean => typeof owner.type === 'string';

const translationsOf = (value: unknown): Record<LocaleTag, string> =>
  isRecord(value)
    ? Object.fromEntries(
        Object.entries(value).filter(
          (entry): entry is [string, string] => typeof entry[1] === 'string',
        ),
      )
    : {};

/**
 * The localized strings of a stage, found as the protocol's check finds
 * them: by the schema of a stage. Undefined when none is found, as for a
 * stage of a type that the schema does not know: every stage has a name.
 */
const hitsOf = (stage: Owner) => {
  const hits = collectLocalizedStringsFromSchema(stageSchema, stage, 'owner');
  return hits.length > 0 ? hits : undefined;
};

/**
 * The languages of `translations` that a participant may be shown in a form
 * that may place the field in `placing`, whatever languages their browser
 * lists: each placing language's own translation, else each one that it may
 * fall back to (`localesThatMayBeShown`). A placing language that the
 * protocol does not declare, whose document the interview never shows,
 * keeps its own translation.
 */
const shownTranslations = (
  translations: Readonly<Record<LocaleTag, string>>,
  placing: ReadonlySet<LocaleTag>,
  localization: LocalizationDeclaration | undefined,
): Set<LocaleTag> => {
  const shown = new Set<LocaleTag>();
  for (const locale of placing) {
    if (localization?.locales.includes(locale) === true) {
      for (const translation of localesThatMayBeShown(
        translations,
        localization,
        locale,
      )) {
        shown.add(translation);
      }
    } else if (Object.hasOwn(translations, locale)) shown.add(locale);
  }
  return shown;
};

/**
 * `owner` without the fields of its form that no language's form may place
 * (`formFieldPossiblePlacement`), and without each translation of a field's
 * question and hint that no participant may be shown, whatever languages
 * their browser lists: a language without its own document or translation
 * may be shown any that it can fall back to, and each of those is kept. A
 * form that is not written as documents, such as a Network Composer's, is
 * left as it is.
 */
const withoutUnusedFormFields = <T extends Owner>(
  owner: T,
  localization: LocalizationDeclaration | undefined,
): T => {
  const { form } = owner;
  if (!isRecord(form) || !isRecord(form.content) || !Array.isArray(form.fields))
    return owner;
  const placement = formFieldPossiblePlacement(
    translationsOf(form.content),
    localization,
  );
  const placingLanguages = (fieldId: string) =>
    new Set(
      [...placement].flatMap(([locale, ids]) =>
        ids.has(fieldId) ? [locale] : [],
      ),
    );
  let changed = false;
  const fields = form.fields.flatMap((field: unknown): unknown[] => {
    if (!isRecord(field) || typeof field.id !== 'string') return [field];
    const placing = placingLanguages(field.id);
    if (placing.size === 0) {
      changed = true;
      return [];
    }
    const kept = { ...field };
    for (const key of ['prompt', 'hint'] as const) {
      const translations = field[key];
      if (!isRecord(translations)) continue;
      const shown = shownTranslations(
        translationsOf(translations),
        placing,
        localization,
      );
      const entries = Object.entries(translations).filter(
        ([locale, text]) => shown.has(locale) && typeof text === 'string',
      );
      if (entries.length === Object.keys(translations).length) continue;
      changed = true;
      if (entries.length === 0) delete kept[key];
      else kept[key] = Object.fromEntries(entries);
    }
    return [kept];
  });
  return changed ? { ...owner, form: { ...form, fields } } : owner;
};

/**
 * Every value name that `owner` reads, directly: for a stage, what its text
 * names; for a codebook entity type, what the text of its own Label and of
 * its dynamic attributes reads, in every language (the default Label reads
 * nothing of its own). Undefined for a stage in which no text is found.
 */
const namesReadBy = (owner: Owner): Set<string> | undefined => {
  const names = new Set<string>();
  if (!isStage(owner)) {
    for (const definition of Object.values(codebookDefinitionsOf(owner))) {
      for (const name of dynamicAttributeValueNames(definition)) {
        names.add(name);
      }
    }
    return names;
  }
  const hits = hitsOf(owner);
  if (hits === undefined) return undefined;
  for (const hit of hits) {
    for (const message of Object.values(hit.value)) {
      for (const name of dynamicValueNamesIn(message)) names.add(name);
    }
  }
  return names;
};

/**
 * The ids of the functions that the rules of `condition` compare, read
 * leniently.
 */
const functionsComparedBy = (condition: unknown): string[] => {
  const rules =
    isRecord(condition) && Array.isArray(condition.rules)
      ? condition.rules
      : [];
  return rules.flatMap((rule: unknown) =>
    isRecord(rule) &&
    rule.type === 'function' &&
    isRecord(rule.options) &&
    typeof rule.options.function === 'string'
      ? [rule.options.function]
      : [],
  );
};

/**
 * The ids of the conditions and of the functions that `owner` uses: those
 * that what it reads names (`namesReadBy`), the functions that the rules of
 * a used condition compare, and the functions whose result a used function
 * reads, at any depth. Undefined for a stage in which no text is found,
 * which keeps all of them.
 */
const definitionUseOf = (
  owner: Owner,
):
  | Readonly<{
      conditions: ReadonlySet<string>;
      functions: ReadonlySet<string>;
    }>
  | undefined => {
  const read = namesReadBy(owner);
  if (read === undefined) return undefined;
  const conditionsDeclared = isRecord(owner[CONDITIONS])
    ? owner[CONDITIONS]
    : {};
  const functionsDeclared = isRecord(owner[FUNCTIONS]) ? owner[FUNCTIONS] : {};
  // Each condition and function is named as text names it, whatever its
  // key; what a used one reads is used in turn, until nothing more is.
  const names = new Set(read);
  const conditions = new Set<string>();
  const functions = new Set<string>();
  let changed = true;
  while (changed) {
    changed = false;
    for (const [id, condition] of Object.entries(conditionsDeclared)) {
      if (
        conditions.has(id) ||
        !names.has(dynamicValueNameFor({ kind: 'condition', conditionId: id }))
      ) {
        continue;
      }
      conditions.add(id);
      changed = true;
      for (const functionId of functionsComparedBy(condition)) {
        names.add(dynamicValueNameFor({ kind: 'function', id: functionId }));
      }
    }
    for (const [id, use] of Object.entries(functionsDeclared)) {
      if (
        functions.has(id) ||
        !names.has(dynamicValueNameFor({ kind: 'function', id }))
      ) {
        continue;
      }
      functions.add(id);
      changed = true;
      const parsed = FunctionUseSchema.safeParse(use);
      const input = parsed.success ? functionInputName(parsed.data) : undefined;
      if (input !== undefined) names.add(input);
    }
  }
  return { conditions, functions };
};

/** `owner` with only those entries of its `key` record that `used` keeps. */
const withOnlyUsed = <T extends Owner>(
  owner: T,
  key: string,
  used: ReadonlySet<string>,
): T => {
  const record = owner[key];
  if (!isRecord(record)) return owner;
  const kept = Object.entries(record).filter(([id]) => used.has(id));
  if (kept.length === Object.keys(record).length) return owner;
  const { [key]: _removed, ...rest } = owner;
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- `rest` is `owner` minus one record, so with it rebuilt it keeps T's shape
  return {
    ...rest,
    ...(kept.length > 0 && { [key]: Object.fromEntries(kept) }),
  } as T;
};

/** `owner` without the conditions and functions that nothing in it uses. */
const withoutUnusedConditionsAndFunctions = <T extends Owner>(owner: T): T => {
  const used = definitionUseOf(owner);
  if (used === undefined) return owner;
  return withOnlyUsed(
    withOnlyUsed(owner, CONDITIONS, used.conditions),
    FUNCTIONS,
    used.functions,
  );
};

/**
 * An owner of text (a stage, or a codebook entity type) as a save writes it:
 * without the form fields and the translations of their questions and hints
 * that its form does not use, then without the conditions and functions that
 * nothing left uses. The order is what makes one pass enough: a field's
 * question may be the last text to name a condition, and a condition's rule
 * may be the last thing to compare a function. A codebook entity type's
 * Label and dynamic attributes are never left out, and what they read is
 * kept.
 *
 * Until the save, an editor keeps all of them, so that Undo, Redo, and
 * cutting something and pasting it elsewhere bring it back whole. A stage in
 * which no text is found, such as a stage of a type that the schema does not
 * know, keeps its conditions and functions.
 */
export function withoutUnusedTextDefinitions<T extends Owner>(
  owner: T,
  localization: LocalizationDeclaration | undefined,
): T {
  return withoutUnusedConditionsAndFunctions(
    withoutUnusedFormFields(owner, localization),
  );
}
