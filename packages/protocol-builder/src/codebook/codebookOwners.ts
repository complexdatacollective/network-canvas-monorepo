import type {
  Codebook,
  CodebookDynamicAttributes,
  InterviewDefinition,
} from '@codaco/protocol-validation';
import { isRecord, readOwnProperty } from '@codaco/shared-consts';

import type { CodebookSubject } from '../protocol-context.ts';

export const recordOf = (value: unknown): Readonly<Record<string, unknown>> =>
  isRecord(value) ? value : {};

/** What every owner in the codebook has, and the attributes of all but one. */
type OwnedDefinitions = Readonly<{
  name?: string;
  variables?: Readonly<
    Record<string, Readonly<{ name: string; encrypted?: boolean }>>
  >;
  dynamicAttributes?: CodebookDynamicAttributes;
  conditions?: InterviewDefinition['conditions'];
  functions?: InterviewDefinition['functions'];
}>;

/**
 * What the codebook has of the node type, the edge type, the participant or
 * the interview that `owner` names, or undefined where it has none.
 */
export const codebookOwnerOf = (
  codebook: Readonly<Codebook>,
  owner: CodebookSubject,
): OwnedDefinitions | undefined => {
  switch (owner.entity) {
    case 'node':
      return readOwnProperty(codebook.node, owner.type);
    case 'edge':
      return readOwnProperty(codebook.edge, owner.type);
    case 'ego':
      return codebook.ego;
    case 'interview':
      return codebook.interview;
  }
  return owner satisfies never;
};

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
