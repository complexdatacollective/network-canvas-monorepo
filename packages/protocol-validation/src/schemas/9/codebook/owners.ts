import { readOwnProperty } from '@codaco/shared-consts';

import type { FilterRule } from '../filters/filter.ts';
import type { ValuesCodebook, ValuesOwner } from './values-codebook.ts';

// The owners of definitions in a codebook, and what it has of each. The walks
// of what values read (`definition-graph.ts`, `text-reads.ts`) and what a rule
// names (`rule-attributes.ts`) all import this module, so it imports none of
// them.

type Path = readonly (string | number)[];

/** Who has a set of definitions, with the conditions and functions they use. */
export type DefinitionOwner =
  | Readonly<{ entity: 'node' | 'edge'; type: string }>
  | Readonly<{ entity: 'ego' | 'interview' }>;

/** Where an owner is in the codebook. */
export const ownerPath = (owner: DefinitionOwner): Path => {
  switch (owner.entity) {
    case 'node':
    case 'edge':
      return [owner.entity, owner.type];
    case 'ego':
    case 'interview':
      return [owner.entity];
  }
  return owner satisfies never;
};

/** What the codebook has of an owner, or undefined where it has none. */
export const ownerDefinitionOf = (
  codebook: ValuesCodebook | undefined,
  owner: DefinitionOwner,
): ValuesOwner | undefined => {
  switch (owner.entity) {
    case 'node':
    case 'edge':
      return readOwnProperty<ValuesOwner>(codebook?.[owner.entity], owner.type);
    case 'ego':
    case 'interview':
      return codebook?.[owner.entity];
  }
  return owner satisfies never;
};

/** Every owner that the codebook declares: node types, edge types, the participant, the interview. */
export const definitionOwnersOf = (
  codebook: ValuesCodebook | undefined,
): DefinitionOwner[] => [
  ...(['node', 'edge'] as const).flatMap((entity) =>
    Object.keys(codebook?.[entity] ?? {}).map((type) => ({ entity, type })),
  ),
  ...(['ego', 'interview'] as const).flatMap((entity) =>
    codebook?.[entity] === undefined ? [] : [{ entity }],
  ),
];

/** Every dynamic attribute of the codebook, in the order of its owners. */
export const dynamicAttributesOf = (codebook: ValuesCodebook | undefined) =>
  definitionOwnersOf(codebook).flatMap((owner) =>
    Object.entries(
      ownerDefinitionOf(codebook, owner)?.dynamicAttributes ?? {},
    ).map(([id, definition]) => ({ owner, id, definition })),
  );

/**
 * The owner of what a rule names. Undefined for a rule about a function, whose
 * owner is that of the rule itself, for one about a contextual attribute, which
 * nothing in the codebook defines, and for a rule about a node or an edge that
 * names no type.
 */
export const ruleOwnerOf = (
  rule: Pick<FilterRule, 'type' | 'options'>,
): DefinitionOwner | undefined => {
  if (rule.type === 'function' || rule.type === 'contextual') return undefined;
  if (rule.type === 'ego' || rule.type === 'interview') {
    return { entity: rule.type };
  }
  const type = 'type' in rule.options ? rule.options.type : undefined;
  return type === undefined ? undefined : { entity: rule.type, type };
};
