import { Pencil } from 'lucide-react';
import type { ReactNode } from 'react';

import { defineMessages, type IntlShape } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Badge } from '@codaco/fresco-ui/Badge';
import Heading from '@codaco/fresco-ui/typography/Heading';
import { cx } from '@codaco/fresco-ui/utils/cva';
import {
  isDefaultNodeLabel,
  LABEL_DEFINITION_KEY,
} from '@codaco/protocol-validation';

const messages = defineMessages({
  dynamicAttributesHeading: {
    id: 'protocolBuilder.codebookEntity.dynamicAttributesHeading',
    defaultMessage: 'Dynamic attributes',
    description:
      'Heading over one entity’s dynamic attributes on its card: values, such as a name or a short phrase, that the codebook defines for it and that can be shown in the text of any stage. A node type’s Label is listed first.',
  },
  labelName: {
    id: 'protocolBuilder.codebookEntity.labelName',
    defaultMessage: 'Label',
    description:
      'The name of the dynamic attribute that every node type has, which labels each node, in the list of a node type’s dynamic attributes on its card.',
  },
});

/**
 * How a node type's default Label is described: the badge beside it, and
 * what it shows, in words. Shared by the codebook's list, the Label section of
 * the node type editor, and Architect's printable summary.
 */
export const defaultLabelMessages = defineMessages({
  defaultLabel: {
    id: 'protocolBuilder.codebookEntity.defaultLabel',
    defaultMessage: 'Default label',
    description:
      'Beside “Label” in a node type’s list of dynamic attributes, while the node type uses the label that Network Canvas provides.',
  },
  defaultExplanation: {
    id: 'protocolBuilder.labelSection.defaultExplanation',
    defaultMessage:
      'This is the default label. It shows the answer to one of the node’s Text attributes whose name contains “name”. Capital and lower-case letters count as the same. An attribute called just “name” is tried first, then the others in the order of the codebook, and the label shows the answer to the first one that has an answer. If none of these attributes has an answer, the label looks in the same way for a Text attribute whose name contains “label”. If none of those has an answer either, it shows the word “Node” followed by the node’s number, such as “Node 3”. During the interview, this word is shown in the participant’s language if Network Canvas supplies built-in wording for that language. For a participant who uses any other language, it is shown in another of the protocol’s languages until it is translated in the translation table.',
    description:
      'Explains the default label in the label section of the node type editor and in the printable protocol summary. “name” and “label” are the words that the default label looks for in the names of the node’s attributes, and are not translated. “Text” is the name that Architect gives to the type of attribute that stores text, and must match its own translation. “Node 3” is an example of what it shows for a node with no such answer. Translate “Node” in both places as Network Canvas’s default label shows it in your language; if Network Canvas supplies no interview wording in your language, use your language’s usual word for a node in a network. Do not keep “Node” in English: the last two sentences describe the word in whatever language the participant uses, and do not refer to the English word.',
  },
});

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** One of an entity type's dynamic attributes other than a Label. */
type DynamicAttributeEntry = Readonly<{ id: string; name: string }>;

/**
 * An entity type's dynamic attributes other than a Label, by name, read
 * leniently. The order in which the codebook lists them, and the printable
 * summary prints them.
 */
export const dynamicAttributeEntries = (
  definition: unknown,
  locale?: string,
): DynamicAttributeEntry[] => {
  const dynamicAttributes = isRecord(definition)
    ? definition.dynamicAttributes
    : undefined;
  return Object.entries(isRecord(dynamicAttributes) ? dynamicAttributes : {})
    .flatMap(([id, dynamicAttribute]) =>
      isRecord(dynamicAttribute) && typeof dynamicAttribute.name === 'string'
        ? [{ id, name: dynamicAttribute.name }]
        : [],
    )
    .toSorted((first, second) => first.name.localeCompare(second.name, locale));
};

/**
 * The dynamic attributes of an entity type that the codebook's search and
 * "Show unused only" leave listed: the node type's Label (`label`) and the
 * others (`dynamicAttributes`).
 */
export type DynamicAttributeMatches = Readonly<{
  label: boolean;
  dynamicAttributes: readonly DynamicAttributeEntry[];
}>;

/**
 * Which of an entity type's dynamic attributes match the codebook's search
 * term, by name, ignoring case: every one for an empty term, and a node
 * type's Label when the term is part of the word "Label" in the
 * researcher's language. "Show unused only" lists none, because the codebook
 * does not track whether a dynamic attribute is used.
 *
 * The one test of a dynamic attribute against the codebook's filters: the
 * list draws what it returns, and a type with a match stays visible.
 */
export const matchingDynamicAttributes = (
  definition: unknown,
  {
    entity,
    search,
    unusedOnly,
    intl,
  }: Readonly<{
    entity: 'node' | 'edge' | 'ego';
    search: string;
    unusedOnly: boolean;
    intl: IntlShape;
  }>,
): DynamicAttributeMatches => {
  if (unusedOnly) return { label: false, dynamicAttributes: [] };
  const term = search.trim().toLocaleLowerCase(intl.locale);
  const matches = (name: string) =>
    term === '' || name.toLocaleLowerCase(intl.locale).includes(term);
  return {
    label: entity === 'node' && matches(intl.formatMessage(messages.labelName)),
    dynamicAttributes: dynamicAttributeEntries(definition, intl.locale).filter(
      ({ name }) => matches(name),
    ),
  };
};

/**
 * Whether any of an entity type's dynamic attributes is listed.
 */
export const hasDynamicAttributeMatch = (
  matches: DynamicAttributeMatches,
): boolean => matches.label || matches.dynamicAttributes.length > 0;

const barClassName =
  'bg-surface-2 text-surface-2-contrast flex w-full min-w-0 items-center gap-3 rounded px-4 py-3 text-start';

/**
 * One row of the list: a button that opens the row's editor, or, where
 * nothing can be opened, the row on its own.
 */
function Row({
  ariaLabel,
  onEdit,
  disabled,
  children,
}: Readonly<{
  /** The button's name for a screen reader, in English. */
  ariaLabel: string;
  onEdit: (() => void) | undefined;
  disabled: boolean;
  children: ReactNode;
}>) {
  if (onEdit === undefined) {
    return <div className={barClassName}>{children}</div>;
  }
  return (
    <button
      type="button"
      className={cx(
        barClassName,
        // Disabled as a Button is: dimmed, with the pencil, and no hover.
        'focusable ui-enabled:hover:bg-surface-3 ui-enabled:hover:text-surface-3-contrast ui-enabled:cursor-pointer ui-disabled:cursor-not-allowed ui-disabled:opacity-50',
      )}
      disabled={disabled}
      aria-label={ariaLabel}
      onClick={onEdit}
    >
      {children}
      <Pencil aria-hidden className="size-4 shrink-0" />
    </button>
  );
}

/**
 * The dynamic attributes of a node type, an edge type or the participant, as
 * a codebook overview lists them (`matchingDynamicAttributes`): a node type's
 * Label first, marked while it is the default label, then the others by
 * name. Each opens the editor where it is changed (`onEdit`, given the
 * dynamic attribute's id, or `LABEL_DEFINITION_KEY` for the Label). Nothing
 * is drawn when none is listed.
 */
export default function DynamicAttributeList({
  name,
  definition,
  matches,
  onEdit,
  disabled = false,
}: Readonly<{
  /** The entity type's name, which names the list for a screen reader. */
  name: string;
  /** The entity type's codebook entry: its Label and dynamic attributes. */
  definition: unknown;
  matches: DynamicAttributeMatches;
  /** Opens the editor of the Label or the dynamic attribute with this key. */
  onEdit?: (key: string) => void;
  disabled?: boolean;
}>) {
  const intl = useAppIntl();
  if (!hasDynamicAttributeMatch(matches)) return null;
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
        {matches.label && (
          <li>
            <Row
              ariaLabel={`Edit the Label of ${name}`}
              disabled={disabled}
              onEdit={
                onEdit === undefined
                  ? undefined
                  : () => onEdit(LABEL_DEFINITION_KEY)
              }
            >
              <span className="flex min-w-0 flex-1 flex-wrap items-center gap-3">
                <span>{intl.formatMessage(messages.labelName)}</span>
                {isDefaultNodeLabel(definition) && (
                  <Badge tone="success" appearance="outline" size="sm">
                    {intl.formatMessage(defaultLabelMessages.defaultLabel)}
                  </Badge>
                )}
              </span>
            </Row>
          </li>
        )}
        {matches.dynamicAttributes.map((dynamicAttribute) => (
          <li key={dynamicAttribute.id}>
            <Row
              ariaLabel={`Edit dynamic attribute ${dynamicAttribute.name}`}
              disabled={disabled}
              onEdit={
                onEdit === undefined
                  ? undefined
                  : () => onEdit(dynamicAttribute.id)
              }
            >
              <span className="min-w-0 flex-1 wrap-break-word">
                {dynamicAttribute.name}
              </span>
            </Row>
          </li>
        ))}
      </ul>
    </div>
  );
}
