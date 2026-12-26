import { get, isNull } from 'es-toolkit/compat';
import { ArrowLeftRight, ArrowRight, Minus } from 'lucide-react';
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
import {
  type ContextualAttribute,
  contextualAttributeDefinition,
  type CurrentProtocol,
  isContextualAttribute,
  isStoredFunctionSortRule,
  type LocalizedString,
  dynamicValueNameFor,
} from '@codaco/protocol-validation';
import {
  getCensusTypePairs,
  isDirectedEdgeType,
  oneToManyRepeatsPairs,
} from '@codaco/protocol-validation/edge-type-rules';
import { isRecord } from '@codaco/shared-consts';

import {
  type DrawnPair,
  drawnPair,
} from '../../../editors/dyad-census/sections/drawnCensusPairs.ts';
import { removeAfterConsiderationMessages } from '../../../editors/one-to-many-dyad-census/sections/removeAfterConsiderationMessages.ts';
import { contextualAttributeName } from '../../../fields/contextualAttributeNames.ts';
import { VariablePill } from '../../../fields/VariablePill.tsx';
import { summaryMessages } from '../../summaryMessages.ts';
import EntityBadge from '../EntityBadge.tsx';
import { SummaryValue } from '../helpers.tsx';
import MiniTable from '../MiniTable.tsx';
import SummaryContext from '../SummaryContext.tsx';
import { SummaryMarkdown } from '../SummaryText.tsx';
import { useStageNaming } from '../useStageNaming.ts';
import Variable from '../Variable.tsx';

const extraMessages = defineMessages({
  sortOrder: {
    id: 'protocolBuilder.presentation.sortOrder',
    defaultMessage:
      '<property></property> <direction>({directionLabel})</direction>',
    description:
      'Complete presentation message. Preserve authored values; the translator controls spacing and punctuation.',
  },
  ascending: {
    id: 'protocolBuilder.summary.prompt.ascending',
    defaultMessage: 'ascending',
    description:
      'Value in the sort order list of a prompt in the printable protocol summary, shown in brackets after a property: items are sorted from lowest to highest.',
  },
  descending: {
    id: 'protocolBuilder.summary.prompt.descending',
    defaultMessage: 'descending',
    description:
      'Value in the sort order list of a prompt in the printable protocol summary, shown in brackets after a property: items are sorted from highest to lowest.',
  },
  inThisOrder: {
    id: 'protocolBuilder.summary.prompt.inThisOrder',
    defaultMessage: 'in this order',
    description:
      'Value in the sort order list of a prompt in the printable protocol summary, shown in brackets after an attribute or after the contextual attribute "Node type". A numbered list follows it: the options of the attribute, or the node types, in the order that the researcher chose for the nodes.',
  },
  attribute: {
    id: 'protocolBuilder.summary.prompt.attribute',
    defaultMessage: 'Attribute',
    description:
      "Row label in a prompt's table in the printable protocol summary; its value is the codebook variable that the prompt records.",
  },
  createsedge: {
    id: 'protocolBuilder.summary.prompt.createsedge',
    defaultMessage: 'Creates edge',
    description:
      "Row label in a prompt's table in the printable protocol summary; its value is the edge type the prompt creates when participants connect two nodes.",
  },
  edgeStrengthAttribute: {
    id: 'protocolBuilder.summary.prompt.edgeStrengthAttribute',
    defaultMessage: 'Edge Strength Attribute',
    description:
      "Row label in a prompt's table in the printable protocol summary; its value is the edge variable that records the strength of a connection.",
  },
  task: {
    id: 'protocolBuilder.summary.prompt.task',
    defaultMessage: 'Task',
    description:
      "Row label in a Sociogram prompt's table in the printable protocol summary; its value is the task the prompt sets participants: positioning, highlighting or connecting nodes. The researcher reads it, and so does anyone the researcher gives the printed summary to.",
  },
  taskLayout: {
    id: 'protocolBuilder.summary.prompt.taskLayout',
    defaultMessage: 'Position nodes',
    description:
      "Value of the Task row in a Sociogram prompt's table in the printable protocol summary: participants drag nodes to place them on the canvas. The researcher reads it, and so does anyone the researcher gives the printed summary to.",
  },
  taskHighlight: {
    id: 'protocolBuilder.summary.prompt.taskHighlight',
    defaultMessage: 'Nominate nodes',
    description:
      "Value of the Task row in a Sociogram prompt's table in the printable protocol summary: participants tap nodes to nominate them, which sets a Boolean attribute. The researcher reads it, and so does anyone the researcher gives the printed summary to.",
  },
  taskConnect: {
    id: 'protocolBuilder.summary.prompt.taskConnect',
    defaultMessage: 'Connect nodes',
    description:
      "Value of the Task row in a Sociogram prompt's table in the printable protocol summary: participants tap two nodes to create an edge between them. The researcher reads it, and so does anyone the researcher gives the printed summary to.",
  },
  allowPositioning: {
    id: 'protocolBuilder.summary.prompt.allowPositioning',
    defaultMessage: 'Allow positioning',
    description:
      'Row label in the table of a Sociogram prompt that highlights or connects nodes, in the printable protocol summary; its value is Yes or No, saying whether participants can also drag nodes onto the canvas and move them while the prompt is shown. The researcher reads it, and so does anyone the researcher gives the printed summary to.',
  },
  allowPositioningValue: {
    id: 'protocolBuilder.summary.prompt.allowPositioningValue',
    defaultMessage: '{allowed, select, true {Yes} other {No}}',
    description:
      "Value of the Allow positioning row in a Sociogram prompt's table in the printable protocol summary. allowed is true when participants can drag nodes onto the canvas and move them while the prompt is shown, and false otherwise.",
  },
  highlightattribute: {
    id: 'protocolBuilder.summary.prompt.highlightattribute',
    defaultMessage: 'Nomination attribute',
    description:
      "Row label in a Sociogram prompt's table in the printable protocol summary; its value is a node type and the Boolean variable set when a participant nominates a node of that type. The table has one such row for each node type that the prompt nominates. The researcher reads it, and so does anyone the researcher gives the printed summary to.",
  },
  negativeOptionLabel: {
    id: 'protocolBuilder.summary.prompt.negativeOptionLabel',
    defaultMessage: 'Negative Option Label',
    description:
      "Row label in a prompt's table in the printable protocol summary; its value is the text of the answer button that means none of the options apply.",
  },
  sortbyproperty: {
    id: 'protocolBuilder.summary.prompt.sortbyproperty',
    defaultMessage: 'Sort by property',
    description:
      "Row label in a prompt's table in the printable protocol summary; its value lists the properties used to sort the nodes shown to participants.",
  },
  binsortorder: {
    id: 'protocolBuilder.summary.prompt.binsortorder',
    defaultMessage: 'Bin sort order',
    description:
      "Row label in a prompt's table in the printable protocol summary; its value lists how nodes are sorted within each bin of an ordinal bin stage.",
  },
  bucketsortorder: {
    id: 'protocolBuilder.summary.prompt.bucketsortorder',
    defaultMessage: 'Bucket sort order',
    description:
      "Row label in a prompt's table in the printable protocol summary; its value lists how nodes are sorted in the bucket of nodes not yet placed.",
  },
  focalTypes: {
    id: 'protocolBuilder.summary.prompt.focalTypes',
    defaultMessage: 'Focal node types',
    description:
      "Row label in a One to Many Dyad Census prompt's table in the printable protocol summary, read by the researcher or anyone reviewing the printed protocol; its value is the prompt's focal node types. Nodes of these types take turns as the focal node, which is the node that the participant is asked about.",
  },
  listedTypes: {
    id: 'protocolBuilder.summary.prompt.listedTypes',
    defaultMessage: 'Listed node types',
    description:
      "Row label in a One to Many Dyad Census prompt's table in the printable protocol summary, read by the researcher or anyone reviewing the printed protocol; its value is the prompt's listed node types. On each turn, the participant selects nodes of these types from a list.",
  },
  edgeDirection: {
    id: 'protocolBuilder.summary.prompt.edgeDirection',
    defaultMessage: 'Edge direction',
    description:
      "Row label in a One to Many Dyad Census prompt's table in the printable protocol summary, read by the researcher or anyone reviewing the printed protocol, shown when the prompt's edge type is directed. Its value says which way the edges point, for example “From the focal node to the listed nodes”.",
  },
  edgesFromFocal: {
    id: 'protocolBuilder.summary.prompt.edgesFromFocal',
    defaultMessage: 'From the focal node to the listed nodes',
    description:
      "Value of the Edge direction row in a One to Many Dyad Census prompt's table in the printable protocol summary. It says which way the edges point: each edge that the participant creates starts at the focal node (the node that the participant is asked about) and ends at a node that they select from the list.",
  },
  edgesToFocal: {
    id: 'protocolBuilder.summary.prompt.edgesToFocal',
    defaultMessage: 'From the listed nodes to the focal node',
    description:
      "Value of the Edge direction row in a One to Many Dyad Census prompt's table in the printable protocol summary. It says which way the edges point: each edge that the participant creates starts at a node that they select from the list and ends at the focal node (the node that the participant is asked about).",
  },
  censusNodeTypes: {
    id: 'protocolBuilder.summary.prompt.censusNodeTypes',
    defaultMessage: 'Node types',
    description:
      "Row label in the table of a Dyad Census or Tie-Strength Census prompt in the printable protocol summary, read by the researcher or anyone reviewing the printed protocol. Its value is the prompt's node types: the participant is asked about pairs of nodes of these types.",
  },
  dyadCensusPairs: {
    id: 'protocolBuilder.summary.prompt.dyadCensusPairs',
    defaultMessage: 'Pairs that the participant is asked about',
    description:
      'Row label in the table of a Dyad Census or Tie-Strength Census prompt in the printable protocol summary, read by the researcher or anyone reviewing the printed protocol. Its value lists each pair of node types whose nodes the participant is asked about, and how many questions each pair of nodes gets.',
  },
  dyadPairOnce: {
    id: 'protocolBuilder.summary.prompt.dyadPairOnce',
    defaultMessage: 'One question about each pair',
    description:
      'Shown after a pair of node types in the list of pairs of a Dyad Census or Tie-Strength Census prompt in the printable protocol summary. The edge type is undirected, so the participant is asked once about each pair of nodes of these types.',
  },
  dyadPairBothDirections: {
    id: 'protocolBuilder.summary.prompt.dyadPairBothDirections',
    defaultMessage: 'Two questions about each pair, one for each direction',
    description:
      'Shown after a pair of node types in the list of pairs of a Dyad Census or Tie-Strength Census prompt in the printable protocol summary. The edge type is directed, so the participant is asked about an edge from the first node to the second, and then about an edge from the second node to the first.',
  },
  dyadPairOneDirection: {
    id: 'protocolBuilder.summary.prompt.dyadPairOneDirection',
    defaultMessage:
      'One question about each pair, about an edge from the node of type {source} to the node of type {target}',
    description:
      'Shown after a pair of node types in the list of pairs of a Dyad Census or Tie-Strength Census prompt in the printable protocol summary. The edge type is directed, and its allowed connections permit an edge in only one direction between these types. source and target are node type names.',
  },
  otherattribute: {
    id: 'protocolBuilder.summary.prompt.otherattribute',
    defaultMessage: 'Other attribute',
    description:
      'Row label in a prompt\'s table in the printable protocol summary; its value is the variable that stores the text a participant types for an "other" answer.',
  },
  otherattributeprompt: {
    id: 'protocolBuilder.summary.prompt.otherattributeprompt',
    defaultMessage: 'Other attribute prompt',
    description:
      'Row label in a prompt\'s table in the printable protocol summary; its value is the question shown to participants when they choose the "other" answer.',
  },
  otheroptionlabel: {
    id: 'protocolBuilder.summary.prompt.otheroptionlabel',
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

type FunctionSortRule = {
  /** The id of the stage's use of the function that the rule sorts by. */
  function: string;
  direction?: string;
};

type ContextualSortRule = {
  contextual: ContextualAttribute;
  direction?: string;
  /** The node types of a rule by node type, in the order of the rule. */
  order?: ReadonlyArray<string | number>;
};

type PropertySortRule = {
  property: string;
  direction?: string;
  /** The option values of the attribute, in the order of the rule. */
  order?: ReadonlyArray<string | number>;
  /**
   * The node type that the rule sorts, on a Sociogram or a One-to-Many Dyad
   * Census.
   */
  type?: unknown;
};

type SortRule = FunctionSortRule | ContextualSortRule | PropertySortRule;

const isSortValue = (value: unknown): value is string | number =>
  typeof value === 'string' || typeof value === 'number';

const isSortRule = (rule: unknown): rule is SortRule =>
  isStoredFunctionSortRule(rule)
    ? typeof rule.direction === 'string'
    : isRecord(rule) &&
      (typeof rule.property === 'string' ||
        isContextualAttribute(rule.contextual)) &&
      (typeof rule.direction === 'string' ||
        (Array.isArray(rule.order) && rule.order.every(isSortValue)));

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
    .map(
      (nodeType) =>
        nodeType?.variables?.[property] ??
        nodeType?.dynamicAttributes?.[property],
    )
    .find((definition) => definition !== undefined);
  return variable?.type === 'categorical' || variable?.type === 'ordinal'
    ? variable.options
    : [];
};

/** A rule by a function, named with its parameters as the stage's text is. */
const FunctionSortRuleItem = ({ rule }: { rule: FunctionSortRule }) => {
  const intl = useAppIntl();
  const naming = useStageNaming();
  if (naming === undefined) return null;
  const pill = naming.pillFor(
    dynamicValueNameFor({ kind: 'function', id: rule.function }),
  );
  return (
    <li>
      {intl.formatMessage(extraMessages.sortOrder, {
        property: renderProperty(
          <VariablePill
            {...pill}
            size="lg"
            className="max-w-[7cm]"
            describeKind
          />,
        ),
        direction: renderSmall,
        directionLabel: directionLabel(rule.direction, intl),
      })}
    </li>
  );
};

/** A rule by a value that Network Canvas supplies, such as Node type. */
const ContextualSortRuleItem = ({ rule }: { rule: ContextualSortRule }) => {
  const intl = useAppIntl();
  const { contextual, direction, order } = rule;
  return (
    <li>
      {intl.formatMessage(extraMessages.sortOrder, {
        property: renderProperty(
          <VariablePill
            name={contextualAttributeName(intl, contextual)}
            kind={contextualAttributeDefinition(contextual).type}
            contextual
            lang={intl.locale}
            size="lg"
            className="max-w-[7cm]"
            describeKind
          />,
        ),
        direction: renderSmall,
        directionLabel:
          order === undefined
            ? directionLabel(direction, intl)
            : intl.formatMessage(extraMessages.inThisOrder),
      })}
      {order !== undefined && (
        <OrderedList>
          {order.map((type, index) => (
            <li key={`${index}-${type}`}>
              <EntityBadge entity="node" type={String(type)} tiny link />
            </li>
          ))}
        </OrderedList>
      )}
    </li>
  );
};

const PropertySortRuleItem = ({ rule }: { rule: PropertySortRule }) => {
  const intl = useAppIntl();
  const {
    protocol: { codebook },
  } = useContext(SummaryContext);
  const { property, direction, order, type } = rule;
  const description = intl.formatMessage(extraMessages.sortOrder, {
    property: renderProperty(<Variable id={property} />),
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
                {option === undefined ? (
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
      {rules.map((rule, index) =>
        // Two rules can sort the same property of the same node type, so the
        // index keeps their keys apart.
        'function' in rule ? (
          <FunctionSortRuleItem key={`${index}-${rule.function}`} rule={rule} />
        ) : 'contextual' in rule ? (
          <ContextualSortRuleItem
            key={`${index}-${rule.contextual}`}
            rule={rule}
          />
        ) : (
          <PropertySortRuleItem
            key={`${index}-${String(rule.type)}-${rule.property}`}
            rule={rule}
          />
        ),
      )}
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

const stringsOf = (value: unknown): string[] =>
  Array.isArray(value)
    ? value.filter((entry): entry is string => typeof entry === 'string')
    : [];

const nodeTypeBadges = (key: string, types: readonly string[]) => (
  <span key={key} className="inline-flex flex-wrap gap-2">
    {types.map((type) => (
      <EntityBadge key={type} entity="node" type={type} tiny link />
    ))}
  </span>
);

/**
 * The settings of a One to Many Dyad Census prompt: the node types at each end
 * of its edges, which way the edges point when its edge type is directed, and
 * whether each pair is asked about once or twice when a pair can come up
 * twice.
 */
const oneToManyRows = (
  stageType: string | undefined,
  prompt: Record<string, unknown>,
  codebook: EdgeRulesCodebook,
  intl: IntlShape,
): ReactNode[][] => {
  if (stageType !== 'OneToManyDyadCensus') return [];
  const focalTypes = stringsOf(prompt.focalTypes);
  const listedTypes = stringsOf(prompt.listedTypes);
  const edgeType = prompt.createEdge;
  const directed =
    typeof edgeType === 'string' && isDirectedEdgeType(codebook, edgeType);
  const repeatsPairs =
    typeof edgeType === 'string' &&
    oneToManyRepeatsPairs(codebook, edgeType, focalTypes, listedTypes);
  return [
    ...(focalTypes.length > 0
      ? [
          [
            intl.formatMessage(extraMessages.focalTypes),
            nodeTypeBadges('focal-types', focalTypes),
          ],
        ]
      : []),
    ...(listedTypes.length > 0
      ? [
          [
            intl.formatMessage(extraMessages.listedTypes),
            nodeTypeBadges('listed-types', listedTypes),
          ],
        ]
      : []),
    ...(directed
      ? [
          [
            intl.formatMessage(extraMessages.edgeDirection),
            intl.formatMessage(
              prompt.focalRole === 'target'
                ? extraMessages.edgesToFocal
                : extraMessages.edgesFromFocal,
            ),
          ],
        ]
      : []),
    ...(repeatsPairs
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

const PAIR_ICON = 'size-4 shrink-0 rtl:-scale-x-100';

const DyadCensusPair = ({
  pair,
  codebook,
}: {
  pair: DrawnPair;
  codebook: CurrentProtocol['codebook'];
}) => {
  const intl = useAppIntl();
  const nodeTypeName = (type: string) => codebook.node?.[type]?.name ?? type;
  const questions =
    pair.questions === 'bothDirections'
      ? intl.formatMessage(extraMessages.dyadPairBothDirections)
      : pair.questions === 'once'
        ? intl.formatMessage(extraMessages.dyadPairOnce)
        : intl.formatMessage(extraMessages.dyadPairOneDirection, {
            source: nodeTypeName(pair.start),
            target: nodeTypeName(pair.end),
          });
  return (
    <li>
      <span className="inline-flex flex-wrap items-center gap-2">
        <EntityBadge entity="node" type={pair.start} tiny link />
        {pair.arrows === 'both' && (
          <ArrowLeftRight aria-hidden className={PAIR_ICON} />
        )}
        {pair.arrows === 'end' && (
          <ArrowRight aria-hidden className={PAIR_ICON} />
        )}
        {pair.arrows === 'none' && <Minus aria-hidden className={PAIR_ICON} />}
        <EntityBadge entity="node" type={pair.end} tiny link />
        <small>{questions}</small>
      </span>
    </li>
  );
};

/**
 * The node types of a Dyad Census or Tie-Strength Census prompt, and the pairs
 * of them that it asks about, each with the number of questions that the
 * participant answers about each pair of nodes. Pairs that the edge type's
 * allowed connections exclude are left out, so a node type in no such pair
 * appears only among the node types.
 */
const dyadCensusRows = (
  stageType: string | undefined,
  prompt: Record<string, unknown>,
  codebook: CurrentProtocol['codebook'],
  intl: IntlShape,
): ReactNode[][] => {
  if (stageType !== 'DyadCensus' && stageType !== 'TieStrengthCensus') {
    return [];
  }
  const nodeTypes = stringsOf(prompt.nodeTypes);
  const nodeTypeRows =
    nodeTypes.length > 0
      ? [
          [
            intl.formatMessage(extraMessages.censusNodeTypes),
            nodeTypeBadges('census-node-types', nodeTypes),
          ],
        ]
      : [];
  const edgeType = prompt.createEdge;
  if (typeof edgeType !== 'string') return nodeTypeRows;
  const asked = getCensusTypePairs(codebook, edgeType, nodeTypes).filter(
    ({ questions }) => questions !== 'none',
  );
  if (asked.length === 0) return nodeTypeRows;
  return [
    ...nodeTypeRows,
    [
      intl.formatMessage(extraMessages.dyadCensusPairs),
      <UnorderedList key="dyad-census-pairs">
        {asked.map((pair) => (
          <DyadCensusPair
            key={`${pair.first}-${pair.second}`}
            pair={drawnPair(pair)}
            codebook={codebook}
          />
        ))}
      </UnorderedList>,
    ],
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
    ...dyadCensusRows(stageType, prompt, codebook, intl),
    ...oneToManyRows(stageType, prompt, codebook, intl),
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
