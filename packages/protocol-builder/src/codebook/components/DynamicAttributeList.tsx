import { Trash2 } from 'lucide-react';
import { useId } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { IconButton } from '@codaco/fresco-ui/Button';
import Heading from '@codaco/fresco-ui/typography/Heading';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';
import {
  DYNAMIC_ATTRIBUTE_TYPES,
  type DynamicAttributeType,
} from '@codaco/protocol-validation';

import type {
  CodebookSubject,
  ProtocolBuilderProtocolContext,
} from '../../protocol-context.ts';
import { codebookOwnerOf, recordOf } from '../codebookOwners.ts';
import {
  CodebookRow,
  type DynamicAttributeEntry,
  DynamicAttributeRow,
  PillWithDescription,
} from '../dynamicAttributes/DynamicAttributeRow.tsx';
import { useDynamicAttributeDeletion } from '../dynamicAttributes/useDynamicAttributeDeletion.ts';

const messages = defineMessages({
  dynamicAttributesHeading: {
    id: 'protocolBuilder.codebookEntity.dynamicAttributesHeading',
    defaultMessage: 'Dynamic attributes',
    description:
      'Heading over the dynamic attributes of one entity, or of the interview, on its card in the codebook: attributes whose values are calculated from other values during the interview.',
  },
  noDynamicAttributes: {
    id: 'protocolBuilder.codebookEntity.noDynamicAttributes',
    defaultMessage: 'No dynamic attributes are defined.',
    description:
      'Shown on the card of the interview in the codebook in place of the list of its dynamic attributes when it has none.',
  },
});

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

const isDynamicAttributeType = (
  value: unknown,
): value is DynamicAttributeType =>
  DYNAMIC_ATTRIBUTE_TYPES.some((type) => type === value);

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

/**
 * The Label of a node type in the codebook overview: a row of its own, above
 * the attributes, which opens the node type's editor at the Label.
 */
export function NodeLabelRow({
  name,
  onEdit,
  disabled = false,
}: Readonly<{
  /** The node type's name, which names the row for a screen reader. */
  name: string;
  onEdit?: (() => void) | undefined;
  disabled?: boolean;
}>) {
  const intl = useAppIntl();
  const id = useId();
  return (
    <CodebookRow
      action={`Edit the label of ${name}`}
      describedBy={`${id}-description`}
      onEdit={onEdit}
      disabled={disabled}
    >
      <span className="min-w-0 flex-1">
        <PillWithDescription
          id={id}
          name={intl.formatMessage(nodeLabelNameMessages.labelName)}
          kind="label"
          lang={intl.locale}
          description={intl.formatMessage(
            nodeLabelNameMessages.labelDescription,
          )}
        />
      </span>
    </CodebookRow>
  );
}

/**
 * The dynamic attributes of a node type, an edge type, the participant or the
 * interview, as a codebook overview lists them (`dynamicAttributeEntries`).
 * Each opens the editor of its owner at that dynamic attribute (`onEdit`,
 * given its id), and can be deleted while nothing uses it (`onDelete`): the
 * places that use it are listed under it otherwise. An empty list is drawn only
 * where `showsEmpty` says that its owner has nothing else.
 */
export default function DynamicAttributeList({
  name,
  owner,
  protocol,
  onEdit,
  onDelete,
  disabled = false,
  showsEmpty = false,
}: Readonly<{
  /** The owner's name, which names the list for a screen reader. */
  name: string;
  owner: CodebookSubject;
  /** The codebook, and the rest of the protocol that can use one of them. */
  protocol: ProtocolBuilderProtocolContext;
  onEdit?: ((id: string) => void) | undefined;
  /** Deletes one that nothing uses; absent where none can be deleted. */
  onDelete?: ((id: string) => void) | undefined;
  disabled?: boolean;
  showsEmpty?: boolean;
}>) {
  const intl = useAppIntl();
  const { codebook, orderedStages, interfaceText } = protocol;
  const { remove, refusalOf } = useDynamicAttributeDeletion(
    { codebook, stages: orderedStages, interfaceText },
    owner,
    (id) => onDelete?.(id),
  );
  const entries = dynamicAttributeEntries(
    codebookOwnerOf(codebook, owner),
    intl.locale,
  );
  if (entries.length === 0 && !showsEmpty) return null;
  return (
    <div>
      <Heading level="h4" margin="none" className="mb-3">
        {intl.formatMessage(messages.dynamicAttributesHeading)}
      </Heading>
      {entries.length === 0 ? (
        <Paragraph intent="smallText" emphasis="muted" margin="none">
          {intl.formatMessage(messages.noDynamicAttributes)}
        </Paragraph>
      ) : (
        // The name is for a screen reader, which stays English.
        <ul
          className="flex flex-col gap-2"
          aria-label={`${name} dynamic attributes`}
        >
          {entries.map((attribute) => {
            const refusal = refusalOf(attribute);
            return (
              <li key={attribute.id}>
                <div className="flex min-w-0 items-center gap-2">
                  <DynamicAttributeRow
                    attribute={attribute}
                    owner={owner}
                    codebook={codebook}
                    disabled={disabled}
                    {...(onEdit !== undefined && {
                      onEdit: () => onEdit(attribute.id),
                    })}
                  />
                  {onDelete !== undefined && (
                    <IconButton
                      type="button"
                      variant="text"
                      color="destructive"
                      size="sm"
                      icon={<Trash2 aria-hidden />}
                      disabled={disabled}
                      aria-label={`Delete dynamic attribute ${attribute.name}`}
                      onClick={() => remove(attribute)}
                    />
                  )}
                </div>
                {refusal !== undefined && (
                  <p className="text-destructive mt-1 text-sm" role="alert">
                    {refusal}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
