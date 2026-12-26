import type { DynamicValueReading, LogicSources } from './sources.ts';

/**
 * The values of dynamic attributes that are already worked out, so that one
 * that many others read, or that a filter asks of every node, is worked out
 * once.
 *
 * A cache is valid for one state of the network, the codebook and today's
 * date: whoever makes it makes a new one when any of these changes. An
 * entity's values are kept by its attributes object, so answers that change in
 * a new object (a form's) are read again, and code that changes an entity's
 * attributes in place must make a new cache.
 */
export type ValueCache = Readonly<{
  /** The interview's own values, by id. */
  interview: Map<string, DynamicValueReading>;
  /** The values of each entity, by its attributes object. */
  entities: WeakMap<object, Map<string, DynamicValueReading>>;
}>;

export const createValueCache = (): ValueCache => ({
  interview: new Map(),
  entities: new WeakMap(),
});

/** The values kept for the entity whose attributes are `attributes`. */
export const entityValues = (
  { entities }: ValueCache,
  attributes: object,
): Map<string, DynamicValueReading> => {
  let known = entities.get(attributes);
  if (known === undefined) {
    known = new Map();
    entities.set(attributes, known);
  }
  return known;
};

/**
 * `sources` with a cache: its own, or a new one for this reading alone. Every
 * public way to read a value starts here.
 */
export const withValueCache = (sources: LogicSources): LogicSources =>
  sources.values === undefined
    ? { ...sources, values: createValueCache() }
    : sources;
