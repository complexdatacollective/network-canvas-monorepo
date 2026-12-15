import { Select } from '@base-ui/react/select';
import { Ban, Check, ChevronsUpDown, Plus } from 'lucide-react';
import { type ReactNode, useCallback, useId, useMemo, useState } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Alert, AlertDescription } from '@codaco/fresco-ui/Alert';
import { Badge } from '@codaco/fresco-ui/Badge';
import { Button } from '@codaco/fresco-ui/Button';
import type { CreateFormFieldProps } from '@codaco/fresco-ui/form/Field/types';
import { comboboxTriggerVariants } from '@codaco/fresco-ui/form/fields/Combobox/shared';
import SelectField from '@codaco/fresco-ui/form/fields/Select/Styled';
import { getInputState } from '@codaco/fresco-ui/form/utils/getInputState';
import { usePortalContainer } from '@codaco/fresco-ui/PortalContainer';
import {
  dropdownItemVariants,
  selectPopupVariants,
} from '@codaco/fresco-ui/styles/controlVariants';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@codaco/fresco-ui/Table';
import {
  columnCanBeStoredIn,
  type Variable,
} from '@codaco/protocol-validation';
import { normalizeForComparison } from '@codaco/shared-consts';

import type { CodebookSubject } from '../codebook/editing.ts';
import { variableTypeLabel } from '../codebook/variableTypeLabels.ts';
import { variablesForSubject } from '../protocol-context.ts';
import type { DataFileColumn } from '../resources/types.ts';
import {
  COLUMN_ATTRIBUTE_TYPES,
  type ColumnAttributeType,
  type ColumnMappingEntry,
  type ColumnMappingOwner,
  nodeTypeName,
  readColumnMapping,
  useAttributesCreatedInThisEdit,
  useColumnAttributeTypeCanChange,
  useCreateColumnAttribute,
  useSetColumnAttributeType,
} from '../sections/data-file-columns/useColumnMapping.ts';
import { useProtocolContext } from '../state/protocolContext.ts';
import { VariablePill } from './VariablePill.tsx';

const columnMappingMessages = defineMessages({
  columnHeading: {
    id: 'protocolBuilder.columnMapping.columnHeading',
    defaultMessage: 'Column in the data file',
    description:
      'Heading of the first column of the table that maps the columns of a data file to attributes. Each row of the table is one column of the file.',
  },
  attributeHeading: {
    id: 'protocolBuilder.columnMapping.attributeHeading',
    defaultMessage: 'Attribute of {type} nodes',
    description:
      'Heading of the second column of the table that maps the columns of a data file to attributes. type is the name of the stage’s node type, written by the researcher, such as “Person”; it is not translated.',
  },
  attributesGroup: {
    id: 'protocolBuilder.columnMapping.attributesGroup',
    defaultMessage: 'Attributes of {type} nodes',
    description:
      'Heading of the group of attributes in the list that opens from a row of the table that maps the columns of a data file to attributes. type is the name of the stage’s node type, written by the researcher, such as “Person”; it is not translated.',
  },
  summary: {
    id: 'protocolBuilder.columnMapping.summary',
    defaultMessage:
      '<b>{mapped, plural, one {# of {total, plural, one {# column} other {# columns}} is mapped.} other {# of {total, plural, one {# column} other {# columns}} are mapped.}}</b>',
    description:
      'First sentence above the table that maps the columns of a data file to attributes, such as “1 of 5 columns is mapped.” mapped is how many columns are stored in an attribute, and the verb agrees with it; total is how many columns the file has. The b tags make the sentence bold.',
  },
  matchedSummary: {
    id: 'protocolBuilder.columnMapping.matchedSummary',
    defaultMessage:
      '{matched, plural, one {One was mapped automatically, because its heading is the name of an attribute.} other {# were mapped automatically, because their headings are the names of attributes.}}',
    description:
      'Second sentence above the table that maps the columns of a data file to attributes, shown when at least one column is stored in the attribute that has the same name as the column’s heading. matched is how many such columns there are.',
  },
  noColumns: {
    id: 'protocolBuilder.columnMapping.noColumns',
    defaultMessage: 'The data file has no columns to map.',
    description:
      'Shown in place of the table that maps the columns of a data file to attributes, when the file has no columns.',
  },
  notMapped: {
    id: 'protocolBuilder.columnMapping.notMapped',
    defaultMessage: 'Not mapped',
    description:
      'Shown in a row’s attribute control while the column of the data file is not stored in any attribute.',
  },
  leaveUnmapped: {
    id: 'protocolBuilder.columnMapping.leaveUnmapped',
    defaultMessage: 'Leave this column unmapped',
    description:
      'Choice in a row’s attribute list that stores the column of the data file in no attribute, so the nodes that the stage creates do not include it.',
  },
  createNamed: {
    id: 'protocolBuilder.columnMapping.createNamed',
    defaultMessage: 'Create a new attribute named <code>{heading}</code>',
    description:
      'Choice in a row’s attribute list that adds an attribute to the codebook, named after the column’s heading, and stores the column in it. heading is the column’s heading in the data file and is not translated; the code tags show it in a monospaced font.',
  },
  createDescription: {
    id: 'protocolBuilder.columnMapping.createDescription',
    defaultMessage:
      'Its type is taken from the column’s values. You can change the type after the attribute is created.',
    description:
      'Line under the choice that creates a new attribute for a column. The new attribute’s type (Number, Date or Text) is taken from the values in the column, and a Type control to change it appears beside the attribute once it has been created.',
  },
  usedByColumn: {
    id: 'protocolBuilder.columnMapping.usedByColumn',
    defaultMessage: 'Already used by the <code>{column}</code> column',
    description:
      'Shown beside an attribute in a row’s attribute list that cannot be chosen, because another column of the data file is already stored in it. column is that column’s heading and is not translated; the code tags show it in a monospaced font.',
  },
  encrypted: {
    id: 'protocolBuilder.columnMapping.encrypted',
    defaultMessage:
      'Encrypted attributes cannot store a column, because the data file is stored without encryption.',
    description:
      'Shown beside an encrypted attribute in a row’s attribute list, which cannot be chosen.',
  },
  typeLabel: {
    id: 'protocolBuilder.columnMapping.typeLabel',
    defaultMessage: 'Type',
    description:
      'Label of the control that chooses the type of an attribute, which is the kind of answer that the attribute records. Shown beside an attribute that stores a column of a data file, when nothing else in the protocol depends on the type of that attribute.',
  },
  matchedByName: {
    id: 'protocolBuilder.columnMapping.matchedByName',
    defaultMessage: 'Matched by name',
    description:
      'Badge on a row whose column is stored in the attribute that has the same name as the column’s heading.',
  },
  mapped: {
    id: 'protocolBuilder.columnMapping.mapped',
    defaultMessage: 'Mapped',
    description:
      'Badge on a row whose column is stored in an attribute that the researcher chose.',
  },
  newAttribute: {
    id: 'protocolBuilder.columnMapping.newAttribute',
    defaultMessage: 'New attribute',
    description:
      'Badge on a row whose column is stored in an attribute that was created while this stage was being edited.',
  },
  notIncluded: {
    id: 'protocolBuilder.columnMapping.notIncluded',
    defaultMessage: 'Not included',
    description:
      'Badge on a row whose column is stored in no attribute, so the nodes that the stage creates do not include it.',
  },
  cannotBeStored: {
    id: 'protocolBuilder.columnMapping.cannotBeStored',
    defaultMessage: 'Cannot be stored',
    description:
      'Badge on a row whose column is mapped to an attribute that cannot store some of the column’s values, for example a column of names mapped to a Number attribute. The reason is shown under the row’s attribute control.',
  },
  unstorableValues: {
    id: 'protocolBuilder.columnMapping.unstorableValues',
    defaultMessage:
      '{type, select, number {Some values in this column are not numbers.} boolean {Some values in this column are not Boolean values (true or false).} datetime {Some values in this column are not dates written as YYYY-MM-DD, YYYY-MM or YYYY.} options {Some values in this column are not options of this attribute.} other {Some values in this column cannot be stored in this attribute.}}',
    description:
      'Shown beside an attribute in a row’s attribute list that cannot be chosen, and under a row’s attribute control, when the attribute cannot store some of the values in the column of the data file. type is the kind of attribute: number (a Number or scalar attribute), boolean (a Boolean attribute, which accepts only the values “true” and “false” from the file; these words are in English in the file, so they are not translated), datetime (a Date attribute; YYYY-MM-DD, YYYY-MM and YYYY are the date formats and are not translated), options (an attribute whose answers are chosen from a list of options) or other.',
  },
  notInFile: {
    id: 'protocolBuilder.columnMapping.notInFile',
    defaultMessage: 'Not in the data file',
    description:
      'Badge on a row whose column the mapping names but the chosen data file does not have, for example after the file was replaced by another one.',
  },
  remove: {
    id: 'protocolBuilder.columnMapping.remove',
    defaultMessage: 'Remove',
    description:
      'Button on a row whose column is not in the data file, which removes the row from the mapping.',
  },
});

const UNMAPPED = 'column-mapping:unmapped';
const CREATE = 'column-mapping:create';

const CODE = {
  code: (chunks: ReactNode[]) => (
    <code className="font-monospace text-match-parent" dir="auto">
      {chunks}
    </code>
  ),
};

const BOLD = { b: (chunks: ReactNode[]) => <strong>{chunks}</strong> };

/** How many of a column's first values its row shows. */
const SHOWN_SAMPLE_COUNT = 2;

/**
 * How many characters of each value its row shows. A longer value, such as
 * an email address, is cut short with an ellipsis: a value cannot be broken
 * between its characters without letting the column shrink to one
 * character, so its length would otherwise set the column's width.
 */
const SHOWN_SAMPLE_LENGTH = 16;

const shortSample = (value: string): string => {
  const characters = Array.from(value);
  return characters.length > SHOWN_SAMPLE_LENGTH
    ? `${characters.slice(0, SHOWN_SAMPLE_LENGTH - 1).join('')}…`
    : value;
};

/**
 * The kind of attribute that `unstorableValues` names, for an attribute that
 * cannot store a column's values.
 */
const UNSTORABLE_KIND: Readonly<Record<Variable['type'], string>> = {
  number: 'number',
  scalar: 'number',
  boolean: 'boolean',
  datetime: 'datetime',
  categorical: 'options',
  ordinal: 'options',
  text: 'other',
  location: 'other',
};

/** Whether an attribute is the one whose name or id is a column's heading. */
const matchesHeading = (
  heading: string,
  variableId: string,
  variable: Readonly<Variable> | undefined,
): boolean =>
  variableId === heading ||
  (variable !== undefined &&
    variable.name.normalize('NFC') === heading.normalize('NFC'));

export type ColumnMappingFieldProps = CreateFormFieldProps<
  Record<string, unknown>[],
  'div',
  {
    /** The columns of the data file, in the order of the file. */
    columns: readonly DataFileColumn[] | undefined;
    /** The node type whose attributes the columns are stored in. */
    subject: CodebookSubject | undefined;
    /** The data file whose columns are mapped. */
    resourceId: string | undefined;
    /**
     * Which column mapping of the stage this is: the stage's own, or a side
     * panel's. Give it a stable identity.
     */
    owner: ColumnMappingOwner;
    /** A note under the table, already formatted. */
    note?: string;
  }
>;

type Row =
  | Readonly<{ kind: 'column'; column: DataFileColumn; variable?: string }>
  | Readonly<{ kind: 'missing'; heading: string; variable: string }>;

/**
 * The table that maps each column of a data file to an attribute of the
 * stage's node type: one row for each column, in the order of the file, with
 * the attribute that stores it, or none. A column that is not mapped is not
 * included in the nodes that the stage creates.
 *
 * A column can be stored in an existing attribute, in a new attribute named
 * after its heading, or in none. A new attribute starts with the type
 * inferred from the column's values. A row has a Type control that changes
 * its attribute's type when nothing else in the protocol depends on that
 * type (`columnAttributeTypeCanChange`). Each attribute stores one column at
 * most, an encrypted attribute stores none, and a column is stored only in an
 * attribute that can store every one of its values (`columnCanBeStoredIn`):
 * a row whose attribute cannot is marked, and the field's rule refuses the
 * mapping until another attribute is chosen.
 *
 * A row whose column the data file does not have (the file was replaced by
 * one without it) is marked, and can be removed; the field's rule refuses the
 * mapping until it is.
 */
export default function ColumnMappingField(props: ColumnMappingFieldProps) {
  const {
    id,
    value,
    onChange,
    columns,
    subject,
    resourceId,
    owner,
    note,
    disabled = false,
    readOnly = false,
    'aria-describedby': ariaDescribedBy,
    'aria-invalid': invalid = false,
  } = props;
  const intl = useAppIntl();
  const scopeId = useId();
  const attributeHeadingId = `${scopeId}-attribute`;
  const protocolContext = useProtocolContext();
  const variables = useMemo(
    () =>
      subject === undefined
        ? {}
        : variablesForSubject(protocolContext, subject),
    [protocolContext, subject],
  );
  const typeName = nodeTypeName(protocolContext, subject);
  const created = useAttributesCreatedInThisEdit(subject);
  const typeCanChange = useColumnAttributeTypeCanChange(
    subject,
    owner,
    resourceId,
  );
  const mapping = useMemo(() => readColumnMapping(value) ?? [], [value]);
  const locked = disabled || readOnly;

  const rows = useMemo<readonly Row[]>(() => {
    if (columns === undefined) return [];
    const byColumn = new Map(mapping.map((entry) => [entry.column, entry]));
    const inFile = new Set(columns.map(({ heading }) => heading));
    return [
      ...columns.map((column): Row => ({
        kind: 'column',
        column,
        ...(byColumn.has(column.heading)
          ? { variable: byColumn.get(column.heading)?.variable }
          : {}),
      })),
      ...mapping
        .filter(({ column }) => !inFile.has(column))
        .map(({ column, variable }): Row => ({
          kind: 'missing',
          heading: column,
          variable,
        })),
    ];
  }, [columns, mapping]);

  const write = useCallback(
    (next: readonly ColumnMappingEntry[]) => {
      onChange?.(next.map((entry) => ({ ...entry })));
    },
    [onChange],
  );

  const assign = useCallback(
    (heading: string, variable: string | undefined) => {
      const others = mapping.filter(({ column }) => column !== heading);
      if (variable === undefined) {
        write(others);
        return;
      }
      // In the order of the file, so a mapping reads as the file does.
      const order = new Map(
        (columns ?? []).map(({ heading: name }, index) => [name, index]),
      );
      write(
        [...others, { column: heading, variable }].toSorted(
          (first, second) =>
            (order.get(first.column) ?? Number.MAX_SAFE_INTEGER) -
            (order.get(second.column) ?? Number.MAX_SAFE_INTEGER),
        ),
      );
    },
    [columns, mapping, write],
  );

  const columnOf = useMemo(
    () => new Map(mapping.map(({ column, variable }) => [variable, column])),
    [mapping],
  );

  // While the data file is unread there is no table, but a save made then
  // can be refused (`useColumnMappingRule`), so the field is still there to
  // be described by its refusal and marked invalid.
  if (columns === undefined) {
    return (
      <div
        id={id}
        aria-describedby={ariaDescribedBy}
        aria-invalid={invalid || undefined}
      />
    );
  }

  const mappedCount = rows.filter(
    (row) => row.kind === 'column' && row.variable !== undefined,
  ).length;
  // An attribute created for a column is named after its heading, but was
  // not matched: its row says "New attribute", and so does the count.
  const matchedCount = rows.filter(
    (row) =>
      row.kind === 'column' &&
      row.variable !== undefined &&
      !created.has(row.variable) &&
      matchesHeading(row.column.heading, row.variable, variables[row.variable]),
  ).length;
  const attributeHeading =
    typeName === undefined
      ? undefined
      : intl.formatMessage(columnMappingMessages.attributeHeading, {
          type: typeName,
        });
  const attributesGroup =
    typeName === undefined
      ? undefined
      : intl.formatMessage(columnMappingMessages.attributesGroup, {
          type: typeName,
        });

  return (
    <div
      id={id}
      aria-describedby={ariaDescribedBy}
      aria-invalid={invalid || undefined}
      className="flex w-full min-w-0 flex-col"
    >
      {columns.length === 0 ? (
        <p className="text-sm text-current/70 italic">
          {intl.formatMessage(columnMappingMessages.noColumns)}
        </p>
      ) : (
        <>
          <p className="mb-4 text-sm" aria-live="polite">
            {intl.formatMessage(columnMappingMessages.summary, {
              mapped: mappedCount,
              total: columns.length,
              ...BOLD,
            })}
            {matchedCount > 0 && (
              <>
                {' '}
                {intl.formatMessage(columnMappingMessages.matchedSummary, {
                  matched: matchedCount,
                })}
              </>
            )}
          </p>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-1/5 pe-3 whitespace-normal">
                  {intl.formatMessage(columnMappingMessages.columnHeading)}
                </TableHead>
                <TableHead
                  id={attributeHeadingId}
                  className="w-auto ps-3 whitespace-normal"
                >
                  {attributeHeading}
                </TableHead>
                <TableHead className="w-0 ps-0 last:w-0">
                  <span className="sr-only" lang="en">
                    Status
                  </span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row) =>
                row.kind === 'column' ? (
                  <ColumnRow
                    key={`column:${row.column.heading}`}
                    column={row.column}
                    variable={row.variable}
                    variables={variables}
                    groupLabel={attributesGroup}
                    columnOf={columnOf}
                    isNew={
                      row.variable !== undefined && created.has(row.variable)
                    }
                    typeCanChange={
                      row.variable !== undefined &&
                      typeCanChange(row.variable, row.column.heading)
                    }
                    subject={subject}
                    locked={locked}
                    invalid={invalid}
                    labelledBy={attributeHeadingId}
                    onAssign={assign}
                  />
                ) : (
                  <MissingColumnRow
                    key={`missing:${row.heading}`}
                    heading={row.heading}
                    variable={row.variable}
                    variables={variables}
                    locked={locked}
                    invalid={invalid}
                    onRemove={() => assign(row.heading, undefined)}
                  />
                ),
              )}
            </TableBody>
          </Table>
        </>
      )}
      {note !== undefined && (
        <Alert variant="info" className="mt-6">
          <AlertDescription>{note}</AlertDescription>
        </Alert>
      )}
    </div>
  );
}

/**
 * The cell that names a column: its heading (`id`, which names the row's
 * controls), and below it the first values of the column, if any, so that
 * the researcher can tell what it contains. Only the first two values are
 * shown, each cut short when it is long, followed by an ellipsis when the
 * column has more, so that the cell takes about a fifth of the table and
 * leaves the rest to the attribute.
 */
function HeadingCell({
  id,
  heading,
  sampleValues = [],
}: Readonly<{
  id: string;
  heading: string;
  sampleValues?: readonly string[];
}>) {
  const intl = useAppIntl();
  const shown = sampleValues.slice(0, SHOWN_SAMPLE_COUNT).map(shortSample);
  return (
    <TableCell className="w-1/5 pe-3 align-top whitespace-normal">
      <span
        id={id}
        className="font-monospace text-match-parent block wrap-anywhere"
        dir="auto"
      >
        {heading}
      </span>
      {shown.length > 0 && (
        <span
          data-column-samples
          className="text-match-parent line-clamp-2 text-sm wrap-break-word text-current/70"
          dir="auto"
        >
          {intl.formatList(
            sampleValues.length > shown.length ? [...shown, '…'] : shown,
            { type: 'unit', style: 'short' },
          )}
        </span>
      )}
    </TableCell>
  );
}

type ColumnRowProps = Readonly<{
  column: DataFileColumn;
  variable: string | undefined;
  variables: Readonly<Record<string, Readonly<Variable>>>;
  /** The heading of the group of attributes in the row's list. */
  groupLabel: string | undefined;
  columnOf: ReadonlyMap<string, string>;
  /** Whether the attribute was created while the stage is being edited. */
  isNew: boolean;
  /**
   * Whether the row offers a Type control for its attribute
   * (`columnAttributeTypeCanChange`).
   */
  typeCanChange: boolean;
  subject: CodebookSubject | undefined;
  locked: boolean;
  /**
   * Whether the field's refusal is shown: a row whose attribute cannot store
   * its values is marked, so a refused save moves focus to its control.
   */
  invalid: boolean;
  labelledBy: string;
  onAssign: (heading: string, variable: string | undefined) => void;
}>;

/**
 * One column of the data file, and the attribute that stores it. An
 * attribute that cannot store all of the column's values
 * (`columnCanBeStoredIn`) is marked, with the reason under its control; the
 * field's rule refuses the mapping until another attribute is chosen.
 */
function ColumnRow({
  column,
  variable,
  variables,
  groupLabel,
  columnOf,
  isNew,
  typeCanChange,
  subject,
  locked,
  invalid,
  labelledBy,
  onAssign,
}: ColumnRowProps) {
  const intl = useAppIntl();
  const headingId = useId();
  const typeId = useId();
  const unstorableId = useId();
  const createAttribute = useCreateColumnAttribute(subject);
  const setAttributeType = useSetColumnAttributeType(subject);
  const [busy, setBusy] = useState(false);
  const [refusal, setRefusal] = useState<string | undefined>(undefined);
  const { heading } = column;
  const held = variable === undefined ? undefined : variables[variable];
  const unstorable =
    held !== undefined && !columnCanBeStoredIn(column, held)
      ? intl.formatMessage(columnMappingMessages.unstorableValues, {
          type: UNSTORABLE_KIND[held.type],
        })
      : undefined;

  // A new attribute cannot take a name that another attribute already has,
  // compared as the codebook compares names when it creates one: ignoring
  // letter case.
  const nameTaken = Object.values(variables).some(
    ({ name }) =>
      normalizeForComparison(name) === normalizeForComparison(heading),
  );

  const choose = async (next: string) => {
    setRefusal(undefined);
    if (next === UNMAPPED) {
      onAssign(heading, undefined);
      return;
    }
    if (next !== CREATE) {
      onAssign(heading, next);
      return;
    }
    setBusy(true);
    const outcome = await createAttribute(column);
    setBusy(false);
    if (outcome.status === 'refused') {
      setRefusal(outcome.message);
      return;
    }
    onAssign(heading, outcome.variableId);
  };

  const changeType = async (type: ColumnAttributeType) => {
    if (variable === undefined) return;
    setRefusal(undefined);
    setBusy(true);
    const outcome = await setAttributeType(variable, type, column);
    setBusy(false);
    if (outcome.status === 'refused') setRefusal(outcome.message);
  };

  const status = (() => {
    if (variable === undefined) {
      return (
        <Badge tone="neutral" appearance="outline" size="sm">
          {intl.formatMessage(columnMappingMessages.notIncluded)}
        </Badge>
      );
    }
    if (unstorable !== undefined) {
      return (
        <Badge tone="destructive" appearance="outline" size="sm">
          {intl.formatMessage(columnMappingMessages.cannotBeStored)}
        </Badge>
      );
    }
    if (isNew) {
      return (
        <Badge
          tone="info"
          appearance="outline"
          size="sm"
          icon={<Plus aria-hidden className="size-3" />}
        >
          {intl.formatMessage(columnMappingMessages.newAttribute)}
        </Badge>
      );
    }
    return (
      <Badge
        tone="success"
        appearance="outline"
        size="sm"
        icon={<Check aria-hidden className="size-3" />}
      >
        {intl.formatMessage(
          matchesHeading(heading, variable, held)
            ? columnMappingMessages.matchedByName
            : columnMappingMessages.mapped,
        )}
      </Badge>
    );
  })();

  return (
    <TableRow
      data-column={heading}
      {...(unstorable === undefined ? {} : { 'aria-invalid': invalid })}
    >
      <HeadingCell
        id={headingId}
        heading={heading}
        sampleValues={column.sampleValues}
      />
      <TableCell className="w-auto ps-3">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          {/*
            The attribute's whole name decides where the Type control goes:
            beside the control when both fit, otherwise on the next line
            (flex-basis: max-content). The width of 0 keeps a long name from
            widening the table: the column can still be narrower than the
            name, which is then cut short inside the control.
          */}
          <div className="w-0 max-w-full min-w-40 shrink grow basis-[max-content]">
            <ColumnAttributeSelect
              column={column}
              variable={variable}
              variables={variables}
              groupLabel={groupLabel}
              columnOf={columnOf}
              offerCreate={subject !== undefined && !nameTaken}
              disabled={locked || busy}
              labelledBy={`${labelledBy} ${headingId}`}
              {...(unstorable === undefined
                ? {}
                : { describedBy: unstorableId, focusTarget: invalid })}
              onChoose={(next) => {
                void choose(next);
              }}
            />
          </div>
          {typeCanChange && held !== undefined && (
            <div className="flex shrink-0 items-center gap-2">
              <label
                id={typeId}
                className="font-heading text-sm font-bold text-current/70"
              >
                {intl.formatMessage(columnMappingMessages.typeLabel)}
              </label>
              <div className="w-36">
                <SelectField
                  aria-labelledby={`${typeId} ${headingId}`}
                  size="sm"
                  value={held.type}
                  disabled={locked || busy}
                  options={COLUMN_ATTRIBUTE_TYPES.map((type) => {
                    const label = variableTypeLabel(type);
                    return {
                      value: type,
                      label:
                        label === undefined ? type : intl.formatMessage(label),
                    };
                  })}
                  onChange={(next) => {
                    const type = COLUMN_ATTRIBUTE_TYPES.find(
                      (candidate) => candidate === next,
                    );
                    if (type !== undefined && type !== held.type) {
                      void changeType(type);
                    }
                  }}
                />
              </div>
            </div>
          )}
        </div>
        {unstorable !== undefined && (
          <p id={unstorableId} className="text-destructive-ink mt-2 text-sm">
            {unstorable}
          </p>
        )}
        {refusal !== undefined && (
          <p className="text-destructive-ink mt-2 text-sm" role="alert">
            {refusal}
          </p>
        )}
      </TableCell>
      <TableCell className="w-0 ps-0 whitespace-nowrap last:w-0">
        {status}
      </TableCell>
    </TableRow>
  );
}

/** A row whose column the data file does not have. */
function MissingColumnRow({
  heading,
  variable,
  variables,
  locked,
  invalid,
  onRemove,
}: Readonly<{
  heading: string;
  variable: string;
  variables: Readonly<Record<string, Readonly<Variable>>>;
  locked: boolean;
  /**
   * Whether the field's refusal is shown: the rows it is about are marked, so
   * a refused save moves focus to the first one's Remove button.
   */
  invalid: boolean;
  onRemove: () => void;
}>) {
  const intl = useAppIntl();
  const headingId = useId();
  const held = variables[variable];
  return (
    <TableRow data-column={heading} aria-invalid={invalid}>
      <HeadingCell id={headingId} heading={heading} />
      <TableCell className="w-auto ps-3">
        <div className="flex flex-wrap items-center gap-3">
          <VariablePill
            name={held?.name ?? variable}
            {...(held === undefined ? { missing: true } : { kind: held.type })}
            size="md"
          />
          {!locked && (
            <Button
              type="button"
              size="sm"
              variant="text"
              aria-describedby={headingId}
              onClick={onRemove}
            >
              {intl.formatMessage(columnMappingMessages.remove)}
            </Button>
          )}
        </div>
      </TableCell>
      <TableCell className="w-0 ps-0 whitespace-nowrap last:w-0">
        <Badge tone="destructive" appearance="outline" size="sm">
          {intl.formatMessage(columnMappingMessages.notInFile)}
        </Badge>
      </TableCell>
    </TableRow>
  );
}

type ColumnAttributeSelectProps = Readonly<{
  column: DataFileColumn;
  variable: string | undefined;
  variables: Readonly<Record<string, Readonly<Variable>>>;
  groupLabel: string | undefined;
  columnOf: ReadonlyMap<string, string>;
  offerCreate: boolean;
  disabled: boolean;
  labelledBy: string;
  /** The id of the reason that the chosen attribute cannot store the column. */
  describedBy?: string;
  /** Whether a refused save sends focus to this control. */
  focusTarget?: boolean;
  onChoose: (value: string) => void;
}>;

/**
 * The attribute that stores one column: none, a new one named after the
 * column's heading, or one of the node type's attributes. An attribute that
 * another column is stored in, that is encrypted, or that cannot store all of
 * the column's values (`columnCanBeStoredIn`), is listed and cannot be
 * chosen, with the reason beside it.
 *
 * A select rather than the attribute picker, because the two choices before
 * the attributes are not attributes, and the picker lists only attributes.
 */
function ColumnAttributeSelect({
  column,
  variable,
  variables,
  groupLabel,
  columnOf,
  offerCreate,
  disabled,
  labelledBy,
  describedBy,
  focusTarget = false,
  onChoose,
}: ColumnAttributeSelectProps) {
  const { heading } = column;
  const intl = useAppIntl();
  const portalContainer = usePortalContainer();
  const reasonPrefix = useId();
  const held = variable === undefined ? undefined : variables[variable];
  const attributes = useMemo(
    () =>
      Object.entries(variables).toSorted(([, first], [, second]) =>
        first.name.localeCompare(second.name, intl.locale),
      ),
    [intl.locale, variables],
  );

  return (
    <Select.Root
      value={variable ?? UNMAPPED}
      onValueChange={(next) => {
        if (typeof next === 'string' && next !== (variable ?? UNMAPPED)) {
          onChoose(next);
        }
      }}
      disabled={disabled}
    >
      <Select.Trigger
        aria-labelledby={labelledBy}
        aria-describedby={describedBy}
        {...(focusTarget ? { 'data-field-focus-target': true } : {})}
        className={comboboxTriggerVariants({
          className: 'w-full',
          state: getInputState({ disabled }),
        })}
      >
        <Select.Value className="min-w-0 flex-1 truncate text-start">
          {() =>
            variable === undefined ? (
              <span className="text-input-contrast/70 italic">
                {intl.formatMessage(columnMappingMessages.notMapped)}
              </span>
            ) : (
              <VariablePill
                name={held?.name ?? variable}
                {...(held === undefined
                  ? { missing: true }
                  : { kind: held.type })}
                size="sm"
              />
            )
          }
        </Select.Value>
        <Select.Icon className="shrink-0">
          <ChevronsUpDown aria-hidden className="h-[1.2em] w-[1.2em]" />
        </Select.Icon>
      </Select.Trigger>
      <Select.Portal container={portalContainer ?? undefined}>
        <Select.Positioner
          className="z-3000"
          alignItemWithTrigger={false}
          align="start"
        >
          {/* Reasons and descriptions wrap within the trigger's width. */}
          <Select.Popup className={selectPopupVariants({ width: 'trigger' })}>
            <Select.List className="p-1">
              <Select.Item value={UNMAPPED} className={dropdownItemVariants()}>
                <Ban aria-hidden className="h-[1.2em] w-[1.2em] shrink-0" />
                <Select.ItemText className="flex-1">
                  {intl.formatMessage(columnMappingMessages.leaveUnmapped)}
                </Select.ItemText>
                <Select.ItemIndicator>
                  <Check aria-hidden className="h-[1.2em] w-[1.2em]" />
                </Select.ItemIndicator>
              </Select.Item>
              {offerCreate && (
                <Select.Item
                  value={CREATE}
                  className={dropdownItemVariants()}
                  aria-describedby={`${reasonPrefix}-create`}
                >
                  <Plus aria-hidden className="h-[1.2em] w-[1.2em] shrink-0" />
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <Select.ItemText>
                      {intl.formatMessage(columnMappingMessages.createNamed, {
                        heading,
                        ...CODE,
                      })}
                    </Select.ItemText>
                    <span
                      id={`${reasonPrefix}-create`}
                      aria-hidden
                      className="text-sm text-current/70"
                    >
                      {intl.formatMessage(
                        columnMappingMessages.createDescription,
                      )}
                    </span>
                  </span>
                </Select.Item>
              )}
              {attributes.length > 0 && (
                <Select.Group>
                  {groupLabel !== undefined && (
                    <Select.GroupLabel className="px-4 pt-3 pb-1 text-sm font-bold text-current/70">
                      {groupLabel}
                    </Select.GroupLabel>
                  )}
                  {attributes.map(([id, attribute]) => {
                    const usedBy = columnOf.get(id);
                    const reason =
                      attribute.encrypted === true
                        ? intl.formatMessage(columnMappingMessages.encrypted)
                        : usedBy !== undefined && usedBy !== heading
                          ? intl.formatMessage(
                              columnMappingMessages.usedByColumn,
                              { column: usedBy, ...CODE },
                            )
                          : // The attribute that the column is stored in now
                            // stays choosable, so the row can be left as it is
                            // while its reason is shown under the control.
                            id !== variable &&
                              !columnCanBeStoredIn(column, attribute)
                            ? intl.formatMessage(
                                columnMappingMessages.unstorableValues,
                                { type: UNSTORABLE_KIND[attribute.type] },
                              )
                            : undefined;
                    const reasonId = `${reasonPrefix}-${id}`;
                    return (
                      <Select.Item
                        key={id}
                        value={id}
                        disabled={reason !== undefined}
                        // Only the attribute is dimmed: the reason beside it
                        // stays readable.
                        className={dropdownItemVariants({
                          disabledDims: 'name',
                        })}
                        {...(reason === undefined
                          ? {}
                          : { 'aria-describedby': reasonId })}
                      >
                        <Select.ItemText className="shrink-0" data-option-name>
                          <VariablePill
                            name={attribute.name}
                            kind={attribute.type}
                            size="sm"
                          />
                        </Select.ItemText>
                        {reason !== undefined && (
                          <span
                            id={reasonId}
                            className="text-sm whitespace-normal text-current/70"
                          >
                            {reason}
                          </span>
                        )}
                        <Select.ItemIndicator className="ms-auto">
                          <Check aria-hidden className="h-[1.2em] w-[1.2em]" />
                        </Select.ItemIndicator>
                      </Select.Item>
                    );
                  })}
                </Select.Group>
              )}
            </Select.List>
          </Select.Popup>
        </Select.Positioner>
      </Select.Portal>
    </Select.Root>
  );
}
