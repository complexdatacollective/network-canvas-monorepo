/**
 * A refined shape that is narrowed to a union of variants (`narrowTo` in
 * `common/prompts.ts`) is read by every walk of the schema from its loose
 * input side: the walks of localized strings and of attribute references
 * both peel a pipe to `.in`. That is right only while each variant tags its
 * text exactly as the loose shape does, at the same paths. A variant that
 * tagged a field with another site would, for any reader of the narrowed
 * side, offer that text values that the interview never has where it shows
 * it (a Categorical Bin's "other" caption tagged as a prompt would offer the
 * node being placed, which the caption is not about).
 */
import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import { declaredVariantsOf } from '../declared-variants.ts';
import { getLocalizedStringDescriptor } from '../localized-string.ts';
import { ProtocolSchemaV9 } from '../schema.ts';

const isZodType = (value: unknown): value is z.ZodType =>
  value instanceof z.ZodType;

/** The schemas directly inside `schema`, by the step that reaches each. */
const childrenOf = (
  schema: z.ZodType,
): readonly (readonly [string | undefined, unknown])[] => {
  if (
    schema instanceof z.ZodOptional ||
    schema instanceof z.ZodNullable ||
    schema instanceof z.ZodDefault ||
    schema instanceof z.ZodPrefault ||
    schema instanceof z.ZodNonOptional ||
    schema instanceof z.ZodReadonly ||
    schema instanceof z.ZodCatch
  ) {
    return [[undefined, schema.def.innerType]];
  }
  if (schema instanceof z.ZodLazy) return [[undefined, schema.def.getter()]];
  if (schema instanceof z.ZodPipe) {
    return [
      [undefined, schema.in],
      [undefined, schema.out],
    ];
  }
  if (schema instanceof z.ZodObject) {
    return Object.entries(schema.shape).map(([key, value]) => [key, value]);
  }
  if (schema instanceof z.ZodArray) return [['*', schema.element]];
  if (schema instanceof z.ZodRecord) return [['*', schema.valueType]];
  if (schema instanceof z.ZodUnion) {
    return schema.options.map((option) => [undefined, option]);
  }
  if (schema instanceof z.ZodIntersection) {
    return [
      [undefined, schema.def.left],
      [undefined, schema.def.right],
    ];
  }
  return [];
};

/** Every schema reachable from `root` that declares its narrowed variants. */
const declaredSchemasIn = (root: z.ZodType): z.ZodType[] => {
  const found: z.ZodType[] = [];
  const visited = new Set<z.ZodType>();
  const pending: z.ZodType[] = [root];
  while (pending.length > 0) {
    const schema = pending.pop();
    if (schema === undefined || visited.has(schema)) continue;
    visited.add(schema);
    if (declaredVariantsOf(schema) !== undefined) found.push(schema);
    for (const [, child] of childrenOf(schema)) {
      if (isZodType(child)) pending.push(child);
    }
  }
  return found;
};

/**
 * The site (`dynamicValues`) of each localized string in `schema`, by its
 * path ('*' for any row or key). Only the input side of a pipe is read, as
 * the walks read it.
 */
const tagsOf = (schema: z.ZodType): Map<string, string> => {
  const tags = new Map<string, string>();
  const visit = (current: z.ZodType, path: readonly string[]) => {
    const descriptor = getLocalizedStringDescriptor(current);
    if (descriptor !== undefined) {
      tags.set(path.join('.'), descriptor.dynamicValues ?? 'none');
      return;
    }
    if (current instanceof z.ZodPipe) {
      if (isZodType(current.in)) visit(current.in, path);
      return;
    }
    for (const [step, child] of childrenOf(current)) {
      if (isZodType(child)) {
        visit(child, step === undefined ? path : [...path, step]);
      }
    }
  };
  visit(schema, []);
  return tags;
};

/** A declared schema's pipe, under any wrappers. */
const pipeOf = (schema: z.ZodType): z.ZodPipe | undefined => {
  let current: unknown = schema;
  while (isZodType(current) && !(current instanceof z.ZodPipe)) {
    const [first] = childrenOf(current);
    current = first?.[1];
  }
  return current instanceof z.ZodPipe ? current : undefined;
};

describe('a refined shape narrowed to variants', () => {
  const declared = declaredSchemasIn(ProtocolSchemaV9);

  it('is found in the schema: the sociogram highlight and the Categorical Bin prompt', () => {
    expect(declared.length).toBeGreaterThanOrEqual(2);
  });

  it('tags the text of each variant as its loose shape does, at the same paths', () => {
    for (const schema of declared) {
      const variants = declaredVariantsOf(schema);
      const pipe = pipeOf(schema);
      if (!(variants instanceof z.ZodUnion) || pipe === undefined) {
        throw new Error('A declared schema must be a pipe into a union.');
      }
      if (!isZodType(pipe.in)) throw new Error('A pipe must have an input.');
      const loose = tagsOf(pipe.in);
      const narrowed = new Map<string, string>();
      for (const option of variants.options) {
        if (!isZodType(option)) continue;
        for (const [path, site] of tagsOf(option)) {
          expect({ path, site }).toEqual({ path, site: loose.get(path) });
          narrowed.set(path, site);
        }
      }
      expect(narrowed).toEqual(loose);
    }
  });
});
