import { z } from 'zod';

import type { ContextualBinding } from '../schemas/9/contextual-values.ts';
import type { DynamicValueSite } from '../schemas/9/dynamic-values.ts';
import {
  getLocalizedStringDescriptor,
  type LocalizedString,
  type LocalizedStringFormat,
  type LocalizedTextLines,
  type LocalizedTextShape,
  type TextHeadingLevel,
} from '../schemas/9/localized-string.ts';
// Imported from its own module for the reason given in
// `collectEntityAttributeReferences.ts`.
import { ProtocolStructureSchema } from '../schemas/9/protocol-structure.ts';
import { type TextPlace, textPlaceOf, type TextRoot } from './textPlace.ts';

export type LocalizedStringHit = Readonly<{
  path: (string | number)[];
  /**
   * What the string is, by where it sits (see `textPlaceOf`), read against
   * the root that the walk started from. A copy of a hit whose `path` is
   * changed needs its place read again.
   */
  place: TextPlace;
  value: LocalizedString;
  format: LocalizedStringFormat;
  /** One line or several (see `LocalizedTextShape`). */
  lines: LocalizedTextLines;
  /**
   * For built-in wording: the contextual values that Network Canvas supplies
   * where it is shown (see `contextual-values.ts`).
   */
  contextualValues?: ContextualBinding;
  /** Where text that may show dynamic values sits; absent where it may not. */
  dynamicValues?: DynamicValueSite;
  /** The text may have no translation at all (see `localizedString`). */
  mayBeEmpty?: true;
  /** The text may contain files as blocks (see `LocalizedTextShape`). */
  assetBlocks?: true;
  /** The text may contain a form's fields (see `LocalizedTextShape`). */
  fieldBlocks?: true;
  /** The largest heading the text may contain (see `LocalizedTextShape`). */
  topHeadingLevel?: TextHeadingLevel;
}>;

export type LocalizedStringSite = Readonly<{
  path: (string | number)[];
  value: unknown;
  format: LocalizedStringFormat;
  /** One line or several (see `LocalizedTextShape`). */
  lines: LocalizedTextLines;
  /**
   * For built-in wording: the contextual values that Network Canvas supplies
   * where it is shown (see `contextual-values.ts`).
   */
  contextualValues?: ContextualBinding;
  /** Where text that may show dynamic values sits; absent where it may not. */
  dynamicValues?: DynamicValueSite;
  /** The text may have no translation at all (see `localizedString`). */
  mayBeEmpty?: true;
  /** The text may contain files as blocks (see `LocalizedTextShape`). */
  assetBlocks?: true;
  /** The text may contain a form's fields (see `LocalizedTextShape`). */
  fieldBlocks?: true;
  /** The largest heading the text may contain (see `LocalizedTextShape`). */
  topHeadingLevel?: TextHeadingLevel;
  /** The tagged declaration, shared by every site it describes. */
  schema: z.ZodType;
  /** The owning object lets the field be left out. */
  optional: boolean;
  /** The owning object keeps keys it does not declare, of any type. */
  looseContainer: boolean;
}>;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isZodType = (value: unknown): value is z.ZodType =>
  value instanceof z.ZodType;

const isLocalizedStringValue = (value: unknown): value is LocalizedString =>
  isRecord(value) &&
  Object.values(value).every((text) => typeof text === 'string');

// A pipe is read from its input side, which carries the same tags at the same
// paths as its narrowed output (`narrowed-variant-tags.test.ts` checks it)
// and still matches an in-progress edit. The
// schema is static, so each node is unwrapped once: reading its metadata and
// running zod's `instanceof` checks at every node of every walk was most of a
// walk's cost.
const unwrapped = new WeakMap<z.ZodType, z.ZodType>();
const unwrap = (schema: z.ZodType): z.ZodType => {
  const cached = unwrapped.get(schema);
  if (cached !== undefined) return cached;
  const result = unwrapUncached(schema);
  unwrapped.set(schema, result);
  return result;
};
const unwrapUncached = (schema: z.ZodType): z.ZodType => {
  let current = schema;
  for (;;) {
    if (getLocalizedStringDescriptor(current)) return current;
    let inner: unknown;
    if (
      current instanceof z.ZodOptional ||
      current instanceof z.ZodNullable ||
      current instanceof z.ZodDefault ||
      current instanceof z.ZodPrefault ||
      current instanceof z.ZodNonOptional ||
      current instanceof z.ZodReadonly ||
      current instanceof z.ZodCatch
    ) {
      inner = current.def.innerType;
    } else if (current instanceof z.ZodLazy) {
      inner = current.def.getter();
    } else if (current instanceof z.ZodPipe) {
      inner = current.in;
    }
    if (!isZodType(inner)) return current;
    current = inner;
  }
};

// The protocol schema is static, so each node's answer is computed once and
// the walk skips the large regions that hold no participant copy.
const subtreeHasLocalizedString = new WeakMap<z.ZodType, boolean>();
const hasLocalizedString = (schema: z.ZodType): boolean => {
  const node = unwrap(schema);
  const cached = subtreeHasLocalizedString.get(node);
  if (cached !== undefined) return cached;
  subtreeHasLocalizedString.set(node, false);
  let result = getLocalizedStringDescriptor(node) !== undefined;
  if (!result) {
    if (node instanceof z.ZodObject) {
      result = Object.values(node.shape).some(
        (child: unknown) => isZodType(child) && hasLocalizedString(child),
      );
    } else if (node instanceof z.ZodArray) {
      const element: unknown = node.element;
      result = isZodType(element) && hasLocalizedString(element);
    } else if (node instanceof z.ZodRecord) {
      const valueType: unknown = node.valueType;
      result = isZodType(valueType) && hasLocalizedString(valueType);
    } else if (node instanceof z.ZodUnion) {
      result = node.options.some(
        (option) => isZodType(option) && hasLocalizedString(option),
      );
    }
  }
  subtreeHasLocalizedString.set(node, result);
  return result;
};

const literalValuesOf = (schema: z.ZodType): unknown[] | undefined => {
  const node = unwrap(schema);
  if (node instanceof z.ZodLiteral) return [...node.values];
  if (node instanceof z.ZodEnum) return node.options;
  return undefined;
};

/**
 * The union branches a value can belong to, judged only by literal and enum
 * fields: the discriminator of a discriminated union, or any field that every
 * branch of a plain union pins (a variable's `type`). Nothing is parsed, so
 * no transform runs. A value no branch accepts is walked against every branch,
 * so an invalid document still reports the copy it holds.
 */
type UnionLayout = {
  options: z.ZodType[];
  // Each field that every branch pins, with the values each branch accepts.
  pinnedFields: { field: string; accepted: unknown[][] }[];
};

const unionLayouts = new WeakMap<z.ZodUnion, UnionLayout>();
const unionLayout = (union: z.ZodUnion): UnionLayout => {
  const cached = unionLayouts.get(union);
  if (cached !== undefined) return cached;
  const options = union.options.filter(isZodType);
  const shapes = options.map((option) => {
    const node = unwrap(option);
    return node instanceof z.ZodObject ? node.shape : undefined;
  });
  const fields =
    union instanceof z.ZodDiscriminatedUnion
      ? [union.def.discriminator]
      : Object.keys(shapes[0] ?? {});
  const pinnedFields = fields.flatMap((field) => {
    const accepted = shapes.map((shape) => {
      const fieldSchema: unknown = shape?.[field];
      return isZodType(fieldSchema) ? literalValuesOf(fieldSchema) : undefined;
    });
    return accepted.every((values): values is unknown[] => values !== undefined)
      ? [{ field, accepted }]
      : [];
  });
  const layout = { options, pinnedFields };
  unionLayouts.set(union, layout);
  return layout;
};

const candidateOptions = (
  union: z.ZodUnion,
  value: Record<string, unknown>,
): z.ZodType[] => {
  const { options, pinnedFields } = unionLayout(union);
  for (const { field, accepted } of pinnedFields) {
    const matching = options.filter((_option, index) =>
      accepted[index]?.includes(value[field]),
    );
    if (matching.length > 0) return matching;
  }
  return options;
};

// Whether a field may be left out is asked of its declaration once.
const fieldIsOptional = new WeakMap<z.ZodType, boolean>();
const isOptionalField = (field: z.ZodType): boolean => {
  const cached = fieldIsOptional.get(field);
  if (cached !== undefined) return cached;
  const result = field.safeParse(undefined).success;
  fieldIsOptional.set(field, result);
  return result;
};

type SiteContext = Pick<LocalizedStringSite, 'optional' | 'looseContainer'>;

const UNKEYED: SiteContext = { optional: false, looseContainer: false };

const walk = (
  schema: z.ZodType,
  value: unknown,
  path: (string | number)[],
  context: SiteContext,
): LocalizedStringSite[] => {
  if (value === undefined) return [];
  const node = unwrap(schema);

  const descriptor = getLocalizedStringDescriptor(node);
  if (descriptor) {
    return [
      {
        path,
        value,
        format: descriptor.format,
        lines: descriptor.lines,
        ...(descriptor.contextualValues === undefined
          ? {}
          : { contextualValues: descriptor.contextualValues }),
        ...(descriptor.dynamicValues === undefined
          ? {}
          : { dynamicValues: descriptor.dynamicValues }),
        ...(descriptor.mayBeEmpty === true ? { mayBeEmpty: true } : {}),
        ...(descriptor.assetBlocks === true ? { assetBlocks: true } : {}),
        ...(descriptor.fieldBlocks === true ? { fieldBlocks: true } : {}),
        ...(descriptor.topHeadingLevel === undefined
          ? {}
          : { topHeadingLevel: descriptor.topHeadingLevel }),
        schema: node,
        ...context,
      },
    ];
  }

  if (node instanceof z.ZodObject) {
    if (!isRecord(value)) return [];
    const shape = node.shape;
    const catchall: unknown = node.def.catchall;
    const looseContainer =
      isZodType(catchall) && !(catchall instanceof z.ZodNever);
    return Object.keys(shape).flatMap((key) => {
      const child: unknown = shape[key];
      if (!isZodType(child) || !hasLocalizedString(child)) return [];
      return walk(child, value[key], [...path, key], {
        optional: isOptionalField(child),
        looseContainer,
      });
    });
  }

  if (node instanceof z.ZodArray) {
    if (!Array.isArray(value)) return [];
    const element: unknown = node.element;
    if (!isZodType(element)) return [];
    return value.flatMap((item, index) =>
      walk(element, item, [...path, index], UNKEYED),
    );
  }

  if (node instanceof z.ZodRecord) {
    if (!isRecord(value)) return [];
    const valueType: unknown = node.valueType;
    if (!isZodType(valueType)) return [];
    return Object.keys(value).flatMap((key) =>
      walk(valueType, value[key], [...path, key], UNKEYED),
    );
  }

  if (node instanceof z.ZodUnion) {
    // A value that a branch of literals accepts is that branch, and holds
    // no text: a node type's Label that is `'default'`.
    if (
      !isRecord(value) &&
      node.options.some((option) =>
        isZodType(option) ? literalValuesOf(option)?.includes(value) : false,
      )
    ) {
      return [];
    }
    const options = isRecord(value)
      ? candidateOptions(node, value)
      : node.options.filter(isZodType);
    // Branches that agree on the value's literals can still differ in shape,
    // so each is walked and a site two of them share is reported once.
    const sites = new Map<string, LocalizedStringSite>();
    for (const option of options) {
      if (!hasLocalizedString(option)) continue;
      for (const site of walk(option, value, path, context)) {
        sites.set(JSON.stringify(site.path), site);
      }
    }
    return [...sites.values()];
  }

  return [];
};

/**
 * Every value that sits where `schema` declares a localized string, whatever
 * its current form, found from the `localizedString` tags in the schema rather
 * than from a list of paths. A site whose value is absent is not reported.
 *
 * Unlike `collectLocalizedStringsFromSchema`, a site holding something other
 * than a record of strings is reported too, so a document written before its
 * copy was localized can be read against the localized schema.
 */
export const collectLocalizedStringSites = (
  schema: z.ZodType,
  value: unknown,
): LocalizedStringSite[] => walk(schema, value, [], UNKEYED);

/**
 * Every participant-facing string in a value shaped like `schema`, found from
 * the `localizedString` tags in the schema rather than from a list of paths,
 * so a field converted to a localized string is covered without being
 * registered anywhere else.
 *
 * A site whose value is not a record of strings is skipped: schema validation
 * reports it, and the walk tolerates invalid and partial documents.
 *
 * `root` says what `value` is, for each hit's `place`: a protocol (the
 * default), or one owner of text, such as a stage read with the stage's own
 * schema (`'owner'`).
 */
export const collectLocalizedStringsFromSchema = (
  schema: z.ZodType,
  value: unknown,
  root: TextRoot = 'protocol',
): LocalizedStringHit[] =>
  collectLocalizedStringSites(schema, value).flatMap((site) =>
    isLocalizedStringValue(site.value)
      ? [
          {
            path: site.path,
            place: textPlaceOf(site.path, root),
            value: site.value,
            format: site.format,
            lines: site.lines,
            ...(site.contextualValues === undefined
              ? {}
              : { contextualValues: site.contextualValues }),
            ...(site.dynamicValues === undefined
              ? {}
              : { dynamicValues: site.dynamicValues }),
            ...(site.mayBeEmpty === true ? { mayBeEmpty: true } : {}),
            ...(site.assetBlocks === true ? { assetBlocks: true } : {}),
            ...(site.fieldBlocks === true ? { fieldBlocks: true } : {}),
            ...(site.topHeadingLevel === undefined
              ? {}
              : { topHeadingLevel: site.topHeadingLevel }),
          },
        ]
      : [],
  );

const samePath = (
  a: readonly (string | number)[],
  b: readonly (string | number)[],
) => a.length === b.length && a.every((part, index) => part === b[index]);

/**
 * The shape `schema` declares for the localized field at `path`, for an
 * editor to configure itself from the declaration rather than restate it.
 * A number in `path` stands for any element of an array.
 *
 * The field is found by the walk that finds a protocol's text for the
 * translation table (`collectLocalizedStringSites`): a value holding only
 * that field is walked against the schema, so optional fields, pipes and
 * unions are read as they are there. Throws when nothing is declared at
 * `path`, so an editor naming a field that does not exist fails as soon as
 * it loads.
 */
export const localizedTextShapeAt = (
  schema: z.ZodType,
  path: readonly (string | number)[],
): LocalizedTextShape => {
  const probe = path.reduceRight<unknown>(
    (inner, part) => (typeof part === 'number' ? [inner] : { [part]: inner }),
    {},
  );
  const target = path.map((part) => (typeof part === 'number' ? 0 : part));
  const site = collectLocalizedStringSites(schema, probe).find((candidate) =>
    samePath(candidate.path, target),
  );
  if (site === undefined) {
    throw new Error(`No localized text is declared at ${path.join('.')}.`);
  }
  return {
    format: site.format,
    lines: site.lines,
    ...(site.assetBlocks === true ? { assetBlocks: true } : {}),
    ...(site.fieldBlocks === true ? { fieldBlocks: true } : {}),
    ...(site.topHeadingLevel === undefined
      ? {}
      : { topHeadingLevel: site.topHeadingLevel }),
  };
};

/**
 * Where the stage setting at `path` of a stage of type `stageType` sits, and
 * the contextual values that its wording may show (see
 * `contextual-values.ts`), as the stage's schema declares them: what an
 * editor of built-in wording offers, read from the declaration rather than
 * restated. Throws when nothing is declared at `path`, so an editor naming a
 * setting that does not exist fails as soon as it is drawn.
 */
export const stageTextSiteAt = (
  stageType: string,
  path: readonly string[],
): Readonly<{
  dynamicValues?: DynamicValueSite;
  contextualValues?: ContextualBinding;
}> => {
  const stage = path.reduceRight<Record<string, unknown>>(
    (inner, part) => ({ [part]: inner }),
    {},
  );
  const target = ['stages', 0, ...path];
  const site = collectLocalizedStringSites(ProtocolStructureSchema, {
    stages: [{ ...stage, type: stageType }],
  }).find((candidate) => samePath(candidate.path, target));
  if (site === undefined) {
    throw new Error(
      `No localized text is declared at ${path.join('.')} of a ${stageType} stage.`,
    );
  }
  return {
    ...(site.dynamicValues === undefined
      ? {}
      : { dynamicValues: site.dynamicValues }),
    ...(site.contextualValues === undefined
      ? {}
      : { contextualValues: site.contextualValues }),
  };
};

export const collectLocalizedStrings = (
  protocol: unknown,
): LocalizedStringHit[] =>
  collectLocalizedStringsFromSchema(ProtocolStructureSchema, protocol);

/** A participant-facing string, with the declaration of the field it is in. */
export type LocalizedStringField = LocalizedStringHit &
  Readonly<{
    /**
     * The field's tagged declaration. Parsing a candidate value with it
     * applies every rule the field declares, so a rule added to a declaration
     * reaches each place that checks a value this way unchanged.
     */
    schema: z.ZodType;
  }>;

/**
 * Every participant-facing string in a protocol, exactly as
 * `collectLocalizedStrings` finds it, each with its field's declaration.
 */
export const collectLocalizedStringFields = (
  protocol: unknown,
): LocalizedStringField[] => {
  const schemas = new Map(
    collectLocalizedStringSites(ProtocolStructureSchema, protocol).map(
      (site) => [JSON.stringify(site.path), site.schema],
    ),
  );
  return collectLocalizedStrings(protocol).flatMap((hit) => {
    const schema = schemas.get(JSON.stringify(hit.path));
    return schema === undefined ? [] : [{ ...hit, schema }];
  });
};
