import type {
  DynamicValueReference,
  DynamicValueRole,
  DynamicValueState,
  LabelledDynamicValueRole,
  LocaleTag,
  LocalizedString,
} from '@codaco/protocol-validation';
import {
  dynamicValueReferencesIn,
  dynamicMessageParts,
  dynamicValueCaseOf,
  dynamicValueNameFor,
  inlineMarkdownText,
  INTRINSIC_DYNAMIC_VALUES,
  isSameOptionValue,
  nodeLabelDefinition,
} from '@codaco/protocol-validation/label-reading';
import { boundedCache } from '@codaco/shared-consts';

import { storedCalendarDate, storedInstant } from './dates.ts';
import { nodeNumberOf } from './functions.ts';
import { readDynamicValue } from './logicInputs.ts';
import { ownerInRole, sourcesOfOwner } from './owners.ts';
import {
  type DynamicValueReading,
  type EncryptedReading,
  isLocked,
  type LockedAttribute,
  type LogicSources,
  MISSING,
  type ValueDescription,
} from './sources.ts';
import { withValueCache } from './valueCache.ts';

/** How numbers and lists are written in the language the participant reads. */
export type ValueFormat = Readonly<{
  /** The BCP 47 tag everything below formats in. */
  locale: string;
  /** A stored number, at the precision it was stored with. */
  formatNumber: (value: number) => string;
  /** Items in the locale's list pattern: "a, b, and c". */
  formatList: (items: readonly string[]) => string;
}>;

/** How values are written, in the language the participant reads. */
export type DynamicValueFormatters = Readonly<{
  format: ValueFormat;
  /** A protocol-authored label, such as an option's, as text. */
  resolveLabel: (label: LocalizedString) => string;
  /** "Yes" and "No", for a true or false value with no option labels. */
  booleanWords: Readonly<{ yes: string; no: string }>;
  /**
   * The message of the translatable string that text shows as a value: a node
   * type's Label. It is the translation in the language of the text that shows
   * it (`textLocale`) when it has one there, else the translation that any
   * protocol text falls back to, with the language it is in.
   */
  translationOf: (
    text: LocalizedString,
    textLocale: LocaleTag,
  ) => Readonly<{ message: string; locale: LocaleTag }>;
  /**
   * What is shown in place of an encrypted attribute's answer that is not
   * decrypted.
   */
  encryptedValue: () => string;
}>;

/**
 * A piece of resolved text: words of the message, or a value in it, with the
 * name the message gives it and its text. A value read from an encrypted
 * attribute is marked `encrypted`.
 *
 * A node's Label is marked `wording`: it is the researcher's wording, or
 * Network Canvas's, shown as the words around it are, and not a value filled
 * in for the participant. Its `parts` are its text resolved in turn: its own
 * words, which are one line of markdown (bold, italics), and the values it
 * shows, which are filled in as any other value is. Its `text` is the words it
 * shows, without markup, values and all. It is kept apart from the words
 * around it, so that its markup and theirs are never read as one. Every other
 * value, a dynamic attribute included, is data.
 */
export type DynamicTextPart =
  | string
  | Readonly<{
      name: string;
      text: string;
      wording?: undefined;
      encrypted?: EncryptedReading;
    }>
  | Readonly<{
      name: string;
      text: string;
      wording: true;
      parts: readonly DynamicTextPart[];
    }>;

type WordingPart = Extract<DynamicTextPart, Readonly<{ wording: true }>>;

const dateFormats = new Map<string, Intl.DateTimeFormat>();
const dateFormat = (
  locale: string,
  options: Intl.DateTimeFormatOptions,
): Intl.DateTimeFormat => {
  const key = `${locale}|${JSON.stringify(options)}`;
  let formatter = dateFormats.get(key);
  if (formatter === undefined) {
    formatter = new Intl.DateTimeFormat(locale, options);
    dateFormats.set(key, formatter);
  }
  return formatter;
};

/**
 * A date as the participant's language writes it. A date picker stores a day
 * (`2024-03-05`), a month (`2024-03`) or a year (`2024`), which are calendar
 * dates rather than instants, so they are formatted in UTC and never shift a
 * day with the participant's time zone. Anything else is read as an instant.
 */
const formatDate = (value: unknown, locale: string): string => {
  if (typeof value === 'string') {
    const stored = storedCalendarDate(value);
    if (stored !== undefined) {
      const { date, precision } = stored;
      // Shown as stored rather than as a different date.
      if (date === undefined) return value;
      return dateFormat(locale, {
        timeZone: 'UTC',
        year: 'numeric',
        ...(precision !== 'year' && { month: 'long' }),
        ...(precision === 'day' && { day: 'numeric' }),
      }).format(date);
    }
  }
  const date =
    value instanceof Date
      ? value
      : typeof value === 'number'
        ? new Date(value)
        : typeof value === 'string'
          ? storedInstant(value)
          : undefined;
  if (date === undefined || Number.isNaN(date.getTime())) return String(value);
  return dateFormat(locale, { dateStyle: 'long' }).format(date);
};

const languageNames = new Map<string, Intl.DisplayNames>();

/**
 * A language, given by its tag, as the participant's language names it
 * ("Spanish" for `es`), or the tag as written where it names no language.
 */
const formatLanguage = (tag: string, locale: string): string => {
  let names = languageNames.get(locale);
  if (names === undefined) {
    names = new Intl.DisplayNames([locale], { type: 'language' });
    languageNames.set(locale, names);
  }
  try {
    return names.of(tag) ?? tag;
  } catch {
    // A tag that is not well formed.
    return tag;
  }
};

const optionLabel = (
  variable: ValueDescription | undefined,
  value: unknown,
  formatters: DynamicValueFormatters,
): string | undefined => {
  const option = variable?.options?.find((candidate) =>
    isSameOptionValue(value, candidate.value),
  );
  return option === undefined
    ? undefined
    : formatters.resolveLabel(option.label);
};

const formatOne = (
  value: unknown,
  variable: ValueDescription | undefined,
  formatters: DynamicValueFormatters,
): string => {
  const label = optionLabel(variable, value, formatters);
  if (label !== undefined) return label;
  // A valid protocol never shows a yes/no attribute without labels as words
  // (`dynamicValueUnshowableReason`); the interface's Yes and No only keep
  // text readable if one reaches the interview anyway.
  if (typeof value === 'boolean') {
    return value ? formatters.booleanWords.yes : formatters.booleanWords.no;
  }
  if (typeof value === 'number') return formatters.format.formatNumber(value);
  return String(value);
};

/**
 * A present value as text in the participant's language: numbers and dates
 * in its formats, an option by its label, a list in its list pattern, a
 * language by its name, an encrypted answer that is not decrypted as
 * `encryptedValue`, and text as written.
 */
const formatDynamicValue = (
  resolved: Extract<DynamicValueReading, { missing: false }>,
  formatters: DynamicValueFormatters,
): string => {
  if (isLocked(resolved)) return formatters.encryptedValue();
  const { value, variable, intrinsic } = resolved;
  if (intrinsic === 'interviewLanguage' && typeof value === 'string') {
    return formatLanguage(value, formatters.format.locale);
  }
  const type =
    intrinsic === undefined
      ? variable?.type
      : INTRINSIC_DYNAMIC_VALUES[intrinsic].type;
  if (type === 'datetime') {
    return formatDate(value, formatters.format.locale);
  }
  if (Array.isArray(value)) {
    return formatters.format.formatList(
      value.map((item) => formatOne(item, variable, formatters)),
    );
  }
  return formatOne(value, variable, formatters);
};

/**
 * The values `message` refers to. Text is resolved again each time a value
 * it shows changes, mostly from messages that have not, so readings are kept
 * (`boundedCache`).
 */
const referencesIn: (message: string) => readonly DynamicValueReference[] =
  boundedCache(500, dynamicValueReferencesIn);

/** What a caller can learn about text while it is resolved. */
export type ResolveTextOptions = Readonly<{
  /**
   * Told of the names `message` uses that stand for nothing, which read as
   * missing: only a protocol that skipped validation contains one.
   */
  onUnknownNames?: (message: string, names: readonly string[]) => void;
}>;

/**
 * The words that resolved parts show, without markup: their markdown read
 * as one line, each value as its text.
 */
const plainWordsOf = (parts: readonly DynamicTextPart[]): string =>
  inlineMarkdownText(parts)
    .map((part) => (typeof part === 'string' ? part : part.text))
    .join('');

/** A node type's Label: its text in each language, and what the text reads. */
type LabelDefinition = Readonly<{
  text: LocalizedString;
  sources: LogicSources;
}>;

/**
 * The Label of the node in `role`, as its type's Label is
 * (`nodeLabelDefinition`), which reads what every definition of the node type
 * can (`sourcesOfOwner`). Undefined for a role that is not a node, where the
 * sources say nothing of the node's type, and where the host has already read the
 * Label (`labelOverrides`), which text reads as logic does.
 */
const labelDefinition = (
  role: DynamicValueRole,
  sources: LogicSources,
): LabelDefinition | undefined => {
  if (sources.labelOverrides?.[role] !== undefined) return undefined;
  const owner = ownerInRole(role, sources);
  if (owner?.self !== 'node') return undefined;
  return {
    text: nodeLabelDefinition(owner.definition).text,
    sources: sourcesOfOwner(owner, role, sources),
  };
};

/**
 * The Label `label`, named `name`, as a part of text written in `locale`: its
 * translation there (`translationOf`) resolved as any text is, with its own
 * sources, so that its conditional text chooses its words as a stage's text
 * does. Undefined, as a missing value is, where it shows no words.
 */
const labelPart = (
  name: string,
  label: LabelDefinition,
  locale: LocaleTag,
  formatters: DynamicValueFormatters,
  options: ResolveTextOptions,
): WordingPart | undefined => {
  if (Object.keys(label.text).length === 0) return undefined;
  const shown = formatters.translationOf(label.text, locale);
  const parts = resolveParts(
    shown.message,
    shown.locale,
    label.sources,
    formatters,
    { insideLabel: true, options },
  );
  const text = plainWordsOf(parts);
  if (text === '') return undefined;
  // The Label of a node with no Node number (one that is in no network and
  // is given none) shows nothing where it shows no value: its words alone
  // ("Node") name no node.
  if (
    nodeNumberOf(label.sources, 'node') === undefined &&
    !parts.some((part) => typeof part !== 'string')
  ) {
    return undefined;
  }
  return { name, text, wording: true, parts };
};

/**
 * Where resolved parts show encrypted answers, the encrypted attributes whose
 * plaintext they still need, each once (one that its host asks to decrypt
 * once per `decrypt`); undefined where they show none.
 *
 * These are the only answers whose plaintext text needs. A select or a
 * condition chooses by whether an encrypted answer is there, which its
 * ciphertext shows: validation refuses every other comparison of one (an
 * encrypted attribute is text, which has no cases; a rule may only ask
 * whether it has an answer; and what is made from it is text too). An answer
 * read only to choose, or only in a version that is not shown, is in no part,
 * so a host that decrypts what this gives never asks for a passphrase that the
 * words shown do not need.
 */
export const encryptionOf = (
  parts: readonly DynamicTextPart[],
): EncryptedReading | undefined => {
  let showsEncrypted = false;
  const waitingFor = new Map<unknown, LockedAttribute>();
  const visit = (each: readonly DynamicTextPart[]) => {
    for (const part of each) {
      if (typeof part === 'string') continue;
      if (part.wording === true) {
        visit(part.parts);
      } else if (part.encrypted !== undefined) {
        showsEncrypted = true;
        for (const locked of part.encrypted.waitingFor) {
          waitingFor.set(locked.decrypt ?? locked.variableId, locked);
        }
      }
    }
  };
  visit(parts);
  return showsEncrypted ? { waitingFor: [...waitingFor.values()] } : undefined;
};

const listFormats = new Map<string, Intl.ListFormat>();

/**
 * `items` as the list `locale` writes ("Ava, Ben and Cal"), with each item a
 * value part named `name` and the words that join them text.
 */
const listPartsOf = (
  name: string,
  items: readonly string[],
  locale: string,
): DynamicTextPart[] => {
  let lists = listFormats.get(locale);
  if (lists === undefined) {
    lists = new Intl.ListFormat(locale, { type: 'conjunction', style: 'long' });
    listFormats.set(locale, lists);
  }
  return lists
    .formatToParts(items)
    .map((item) =>
      item.type === 'element' ? { name, text: item.value } : item.value,
    );
};

/**
 * The parts of `message`, written in `locale`, as the values here read it
 * (see `resolveTextParts`). A message that shows no values is its words,
 * with the message's escapes read.
 */
const resolveParts = (
  message: string,
  locale: LocaleTag,
  sources: LogicSources,
  formatters: DynamicValueFormatters,
  {
    insideLabel,
    options,
  }: Readonly<{
    /**
     * Whether the text is a Label's, which shows no Label: neither its own nor
     * another. So Labels are never resolved inside one another.
     */
    insideLabel: boolean;
    options: ResolveTextOptions;
  }>,
): DynamicTextPart[] => {
  const references = message.includes('{') ? referencesIn(message) : [];
  // A contextual value that the place showing the text does not supply is
  // a forgotten value: it reads as missing, as a name that stands for
  // nothing does.
  const unknown = references.flatMap(({ name, parsed }) =>
    parsed === undefined ||
    (parsed.kind === 'contextual' &&
      (sources.contextual === undefined ||
        !Object.hasOwn(sources.contextual, name)))
      ? [name]
      : [],
  );
  if (unknown.length > 0) options.onUnknownNames?.(message, unknown);
  const lists = new Set(
    references.flatMap(({ name, parsed }) =>
      parsed?.kind === 'contextual' ? [name] : [],
    ),
  );

  const wordings = new Map<string, WordingPart | undefined>();
  const resolved = new Map<string, DynamicValueReading>();
  for (const { name, parsed } of references) {
    if (parsed === undefined) {
      resolved.set(name, MISSING);
      continue;
    }
    const label =
      parsed.kind === 'label' && !insideLabel
        ? labelDefinition(parsed.role, sources)
        : undefined;
    if (label === undefined) {
      resolved.set(name, readDynamicValue(parsed, sources));
      continue;
    }
    const part = labelPart(name, label, locale, formatters, options);
    wordings.set(name, part);
    resolved.set(
      name,
      part === undefined ? MISSING : { missing: false, value: part.text },
    );
  }
  const stateOf = (
    name: string,
    caseKeys: readonly string[],
  ): DynamicValueState => {
    const value = resolved.get(name);
    if (value === undefined || value.missing) return { missing: true };
    const { variable } = value;
    const key = dynamicValueCaseOf(
      value.value,
      variable?.options === undefined ? undefined : variable,
      caseKeys,
    );
    return {
      missing: false,
      ...(key !== undefined && { case: key }),
      ...(typeof value.value === 'number' && { count: value.value }),
    };
  };

  return dynamicMessageParts(message, locale, stateOf).flatMap(
    (part): DynamicTextPart[] => {
      if (typeof part === 'string') return [part];
      if (wordings.has(part.argument)) {
        const wording = wordings.get(part.argument);
        return wording === undefined ? [] : [wording];
      }
      const value = resolved.get(part.argument);
      // Validation shows a value only where it is present; one that is
      // missing anyway (a role not on screen) shows nothing.
      if (value === undefined || value.missing) return [];
      // A contextual list (the names of several people) is joined as the
      // language joins a list, each item a value of its own and the words
      // between them words.
      if (lists.has(part.argument) && Array.isArray(value.value)) {
        return listPartsOf(
          part.argument,
          value.value.map(String),
          formatters.format.locale,
        );
      }
      const { encrypted } = value;
      return [
        {
          name: part.argument,
          text: formatDynamicValue(value, formatters),
          ...(encrypted !== undefined && { encrypted }),
        },
      ];
    },
  );
};

/**
 * The version of `message` (written in `locale`) that the values at this
 * place read, as parts, with each value it shows formatted. Each name the
 * message uses is read for what it stands for (see `parseDynamicValueName`):
 * an attribute or a dynamic attribute, a value the interview knows, a
 * condition and a function's result, each as `readDynamicValue` reads it, and
 * the Label of a node on screen, which shows its own text, resolved in turn on
 * that node. Selects and
 * plurals on a value are decided here, so a participant's value never
 * reaches ICU matching: a select takes `missing` for a missing value, else
 * the case the value chooses among the select's own (see
 * `dynamicValueCaseOf`), else `other`.
 *
 * A name that stands for nothing reads as missing, as validation would have
 * refused it (`options.onUnknownNames` is told of it). A message that does
 * not parse is its own one part.
 */
export const resolveTextParts = (
  message: string,
  locale: LocaleTag,
  sources: LogicSources,
  formatters: DynamicValueFormatters,
  options: ResolveTextOptions = {},
): DynamicTextPart[] =>
  resolveParts(message, locale, withValueCache(sources), formatters, {
    insideLabel: false,
    options,
  });

/**
 * The Label of the node in `role` as a part of text written in `locale`, as
 * `resolveTextParts` shows `<role>_label`: undefined where the sources do not
 * say which type the node is of, and where it shows no words.
 */
export const labelPartOf = (
  role: LabelledDynamicValueRole,
  locale: LocaleTag,
  sources: LogicSources,
  formatters: DynamicValueFormatters,
): WordingPart | undefined => {
  const label = labelDefinition(role, withValueCache(sources));
  return label === undefined
    ? undefined
    : labelPart(
        dynamicValueNameFor({ kind: 'label', role }),
        label,
        locale,
        formatters,
        {},
      );
};
