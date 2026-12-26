import { Trash2 } from 'lucide-react';
import { type MouseEvent, type ReactNode, type Ref, useId } from 'react';
import { useSelector } from 'react-redux';

import { defineMessages, type IntlShape } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Badge } from '@codaco/fresco-ui/Badge';
import { Button } from '@codaco/fresco-ui/Button';
import { TableCell, TableHead, TableRow } from '@codaco/fresco-ui/Table';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@codaco/fresco-ui/Tooltip';
import { EnclosingHeadingLevel } from '@codaco/fresco-ui/typography/EnclosingHeadingLevel';
import Heading from '@codaco/fresco-ui/typography/Heading';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';
import { cx } from '@codaco/fresco-ui/utils/cva';
import CodebookVariableInlineEditor, {
  type CodebookVariableInlineEditorHandle,
} from '@codaco/protocol-builder/codebook/components/CodebookVariableInlineEditor';
import { DefinitionSummary } from '@codaco/protocol-builder/codebook/dynamicAttributes/DefinitionValue';
import {
  VariablePill,
  type VariablePillProps,
} from '@codaco/protocol-builder/fields/VariablePill';
import { useProtocolReadOnly } from '~/hooks/useProtocolReadOnly';
import { getProtocol } from '~/selectors/protocol';

import type { EntityRef, OwnerRef } from './codebookLinks';
import {
  type AttributeRow as AttributeRowData,
  type DynamicAttributeRow as DynamicAttributeRowData,
  type LabelRow as LabelRowData,
  inStagesOnly,
} from './codebookSections';
import type { UsageMeta } from './helpers';
import SectionIconButton from './SectionIconButton';
import { UsageLinks } from './UsageLinks';
import type { CodebookColumn } from './useCodebookColumns';
import { deletionMessages } from './useCodebookDeletion';

const messages = defineMessages({
  noValidation: {
    id: 'architect.codebook.attributeRow.noValidation',
    defaultMessage: 'None',
    description:
      'Shown under the heading “Validation” on the Codebook page of Architect for an attribute that has no validation rules. Read by the researcher who designs the protocol.',
  },
  value: {
    id: 'architect.codebook.attributeRow.value',
    defaultMessage: 'Value: {value}',
    description:
      'Says what the value of a dynamic attribute is, in its row on the Codebook page of Architect, under the heading “Validation”, because a dynamic attribute has no validation rules. value is a description in words, such as “the sum of household size and 1” or “Child, Adult or no value”. Read by the researcher who designs the protocol.',
  },
  notUsed: {
    id: 'architect.codebook.attributeRow.notUsed',
    defaultMessage: 'Not used',
    description:
      'Warning badge under the heading “Used in” on the Codebook page of Architect for an attribute that nothing in the protocol uses. Read by the researcher who designs the protocol.',
  },
  usedInStages: {
    id: 'architect.codebook.attributeRow.usedInStages',
    defaultMessage: '{count, plural, one {# stage} other {# stages}}',
    description:
      'Shown under the heading “Used in” on the Codebook page of Architect for an attribute that several stages use. count is the number of stages. Read by the researcher who designs the protocol.',
  },
  usedInPlaces: {
    id: 'architect.codebook.attributeRow.usedInPlaces',
    defaultMessage: '{count, plural, one {# place} other {# places}}',
    description:
      'Shown under the heading “Used in” on the Codebook page of Architect for an attribute that is used in several places, some of which are not stages, such as the label of a node type. count is the number of places. Read by the researcher who designs the protocol.',
  },
  matchedOptions: {
    id: 'architect.codebook.attributeRow.matchedOptions',
    defaultMessage:
      '{count, plural, one {Option: {options}} other {Options: {options}}}',
    description:
      'Shown under an attribute on the Codebook page of Architect when a search found the attribute by its options and not by its name. options is a list of the labels of the options that were found; count is how many there are. Read by the researcher who designs the protocol.',
  },
  typeFixed: {
    id: 'architect.codebook.attributeRow.typeFixed',
    defaultMessage: 'The type can’t be changed while the attribute is in use.',
    description:
      'Shown under the type of an attribute on the Codebook page of Architect, where it can be read but not changed, because a stage or another part of the codebook uses the attribute. Read by the researcher who designs the protocol.',
  },
  validation: {
    id: 'architect.codebook.attributeRow.validation',
    defaultMessage: 'Validation',
    description:
      'Heading over the list of validation rules of an attribute, in its opened row on the Codebook page of Architect. Read by the researcher who designs the protocol.',
  },
  usedIn: {
    id: 'architect.codebook.attributeRow.usedIn',
    defaultMessage: 'Used in',
    description:
      'Heading over the list of stages and other places that use an attribute, in its opened row on the Codebook page of Architect. Read by the researcher who designs the protocol.',
  },
  removeFromStages: {
    id: 'architect.codebook.attributeRow.removeFromStages',
    defaultMessage:
      'To delete this attribute, first remove it from the stages listed under “Used in”.',
    description:
      'Shown in place of the delete button of an attribute on the Codebook page of Architect while stages use it. “Used in” is the heading of the list above it. Read by the researcher who designs the protocol.',
  },
  removeFromPlaces: {
    id: 'architect.codebook.attributeRow.removeFromPlaces',
    defaultMessage:
      'To delete this attribute, first remove it from the places listed under “Used in”.',
    description:
      'Shown in place of the delete button of an attribute on the Codebook page of Architect while something uses it that is not a stage, such as the label of a node type or the validation of another attribute. “Used in” is the heading of the list above it. Read by the researcher who designs the protocol.',
  },
});

/** Pressing anywhere in a row opens it, except on something of its own. */
const opensRow = (event: MouseEvent<HTMLElement>) =>
  event.target instanceof Element && event.target.closest('a, button') === null;

/** An empty cell, said as words to a screen reader. */
export const Nothing = ({ words }: Readonly<{ words: string }>) => (
  <>
    {/* oxlint-disable-next-line formatjs/no-literal-string-in-jsx -- a dash, not words */}
    <span aria-hidden>–</span>
    <span className="sr-only" lang="en">
      {words}
    </span>
  </>
);

type RowFrameProps = Readonly<{
  controlId: string;
  /** The name of the button in the row, for a screen reader, in English. */
  controlLabel: string;
  pill: VariablePillProps;
  /** Why a search lists the row, where its name does not say. */
  match?: string | undefined;
  columns: readonly CodebookColumn[];
  cells: Readonly<Record<Exclude<CodebookColumn, 'attribute'>, ReactNode>>;
  onOpen: () => void;
  /** Whether the row opens in place, and whether it is open. */
  expanded?: boolean;
  controls?: string;
  disabled?: boolean;
  highlighted: boolean;
}>;

/**
 * One attribute or layout of the table. The button around its pill is what opens it;
 * pressing anywhere else in the row does the same.
 */
export const RowFrame = ({
  controlId,
  controlLabel,
  pill,
  match,
  columns,
  cells,
  onOpen,
  expanded,
  controls,
  disabled = false,
  highlighted,
}: RowFrameProps) => {
  const descriptionId = useId();
  const matchId = useId();
  const describedBy = [
    ...(pill.description === undefined ? [] : [descriptionId]),
    ...(match === undefined ? [] : [matchId]),
  ].join(' ');
  return (
    <TableRow
      onClick={
        disabled
          ? undefined
          : (event) => {
              if (opensRow(event)) onOpen();
            }
      }
      className={cx(
        'h-12 transition-none',
        !disabled && 'cursor-pointer',
        expanded === true && 'bg-selected/12 hover:bg-selected/12! border-b-0',
        highlighted && 'bg-selected/35 hover:bg-selected/35!',
      )}
    >
      <TableHead
        scope="row"
        className="w-auto px-4 py-1.5 font-normal whitespace-normal"
      >
        <Tooltip
          onOpenChange={(open, details) => {
            // Only for a name that is cut short.
            const button = details.trigger;
            const name = button?.querySelector<HTMLElement>('[dir]');
            if (open && !(name && name.scrollWidth > name.clientWidth)) {
              details.cancel();
            }
          }}
        >
          <TooltipTrigger
            render={
              <button
                id={controlId}
                type="button"
                aria-label={controlLabel}
                aria-describedby={describedBy || undefined}
                aria-expanded={expanded}
                aria-controls={expanded === true ? controls : undefined}
                disabled={disabled}
                onClick={onOpen}
                className="focusable flex max-w-full min-w-0 cursor-pointer rounded-lg text-start disabled:cursor-not-allowed"
              >
                <VariablePill
                  {...pill}
                  size="md"
                  describeKind
                  descriptionId={descriptionId}
                />
              </button>
            }
          />
          <TooltipContent>
            <span dir="auto" className="text-match-parent wrap-anywhere">
              {pill.name}
            </span>
          </TooltipContent>
        </Tooltip>
        {match !== undefined && (
          <p
            id={matchId}
            className="mt-1 ps-1 text-xs wrap-anywhere text-current/70"
          >
            {match}
          </p>
        )}
      </TableHead>
      {columns.flatMap((column) =>
        column === 'attribute'
          ? []
          : [
              <TableCell
                key={column}
                className="w-auto px-4 py-1.5 text-sm whitespace-normal"
              >
                {cells[column]}
              </TableCell>,
            ],
      )}
    </TableRow>
  );
};

export const describeUsage = (
  usage: readonly UsageMeta[],
  intl: IntlShape,
): ReactNode => {
  const [only] = usage;
  if (only === undefined) {
    return (
      <Badge tone="warning" className="whitespace-nowrap">
        {intl.formatMessage(messages.notUsed)}
      </Badge>
    );
  }
  if (usage.length === 1) {
    return (
      <span dir="auto" className="text-match-parent line-clamp-2 wrap-anywhere">
        {only.label}
      </span>
    );
  }
  return intl.formatMessage(
    inStagesOnly(usage) ? messages.usedInStages : messages.usedInPlaces,
    { count: usage.length },
  );
};

/** What has to be done before something with these uses can be deleted. */
const removeFirst = (usage: readonly UsageMeta[], intl: IntlShape): string =>
  intl.formatMessage(
    inStagesOnly(usage) ? messages.removeFromStages : messages.removeFromPlaces,
  );

const describeMatchedOptions = (
  matchedOptions: readonly string[] | undefined,
  intl: IntlShape,
): string | undefined =>
  matchedOptions === undefined
    ? undefined
    : intl.formatMessage(messages.matchedOptions, {
        count: matchedOptions.length,
        options: intl.formatList(matchedOptions, {
          type: 'unit',
          style: 'short',
        }),
      });

type AttributeRowProps = Readonly<{
  controlId: string;
  subject: EntityRef;
  attribute: AttributeRowData;
  columns: readonly CodebookColumn[];
  expanded: boolean;
  onToggle: () => void;
  editorRef: Ref<CodebookVariableInlineEditorHandle>;
  onClose: () => void;
  onEditedChange: (edited: boolean) => void;
  onSaved: () => void;
  onDelete: () => void;
  readOnly: boolean;
  highlighted: boolean;
}>;

/** An attribute, whose row opens to its editor. */
export const AttributeRow = ({
  controlId,
  subject,
  attribute,
  columns,
  expanded,
  onToggle,
  editorRef,
  onClose,
  onEditedChange,
  onSaved,
  onDelete,
  readOnly,
  highlighted,
}: AttributeRowProps) => {
  const intl = useAppIntl();
  const detailsId = useId();
  // Not `readOnly`: an editor that was open when another tab took the protocol
  // keeps what was typed, and refuses to save it.
  const editorReadOnly = useProtocolReadOnly();
  const { name, type, matchedOptions, validation, inUse, usage } = attribute;
  return (
    <>
      <RowFrame
        controlId={controlId}
        controlLabel={`${readOnly ? 'View' : 'Edit'} attribute ${name}`}
        pill={{ name, kind: type }}
        match={describeMatchedOptions(matchedOptions, intl)}
        columns={columns}
        onOpen={onToggle}
        expanded={expanded}
        controls={detailsId}
        highlighted={highlighted}
        cells={{
          validation:
            validation.length === 0 ? (
              intl.formatMessage(messages.noValidation)
            ) : (
              <span className="line-clamp-2 wrap-anywhere">
                {intl.formatList(validation, { type: 'unit', style: 'short' })}
              </span>
            ),
          usedIn: describeUsage(usage, intl),
        }}
      />
      {expanded && (
        <RowDetails id={detailsId} columnCount={columns.length}>
          <CodebookVariableInlineEditor
            ref={editorRef}
            subject={subject}
            variableId={attribute.id}
            readOnly={editorReadOnly}
            onClose={onClose}
            onEditedChange={onEditedChange}
            onSaved={onSaved}
            {...(inUse
              ? { typeFixedNote: intl.formatMessage(messages.typeFixed) }
              : {})}
          >
            <Detail heading={intl.formatMessage(messages.validation)}>
              {validation.length === 0 ? (
                intl.formatMessage(messages.noValidation)
              ) : (
                <ul className="flex flex-col gap-1">
                  {validation.map((rule) => (
                    <li key={rule} className="wrap-anywhere">
                      {rule}
                    </li>
                  ))}
                </ul>
              )}
            </Detail>
            <Detail heading={intl.formatMessage(messages.usedIn)}>
              {inUse ? (
                <>
                  <UsageLinks usage={usage} />
                  <Paragraph
                    emphasis="muted"
                    margin="none"
                    className="mt-3 text-sm"
                  >
                    {removeFirst(usage, intl)}
                  </Paragraph>
                </>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  {describeUsage(usage, intl)}
                  {!readOnly && (
                    <Button
                      type="button"
                      variant="text"
                      color="destructive"
                      icon={<Trash2 aria-hidden />}
                      onClick={onDelete}
                    >
                      {intl.formatMessage(deletionMessages.deleteAttribute)}
                    </Button>
                  )}
                </div>
              )}
            </Detail>
          </CodebookVariableInlineEditor>
        </RowDetails>
      )}
    </>
  );
};

/** What an open row shows below itself. */
export const RowDetails = ({
  id,
  columnCount,
  children,
}: Readonly<{ id: string; columnCount: number; children: ReactNode }>) => (
  <TableRow className="h-auto transition-none">
    <TableCell
      id={id}
      colSpan={columnCount}
      // The tint of the open row, mixed with the surface so that what is in the
      // cell takes its own colors from what is seen. The theme's color for links
      // has too little contrast on it, so they are underlined instead.
      className="publish-colors w-auto bg-[color-mix(in_srgb,var(--selected)_12%,var(--surface))] px-4 pt-4 pb-6 whitespace-normal [--link-underline-active:100%_3px] [--link-underline-rest:100%_1px] [--link:currentColor]"
    >
      <EnclosingHeadingLevel level="h2">{children}</EnclosingHeadingLevel>
    </TableCell>
  </TableRow>
);

const Detail = ({
  heading,
  children,
}: Readonly<{ heading: string; children: ReactNode }>) => (
  <div>
    <Heading level="h3" margin="none" className="mb-1.5! text-base">
      {heading}
    </Heading>
    {children}
  </div>
);

type DefinitionRowProps = Readonly<{
  controlId: string;
  columns: readonly CodebookColumn[];
  onEdit: () => void;
  readOnly: boolean;
}>;

/**
 * The Label of a node type, which is written in the editor of the type. Its
 * row opens the editor at the Label.
 */
export const LabelRow = ({
  controlId,
  typeName,
  label,
  columns,
  onEdit,
  readOnly,
}: DefinitionRowProps &
  Readonly<{
    /** The node type's name, which names the row for a screen reader. */
    typeName: string;
    label: LabelRowData;
  }>) => {
  const intl = useAppIntl();
  return (
    <RowFrame
      controlId={controlId}
      controlLabel={`Edit the label of ${typeName}`}
      pill={{
        name: label.name,
        kind: 'label',
        lang: intl.locale,
        description: label.description,
      }}
      columns={columns}
      onOpen={onEdit}
      disabled={readOnly}
      highlighted={false}
      cells={{
        validation: <Nothing words="No validation" />,
        usedIn: <UsageLinks usage={label.usage} />,
      }}
    />
  );
};

/**
 * A dynamic attribute, with what its value is in place of validation rules,
 * which it cannot have. Its row opens its editor in a dialog, so where it is
 * used is listed in the row, beside the button that deletes it, which is not
 * available while anything uses it.
 */
export const DynamicAttributeRow = ({
  controlId,
  owner,
  attribute,
  columns,
  onEdit,
  onDelete,
  readOnly,
  highlighted,
}: DefinitionRowProps &
  Readonly<{
    owner: OwnerRef;
    attribute: DynamicAttributeRowData;
    onDelete: () => void;
    highlighted: boolean;
  }>) => {
  const intl = useAppIntl();
  const protocol = useSelector(getProtocol);
  const {
    name,
    type,
    description,
    matchedOptions,
    definition,
    value,
    inUse,
    usage,
  } = attribute;
  return (
    <RowFrame
      controlId={controlId}
      controlLabel={`Edit dynamic attribute ${name}`}
      pill={{
        name,
        kind: type,
        dynamic: true,
        ...(description === undefined ? {} : { description }),
      }}
      match={describeMatchedOptions(matchedOptions, intl)}
      columns={columns}
      onOpen={onEdit}
      disabled={readOnly}
      highlighted={highlighted}
      cells={{
        validation:
          value === undefined || protocol === null ? (
            <Nothing words="The value is not complete" />
          ) : (
            <span className="line-clamp-2 wrap-anywhere" title={value}>
              {intl.formatMessage(messages.value, {
                value: (
                  <DefinitionSummary
                    key="value"
                    definition={definition}
                    context={{
                      codebook: protocol.codebook,
                      owner,
                      localization: protocol.localization,
                    }}
                  />
                ),
              })}
            </span>
          ),
        usedIn: (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              {inUse ? <UsageLinks usage={usage} /> : describeUsage([], intl)}
            </div>
            <SectionIconButton
              name={`Delete dynamic attribute ${name}`}
              tooltip={intl.formatMessage(deletionMessages.deleteAttribute)}
              color="destructive"
              icon={<Trash2 aria-hidden />}
              unavailableReason={inUse ? removeFirst(usage, intl) : undefined}
              disabled={readOnly}
              onClick={onDelete}
            />
          </div>
        ),
      }}
    />
  );
};
