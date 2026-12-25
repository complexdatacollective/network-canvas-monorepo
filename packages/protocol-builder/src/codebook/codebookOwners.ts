import type { Codebook } from '@codaco/protocol-validation';
import { isRecord } from '@codaco/shared-consts';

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

/** Whether two subjects are the same owner in the codebook. */
export const isSameOwner = (
  first: CodebookSubject,
  second: CodebookSubject,
): boolean =>
  first.entity === second.entity &&
  ('type' in first ? first.type : undefined) ===
    ('type' in second ? second.type : undefined);
