import { get, isNull } from 'es-toolkit/compat';
import { type ReactNode, useContext } from 'react';

import {
  defineMessages,
  type IntlShape,
  type MessageDescriptor,
} from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import {
  OrderedList,
  UnorderedList,
} from '@codaco/fresco-ui/typography/UnorderedList';
import { removeAfterConsiderationMessages } from '@codaco/protocol-builder/editors/one-to-many-dyad-census/removeAfterConsiderationMessages';
import {
  type CurrentProtocol,
  type LocalizedString,
  NODE_TYPE_SORT_KEY,
  NOMINATION_ORDER_SORT_KEY,
} from '@codaco/protocol-validation';
import {
  type FocalRole,
  focalRoleIsAChoice,
  isDirectedEdgeType,
  oneToManyAsksAboutAnEdgeTwice,
} from '@codaco/protocol-validation/edge-type-rules';
import { summaryMessages } from '~/lib/ProtocolSummary/summaryMessages';

import EntityBadge from '../EntityBadge';
import { SummaryValue } from '../helpers';
import MiniTable from '../MiniTable';
import SummaryContext from '../SummaryContext';
import { SummaryMarkdown } from '../SummaryText';
import Variable from '../Variable';
const extraMessages = defineMessages({
  sortOrder: {
    id: 'architect.presentation.sortOrder',
    defaultMessage:
      '<property></property> <direction>({directionLabel})</direction>',
    description:
      'Complete presentation message. Preserve authored values; the translator controls spacing and punctuation.',
  },
  ascending: {
    id: 'architect.summary.prompt.ascending',
    defaultMessage: 'ascending',
    description:
      'Value in the sort order list of a prompt in the printable protocol summary, shown in brackets after a property: items are sorted from lowest to highest.',
  },
  descending: {
    id: 'architect.summary.prompt.descending',
    defaultMessage: 'descending',
    description:
      'Value in the sort order list of a prompt in the printable protocol summary, shown in brackets after a property: items are sorted from highest to lowest.',
  },
  inThisOrder: {
    id: 'architect.summary.prompt.inThisOrder',
    defaultMessage: 'in this order',
    description:
      'Value in the sort order list of a prompt in the printable protocol summary, shown in brackets after an attribute or after "Node type". A numbered list follows it: the options of the attribute, or the node types, in the order that the researcher chose for the nodes.',
  },
  nominationOrder: {
    id: 'architect.summary.prompt.nominationOrder',
    defaultMessage: 'Order of nomination',
    description:
      'Item in the sort order list of a prompt in the printable protocol summary, followed by "ascending" or "descending" in brackets: the nodes are sorted by the order in which they were added to the network during the interview.',
  },
  nodeTypeSortProperty: {
    id: 'architect.summary.prompt.nodeTypeSortProperty',
    defaultMessage: 'Node type',
    description:
      'Item in the sort order list of a prompt in the printable protocol summary, on a stage that shows several node types, followed by "in this order" in brackets and a numbered list of node types: the nodes are sorted by their node type, in the order of that list.',
  },
  attribute: {
    id: 'architect.summary.prompt.attribute',
    defaultMessage: 'Attribute',
    description:
      "Row label in a prompt's table in the printable protocol summary; its value is the codebook variable that the prompt records.",
  },
  createsedge: {
    id: 'architect.summary.prompt.createsedge',
    defaultMessage: 'Creates edge',
    description:
      "Row label in a prompt's table in the printable protocol summary; its value is the edge type the prompt creates when participants connect two nodes.",
  },
  edgeStrengthAttribute: {
    id: 'architect.summary.prompt.edgeStrengthAttribute',
    defaultMessage: 'Edge Strength Attribute',
    description:
      "Row label in a prompt's table in the printable protocol summary; its value is the edge variable that records the strength of a connection.",
  },
  task: {
    id: 'architect.summary.prompt.task',
    defaultMessage: 'Task',
    description:
      "Row label in a Sociogram prompt's table in the printable protocol summary; its value is the task the prompt sets participants: positioning, highlighting or connecting nodes. The researcher reads it in Architect, and so does anyone the researcher gives the printed summary to.",
  },
  taskLayout: {
    id: 'architect.summary.prompt.taskLayout',
    defaultMessage: 'Position nodes',
    description:
      "Value of the Task row in a Sociogram prompt's table in the printable protocol summary: participants drag nodes to place them on the canvas. The researcher reads it in Architect, and so does anyone the researcher gives the printed summary to.",
  },
  taskHighlight: {
    id: 'architect.summary.prompt.taskHighlight',
    defaultMessage: 'Nominate nodes',
    description:
      "Value of the Task row in a Sociogram prompt's table in the printable protocol summary: participants tap nodes to nominate them, which sets a Boolean attribute. The researcher reads it in Architect, and so does anyone the researcher gives the printed summary to.",
  },
  taskConnect: {
    id: 'architect.summary.prompt.taskConnect',
    defaultMessage: 'Connect nodes',
    description:
      "Value of the Task row in a Sociogram prompt's table in the printable protocol summary: participants tap two nodes to create an edge between them. The researcher reads it in Architect, and so does anyone the researcher gives the printed summary to.",
  },
  allowPositioning: {
    id: 'architect.summary.prompt.allowPositioning',
    defaultMessage: 'Allow positioning',
    description:
      'Row label in the table of a Sociogram prompt that highlights or connects nodes, in the printable protocol summary; its value is Yes or No, saying whether participants can also drag nodes onto the canvas and move them while the prompt is shown. The researcher reads it in Architect, and so does anyone the researcher gives the printed summary to.',
  },
  allowPositioningValue: {
    id: 'architect.summary.prompt.allowPositioningValue',
    defaultMessage: '{allowed, select, true {Yes} other {No}}',
    description:
      "Value of the Allow positioning row in a Sociogram prompt's table in the printable protocol summary. allowed is true when participants can drag nodes onto the canvas and move them while the prompt is shown, and false otherwise.",
  },
  highlightattribute: {
    id: 'architect.summary.prompt.highlightattribute',
    defaultMessage: 'Nomination attribute',
    description:
      "Row label in a Sociogram prompt's table in the printable protocol summary; its value is a node type and the Boolean variable set when a participant nominates a node of that type. The table has one such row for each node type that the prompt nominates. The researcher reads it in Architect, and so does anyone the researcher gives the printed summary to.",
  },
  negativeOptionLabel: {
    id: 'architect.summary.prompt.negativeOptionLabel',
    defaultMessage: 'Negative Option Label',
    description:
      "Row label in a prompt's table in the printable protocol summary; its value is the text of the answer button that means none of the options apply.",
  },
  sortbyproperty: {
    id: 'architect.summary.prompt.sortbyproperty',
    defaultMessage: 'Sort by property',
    description:
      "Row label in a prompt's table in the printable protocol summary; its value lists the properties used to sort the nodes shown to participants.",
  },
  binsortorder: {
    id: 'architect.summary.prompt.binsortorder',
    defaultMessage: 'Bin sort order',
    description:
      "Row label in a prompt's table in the printable protocol summary; its value lists how nodes are sorted within each bin of an ordinal bin stage.",
  },
  bucketsortorder: {
    id: 'architect.summary.prompt.bucketsortorder',
    defaultMessage: 'Bucket sort order',
    description:
      "Row label in a prompt's table in the printable protocol summary; its value lists how nodes are sorted in the bucket of nodes not yet placed.",
  },
  focalTypes: {
    id: 'architect.summary.prompt.focalTypes',
    defaultMessage: 'Focal node types',
    description:
      "Row label in a One to Many Dyad Census prompt's table in the printable protocol summary, read by the researcher or anyone reviewing the printed protocol, shown when the prompt names its focal node types; its value is those node types. Nodes of these types take turns as the focal node, which is the node that the participant is asked about.",
  },
  edgesCreated: {
    id: 'architect.summary.prompt.edgesCreated',
    defaultMessage: 'Edges created on this prompt',
    description:
      "Row label in a One to Many Dyad Census prompt's table in the printable protocol summary, read by the researcher or anyone reviewing the printed protocol, shown when the prompt's edge type is directed and its allowed connections let a focal node type be at either end of an edge. Its value says which way the edges point for those focal node types, for example “From the focal node to the listed nodes”.",
  },
  edgesFromFocal: {
    id: 'architect.summary.prompt.edgesFromFocal',
    defaultMessage: 'From the focal node to the listed nodes',
    description:
      "Value of the Edges created on this prompt row in a One to Many Dyad Census prompt's table in the printable protocol summary. It says which way the edges point: each edge that the participant creates starts at the focal node (the node that the participant is asked about) and ends at a node that they select from the list.",
  },
  edgesToFocal: {
    id: 'architect.summary.prompt.edgesToFocal',
    defaultMessage: 'From the listed nodes to the focal node',
    description:
      "Value of the Edges created on this prompt row in a One to Many Dyad Census prompt's table in the printable protocol summary. It says which way the edges point: each edge that the participant creates starts at a node that they select from the list and ends at the focal node (the node that the participant is asked about).",
  },
  otherattribute: {
    id: 'architect.summary.prompt.otherattribute',
    defaultMessage: 'Other attribute',
    description:
      'Row label in a prompt\'s table in the printable protocol summary; its value is the variable that stores the text a participant types for an "other" answer.',
  },
  otherattributeprompt: {
    id: 'architect.summary.prompt.otherattributeprompt',
    defaultMessage: 'Other attribute prompt',
    description:
      'Row label in a prompt\'s table in the printable protocol summary; its value is the question shown to participants when they choose the "other" answer.',
  },
  otheroptionlabel: {
    id: 'architect.summary.prompt.otheroptionlabel',
    defaultMessage: 'Other option label',
    description:
      'Row label in a prompt\'s table in the printable protocol summary; its value is the text of the "other" answer option.',
  },
});

const directionLabel = (direction: string | undefined, intl: IntlShape) =>
  intl.formatMessage(
    direction === 'desc' ? extraMessages.descending : extraMessages.ascending,
  );

// Rich-text tag renderers are built at module scope so no JSX-returning
// function is defined inside a render body. `renderProperty` is a factory
// because the tag it fills is per-rule, and the message's `<property>` tag is
// authored empty — the rule's property supplies the content.
const renderProperty = (content: ReactNode) => () => content;

const renderSmall = (chunks: ReactNode[]) => <small>{chunks}</small>;

const isLocalizedString = (value: unknown): value is LocalizedString =>
  typeof value === 'object' &&
  value !== null &&
  !Array.isArray(value) &&
  Object.values(value).every((text) => typeof text === 'string');

const renderLocalizedText = (text: unknown) =>
  isLocalizedString(text) ? <SummaryMarkdown value={text} /> : null;

type SortRule = {
  property: string;
  direction?: string;
  /**
   * The option values of the attribute, or the node types of a rule by node
   * type, in the order that the rule puts them.
   */
  order?: ReadonlyArray<string | number>;
  /**
   * The node type that the rule sorts, on a Sociogram or a One-to-Many Dyad
   * Census.
   */
  type?: unknown;
};

const isSortValue = (value: unknown): value is string | number =>
  typeof value === 'string' || typeof value === 'number';

const isSortRule = (rule: unknown): rule is SortRule =>
  typeof rule === 'object' &&
  rule !== null &&
  'property' in rule &&
  typeof rule.property === 'string' &&
  (('direction' in rule && typeof rule.direction === 'string') ||
    ('order' in rule &&
      Array.isArray(rule.order) &&
      rule.order.every(isSortValue)));

// Variable ids are unique across the codebook, so a bin stage's rule, which
// names no node type, is found by searching every node type.
const optionsOf = (
  codebook: CurrentProtocol['codebook'],
  property: string,
  type: unknown,
) => {
  const nodeTypes =
    typeof type === 'string'
      ? [codebook.node?.[type]]
      : Object.values(codebook.node ?? {});
  const variable = nodeTypes
    .map((nodeType) => nodeType?.variables?.[property])
    .find((definition) => definition !== undefined);
  return variable?.type === 'categorical' || variable?.type === 'ordinal'
    ? variable.options
    : [];
};

const SortRuleItem = ({ rule }: { rule: SortRule }) => {
  const intl = useAppIntl();
  const {
    protocol: { codebook },
  } = useContext(SummaryContext);
  const { property, direction, order, type } = rule;
  const byNodeType = property === NODE_TYPE_SORT_KEY;
  const propertyLabel = byNodeType ? (
    intl.formatMessage(extraMessages.nodeTypeSortProperty)
  ) : property === NOMINATION_ORDER_SORT_KEY ? (
    intl.formatMessage(extraMessages.nominationOrder)
  ) : (
    <Variable id={property} />
  );
  const description = intl.formatMessage(extraMessages.sortOrder, {
    property: renderProperty(propertyLabel),
    direction: renderSmall,
    directionLabel:
      order === undefined
        ? directionLabel(direction, intl)
        : intl.formatMessage(extraMessages.inThisOrder),
  });
  const options =
    order === undefined ? [] : optionsOf(codebook, property, type);

  return (
    <li>
      {typeof type === 'string' ? (
        <span className="inline-flex items-center gap-2">
          <EntityBadge entity="node" type={type} tiny link />
          {description}
        </span>
      ) : (
        description
      )}
      {order !== undefined && (
        <OrderedList>
          {order.map((value, index) => {
            const option = options.find((entry) => entry.value === value);
            return (
              <li key={`${index}-${value}`}>
                {byNodeType ? (
                  <EntityBadge entity="node" type={String(value)} tiny link />
                ) : option === undefined ? (
                  <SummaryValue value={value} />
                ) : (
                  <SummaryMarkdown value={option.label} />
                )}
              </li>
            );
          })}
        </OrderedList>
      )}
    </li>
  );
};

const renderSortOrder = (rules: unknown) =>
  Array.isArray(rules) && rules.every(isSortRule) ? (
    <UnorderedList>
      {rules.map((rule, index) => (
        // Two rules can sort the same property of the same node type, so the
        // index keeps their keys apart.
        <SortRuleItem
          key={`${index}-${String(rule.type)}-${rule.property}`}
          rule={rule}
        />
      ))}
    </UnorderedList>
  ) : null;

const attributes: Array<
  [string, MessageDescriptor, (val: unknown) => ReactNode]
> = [
  [
    'variable',
    extraMessages.attribute,
    (id: unknown) => <Variable id={String(id)} />,
  ],
  [
    'edges.create',
    extraMessages.createsedge,
    (type: unknown) => (
      <EntityBadge entity="edge" type={String(type)} tiny link />
    ),
  ],
  [
    'createEdge',
    extraMessages.createsedge,
    (type: unknown) => (
      <EntityBadge entity="edge" type={String(type)} tiny link />
    ),
  ],
  [
    'edgeVariable',
    extraMessages.edgeStrengthAttribute,
    (id: unknown) => <Variable id={String(id)} />,
  ],
  ['negativeLabel', extraMessages.negativeOptionLabel, renderLocalizedText],
  ['sortOrder', extraMessages.sortbyproperty, renderSortOrder],
  ['binSortOrder', extraMessages.binsortorder, renderSortOrder],
  ['bucketSortOrder', extraMessages.bucketsortorder, renderSortOrder],
  [
    'otherVariable',
    extraMessages.otherattribute,
    (id: unknown) => <Variable id={String(id)} />,
  ],
  [
    'otherVariablePrompt',
    extraMessages.otherattributeprompt,
    renderLocalizedText,
  ],
  ['otherOptionLabel', extraMessages.otheroptionlabel, renderLocalizedText],
];
const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** One row for each node type a highlight prompt marks, with its attribute. */
const highlightRows = (highlight: unknown, intl: IntlShape): ReactNode[][] =>
  Array.isArray(highlight)
    ? highlight.flatMap((entry: unknown) =>
        isRecord(entry) &&
        typeof entry.type === 'string' &&
        typeof entry.variable === 'string'
          ? [
              [
                intl.formatMessage(extraMessages.highlightattribute),
                <span
                  key={`${entry.type}-${entry.variable}`}
                  className="inline-flex items-center gap-2"
                >
                  <EntityBadge entity="node" type={entry.type} tiny link />
                  <Variable id={entry.variable} />
                </span>,
              ],
            ]
          : [],
      )
    : [];

type EdgeRulesCodebook = Parameters<typeof isDirectedEdgeType>[0];

/** The focal node types that a One to Many Dyad Census prompt names. */
const focalTypeRows = (
  stageType: string | undefined,
  prompt: Record<string, unknown>,
  intl: IntlShape,
): ReactNode[][] =>
  stageType === 'OneToManyDyadCensus' && Array.isArray(prompt.focalTypes)
    ? [
        [
          intl.formatMessage(extraMessages.focalTypes),
          <span key="focal-types" className="inline-flex flex-wrap gap-2">
            {prompt.focalTypes.flatMap((type: unknown) =>
              typeof type === 'string'
                ? [
                    <EntityBadge
                      key={type}
                      entity="node"
                      type={type}
                      tiny
                      link
                    />,
                  ]
                : [],
            )}
          </span>,
        ],
      ]
    : [];

const stringsOf = (value: unknown): string[] | undefined =>
  Array.isArray(value)
    ? value.filter((entry): entry is string => typeof entry === 'string')
    : undefined;

/**
 * The settings of a One to Many Dyad Census prompt that change what it asks:
 * the direction of its directed edges, where a focal node type could be at
 * either end of one, and whether a node is removed from the list after its
 * turn, where a later turn could ask about an edge that an earlier turn asked
 * about.
 */
const oneToManyRows = (
  stageType: string | undefined,
  prompt: Record<string, unknown>,
  stageNodeTypes: readonly string[],
  codebook: EdgeRulesCodebook,
  intl: IntlShape,
): ReactNode[][] => {
  const edgeType = prompt.createEdge;
  if (stageType !== 'OneToManyDyadCensus' || typeof edgeType !== 'string') {
    return [];
  }
  const focalRole: FocalRole =
    prompt.focalRole === 'target' ? 'target' : 'source';
  const focalTypes = (stringsOf(prompt.focalTypes) ?? stageNodeTypes).filter(
    (type) => stageNodeTypes.includes(type),
  );
  const asksDirection =
    isDirectedEdgeType(codebook, edgeType) &&
    focalTypes.some((type) =>
      focalRoleIsAChoice(codebook, edgeType, type, stageNodeTypes),
    );
  const asksRemoval = oneToManyAsksAboutAnEdgeTwice(
    codebook,
    edgeType,
    focalTypes,
    stageNodeTypes,
    focalRole,
  );
  return [
    ...(asksDirection
      ? [
          [
            intl.formatMessage(extraMessages.edgesCreated),
            intl.formatMessage(
              focalRole === 'target'
                ? extraMessages.edgesToFocal
                : extraMessages.edgesFromFocal,
            ),
          ],
        ]
      : []),
    ...(asksRemoval
      ? [
          [
            intl.formatMessage(removeAfterConsiderationMessages.fieldLabel),
            intl.formatMessage(
              prompt.removeAfterConsideration === true
                ? removeAfterConsiderationMessages.removeLabel
                : removeAfterConsiderationMessages.keepLabel,
            ),
          ],
        ]
      : []),
  ];
};

/**
 * The task that a Sociogram prompt sets, derived from its shape, and for a
 * highlight or connect task whether participants can also position nodes.
 */
const taskRows = (
  stageType: string | undefined,
  prompt: Record<string, unknown>,
  intl: IntlShape,
): ReactNode[][] => {
  if (stageType !== 'Sociogram') return [];
  const { edges, highlight } = prompt;
  const connects = isRecord(edges) && typeof edges.create === 'string';
  const highlights = Array.isArray(highlight) && highlight.length > 0;
  const task = connects
    ? extraMessages.taskConnect
    : highlights
      ? extraMessages.taskHighlight
      : extraMessages.taskLayout;
  const taskRow = [
    intl.formatMessage(extraMessages.task),
    intl.formatMessage(task),
  ];
  if (!connects && !highlights) return [taskRow];
  return [
    taskRow,
    [
      intl.formatMessage(extraMessages.allowPositioning),
      intl.formatMessage(extraMessages.allowPositioningValue, {
        allowed: String(prompt.allowPositioning !== false),
      }),
    ],
  ];
};

const reduceAttribute =
  (prompt: Record<string, unknown>, intl: IntlShape) =>
  (
    acc: ReactNode[][],
    [path, label, renderer]: [
      string,
      MessageDescriptor,
      (val: unknown) => ReactNode,
    ],
  ) => {
    const value = get(prompt, path, null);
    if (isNull(value)) {
      return acc;
    }
    return [...acc, [intl.formatMessage(label), renderer(value)]];
  };

type PromptProps = {
  text: LocalizedString;
  /** The type of the stage the prompt belongs to. */
  stageType?: string;
  /** The node types of the stage the prompt belongs to. */
  stageNodeTypes?: readonly string[];
  additionalAttributes?: Array<{
    variable: string;
    value: unknown;
  }>;
  edges?: {
    create?: string;
  } | null;
  variable?: string | null;
  createEdge?: string | null;
  edgeVariable?: string | null;
  [key: string]: unknown;
};

const Prompt = ({
  text,
  stageType,
  stageNodeTypes = [],
  additionalAttributes = [],
  ...prompt
}: PromptProps) => {
  const intl = useAppIntl();
  const {
    protocol: { codebook },
  } = useContext(SummaryContext);
  const attributeRows = [
    [
      intl.formatMessage(summaryMessages.prompt),
      <SummaryMarkdown key="prompt-text" value={text} />,
    ],
    ...taskRows(stageType, prompt, intl),
    ...attributes.reduce(reduceAttribute(prompt, intl), [] as ReactNode[][]),
    ...focalTypeRows(stageType, prompt, intl),
    ...oneToManyRows(stageType, prompt, stageNodeTypes, codebook, intl),
    ...highlightRows(prompt.highlight, intl),
  ];

  const additionalAttributeRows: ReactNode[][] = additionalAttributes.map(
    ({ variable: variableId, value }) => [
      <Variable key={variableId} id={variableId} />,
      <span key={`val-${variableId}`}>{<SummaryValue value={value} />}</span>,
    ],
  );

  return (
    <div className="break-inside-avoid">
      <MiniTable rotated rows={attributeRows} />
      {additionalAttributes.length > 0 && (
        <MiniTable
          rows={[
            [
              intl.formatMessage(summaryMessages.attribute),
              intl.formatMessage(summaryMessages.value),
            ],
            ...additionalAttributeRows,
          ]}
        />
      )}
    </div>
  );
};

export default Prompt;
