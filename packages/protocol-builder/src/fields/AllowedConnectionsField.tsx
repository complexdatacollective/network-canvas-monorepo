import { Plus, Trash2 } from 'lucide-react';
import { useId, useState } from 'react';
import { v4 as uuid } from 'uuid';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Button, IconButton } from '@codaco/fresco-ui/Button';
import type { CreateFormFieldProps } from '@codaco/fresco-ui/form/Field/types';
import NativeSelectField from '@codaco/fresco-ui/form/fields/Select/Native';

import {
  type ConnectionRow,
  incompleteConnectionRows,
  repeatedConnectionRows,
} from '../codebook/edgeTypeDraft.ts';

const messages = defineMessages({
  from: {
    id: 'protocolBuilder.allowedConnections.from',
    defaultMessage: 'From',
    description:
      'Label of the first node type picker in one row of the Allowed connections list of a directed edge type, in the edge type editor. Edges of this type start at a node of the type chosen here.',
  },
  to: {
    id: 'protocolBuilder.allowedConnections.to',
    defaultMessage: 'To',
    description:
      'Label of the second node type picker in one row of the Allowed connections list of a directed edge type, in the edge type editor. Edges of this type end at a node of the type chosen here.',
  },
  between: {
    id: 'protocolBuilder.allowedConnections.between',
    defaultMessage: 'Between',
    description:
      'Label of the first node type picker in one row of the Allowed connections list of an undirected edge type, in the edge type editor. Read with the second label as "Between [node type] and [node type]".',
  },
  and: {
    id: 'protocolBuilder.allowedConnections.and',
    defaultMessage: 'and',
    description:
      'Label of the second node type picker in one row of the Allowed connections list of an undirected edge type, in the edge type editor. Read with the first label as "Between [node type] and [node type]".',
  },
  chooseNodeType: {
    id: 'protocolBuilder.allowedConnections.chooseNodeType',
    defaultMessage: 'Choose a node type',
    description:
      'Placeholder of a node type picker in the Allowed connections list of the edge type editor, shown until the researcher chooses a node type.',
  },
  add: {
    id: 'protocolBuilder.allowedConnections.add',
    defaultMessage: 'Add connection',
    description:
      'Button under the Allowed connections list of the edge type editor that adds a row of two node type pickers.',
  },
  remove: {
    id: 'protocolBuilder.allowedConnections.remove',
    defaultMessage: 'Remove connection {number}',
    description:
      'Accessible name of the button that removes one row of the Allowed connections list in the edge type editor. number is the position of the row in the list, counted from 1.',
  },
  none: {
    id: 'protocolBuilder.allowedConnections.none',
    defaultMessage:
      'No connections are listed, so edges of this type may connect nodes of any types.',
    description:
      'Shown in place of the Allowed connections list of the edge type editor when it has no rows.',
  },
  repeated: {
    id: 'protocolBuilder.allowedConnections.repeated',
    defaultMessage:
      '{directed, select, true {This connection is already listed.} other {This connection is already listed. For an undirected edge type, the order of the two node types does not matter.}}',
    description:
      'Error under one row of the Allowed connections list of the edge type editor, when the row names the same node types as an earlier row. directed is true for a directed edge type and false otherwise.',
  },
  incomplete: {
    id: 'protocolBuilder.allowedConnections.incomplete',
    defaultMessage: 'Choose a node type for both ends of this connection.',
    description:
      'Error under one row of the Allowed connections list of the edge type editor, shown after a save was refused because the row has a node type picker left empty.',
  },
});

export type ConnectionNodeType = Readonly<{ id: string; name: string }>;

type AllowedConnectionsFieldProps = CreateFormFieldProps<
  ConnectionRow[],
  'div',
  {
    /** Whether the edge type is directed, which decides how a row reads. */
    isDirected: boolean;
    /** The node types a connection can name, in codebook order. */
    nodeTypes: readonly ConnectionNodeType[];
    /** Marks rows with an empty picker, once a save has been refused for them. */
    showIncomplete?: boolean;
  }
>;

/**
 * The pairs of node types an edge type's edges may connect, as rows of two
 * node type pickers. A row that repeats an earlier one is marked as it is
 * made, so the researcher sees it before saving.
 */
export default function AllowedConnectionsField({
  value,
  onChange,
  isDirected,
  nodeTypes,
  showIncomplete = false,
  disabled,
  readOnly,
  id,
  'name': _name,
  'aria-describedby': describedBy,
  'aria-invalid': _invalid,
  'aria-required': _required,
  ...rest
}: AllowedConnectionsFieldProps) {
  const intl = useAppIntl();
  const baseId = useId();
  const rows = value ?? [];
  const repeated = repeatedConnectionRows(rows, isDirected);
  const incomplete = showIncomplete
    ? incompleteConnectionRows(rows)
    : new Set<number>();
  const options = nodeTypes.map((type) => ({
    value: type.id,
    label: type.name,
  }));
  const locked = disabled === true || readOnly === true;
  // A key for each row, kept beside the rows: two rows may name the same
  // pair, so a row's content cannot be its key. A list replaced from outside
  // (merged rows when the type stops being directed) starts its keys afresh.
  const [keys, setKeys] = useState<readonly string[]>(() =>
    rows.map(() => uuid()),
  );
  if (keys.length !== rows.length) setKeys(rows.map(() => uuid()));

  const replaceRow = (index: number, row: ConnectionRow) =>
    onChange?.(rows.map((current, at) => (at === index ? row : current)));

  return (
    <div {...rest} id={id} aria-describedby={describedBy}>
      {rows.length === 0 ? (
        <p className="mb-4">{intl.formatMessage(messages.none)}</p>
      ) : (
        <ul className="mb-4 flex flex-col gap-4">
          {rows.map((row, index) => {
            const rowId = `${baseId}-${index}`;
            const issue = repeated.has(index)
              ? intl.formatMessage(messages.repeated, {
                  directed: String(isDirected),
                })
              : incomplete.has(index)
                ? intl.formatMessage(messages.incomplete)
                : undefined;
            return (
              <li key={keys[index] ?? index} className="flex flex-col gap-1">
                <div className="flex flex-wrap items-end gap-3">
                  <div className="flex min-w-48 flex-1 flex-col gap-1">
                    <label htmlFor={`${rowId}-source`}>
                      {intl.formatMessage(
                        isDirected ? messages.from : messages.between,
                      )}
                    </label>
                    <NativeSelectField
                      id={`${rowId}-source`}
                      options={options}
                      placeholder={intl.formatMessage(messages.chooseNodeType)}
                      value={row.sourceType}
                      disabled={locked}
                      aria-invalid={issue !== undefined}
                      aria-describedby={
                        issue === undefined ? undefined : `${rowId}-issue`
                      }
                      onChange={(next) =>
                        replaceRow(index, {
                          ...row,
                          sourceType: String(next ?? ''),
                        })
                      }
                    />
                  </div>
                  <div className="flex min-w-48 flex-1 flex-col gap-1">
                    <label htmlFor={`${rowId}-target`}>
                      {intl.formatMessage(
                        isDirected ? messages.to : messages.and,
                      )}
                    </label>
                    <NativeSelectField
                      id={`${rowId}-target`}
                      options={options}
                      placeholder={intl.formatMessage(messages.chooseNodeType)}
                      value={row.targetType}
                      disabled={locked}
                      aria-invalid={issue !== undefined}
                      aria-describedby={
                        issue === undefined ? undefined : `${rowId}-issue`
                      }
                      onChange={(next) =>
                        replaceRow(index, {
                          ...row,
                          targetType: String(next ?? ''),
                        })
                      }
                    />
                  </div>
                  <IconButton
                    icon={<Trash2 aria-hidden="true" />}
                    color="destructive"
                    variant="text"
                    disabled={locked}
                    aria-label={intl.formatMessage(messages.remove, {
                      number: index + 1,
                    })}
                    onClick={() => {
                      setKeys(keys.filter((_key, at) => at !== index));
                      onChange?.(rows.filter((_row, at) => at !== index));
                    }}
                  />
                </div>
                {issue !== undefined && (
                  <p
                    id={`${rowId}-issue`}
                    className="text-destructive-ink text-sm"
                  >
                    {issue}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <Button
        type="button"
        size="sm"
        icon={<Plus aria-hidden="true" />}
        disabled={locked}
        onClick={() => {
          setKeys([...keys, uuid()]);
          onChange?.([...rows, { sourceType: '', targetType: '' }]);
        }}
      >
        {intl.formatMessage(messages.add)}
      </Button>
    </div>
  );
}
