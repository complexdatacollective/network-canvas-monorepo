import type { Codebook } from '@codaco/protocol-validation';
import { isRecord } from '@codaco/shared-consts';

import type { TextDefinitions } from '../fields/dynamicText/editorEnvironment.ts';
import type { DynamicAttributeResult } from '../localization/useCodebookDynamicAttributes.ts';
import type { CodebookSubject } from '../protocol-context.ts';

export const recordOf = (value: unknown): Readonly<Record<string, unknown>> =>
  isRecord(value) ? value : {};

/**
 * `codebook` with `definition` in the place of what it has of `owner`: the
 * codebook as it will be when the draft that an editor has of the owner is
 * saved. The draft may be incomplete, so it is read leniently.
 */
export const codebookWithOwner = (
  codebook: Readonly<Codebook> | undefined,
  owner: CodebookSubject,
  definition: Readonly<Record<string, unknown>>,
): Codebook => {
  const base: Record<string, unknown> = { ...codebook };
  if ('type' in owner) {
    base[owner.entity] = {
      ...recordOf(base[owner.entity]),
      [owner.type]: definition,
    };
  } else {
    base[owner.entity] = definition;
  }
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the codebook with one owner replaced by its draft, which every reader here reads leniently
  return base as Codebook;
};

/**
 * The definition of an owner with the conditions and functions of a Label or a
 * dynamic attribute that is saved in it. Its other conditions and functions
 * stay beside them.
 */
export const ownerWithDefinitions = (
  owner: Readonly<Record<string, unknown>>,
  { conditions, functions }: TextDefinitions,
): Record<string, unknown> => ({
  ...owner,
  conditions: { ...recordOf(owner.conditions), ...conditions },
  functions: { ...recordOf(owner.functions), ...functions },
});

/**
 * The definition of an owner with `result` saved in it as the dynamic
 * attribute `id`: what the editor of the attribute checks, and what a save
 * writes.
 */
export const ownerWithDynamicAttribute = (
  owner: Readonly<Record<string, unknown>>,
  id: string,
  { attribute, ...definitions }: DynamicAttributeResult,
): Record<string, unknown> =>
  ownerWithDefinitions(
    {
      ...owner,
      dynamicAttributes: {
        ...recordOf(owner.dynamicAttributes),
        [id]: attribute,
      },
    },
    definitions,
  );

/** The definition of an owner without its dynamic attribute `id`. */
export const ownerWithoutDynamicAttribute = (
  owner: Readonly<Record<string, unknown>>,
  id: string,
): Record<string, unknown> => {
  const { [id]: _removed, ...rest } = recordOf(owner.dynamicAttributes);
  return { ...owner, dynamicAttributes: rest };
};

/** Whether two subjects are the same owner in the codebook. */
export const isSameOwner = (
  first: CodebookSubject,
  second: CodebookSubject,
): boolean =>
  first.entity === second.entity &&
  ('type' in first ? first.type : undefined) ===
    ('type' in second ? second.type : undefined);
