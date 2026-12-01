import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Badge } from '@codaco/fresco-ui/Badge';
import Heading from '@codaco/fresco-ui/typography/Heading';
import { isDefaultNodeLabel } from '@codaco/protocol-validation';

const messages = defineMessages({
  dynamicAttributesHeading: {
    id: 'protocolBuilder.codebookEntity.dynamicAttributesHeading',
    defaultMessage: 'Dynamic attributes',
    description:
      'Heading over one entity’s dynamic attributes on its card: values, such as a name or a short phrase, that the codebook defines for it and that text in any stage can show. A node type’s Label is listed first.',
  },
  labelName: {
    id: 'protocolBuilder.codebookEntity.labelName',
    defaultMessage: 'Label',
    description:
      'The name of the dynamic attribute that every node type has, which labels each node, in the list of a node type’s dynamic attributes on its card.',
  },
  defaultLabel: {
    id: 'protocolBuilder.codebookEntity.defaultLabel',
    defaultMessage: 'Default label',
    description:
      'Beside “Label” in a node type’s list of dynamic attributes, while the node type uses the label that Network Canvas provides.',
  },
});

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * The names of an entity type's dynamic attributes other than a Label, in
 * order, read leniently.
 */
const dynamicAttributeNames = (definition: unknown): string[] => {
  const dynamicAttributes = isRecord(definition)
    ? definition.dynamicAttributes
    : undefined;
  return Object.values(isRecord(dynamicAttributes) ? dynamicAttributes : {})
    .flatMap((dynamicAttribute) =>
      isRecord(dynamicAttribute) && typeof dynamicAttribute.name === 'string'
        ? [dynamicAttribute.name]
        : [],
    )
    .toSorted((first, second) => first.localeCompare(second));
};

/**
 * The dynamic attributes of a node type, an edge type or the participant, as
 * a codebook overview lists them: a node type's Label first, marked while it
 * is the default label, then the others by name. Nothing is drawn for an
 * edge type or the participant that has none.
 */
export default function DynamicAttributeList({
  entity,
  name,
  definition,
}: Readonly<{
  entity: 'node' | 'edge' | 'ego';
  /** The entity type's name, which names the list for a screen reader. */
  name: string;
  /** The entity type's codebook entry: its Label and dynamic attributes. */
  definition: unknown;
}>) {
  const intl = useAppIntl();
  const dynamicAttributes = dynamicAttributeNames(definition);
  if (entity !== 'node' && dynamicAttributes.length === 0) return null;
  return (
    <div>
      <Heading level="h4" margin="none" className="mb-3">
        {intl.formatMessage(messages.dynamicAttributesHeading)}
      </Heading>
      {/* Screen-reader text, which stays English. */}
      <ul
        className="flex flex-col gap-2"
        aria-label={`${name} dynamic attributes`}
      >
        {entity === 'node' && (
          <li className="bg-surface-2 text-surface-2-contrast flex min-w-0 flex-wrap items-center gap-3 rounded px-4 py-3">
            <span>{intl.formatMessage(messages.labelName)}</span>
            {isDefaultNodeLabel(definition) && (
              <Badge tone="success" appearance="outline" size="sm">
                {intl.formatMessage(messages.defaultLabel)}
              </Badge>
            )}
          </li>
        )}
        {dynamicAttributes.map((dynamicAttribute, index) => (
          <li
            // Names are unique within an entity type.
            key={`${dynamicAttribute}:${index}`}
            className="bg-surface-2 text-surface-2-contrast min-w-0 rounded px-4 py-3 wrap-break-word"
          >
            {dynamicAttribute}
          </li>
        ))}
      </ul>
    </div>
  );
}
