import {
  chooseVersion,
  type CodebookDynamicAttribute,
  type Conditions,
  type DynamicAttributes,
  type DynamicValueReference,
  dynamicValueReferencesIn,
  type DynamicValueRole,
  type DynamicValueState,
  dynamicMessageParts,
  dynamicValueCaseOf,
  dynamicValueNameFor,
  type Functions,
  inlineMarkdownText,
  INTRINSIC_DYNAMIC_VALUES,
  isSameOptionValue,
  type Label,
  type LabelledDynamicValueRole,
  type LocaleTag,
  type LocalizedString,
  logicOfDynamicAttribute,
  nodeLabelDefinition,
  NUMBER_WORDING_COUNT,
  type ParsedDynamicValuePath,
  parseDynamicValueName,
  type StoredDynamicAttribute,
  type Variable,
} from '@codaco/protocol-validation';
import { boundedCache, readOwnProperty } from '@codaco/shared-consts';

import { functionResult, nodeNumberOf } from './functions.ts';
import { logicInputsFor, readDynamicValue } from './logicInputs.ts';
import {
  type DynamicValueReading,
  type EncryptedReading,
  isLocked,
  type LogicSources,
  MISSING,
} from './sources.ts';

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
   * The message of a translatable string that text shows as a value: a
   * dynamic attribute's text or a node type's own Label (LEGACY(W3-E): the
   * wording of a stage dynamic attribute's chosen version). It is the
   * translation in the language of the text that shows it (`textLocale`)
   * when it has one there, else the translation that any protocol text falls
   * back to, with the language it is in.
   */
  versionOf: (
    wording: LocalizedString,
    textLocale: LocaleTag,
  ) => Readonly<{ message: string; locale: LocaleTag }>;
  /**
   * What is shown in place of an encrypted attribute's answer that is not
   * decrypted.
   */
  encryptedValue: () => string;
  /**
   * The message of the default Label for text written in `textLocale`, and
   * the language it is in: Network Canvas's wording (the interface text
   * `defaultNodeLabel`) as the protocol words it, with its arguments named
   * as a node type's text names the definitions they are bound to
   * (`defaultNodeLabelMessage`). Undefined where there is none, and then the
   * default Label shows nothing.
   */
  defaultNodeLabel: (
    textLocale: LocaleTag,
  ) => Readonly<{ message: string; locale: LocaleTag }> | undefined;
}>;

/**
 * Everything text can show at one place: what logic reads there
 * (`LogicSources`), which includes the codebook whose entity types' dynamic
 * attributes and Labels text shows, and, LEGACY(W3-E), the stage's own
 * dynamic attributes, by id, that text names without a role (`dynamic_<id>`).
 */
export type TextSources = LogicSources &
  Readonly<{ dynamicAttributes?: DynamicAttributes | undefined }>;

/**
 * A piece of resolved text: words of the message, or a value in it, with the
 * name the message gives it and its text. A value read from an encrypted
 * attribute is marked `encrypted`.
 *
 * A dynamic attribute (a Label included) is marked `wording`: it is the
 * researcher's wording, or Network Canvas's, shown as the words around it
 * are, and not a value filled in for the participant. Its `parts` are its
 * text resolved in turn: its own words, which are one line of markdown
 * (bold, italics), and
 * the values it shows, which are filled in as any other value is. Its
 * `text` is the words it shows, without markup, values and all. It is kept
 * apart from the words around it, so that its markup and theirs are never
 * read as one.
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

const DATE_ONLY = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/;
const ISO_INSTANT =
  /^(\d{4})-(\d{2})-(\d{2})T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})?$/;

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
 * The UTC day a stored year, month and day name, or undefined when they name
 * none: a day that is not on the calendar (`2024-02-31`) would roll over into
 * another, and year 0 is before the first a date picker offers.
 */
const calendarDate = (
  year: string,
  month = '01',
  day = '01',
): Date | undefined => {
  // Date.UTC reads years 0-99 as 1900-1999; setUTCFullYear takes the year as
  // written.
  const date = new Date(0);
  date.setUTCFullYear(Number(year), Number(month) - 1, Number(day));
  return Number(year) >= 1 &&
    date.getUTCMonth() === Number(month) - 1 &&
    date.getUTCDate() === Number(day)
    ? date
    : undefined;
};

/**
 * A date as the participant's language writes it. A date picker stores a day
 * (`2024-03-05`), a month (`2024-03`) or a year (`2024`), which are calendar
 * dates rather than instants, so they are formatted in UTC and never shift a
 * day with the participant's time zone. Anything else is read as an instant.
 */
const formatDate = (value: unknown, locale: string): string => {
  if (typeof value === 'string') {
    const match = DATE_ONLY.exec(value);
    if (match) {
      const [, year = '', month, day] = match;
      const date = calendarDate(year, month, day);
      // Shown as stored rather than as a different date.
      if (date === undefined) return value;
      return dateFormat(locale, {
        timeZone: 'UTC',
        year: 'numeric',
        ...(month !== undefined && { month: 'long' }),
        ...(day !== undefined && { day: 'numeric' }),
      }).format(date);
    }
  }
  // Only a full ISO date and time on the calendar is read as an instant: the
  // engine's own parser accepts other text (`2024-1`) and invents the parts it
  // lacks, and rolls an impossible day over into another.
  const instant = typeof value === 'string' ? ISO_INSTANT.exec(value) : null;
  const date =
    value instanceof Date
      ? value
      : typeof value === 'number'
        ? new Date(value)
        : instant && calendarDate(instant[1] ?? '', instant[2], instant[3])
          ? new Date(instant.input)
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
  variable: Variable | undefined,
  value: unknown,
  formatters: DynamicValueFormatters,
): string | undefined => {
  if (variable === undefined || !('options' in variable)) return undefined;
  const option = variable.options?.find((candidate) =>
    isSameOptionValue(value, candidate.value),
  );
  return option === undefined
    ? undefined
    : formatters.resolveLabel(option.label);
};

const formatOne = (
  value: unknown,
  variable: Variable | undefined,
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

const NO_VALUES: ReadonlyMap<string, DynamicValueReading> = new Map();
const NOTHING_RESOLVING: ReadonlySet<string> = new Set();
const STAGE = 'stage';

type Resolving = Readonly<{
  /**
   * Values the message has besides those of `sources`: LEGACY(W3-E), the
   * number that a stage dynamic attribute's number wording is worded for.
   */
  extra: ReadonlyMap<string, DynamicValueReading>;
  /**
   * The dynamic attributes and functions being resolved, from the outermost
   * in: one that shows itself again would never finish, so there it shows
   * nothing. Validation refuses such wording.
   */
  resolving: ReadonlySet<string>;
  /**
   * Whose definitions are being read: the place the text is shown
   * (`STAGE`), or a codebook entity type (`Owner.key`). Function ids are
   * unique only within their owner, so a function is known by both.
   */
  owner: string;
  options: ResolveTextOptions;
}>;

/**
 * The words that resolved parts show, without markup: their markdown read
 * as one line, each value as its text.
 */
const plainWordsOf = (parts: readonly DynamicTextPart[]): string =>
  inlineMarkdownText(parts)
    .map((part) => (typeof part === 'string' ? part : part.text))
    .join('');

/** A codebook entity type's own definitions, as text reads them. */
type EntityDefinition = Readonly<{
  variables?: Readonly<Record<string, Variable>>;
  label?: Label;
  dynamicAttributes?: Readonly<Record<string, CodebookDynamicAttribute>>;
  conditions?: Conditions;
  functions?: Functions;
}>;

/**
 * The codebook entity type whose definitions text reads on the entity in
 * `role`: its key among the owners of definitions, the role by which its own
 * definitions name the entity (`self`), and its definition. Undefined where
 * the entity is not on screen or the sources give no codebook.
 */
type Owner = Readonly<{
  key: string;
  self: 'node' | 'edge' | 'ego';
  definition: EntityDefinition;
}>;

const NO_DEFINITION: EntityDefinition = {};

const ownerOf = (
  role: DynamicValueRole,
  sources: TextSources,
): Owner | undefined => {
  const { codebook } = sources;
  // A role with no attributes is not on screen.
  if (codebook === undefined || sources.attributes[role] === undefined) {
    return undefined;
  }
  if (role === 'ego') {
    return {
      key: 'ego',
      self: 'ego',
      definition: codebook.ego ?? NO_DEFINITION,
    };
  }
  const type = sources.types?.[role];
  if (type === undefined) return undefined;
  if (role === 'edge') {
    const definition = codebook.edge?.[type] ?? NO_DEFINITION;
    return { key: `edge ${type}`, self: 'edge', definition };
  }
  const definition = codebook.node?.[type] ?? NO_DEFINITION;
  return { key: `node ${type}`, self: 'node', definition };
};

/** `value` as the entry of `role`, or no entries where it is undefined. */
const entryFor = <T>(
  role: DynamicValueRole,
  value: T | undefined,
): Readonly<Partial<Record<DynamicValueRole, T>>> =>
  value === undefined ? {} : { [role]: value };

/**
 * What a codebook entity type's definitions read on the entity in `role`:
 * the entity itself, under the owner's own role, with its attributes, id,
 * type, whether it is the participant and its Node number; the owner's
 * conditions and functions; the network; and today's date. Nothing else of
 * the place they are shown: no other entity, no interview attribute.
 */
const sourcesOfOwner = (
  role: DynamicValueRole,
  owner: Owner,
  conditions: Conditions | undefined,
  functions: Functions | undefined,
  sources: TextSources,
): TextSources => {
  const { self, definition } = owner;
  const { readAttribute, intrinsics } = sources;
  const type = sources.types?.[role];
  return {
    attributes: { [self]: sources.attributes[role] ?? {} },
    entityIds: entryFor(self, sources.entityIds?.[role]),
    nodeType: self === 'node' ? type : undefined,
    connectivity: sources.connectivity,
    intrinsics: intrinsics?.now === undefined ? {} : { now: intrinsics.now },
    participants: entryFor(self, sources.participants?.[role]),
    labelOverrides: entryFor(self, sources.labelOverrides?.[role]),
    nodeNumbers: entryFor(self, nodeNumberOf(sources, role)),
    types: entryFor(self, type),
    conditions,
    functions,
    network: sources.network,
    codebook: sources.codebook,
    variablesFor: (asked) =>
      asked === self ? (definition.variables ?? {}) : undefined,
    ...(readAttribute !== undefined && {
      readAttribute: (asked: DynamicValueRole, variableId: string) =>
        asked === self
          ? readAttribute(role, variableId)
          : { kind: 'value' as const, value: undefined },
    }),
  };
};

/**
 * What a dynamic attribute shows, before it is read:
 * - `text`: a codebook entity type's dynamic attribute, or a node type's own
 *   Label, whose text in each language is one line with inline logic;
 * - `defaultLabel`: the default Label, Network Canvas's wording
 *   (`DynamicValueFormatters.defaultNodeLabel`);
 * - `stage`: LEGACY(W3-E), a stage's own dynamic attribute, whose logic
 *   chooses one of its versions.
 */
type DefinitionContent =
  | Readonly<{ kind: 'text'; text: LocalizedString }>
  | Readonly<{ kind: 'defaultLabel' }>
  | Readonly<{ kind: 'stage'; definition: StoredDynamicAttribute<unknown> }>;

/**
 * A dynamic attribute as text reads it: what it shows, the sources its text
 * reads, and its key among everything being resolved.
 */
type Definition = Readonly<{
  key: string;
  /** Whose definition it is (see `Resolving.owner`). */
  owner: string;
  content: DefinitionContent;
  sources: TextSources;
}>;

/**
 * The dynamic attribute that `parsed` names where `sources` describes what is
 * on screen, or undefined where it names none that text can read here:
 * - a dynamic attribute of the type of the entity in its role
 *   (`<role>_dynamic_<id>`), its text read with its entity type's sources;
 * - the Label of the node in its role (`<role>_label`), as its type's Label
 *   is (`nodeLabelDefinition`): its own text, or the default Label, each
 *   read with the conditions and functions that it reads;
 * - LEGACY(W3-E): a stage's own dynamic attribute (`dynamic_<id>`), read with
 *   the stage's sources.
 *
 * Undefined, too, for a Label that the host overrides (`labelOverrides`),
 * and for one where the sources say nothing of the node's type: text reads
 * both as logic does, from `labelOverrides`, else from `labels`
 * (LEGACY(W3-E)).
 */
const definitionNamed = (
  parsed: ParsedDynamicValuePath,
  sources: TextSources,
): Definition | undefined => {
  if (parsed.kind === 'dynamicAttribute' && parsed.role === undefined) {
    const definition =
      sources.dynamicAttributes === undefined
        ? undefined
        : readOwnProperty(sources.dynamicAttributes, parsed.id);
    return definition === undefined
      ? undefined
      : {
          key: `${STAGE} ${parsed.id}`,
          owner: STAGE,
          content: { kind: 'stage', definition },
          sources,
        };
  }
  if (parsed.kind !== 'dynamicAttribute' && parsed.kind !== 'label') {
    return undefined;
  }
  const { role } = parsed;
  if (role === undefined) return undefined;
  // A label that the host shows in place of the codebook Label is read as
  // logic reads it.
  if (parsed.kind === 'label' && sources.labelOverrides?.[role] !== undefined) {
    return undefined;
  }
  const owner = ownerOf(role, sources);
  if (owner === undefined) return undefined;
  const own = owner.definition;
  if (parsed.kind === 'dynamicAttribute') {
    const definition =
      own.dynamicAttributes === undefined
        ? undefined
        : readOwnProperty(own.dynamicAttributes, parsed.id);
    return definition === undefined
      ? undefined
      : {
          key: `${owner.key} ${parsed.id}`,
          owner: owner.key,
          content: { kind: 'text', text: definition.text },
          sources: sourcesOfOwner(
            role,
            owner,
            own.conditions,
            own.functions,
            sources,
          ),
        };
  }
  if (owner.self !== 'node') return undefined;
  const label = nodeLabelDefinition(own);
  return {
    key: `${owner.key} label`,
    owner: owner.key,
    content:
      label.kind === 'custom'
        ? { kind: 'text', text: label.text }
        : { kind: 'defaultLabel' },
    sources: sourcesOfOwner(
      role,
      owner,
      label.conditions,
      label.functions,
      sources,
    ),
  };
};

/**
 * The message that a dynamic attribute shows in text written in `locale`,
 * the language it is in, and the values it has besides those of its
 * sources: its text's translation (`versionOf`), or the default Label's
 * message (`defaultNodeLabel`). LEGACY(W3-E): for a stage's own dynamic
 * attribute, the wording of the version its logic chooses, with the number
 * that number wording is worded for (`NUMBER_WORDING_COUNT`). Undefined
 * where there is none to show.
 */
const messageOf = (
  definition: Definition,
  locale: LocaleTag,
  formatters: DynamicValueFormatters,
):
  | Readonly<{
      message: string;
      locale: LocaleTag;
      extra: ReadonlyMap<string, DynamicValueReading>;
    }>
  | undefined => {
  const { content } = definition;
  if (content.kind === 'text') {
    return { ...formatters.versionOf(content.text, locale), extra: NO_VALUES };
  }
  if (content.kind === 'defaultLabel') {
    const message = formatters.defaultNodeLabel(locale);
    return message === undefined ? undefined : { ...message, extra: NO_VALUES };
  }
  // LEGACY(W3-E): a stage's own dynamic attribute.
  const choice = chooseVersion(
    logicOfDynamicAttribute(content.definition),
    logicInputsFor(definition.sources, locale),
  );
  const wording = choice.content;
  if (!isLocalizedString(wording)) return undefined;
  return {
    ...formatters.versionOf(wording, locale),
    extra:
      choice.kind === 'counted'
        ? new Map([
            [NUMBER_WORDING_COUNT, { missing: false, value: choice.count }],
          ])
        : NO_VALUES,
  };
};

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Whether `wording` is a translation of a version into each language. */
const isLocalizedString = (wording: unknown): wording is LocalizedString =>
  isRecord(wording) &&
  Object.values(wording).every((message) => typeof message === 'string');

/**
 * The dynamic attribute `definition`, named `name`, as a part of text written
 * in `locale`: its message (`messageOf`) resolved as any text is, with its
 * own sources, so that its inline logic chooses its words as a stage's text
 * does. Undefined, as a missing value is, where it is already being resolved
 * further out, and where it shows no words.
 */
const definitionPart = (
  name: string,
  definition: Definition,
  locale: LocaleTag,
  formatters: DynamicValueFormatters,
  { resolving, options }: Resolving,
): WordingPart | undefined => {
  if (resolving.has(definition.key)) return undefined;
  const shown = messageOf(definition, locale, formatters);
  if (shown === undefined) return undefined;
  const parts = resolveParts(
    shown.message,
    shown.locale,
    definition.sources,
    formatters,
    {
      extra: shown.extra,
      resolving: new Set([...resolving, definition.key]),
      owner: definition.owner,
      options,
    },
  );
  const text = plainWordsOf(parts);
  if (text === '') return undefined;
  // The default Label of a node with no Node number (one that is in no
  // network and is given none) shows the name or label it finds, and
  // nothing where it finds neither: its words alone ("Node") name no node.
  if (
    definition.content.kind === 'defaultLabel' &&
    nodeNumberOf(definition.sources, 'node') === undefined &&
    !parts.some((part) => typeof part !== 'string')
  ) {
    return undefined;
  }
  return { name, text, wording: true, parts };
};

/**
 * The value `name` stands for where text shows it: a dynamic attribute or a
 * Label as the words its text shows, a function's result with the value it
 * takes read so too, and anything else as logic reads it.
 */
const readForText = (
  name: string,
  locale: LocaleTag,
  sources: TextSources,
  formatters: DynamicValueFormatters,
  context: Resolving,
): DynamicValueReading => {
  const parsed = parseDynamicValueName(name);
  if (parsed === undefined) return MISSING;
  const definition = definitionNamed(parsed, sources);
  if (definition !== undefined) {
    const part = definitionPart(name, definition, locale, formatters, context);
    if (part === undefined) return MISSING;
    const encrypted = encryptionOf(part.parts);
    return {
      missing: false,
      value: part.text,
      ...(encrypted !== undefined && { encrypted }),
    };
  }
  if (parsed.kind === 'dynamicAttribute') return MISSING;
  if (parsed.kind === 'function') {
    return functionForText(parsed.id, locale, sources, formatters, context);
  }
  return readDynamicValue(parsed, sources);
};

/**
 * The result of the function `id` of `sources` where text shows it, taking
 * the value that First letters and Initials change as text shows it.
 */
const functionForText = (
  id: string,
  locale: LocaleTag,
  sources: TextSources,
  formatters: DynamicValueFormatters,
  context: Resolving,
): DynamicValueReading => {
  const key = `function ${context.owner} ${id}`;
  if (context.resolving.has(key)) return MISSING;
  const use =
    sources.functions === undefined
      ? undefined
      : readOwnProperty(sources.functions, id);
  if (use === undefined) return MISSING;
  const inner: Resolving = {
    ...context,
    resolving: new Set([...context.resolving, key]),
  };
  return functionResult(use, sources, (input) => {
    const read = readForText(input, locale, sources, formatters, inner);
    if (read.missing || isLocked(read)) return read;
    return { ...read, value: formatDynamicValue(read, formatters) };
  });
};

/**
 * Where resolved parts show encrypted answers, the encrypted attributes whose
 * plaintext they still need, each once; undefined where they show none.
 */
export const encryptionOf = (
  parts: readonly DynamicTextPart[],
): EncryptedReading | undefined => {
  let showsEncrypted = false;
  const waitingFor = new Set<string>();
  const visit = (each: readonly DynamicTextPart[]) => {
    for (const part of each) {
      if (typeof part === 'string') continue;
      if (part.wording === true) {
        visit(part.parts);
      } else if (part.encrypted !== undefined) {
        showsEncrypted = true;
        for (const id of part.encrypted.waitingFor) waitingFor.add(id);
      }
    }
  };
  visit(parts);
  return showsEncrypted ? { waitingFor: [...waitingFor] } : undefined;
};

/**
 * The parts of `message`, written in `locale`, as the values here read it
 * (see `resolveTextParts`). A message that shows no values is its words,
 * with the message's escapes read.
 */
const resolveParts = (
  message: string,
  locale: LocaleTag,
  sources: TextSources,
  formatters: DynamicValueFormatters,
  context: Resolving,
): DynamicTextPart[] => {
  const { extra, options } = context;
  const references = message.includes('{') ? referencesIn(message) : [];
  const unknown = references.flatMap(({ name, parsed }) =>
    parsed === undefined && !extra.has(name) ? [name] : [],
  );
  if (unknown.length > 0) options.onUnknownNames?.(message, unknown);

  const wordings = new Map<string, WordingPart | undefined>();
  const resolved = new Map<string, DynamicValueReading>();
  for (const { name, parsed } of references) {
    const own = extra.get(name);
    if (own !== undefined) {
      resolved.set(name, own);
      continue;
    }
    const definition =
      parsed === undefined ? undefined : definitionNamed(parsed, sources);
    if (definition !== undefined) {
      const part = definitionPart(
        name,
        definition,
        locale,
        formatters,
        context,
      );
      wordings.set(name, part);
      resolved.set(
        name,
        part === undefined ? MISSING : { missing: false, value: part.text },
      );
    } else {
      resolved.set(
        name,
        readForText(name, locale, sources, formatters, context),
      );
    }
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
      variable !== undefined && 'options' in variable ? variable : undefined,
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
 * an attribute, a value the interview knows, a condition, a function's
 * result, and a dynamic attribute or Label of an entity on screen, which
 * shows its own text, resolved in turn on that entity. Selects and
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
  sources: TextSources,
  formatters: DynamicValueFormatters,
  options: ResolveTextOptions = {},
): DynamicTextPart[] =>
  resolveParts(message, locale, sources, formatters, {
    extra: NO_VALUES,
    resolving: NOTHING_RESOLVING,
    owner: STAGE,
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
  sources: TextSources,
  formatters: DynamicValueFormatters,
): WordingPart | undefined => {
  const parsed = { kind: 'label', role } as const;
  const definition = definitionNamed(parsed, sources);
  const name = dynamicValueNameFor(parsed);
  return definition === undefined
    ? undefined
    : definitionPart(name, definition, locale, formatters, {
        extra: NO_VALUES,
        resolving: NOTHING_RESOLVING,
        owner: STAGE,
        options: {},
      });
};
