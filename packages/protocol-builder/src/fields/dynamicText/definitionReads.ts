import {
  type Codebook,
  definitionMayRead,
  type DefinitionOwner,
  type DefinitionRef,
  parseDynamicValueName,
} from '@codaco/protocol-validation';

import type { TextOwner } from './editorEnvironment.ts';

/** The codebook's owner that a text belongs to; undefined for a stage. */
export const definitionOwnerOf = (
  owner: TextOwner,
): DefinitionOwner | undefined => {
  if (owner.kind !== 'codebook') return undefined;
  if (owner.entity === 'ego' || owner.entity === 'interview') {
    return { entity: owner.entity };
  }
  return owner.type === undefined
    ? undefined
    : { entity: owner.entity, type: owner.type };
};

/**
 * The definition that `name` names in a text of the codebook's `owner`. A Label
 * is none: only text can show it, and `CodebookTextField` leaves it out itself.
 */
const definitionNamed = (
  owner: DefinitionOwner,
  name: string,
): DefinitionRef | undefined => {
  const parsed = parseDynamicValueName(name);
  switch (parsed?.kind) {
    case 'function':
      return { owner, kind: 'function', id: parsed.id };
    case 'dynamicAttribute':
      return parsed.role === owner.entity
        ? { owner, kind: 'dynamicAttribute', id: parsed.id }
        : undefined;
    case 'interviewDynamicAttribute':
      return {
        owner: { entity: 'interview' },
        kind: 'dynamicAttribute',
        id: parsed.id,
      };
    case 'label':
    case 'attribute':
    case 'condition':
    case 'contextual':
    case 'contextualAttribute':
    case undefined:
    default:
      return undefined;
  }
};

/**
 * Whether the definition `edited` may read the value that a text of its owner
 * names, without reading itself. A value that no definition of the codebook
 * gives can always be read.
 */
export const mayReadValue =
  (codebook: Readonly<Codebook>, edited: DefinitionRef) =>
  (name: string): boolean => {
    const read = definitionNamed(edited.owner, name);
    return read === undefined || definitionMayRead(codebook, edited, read);
  };

/**
 * Whether a value reads the dynamic attribute `id` of `owner`, directly or
 * through others, so that its own value cannot be that value.
 */
export const readsDynamicAttribute = (
  codebook: Readonly<Codebook>,
  owner: DefinitionOwner,
  id: string,
) => {
  const mayRead = mayReadValue(codebook, {
    owner,
    kind: 'dynamicAttribute',
    id,
  });
  return (name: string): boolean => !mayRead(name);
};
