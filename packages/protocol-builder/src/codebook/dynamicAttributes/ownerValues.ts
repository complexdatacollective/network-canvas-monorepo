import {
  type Codebook,
  definitionContextualAttributes,
  type DynamicValueRole,
  type DynamicValueSiteContext,
  ownerDefinitionOf,
} from '@codaco/protocol-validation';

import type { ConditionSubject } from '../../localization/conditionText.ts';
import type { CodebookSubject } from '../../protocol-context.ts';

/** A dynamic attribute that is being created or changed, and where it is. */
export type EditedAttribute = Readonly<{
  /** The codebook, with the dynamic attribute as it is stored, if it is. */
  codebook: Readonly<Codebook>;
  owner: CodebookSubject;
  id: string;
}>;

const without = <T>(
  record: Readonly<Record<string, T>> | undefined,
  id: string | undefined,
): Readonly<Record<string, T>> => {
  if (id === undefined) return record ?? {};
  const { [id]: _omitted, ...rest } = record ?? {};
  return rest;
};

/**
 * What the value and the rules of a dynamic attribute can read: the attributes
 * and the other dynamic attributes of its owner, and the interview's dynamic
 * attributes. Those of the interview read no node, edge or participant. Without
 * an `id`, nothing is left out for being the attribute itself.
 */
export const ownerValueContext = ({
  codebook,
  owner,
  id,
}: Omit<EditedAttribute, 'id'> &
  Partial<Pick<EditedAttribute, 'id'>>): DynamicValueSiteContext => {
  const definition = ownerDefinitionOf(codebook, owner);
  const role: DynamicValueRole | undefined =
    owner.entity === 'interview' ? undefined : owner.entity;
  // An encrypted answer can be the value of a Text dynamic attribute.
  const variables = Object.fromEntries(
    Object.entries(definition?.variables ?? {}).map(([key, variable]) => [
      key,
      { ...variable, encrypted: false },
    ]),
  );
  const dynamicAttributes = without(definition?.dynamicAttributes, id);
  return {
    roles: new Set(role === undefined ? [] : [role]),
    contextualAttributes: definitionContextualAttributes(owner.entity),
    entityTypeOf: (of) =>
      of === role && 'type' in owner ? owner.type : undefined,
    variablesFor: (of) => (of === role ? variables : undefined),
    dynamicAttributesFor: (of) => (of === role ? dynamicAttributes : undefined),
    interviewDynamicAttributes: without(
      codebook.interview?.dynamicAttributes,
      id,
    ),
  };
};

/** What the rules of a dynamic attribute are checked against. */
export const ownerRuleSubject = (owner: CodebookSubject): ConditionSubject =>
  'type' in owner ? owner : undefined;
