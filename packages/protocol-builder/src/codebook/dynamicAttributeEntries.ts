import { defineMessages } from '@codaco/app-i18n/messages';
import {
  type DynamicAttributeType,
  isDynamicAttributeType,
} from '@codaco/protocol-validation';

import { recordOf } from './codebookOwners.ts';

/** The name and the description of the Label that every node type has. */
export const nodeLabelNameMessages = defineMessages({
  labelName: {
    id: 'protocolBuilder.codebookEntity.labelName',
    defaultMessage: 'label',
    description:
      'The name of the label that every node type has, which labels each node: on the card of a node type in the codebook, and in the list of what can be inserted into text. Written in lowercase, like the names that researchers give to attributes.',
  },
  labelDescription: {
    id: 'protocolBuilder.entityGroups.labelDescription',
    defaultMessage: 'Text shown on the node',
    description:
      'Second line of the label entry in the codebook, in the printable protocol summary, and in the list of what can be inserted into text. The label is the text shown on the node during the interview.',
  },
});

/** One of the dynamic attributes of a codebook owner, for a list of them. */
export type DynamicAttributeEntry = Readonly<{
  id: string;
  name: string;
  type: DynamicAttributeType;
  description?: string;
}>;

/**
 * The dynamic attributes of a codebook owner, by name, read leniently: the
 * order in which the codebook lists them, and the printable summary prints
 * them. A node type's Label is not one of them.
 */
export const dynamicAttributeEntries = (
  definition: unknown,
  locale?: string,
): DynamicAttributeEntry[] =>
  Object.entries(recordOf(recordOf(definition).dynamicAttributes))
    .flatMap(([id, dynamicAttribute]) => {
      const { name, type, description } = recordOf(dynamicAttribute);
      return typeof name === 'string' && isDynamicAttributeType(type)
        ? [
            {
              id,
              name,
              type,
              ...(typeof description === 'string' && { description }),
            },
          ]
        : [];
    })
    .toSorted((first, second) => first.name.localeCompare(second.name, locale));
