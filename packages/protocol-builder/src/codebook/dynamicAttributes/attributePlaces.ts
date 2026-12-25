import { defineMessages, type IntlShape } from '@codaco/app-i18n/messages';
import type { Codebook } from '@codaco/protocol-validation';
import { readOwnProperty } from '@codaco/shared-consts';

import type { CodebookSubject } from '../../protocol-context.ts';
import { isSameOwner } from '../codebookOwners.ts';
import {
  type DynamicAttributeUse,
  dynamicAttributeUses,
} from '../dynamicAttributeUses.ts';

const messages = defineMessages({
  inUse: {
    id: 'protocolBuilder.dynamicAttributesSection.cannotDelete',
    defaultMessage:
      '“{name}” cannot be deleted, because it is used by {places}. Remove it from there first.',
    description:
      'Shown beside a dynamic attribute when the researcher tries to delete it while something still uses it. name is the dynamic attribute’s name. places is a list of what uses it, such as: the stage “Who knows whom”, the label of this node type, and the dynamic attribute “Nickname”.',
  },
  inStage: {
    id: 'protocolBuilder.dynamicAttributesSection.inStage',
    defaultMessage: 'the stage “{name}”',
    description:
      'One of the places that use a dynamic attribute, in the sentence that says why it cannot be deleted. name is the name of a stage, one screen of the interview.',
  },
  inUnnamedStage: {
    id: 'protocolBuilder.dynamicAttributesSection.inUnnamedStage',
    defaultMessage: 'this stage',
    description:
      'One of the places that use a dynamic attribute, in the sentence that says why it cannot be deleted or why its type cannot be changed: the stage that the researcher is creating, which has no name yet.',
  },
  inInterfaceText: {
    id: 'protocolBuilder.dynamicAttributesSection.inInterfaceText',
    defaultMessage: 'the built-in wording of the protocol',
    description:
      'One of the places that use a dynamic attribute, in the sentence that says why it cannot be deleted: the wording of buttons and messages that Network Canvas supplies and that the researcher can change for the whole protocol.',
  },
  inLabel: {
    id: 'protocolBuilder.dynamicAttributesSection.inLabel',
    defaultMessage: 'the label of this node type',
    description:
      'One of the places that use a dynamic attribute, in the sentence that says why it cannot be deleted: the label of the node type that it belongs to.',
  },
  inOtherLabel: {
    id: 'protocolBuilder.dynamicAttributesSection.inOtherLabel',
    defaultMessage: 'the label of the node type “{type}”',
    description:
      'One of the places that use a dynamic attribute of the interview, in the sentence that says why it cannot be deleted: the label of a node type. type is the name of the node type.',
  },
  inDynamicAttribute: {
    id: 'protocolBuilder.dynamicAttributesSection.inDynamicAttribute',
    defaultMessage: 'the dynamic attribute “{name}”',
    description:
      'One of the places that use a dynamic attribute, in the sentence that says why it cannot be deleted, or why its type or its value cannot be changed: another dynamic attribute. name is that dynamic attribute’s name.',
  },
  inOtherDynamicAttribute: {
    id: 'protocolBuilder.dynamicAttributesSection.inOtherDynamicAttribute',
    defaultMessage:
      '{entity, select, node {the dynamic attribute “{name}” of the node type “{type}”} edge {the dynamic attribute “{name}” of the edge type “{type}”} ego {the dynamic attribute “{name}” of the ego} other {the dynamic attribute “{name}” of the interview}}',
    description:
      'One of the places that use a dynamic attribute, in the sentence that says why it cannot be deleted: a dynamic attribute of something else in the codebook. entity is node, edge, ego (the participant) or interview. name is that dynamic attribute’s name; type is the name of the node or edge type.',
  },
});

/** The dynamic attribute `name`, as one of the places that use another. */
export const dynamicAttributeText = (intl: IntlShape, name: string): string =>
  intl.formatMessage(messages.inDynamicAttribute, { name });

/** One place that uses a dynamic attribute of `owner`, in words. */
const placeText = (
  intl: IntlShape,
  use: DynamicAttributeUse,
  owner: CodebookSubject,
  typeName: (subject: CodebookSubject) => string,
): string => {
  switch (use.kind) {
    case 'stage':
      return use.label.trim() === ''
        ? intl.formatMessage(messages.inUnnamedStage)
        : intl.formatMessage(messages.inStage, { name: use.label });
    case 'interfaceText':
      return intl.formatMessage(messages.inInterfaceText);
    case 'label':
      return isSameOwner(owner, { entity: 'node', type: use.type })
        ? intl.formatMessage(messages.inLabel)
        : intl.formatMessage(messages.inOtherLabel, { type: use.name });
    case 'dynamicAttribute':
      return isSameOwner(owner, use.owner)
        ? dynamicAttributeText(intl, use.name)
        : intl.formatMessage(messages.inOtherDynamicAttribute, {
            entity: use.owner.entity,
            name: use.name,
            type: typeName(use.owner),
          });
  }
  return use satisfies never;
};

/** The name of an owner's type, or nothing for the ego and the interview. */
export const ownerTypeName = (
  codebook: Readonly<Codebook>,
  owner: CodebookSubject,
): string =>
  'type' in owner
    ? (readOwnProperty<{ name: string }>(codebook[owner.entity], owner.type)
        ?.name ?? '')
    : '';

/** What uses a dynamic attribute of `owner`, joined into one phrase. */
export const placesText = (
  intl: IntlShape,
  uses: readonly DynamicAttributeUse[],
  owner: CodebookSubject,
  codebook: Readonly<Codebook>,
): string =>
  intl.formatList(
    uses.map((use) =>
      placeText(intl, use, owner, (each) => ownerTypeName(codebook, each)),
    ),
    { type: 'conjunction' },
  );

/**
 * Why the dynamic attribute `id` of `owner` cannot be deleted, with everything
 * that uses it, or undefined while nothing does.
 */
export const dynamicAttributeDeletionRefusal = (
  intl: IntlShape,
  protocol: Parameters<typeof dynamicAttributeUses>[0],
  owner: CodebookSubject,
  { id, name }: Readonly<{ id: string; name: string }>,
): string | undefined => {
  const uses = dynamicAttributeUses(protocol).get(id) ?? [];
  return uses.length === 0
    ? undefined
    : intl.formatMessage(messages.inUse, {
        name,
        places: placesText(intl, uses, owner, protocol.codebook),
      });
};
