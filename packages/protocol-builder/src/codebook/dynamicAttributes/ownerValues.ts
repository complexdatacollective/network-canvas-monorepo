import type {
  Codebook,
  DynamicValueRole,
  DynamicValueSiteContext,
} from '@codaco/protocol-validation';

import type { ConditionSubject } from '../../localization/conditionText.ts';
import type { CodebookSubject } from '../../protocol-context.ts';
import { codebookOwnerOf } from '../codebookOwners.ts';

/** A dynamic attribute that is being created or changed, and where it is. */
export type EditedAttribute = Readonly<{
  /** The codebook, with the dynamic attribute as it is stored, if it is. */
  codebook: Readonly<Codebook>;
  owner: CodebookSubject;
  id: string;
}>;

const without = <T>(
  record: Readonly<Record<string, T>> | undefined,
  id: string,
): Readonly<Record<string, T>> => {
  const { [id]: _omitted, ...rest } = record ?? {};
  return rest;
};

const variablesOf = (
  codebook: Readonly<Codebook>,
  owner: CodebookSubject,
): NonNullable<NonNullable<Codebook['ego']>['variables']> => {
  switch (owner.entity) {
    case 'node':
    case 'edge':
      return codebook[owner.entity]?.[owner.type]?.variables ?? {};
    case 'ego':
      return codebook.ego?.variables ?? {};
    case 'interview':
      return {};
  }
  return owner satisfies never;
};

/**
 * What the value and the rules of a dynamic attribute can read: the attributes
 * and the other dynamic attributes of its owner, and the interview's dynamic
 * attributes. Those of the interview read no node, edge or participant.
 */
export const ownerValueContext = ({
  codebook,
  owner,
  id,
}: EditedAttribute): DynamicValueSiteContext => {
  const definition = codebookOwnerOf(codebook, owner);
  const role: DynamicValueRole | undefined =
    owner.entity === 'interview' ? undefined : owner.entity;
  // An encrypted answer can be the value of a Text dynamic attribute, and where
  // it cannot be used, the list says why (`refusesEncrypted`).
  const variables = Object.fromEntries(
    Object.entries(variablesOf(codebook, owner)).map(([key, variable]) => [
      key,
      { ...variable, encrypted: false },
    ]),
  );
  const dynamicAttributes = without(definition?.dynamicAttributes, id);
  return {
    roles: new Set(role === undefined ? [] : [role]),
    intrinsics: new Set<never>(),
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
