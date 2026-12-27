import { Trash2 } from 'lucide-react';
import { type ComponentProps, createContext, useContext, useMemo } from 'react';

import { defineMessage, defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { IconButton } from '@codaco/fresco-ui/Button';
import UnconnectedField from '@codaco/fresco-ui/form/Field/UnconnectedField';
import ArrayField, {
  type ArrayFieldItemProps,
  type ArrayFieldProps,
} from '@codaco/fresco-ui/form/fields/ArrayField/ArrayField';
import SelectField from '@codaco/fresco-ui/form/fields/Select/Styled';
import Surface from '@codaco/fresco-ui/layout/Surface';

import {
  type ConnectionRow,
  incompleteConnectionRows,
  repeatedConnectionRows,
} from '../codebook/edgeTypeDraft.ts';
import NodeTypeGlyph, { type NodeTypeAppearance } from './NodeTypeGlyph.tsx';

const connectionNoun = defineMessage({
  id: 'protocolBuilder.allowedConnections.connectionNoun',
  defaultMessage: 'connection',
  description:
    'Noun for one row of the Allowed connections list of the edge type editor. Interpolated mid-sentence into things said about a row, so it is lower case and singular.',
});

const messages = defineMessages({
  from: {
    id: 'protocolBuilder.allowedConnections.from',
    defaultMessage: 'From',
    description:
      'Label of the first node type picker in one row of the Allowed connections list of a directed edge type, in the edge type editor, read by the researcher who designs the protocol. Edges of this type start at a node of the type chosen here.',
  },
  to: {
    id: 'protocolBuilder.allowedConnections.to',
    defaultMessage: 'To',
    description:
      'Label of the second node type picker in one row of the Allowed connections list of a directed edge type, in the edge type editor, read by the researcher who designs the protocol. Edges of this type end at a node of the type chosen here.',
  },
  between: {
    id: 'protocolBuilder.allowedConnections.between',
    defaultMessage: 'Between',
    description:
      'Label of the first node type picker in one row of the Allowed connections list of an undirected edge type, in the edge type editor, read by the researcher who designs the protocol. Read with the second label as "Between [node type] and [node type]".',
  },
  and: {
    id: 'protocolBuilder.allowedConnections.and',
    defaultMessage: 'and',
    description:
      'Label of the second node type picker in one row of the Allowed connections list of an undirected edge type, in the edge type editor, read by the researcher who designs the protocol. Read with the first label as "Between [node type] and [node type]".',
  },
  chooseNodeType: {
    id: 'protocolBuilder.allowedConnections.chooseNodeType',
    defaultMessage: 'Choose a node type',
    description:
      'Placeholder of a node type picker in the Allowed connections list of the edge type editor, read by the researcher who designs the protocol and shown until they choose a node type.',
  },
  add: {
    id: 'protocolBuilder.allowedConnections.add',
    defaultMessage: 'Add connection',
    description:
      'Button under the Allowed connections list of the edge type editor that adds a row of two node type pickers. Read by the researcher who designs the protocol.',
  },
  none: {
    id: 'protocolBuilder.allowedConnections.none',
    defaultMessage:
      'No connections are listed, so edges of this type may connect nodes of any types.',
    description:
      'Shown in place of the Allowed connections list of the edge type editor when it has no rows. Read by the researcher who designs the protocol.',
  },
  repeated: {
    id: 'protocolBuilder.allowedConnections.repeated',
    defaultMessage:
      '{directed, select, true {This connection is already listed.} other {This connection is already listed. For an undirected edge type, the order of the two node types does not matter.}}',
    description:
      'Error under one row of the Allowed connections list of the edge type editor, when the row names the same node types as an earlier row. Read by the researcher who designs the protocol. directed is true for a directed edge type and false otherwise.',
  },
  incomplete: {
    id: 'protocolBuilder.allowedConnections.incomplete',
    defaultMessage: 'Choose a node type for both ends of this connection.',
    description:
      'Error under one row of the Allowed connections list of the edge type editor, shown after a save was refused because the row has a node type picker left empty. Read by the researcher who designs the protocol.',
  },
});

export type ConnectionNodeType = Readonly<{
  id: string;
  name: string;
  /** What the type's glyph is drawn from. */
  appearance: NodeTypeAppearance;
}>;

type End = 'source' | 'target';

type ConnectionsContextValue = {
  isDirected: boolean;
  options: ComponentProps<typeof SelectField>['options'];
  /** Positions of rows that repeat an earlier row. */
  repeated: ReadonlySet<number>;
  /** Positions of rows with an empty picker, once a save has been refused. */
  incomplete: ReadonlySet<number>;
  /** Where a refused save sends focus: the first picker that needs changing. */
  focusTarget: Readonly<{ index: number; end: End }> | undefined;
};

const ConnectionsContext = createContext<ConnectionsContextValue | null>(null);

const useConnectionsContext = () => {
  const context = useContext(ConnectionsContext);
  if (!context) {
    throw new Error('Connection rows must be rendered inside the list.');
  }
  return context;
};

const NO_ROWS: ConnectionRow[] = [];

const newConnectionRow = (): ConnectionRow => ({
  sourceType: '',
  targetType: '',
});

/** One pair of node type pickers, with the button that removes it. */
function Connection({
  item,
  index,
  committedIndex,
  onUpdate,
  onDelete,
  deleteTriggerRef,
  disabled,
  readOnly,
}: ArrayFieldItemProps<ConnectionRow>) {
  const intl = useAppIntl();
  const { isDirected, options, repeated, incomplete, focusTarget } =
    useConnectionsContext();
  const position = committedIndex ?? index;
  const locked = disabled || readOnly;
  const isRepeated = repeated.has(position);
  const isIncomplete = incomplete.has(position);
  const source = item.sourceType ?? '';
  const target = item.targetType ?? '';
  const issue = isRepeated
    ? intl.formatMessage(messages.repeated, { directed: String(isDirected) })
    : isIncomplete
      ? intl.formatMessage(messages.incomplete)
      : undefined;
  // The message sits under the picker that takes focus, so it is read there.
  const issueEnd: End =
    focusTarget?.index === position ? focusTarget.end : 'source';

  const picker = (end: End) => {
    const chosen = end === 'source' ? source : target;
    // A repeated row is wrong as a pair; an incomplete one only where a
    // node type is still to be chosen.
    const invalid = isRepeated || (isIncomplete && chosen === '');
    const label = isDirected
      ? end === 'source'
        ? messages.from
        : messages.to
      : end === 'source'
        ? messages.between
        : messages.and;
    return (
      <div className="min-w-40 flex-1">
        <UnconnectedField
          name={`connections[${position}].${end}Type`}
          label={intl.formatMessage(label)}
          component={SelectField}
          options={options}
          placeholder={intl.formatMessage(messages.chooseNodeType)}
          value={chosen}
          disabled={locked}
          aria-invalid={invalid}
          errors={issue !== undefined && issueEnd === end ? [issue] : undefined}
          showErrors
          {...(focusTarget?.index === position && focusTarget.end === end
            ? { 'data-field-focus-target': '' }
            : {})}
          onChange={(next) =>
            onUpdate?.({ [`${end}Type`]: String(next ?? '') })
          }
        />
      </div>
    );
  };

  return (
    <Surface className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-4">
      <div className="flex flex-wrap gap-x-4">
        {picker('source')}
        {picker('target')}
      </div>
      <IconButton
        ref={deleteTriggerRef}
        icon={<Trash2 />}
        // As tall as the select boxes, and level with them, below their labels.
        size="md"
        className="mt-9"
        aria-label="Remove connection"
        color="destructive"
        disabled={locked}
        onClick={onDelete}
      />
    </Surface>
  );
}

type AllowedConnectionsFieldProps = Omit<
  ArrayFieldProps<ConnectionRow>,
  | 'addButtonLabel'
  | 'confirmDelete'
  | 'emptyStateMessage'
  | 'getId'
  | 'immediateAdd'
  | 'itemClasses'
  | 'itemComponent'
  | 'itemLabel'
  | 'itemTemplate'
  | 'onOperation'
  | 'sortable'
> & {
  /** Whether the edge type is directed, which decides how a row reads. */
  isDirected: boolean;
  /** The node types a connection can name, in codebook order. */
  nodeTypes: readonly ConnectionNodeType[];
  /** Marks rows with an empty picker, once a save has been refused for them. */
  showIncomplete?: boolean;
};

/**
 * The pairs of node types an edge type's edges may connect, as rows of two
 * node type pickers. A row that repeats an earlier one is marked as it is
 * made, so the researcher sees it before saving.
 *
 * A stored row is `{ sourceType, targetType }` and nothing more, because the
 * protocol schema is strict, so rows carry no id here: the list keeps its own
 * internal ids and strips them from every value it reports.
 */
export default function AllowedConnectionsField({
  value = NO_ROWS,
  isDirected,
  nodeTypes,
  showIncomplete = false,
  ...arrayFieldProps
}: AllowedConnectionsFieldProps) {
  const intl = useAppIntl();
  const rows = Array.isArray(value) ? value : NO_ROWS;

  const context = useMemo<ConnectionsContextValue>(() => {
    const repeated = repeatedConnectionRows(rows, isDirected);
    const incomplete = showIncomplete
      ? incompleteConnectionRows(rows)
      : new Set<number>();
    const firstIssue = rows.findIndex(
      (_row, index) => repeated.has(index) || incomplete.has(index),
    );
    const row = rows[firstIssue];
    return {
      isDirected,
      options: nodeTypes.map((type) => ({
        value: type.id,
        label: type.name,
        glyph: <NodeTypeGlyph definition={type.appearance} />,
      })),
      repeated,
      incomplete,
      // For a row still missing a node type that is the empty picker; for a
      // row that repeats an earlier one, its first picker.
      focusTarget:
        row === undefined
          ? undefined
          : {
              index: firstIssue,
              end:
                incomplete.has(firstIssue) && row.sourceType !== ''
                  ? 'target'
                  : 'source',
            },
    };
  }, [isDirected, nodeTypes, rows, showIncomplete]);

  return (
    <ConnectionsContext value={context}>
      <ArrayField<ConnectionRow>
        {...arrayFieldProps}
        value={value}
        itemComponent={Connection}
        itemTemplate={newConnectionRow}
        // The row renders its own Surface, so the list's wrapper stays bare.
        itemClasses="p-0! shadow-none bg-transparent"
        itemLabel={connectionNoun}
        addButtonLabel={intl.formatMessage(messages.add)}
        emptyStateMessage={intl.formatMessage(messages.none)}
        immediateAdd
        confirmDelete={false}
      />
    </ConnectionsContext>
  );
}
