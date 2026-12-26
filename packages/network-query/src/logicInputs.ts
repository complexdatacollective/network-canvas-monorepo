import type {
  DynamicValueRole,
  LocaleTag,
  LogicInputs,
  LogicValue,
  ParsedDynamicValuePath,
} from '@codaco/protocol-validation';
import {
  CONTEXTUAL_ATTRIBUTES,
  parseDynamicValueName,
} from '@codaco/protocol-validation/label-reading';
import { isUnanswered, readOwnProperty } from '@codaco/shared-consts';

import { conditionHoldsWith } from './conditions.ts';
import { dynamicAttributeValue } from './dynamicAttributes.ts';
import { functionResult, nodeNumberOf } from './functions.ts';
import {
  interviewOwner,
  ownerInRole,
  type ReadOwner,
  sourcesOfOwner,
} from './owners.ts';
import {
  type DynamicValueReading,
  type LogicSources,
  MISSING,
  present,
  readAttributeOf,
} from './sources.ts';
import { entityValues, withValueCache } from './valueCache.ts';

// The one reader of values. Text shows what it gives, rules compare it and
// exports write it, so a value is the same wherever it is read. Only a node
// type's Label, which is wording, is read elsewhere (`resolveTextParts`).

/**
 * The conditions, functions and dynamic attributes being read, from the
 * outermost in (`readingKey`): one that reads itself again, directly or
 * through others, would never finish, so there it reads as missing (a
 * condition as not met). Validation refuses such definitions.
 */
type Reading = ReadonlySet<string>;

const NOTHING_READING: Reading = new Set();

const readingAlso = (reading: Reading, key: string): Reading =>
  new Set([...reading, key]);

/** Ids are unique only within their owner, so each is known by both. */
const readingKey = (
  kind: 'condition' | 'function' | 'attribute',
  owner: string | undefined,
  id: string,
): string => `${kind}:${owner ?? 'stage'}:${id}`;

/** The value `name` stands for. */
const readNamed = (
  name: string,
  sources: LogicSources,
  reading: Reading,
): DynamicValueReading => {
  const parsed = parseDynamicValueName(name);
  return parsed === undefined ? MISSING : readValue(parsed, sources, reading);
};

const evaluate = (
  functionId: string,
  sources: LogicSources,
  reading: Reading,
): DynamicValueReading => {
  const key = readingKey('function', sources.owner, functionId);
  if (reading.has(key)) return MISSING;
  const use = readOwnProperty(sources.functions, functionId);
  if (use === undefined) return MISSING;
  const inner = readingAlso(reading, key);
  return functionResult(use, sources, (name) =>
    readNamed(name, sources, inner),
  );
};

const met = (
  conditionId: string,
  sources: LogicSources,
  reading: Reading,
): boolean | undefined => {
  const condition = readOwnProperty(sources.conditions, conditionId);
  if (condition === undefined) return undefined;
  const key = readingKey('condition', sources.owner, conditionId);
  if (reading.has(key)) return false;
  const inner = readingAlso(reading, key);
  return conditionHoldsWith(condition, sources, (path, where) =>
    readValue(path, where, inner),
  );
};

/**
 * The value of the dynamic attribute `id` of `owner`, on the entity in `role`
 * (undefined for the interview): worked out from its definition, with what its
 * owner's definitions can read (`sourcesOfOwner`), once for each cache.
 */
const dynamicAttributeIn = (
  owner: ReadOwner | undefined,
  role: DynamicValueRole | undefined,
  id: string,
  sources: LogicSources,
  reading: Reading,
): DynamicValueReading => {
  const definitions = owner?.definition.dynamicAttributes;
  if (owner === undefined || definitions === undefined) return MISSING;
  // A node whose text shows only its label has no attributes to read.
  if (role !== undefined && sources.labelOnlyRoles?.has(role) === true) {
    return MISSING;
  }
  const definition = readOwnProperty(definitions, id);
  if (definition === undefined) return MISSING;

  const { values } = sources;
  const attributes = role === undefined ? undefined : sources.attributes[role];
  const kept =
    values === undefined
      ? undefined
      : attributes === undefined
        ? values.interview
        : entityValues(values, attributes);
  // No id or type contains a space, so the key is unambiguous.
  const cacheKey =
    role === undefined
      ? id
      : `${owner.key} ${id} ${sources.entityIds?.[role] ?? ''} ${sources.nodeNumbers?.[role] ?? ''}`;
  const known = kept?.get(cacheKey);
  if (known !== undefined) return known;

  const key = readingKey('attribute', owner.key, id);
  if (reading.has(key)) return MISSING;
  const inner = readingAlso(reading, key);
  const own = sourcesOfOwner(owner, role, sources);
  const value = dynamicAttributeValue(
    definition,
    (name) => readNamed(name, own, inner),
    (conditionId) => met(conditionId, own, inner) === true,
  );
  // An encrypted answer may be decrypted later, so it is read again.
  if (value.missing || value.encrypted === undefined) {
    kept?.set(cacheKey, value);
  }
  return value;
};

/** A contextual attribute, as `readDynamicValue` reads it. */
const readContextualAttribute = (
  parsed: Extract<ParsedDynamicValuePath, { kind: 'contextualAttribute' }>,
  sources: LogicSources,
): DynamicValueReading => {
  const { type } = CONTEXTUAL_ATTRIBUTES[parsed.attribute];
  const reading = (value: unknown): DynamicValueReading =>
    isUnanswered(value)
      ? MISSING
      : { missing: false, value, variable: { type } };
  if (!('role' in parsed)) {
    if (parsed.attribute === 'today') return reading(sources.today);
    const read = reading(sources.interviewValues?.[parsed.attribute]);
    return read.missing || parsed.attribute !== 'interviewLanguage'
      ? read
      : { ...read, language: true };
  }
  const { role } = parsed;
  // A role with no attributes is not on screen. A node whose text shows only its
  // label still has a type and a number.
  if (sources.attributes[role] === undefined) return MISSING;
  if (parsed.attribute === 'nodeNumber') {
    return reading(nodeNumberOf(sources, role));
  }
  const nodeType = sources.types?.[role];
  if (nodeType === undefined) return MISSING;
  const name = readOwnProperty(sources.codebook?.node, nodeType)?.name;
  return {
    missing: false,
    value: nodeType,
    variable: { type, options: [{ id: nodeType, value: nodeType }] },
    ...(name !== undefined && { name }),
  };
};

const readValue = (
  parsed: ParsedDynamicValuePath,
  sources: LogicSources,
  reading: Reading,
): DynamicValueReading => {
  switch (parsed.kind) {
    case 'contextualAttribute':
      return readContextualAttribute(parsed, sources);
    case 'contextual': {
      // A list is read whole; an empty one, as an empty name, is missing.
      const value = readOwnProperty(sources.contextual, parsed.name);
      return isUnanswered(value) ? MISSING : present(value);
    }
    case 'label':
      // The Label as the host has already read it, shown as the host shows it,
      // even when that is only spaces. Text reads the codebook Label itself
      // (`resolveTextParts`).
      return present(sources.labelOverrides?.[parsed.role]);
    case 'condition':
      return present(met(parsed.conditionId, sources, reading));
    case 'function':
      return evaluate(parsed.id, sources, reading);
    case 'dynamicAttribute':
      return dynamicAttributeIn(
        ownerInRole(parsed.role, sources),
        parsed.role,
        parsed.id,
        sources,
        reading,
      );
    case 'interviewDynamicAttribute':
      return dynamicAttributeIn(
        interviewOwner(sources),
        undefined,
        parsed.id,
        sources,
        reading,
      );
    case 'attribute':
      return readAttributeOf(sources, parsed.role, parsed.variableId);
    default: {
      const unhandled: never = parsed;
      throw new Error('Unhandled dynamic value', { cause: unhandled });
    }
  }
};

/**
 * Whether a condition is met, as its rules find what `sources` describes.
 * Undefined for a condition that is not declared. Each comparison is the one
 * that skip logic and filters make (`predicate`); a rule about a function or a
 * dynamic attribute compares its value as `readDynamicValue` gives it.
 */
export const conditionMet = (
  conditionId: string,
  sources: LogicSources,
): boolean | undefined =>
  met(conditionId, withValueCache(sources), NOTHING_READING);

/**
 * The value that a name stands for, in `sources`. A value is missing when it
 * is unanswered (`isUnanswered`: null, undefined, text of only spaces, NaN and
 * an empty list; 0 and false are answers), when it is about a role that is not
 * on screen, and when it names a condition, a function or a dynamic attribute
 * that is not declared. An encrypted attribute is an answer, even before it is
 * decrypted. A dynamic attribute is worked out from its definition, which reads
 * only its own entity and the interview (`sourcesOfOwner`). A node's type is the
 * type that its role is given, and its number is that of `nodeNumberOf`. A node's label is
 * only the one that the host gives in place of its Label, because a Label is
 * wording, which only text shows.
 */
export const readDynamicValue = (
  parsed: ParsedDynamicValuePath,
  sources: LogicSources,
): DynamicValueReading =>
  readValue(parsed, withValueCache(sources), NOTHING_READING);

/**
 * What logic reads in `sources` (that of a conditional section or of
 * conditional text): each condition as `conditionMet` finds it, and each value
 * as `readDynamicValue` reads it, so that a value that is missing in text is
 * missing to logic too. The interview and synthetic data both read logic
 * through here.
 */
export const logicInputsFor = (
  sources: LogicSources,
  locale: LocaleTag,
): LogicInputs => {
  const cached = withValueCache(sources);
  return {
    conditionMet: (conditionId) => conditionMet(conditionId, cached),
    valueOf: (name): LogicValue => {
      const read = readNamed(name, cached, NOTHING_READING);
      if (read.missing) return { missing: true };
      const { variable } = read;
      return {
        missing: false,
        value: read.value,
        ...(variable?.options !== undefined && { variable }),
      };
    },
    locale,
  };
};
