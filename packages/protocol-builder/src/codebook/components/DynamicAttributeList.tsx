import { Pencil } from 'lucide-react';
import { type ReactNode, useId } from 'react';

import { defineMessages, type IntlShape } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import Heading from '@codaco/fresco-ui/typography/Heading';
import { cx } from '@codaco/fresco-ui/utils/cva';
import { LABEL_DEFINITION_KEY } from '@codaco/protocol-validation';

import { VariablePill } from '../../fields/VariablePill.tsx';

const messages = defineMessages({
  dynamicAttributesHeading: {
    id: 'protocolBuilder.codebookEntity.dynamicAttributesHeading',
    defaultMessage: 'Dynamic attributes',
    description:
      'Heading over one entity’s dynamic attributes on its card: values, such as a name or a short phrase, that the codebook defines for it and that can be shown in the text of any stage. A node type’s label is listed first.',
  },
});

/**
 * The name and the description of the dynamic attribute that every node type
 * has: its Label.
 */
export const nodeLabelNameMessages = defineMessages({
  labelName: {
    id: 'protocolBuilder.codebookEntity.labelName',
    defaultMessage: 'label',
    description:
      'The name of the dynamic attribute that every node type has, which labels each node: in the list of a node type’s dynamic attributes on its card, in the node type editor, and in the dialog that edits it. Written in lowercase, like the names that researchers give to dynamic attributes.',
  },
  labelDescription: {
    id: 'protocolBuilder.entityGroups.labelDescription',
    defaultMessage: 'Text shown on the node',
    description:
      'Second line of the label entry, the first of a node’s dynamic attributes, in the codebook, in the node type editor, in the printable protocol summary, and in the list of what can be inserted into text. The label is the text shown on the node during the interview.',
  },
});

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** One of an entity type's dynamic attributes other than a Label. */
type DynamicAttributeEntry = Readonly<{
  id: string;
  name: string;
  description?: string;
}>;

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
        ? [
            {
              id,
              name: dynamicAttribute.name,
              ...(typeof dynamicAttribute.description === 'string' && {
                description: dynamicAttribute.description,
              }),
            },
          ]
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
    label:
      entity === 'node' &&
      matches(intl.formatMessage(nodeLabelNameMessages.labelName)),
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
  descriptionId,
  onEdit,
  disabled,
  children,
}: Readonly<{
  /** The button's name for a screen reader, in English. */
  ariaLabel: string;
  /** The id of the description in the row, which the button's name omits. */
  descriptionId: string | undefined;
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
      aria-describedby={descriptionId}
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
 * Label first, then the others by name. Each opens the editor where it is changed (`onEdit`, given the
 * dynamic attribute's id, or `LABEL_DEFINITION_KEY` for the Label). Nothing
 * is drawn when none is listed.
 */
export default function DynamicAttributeList({
  name,
  matches,
  onEdit,
  disabled = false,
}: Readonly<{
  /** The entity type's name, which names the list for a screen reader. */
  name: string;
  matches: DynamicAttributeMatches;
  /** Opens the editor of the Label or the dynamic attribute with this key. */
  onEdit?: (key: string) => void;
  disabled?: boolean;
}>) {
  const intl = useAppIntl();
  const listId = useId();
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
              ariaLabel={`Edit the label of ${name}`}
              descriptionId={`${listId}-label`}
              disabled={disabled}
              onEdit={
                onEdit === undefined
                  ? undefined
                  : () => onEdit(LABEL_DEFINITION_KEY)
              }
            >
              <span className="min-w-0 flex-1">
                <VariablePill
                  name={intl.formatMessage(nodeLabelNameMessages.labelName)}
                  kind="dynamic"
                  size="md"
                  lang={intl.locale}
                  description={intl.formatMessage(
                    nodeLabelNameMessages.labelDescription,
                  )}
                  descriptionId={`${listId}-label`}
                />
              </span>
            </Row>
          </li>
        )}
        {matches.dynamicAttributes.map((dynamicAttribute) => (
          <li key={dynamicAttribute.id}>
            <Row
              ariaLabel={`Edit dynamic attribute ${dynamicAttribute.name}`}
              descriptionId={
                dynamicAttribute.description === undefined
                  ? undefined
                  : `${listId}-${dynamicAttribute.id}`
              }
              disabled={disabled}
              onEdit={
                onEdit === undefined
                  ? undefined
                  : () => onEdit(dynamicAttribute.id)
              }
            >
              <span className="min-w-0 flex-1">
                <VariablePill
                  name={dynamicAttribute.name}
                  kind="dynamic"
                  size="md"
                  description={dynamicAttribute.description}
                  descriptionId={`${listId}-${dynamicAttribute.id}`}
                />
              </span>
            </Row>
          </li>
        ))}
      </ul>
    </div>
  );
}
