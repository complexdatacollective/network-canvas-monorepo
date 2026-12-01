import { get, isNull } from 'es-toolkit/compat';
import { type ReactNode, useContext } from 'react';

import {
  defineMessages,
  type IntlShape,
  type MessageDescriptor,
} from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { UnorderedList } from '@codaco/fresco-ui/typography/UnorderedList';
import type { LocalizedString } from '@codaco/protocol-validation';
import { isDirectedEdgeType } from '@codaco/protocol-validation/edge-type-rules';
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
  nodeTypeOrder: {
    id: 'architect.summary.prompt.nodeTypeOrder',
    defaultMessage: 'Order of node types',
    description:
      "Row label in a Sociogram prompt's table in the printable protocol summary, read by the researcher or anyone reviewing the printed protocol, on a stage that shows several node types; its value lists the node types in the order their unplaced nodes are handed to participants.",
  },
  bucketNodeTypeOrder: {
    id: 'architect.summary.prompt.bucketNodeTypeOrder',
    defaultMessage: 'Order of node types for focal nodes',
    description:
      "Row label in a One to Many Dyad Census prompt's table in the printable protocol summary, read by the researcher or anyone reviewing the printed protocol, on a stage that shows several node types; its value lists the node types in the order in which their nodes become the focal node.",
  },
  binNodeTypeOrder: {
    id: 'architect.summary.prompt.binNodeTypeOrder',
    defaultMessage: 'Order of node types in the bin',
    description:
      "Row label in a One to Many Dyad Census prompt's table in the printable protocol summary, read by the researcher or anyone reviewing the printed protocol, on a stage that shows several node types; its value lists the node types in the order in which their nodes are listed below the focal node.",
  },
  focalRole: {
    id: 'architect.summary.prompt.focalRole',
    defaultMessage: 'Direction of each edge',
    description:
      "Row label in a One to Many Dyad Census prompt's table in the printable protocol summary, read by the researcher or anyone reviewing the printed protocol, shown when the prompt's edge type is directed; its value says whether each created edge points from the focal node to the selected node or the other way.",
  },
  focalRoleSource: {
    id: 'architect.summary.prompt.focalRoleSource',
    defaultMessage: 'From the focal node to each selected node',
    description:
      "Value of the Direction of each edge row in a One to Many Dyad Census prompt's table in the printable protocol summary, read by the researcher or anyone reviewing the printed protocol: each edge the participant creates starts at the focal node (the node shown above the list) and ends at the node they select.",
  },
  focalRoleTarget: {
    id: 'architect.summary.prompt.focalRoleTarget',
    defaultMessage: 'From each selected node to the focal node',
    description:
      "Value of the Direction of each edge row in a One to Many Dyad Census prompt's table in the printable protocol summary, read by the researcher or anyone reviewing the printed protocol: each edge the participant creates starts at the node they select and ends at the focal node (the node shown above the list).",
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

const directionLabel = (direction: string, intl: IntlShape) =>
  intl.formatMessage(
    direction === 'desc' ? extraMessages.descending : extraMessages.ascending,
  );

// Rich-text tag renderers are built at module scope so no JSX-returning
// function is defined inside a render body. `renderProperty` is a factory
// because the tag it fills is per-rule, and the message's `<property>` tag is
// authored empty — the rule's property supplies the content.
const renderProperty = (property: string) => () =>
  property === '*' ? property : <Variable id={property} />;

const renderSmall = (chunks: ReactNode[]) => <small>{chunks}</small>;

const isLocalizedString = (value: unknown): value is LocalizedString =>
  typeof value === 'object' &&
  value !== null &&
  !Array.isArray(value) &&
  Object.values(value).every((text) => typeof text === 'string');

const renderLocalizedText = (text: unknown) =>
  isLocalizedString(text) ? <SummaryMarkdown value={text} /> : null;

type SortOrderProps = {
  rules: Array<{
    property: string;
    direction: string;
    /**
     * The node type that the rule sorts, on a Sociogram or a One-to-Many Dyad
     * Census.
     */
    type?: unknown;
  }>;
};

const SortOrder = ({ rules }: SortOrderProps) => {
  const intl = useAppIntl();
  if (!rules) return null;

  // Two rules can sort the same property of the same node type, so the index
  // keeps their keys apart.
  const result = rules.map(({ property, direction, type }, index) => {
    const rule = intl.formatMessage(extraMessages.sortOrder, {
      property: renderProperty(property),
      direction: renderSmall,
      directionLabel: directionLabel(direction, intl),
    });
    return typeof type === 'string' ? (
      <li key={`${index}-${type}-${property}`}>
        <span className="inline-flex items-center gap-2">
          <EntityBadge entity="node" type={type} tiny link />
          {rule}
        </span>
      </li>
    ) : (
      <li key={`${index}-${property}`}>{rule}</li>
    );
  });
  return <UnorderedList>{result}</UnorderedList>;
};

const isSortOrderRules = (value: unknown): value is SortOrderProps['rules'] =>
  Array.isArray(value) &&
  value.every(
    (rule) =>
      typeof rule === 'object' &&
      rule !== null &&
      'property' in rule &&
      typeof rule.property === 'string' &&
      'direction' in rule &&
      typeof rule.direction === 'string',
  );

const renderSortOrder = (rules: unknown) =>
  isSortOrderRules(rules) ? <SortOrder rules={rules} /> : null;

const renderNodeTypeOrder = (types: unknown) =>
  Array.isArray(types) && types.every((type) => typeof type === 'string') ? (
    <ol className="flex flex-col gap-1">
      {types.map((type) => (
        <li key={type}>
          <EntityBadge entity="node" type={type} tiny link />
        </li>
      ))}
    </ol>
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
  ['nodeTypeOrder', extraMessages.nodeTypeOrder, renderNodeTypeOrder],
  ['binSortOrder', extraMessages.binsortorder, renderSortOrder],
  ['bucketSortOrder', extraMessages.bucketsortorder, renderSortOrder],
  [
    'bucketNodeTypeOrder',
    extraMessages.bucketNodeTypeOrder,
    renderNodeTypeOrder,
  ],
  ['binNodeTypeOrder', extraMessages.binNodeTypeOrder, renderNodeTypeOrder],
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

/** The direction of a One to Many Dyad Census prompt's directed edges. */
const focalRoleRows = (
  stageType: string | undefined,
  prompt: Record<string, unknown>,
  codebook: EdgeRulesCodebook,
  intl: IntlShape,
): ReactNode[][] =>
  stageType === 'OneToManyDyadCensus' &&
  typeof prompt.createEdge === 'string' &&
  isDirectedEdgeType(codebook, prompt.createEdge)
    ? [
        [
          intl.formatMessage(extraMessages.focalRole),
          intl.formatMessage(
            prompt.focalRole === 'target'
              ? extraMessages.focalRoleTarget
              : extraMessages.focalRoleSource,
          ),
        ],
      ]
    : [];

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
    ...focalRoleRows(stageType, prompt, codebook, intl),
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
