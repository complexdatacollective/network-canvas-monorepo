import { useCallback, useMemo } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Alert, AlertDescription } from '@codaco/fresco-ui/Alert';
import Field from '@codaco/fresco-ui/form/Field/Field';
import RadioGroupField from '@codaco/fresco-ui/form/fields/RadioGroup';
import { useFormValue } from '@codaco/fresco-ui/form/hooks/useFormValue';
import { isDirectedEdgeType } from '@codaco/protocol-validation/edge-type-rules';

import NodeTypeOrderField from '../../../fields/NodeTypeOrderField.tsx';
import {
  PromptTextField,
  PromptTextPreview,
} from '../../../fields/PromptTextField.tsx';
import type { SortableProperty } from '../../../fields/sortOrderOptions.ts';
import type {
  RowEditorProps,
  RowSaveOutcome,
  RowValues,
} from '../../../form/rowDialog.tsx';
import { variablesForSubject } from '../../../protocol-context.ts';
import {
  asIdList,
  useStableIdList,
} from '../../../sections/canvas/rowValues.ts';
import SortOrderRows from '../../../sections/prompts/SortOrderRows.tsx';
import {
  collapseTypedSortRules,
  expandTypedSortRules,
  nodeTypeOrderToSave,
  typedSortFieldName,
} from '../../../sections/prompts/typedSortRules.ts';
import PromptsSection from '../../../sections/PromptsSection.tsx';
import { useStageNodeTypes } from '../../../sections/useStageSubject.ts';
import { useProtocolContext } from '../../../state/protocolContext.ts';
import { censusMessages } from '../../dyad-census/sections/censusMessages.ts';
import EdgeTypeSection, {
  CREATE_EDGE_FIELD,
  missingEdgeTypeIssue,
} from '../../dyad-census/sections/EdgeTypeSection.tsx';
import { binMessages } from '../../ordinal-bin/sections/binMessages.ts';

/**
 * What only a One-to-Many Dyad Census says. The words it shares with the rest
 * of the census family are in `censusMessages`, and the words of the two
 * sort-order sections Architect mounts here unchanged are in `binMessages`.
 */
const messages = defineMessages({
  guidance: {
    id: 'protocolBuilder.censusPrompts.oneToManyGuidance',
    defaultMessage:
      'The participant sees one node alongside the other nodes and selects each of the others that the question applies to, so write the question about that one node and the other nodes as a group rather than about a single pair. To show that node’s label in the question, insert “Node label” with the syringe button in the toolbar.',
    description:
      'Guidance shown above the box where a researcher writes a One-to-Many Dyad Census prompt, saying what the participant is looking at while they answer it. A node is one entity in the network, which may not be a person. The quoted name is an entry in the menu that the toolbar’s syringe button opens (its tooltip is “Inject piped text from interview metadata or a network attribute”), and must match that entry’s own translation.',
  },
  placeholder: {
    id: 'protocolBuilder.censusPrompts.oneToManyPlaceholder',
    defaultMessage: 'Enter text for the prompt here...',
    description:
      'Placeholder shown in the empty box where a researcher writes a One-to-Many Dyad Census prompt. The trailing dots are an ellipsis written as three full stops.',
  },
  promptTextDescription: {
    id: 'protocolBuilder.censusPrompts.oneToManyPromptTextDescription',
    defaultMessage:
      'Write the participant prompt and select the edge type created for chosen nodes.',
    description:
      'Description of the group holding a One-to-Many Dyad Census prompt’s question and the kind of connection selecting someone records.',
  },
  askedOrderDescription: {
    id: 'protocolBuilder.censusPrompts.oneToManyAskedOrderDescription',
    defaultMessage:
      'Order focal nodes before they are presented for evaluation.',
    description:
      'Description of the group holding the rules that order the people the participant is asked about, one at a time.',
  },
  choiceOrderDescription: {
    id: 'protocolBuilder.censusPrompts.oneToManyChoiceOrderDescription',
    defaultMessage: 'Order target nodes after they are placed in the bin.',
    description:
      'Description of the group holding the rules that order the people the participant picks from for whoever they were asked about.',
  },
  bucketOrderTitleForType: {
    id: 'protocolBuilder.censusPrompts.oneToManyBucketOrderTitleForType',
    defaultMessage: 'Bucket order for {nodeType}',
    description:
      'Heading of one optional group in the One-to-Many Dyad Census prompt dialog, read by the researcher designing a stage that shows several node types. The group contains the rules that order the focal nodes of one type before they are presented. {nodeType} is the name that the researcher gave that type, such as "Person" or "Place".',
  },
  binOrderTitleForType: {
    id: 'protocolBuilder.censusPrompts.oneToManyBinOrderTitleForType',
    defaultMessage: 'Bin order for {nodeType}',
    description:
      'Heading of one optional group in the One-to-Many Dyad Census prompt dialog, read by the researcher designing a stage that shows several node types. The group contains the rules that order the nodes of one type that the participant selects from. {nodeType} is the name that the researcher gave that type, such as "Person" or "Place".',
  },
  bucketNodeTypeOrderLabel: {
    id: 'protocolBuilder.censusPrompts.oneToManyBucketNodeTypeOrderLabel',
    defaultMessage: 'Order of node types for focal nodes',
    description:
      'Label of a reorderable list of node types in the One-to-Many Dyad Census prompt dialog, read by the researcher designing a stage that shows several node types. Focal nodes of the first type in the list are presented first, then those of the next type.',
  },
  bucketNodeTypeOrderHint: {
    id: 'protocolBuilder.censusPrompts.oneToManyBucketNodeTypeOrderHint',
    defaultMessage:
      'Focal nodes are presented by type in this order, and the nodes of each type are sorted by the rules for that type.',
    description:
      'Guidance under the reorderable list of node types that sets the order in which focal nodes are presented, in the One-to-Many Dyad Census prompt dialog. Read by the researcher designing a stage that shows several node types.',
  },
  binNodeTypeOrderLabel: {
    id: 'protocolBuilder.censusPrompts.oneToManyBinNodeTypeOrderLabel',
    defaultMessage: 'Order of node types in the bin',
    description:
      'Label of a reorderable list of node types in the One-to-Many Dyad Census prompt dialog, read by the researcher designing a stage that shows several node types. The nodes that the participant selects from are listed by type in this order.',
  },
  binNodeTypeOrderHint: {
    id: 'protocolBuilder.censusPrompts.oneToManyBinNodeTypeOrderHint',
    defaultMessage:
      'The nodes that the participant selects from are listed by type in this order, and the nodes of each type are sorted by the rules for that type.',
    description:
      'Guidance under the reorderable list of node types that sets the order of the nodes in the bin, in the One-to-Many Dyad Census prompt dialog. Read by the researcher designing a stage that shows several node types.',
  },
  focalRoleLabel: {
    id: 'protocolBuilder.censusPrompts.oneToManyFocalRoleLabel',
    defaultMessage: 'Direction of each edge',
    description:
      'Label of the two-choice control in the One-to-Many Dyad Census prompt dialog, read by the researcher designing the stage. It is shown only when the chosen edge type is directed, and it decides whether each edge that the participant creates points from the focal node or to it.',
  },
  focalRoleHint: {
    id: 'protocolBuilder.censusPrompts.oneToManyFocalRoleHint',
    defaultMessage:
      'This edge type is directed. Choose whether the focal node is the source or the target of each edge that the participant creates.',
    description:
      'Guidance under the control that decides the direction of the edges created by a One-to-Many Dyad Census prompt, in the prompt dialog. Read by the researcher designing the stage. The focal node is the node that the participant is asked about at that moment.',
  },
  focalRoleSource: {
    id: 'protocolBuilder.censusPrompts.oneToManyFocalRoleSource',
    defaultMessage: 'From the focal node to each selected node',
    description:
      'One choice of the control that decides the direction of the edges created by a One-to-Many Dyad Census prompt, in the prompt dialog. Read by the researcher designing the stage. With this choice, each edge points from the focal node to a node that the participant selects.',
  },
  focalRoleTarget: {
    id: 'protocolBuilder.censusPrompts.oneToManyFocalRoleTarget',
    defaultMessage: 'From each selected node to the focal node',
    description:
      'One choice of the control that decides the direction of the edges created by a One-to-Many Dyad Census prompt, in the prompt dialog. Read by the researcher designing the stage. With this choice, each edge points from a node that the participant selects to the focal node.',
  },
});

const FOCAL_ROLE_FIELD = 'focalRole';
const BUCKET_NODE_TYPE_ORDER_FIELD = 'bucketNodeTypeOrder';
const BIN_NODE_TYPE_ORDER_FIELD = 'binNodeTypeOrder';

type NodeTypeChoice = { id: string; label: string };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

function OneToManyGuidance() {
  const intl = useAppIntl();
  return (
    <Alert variant="info" className="mb-6">
      <AlertDescription>
        {intl.formatMessage(messages.guidance)}
      </AlertDescription>
    </Alert>
  );
}

type OrderKey = 'bucketSortOrder' | 'binSortOrder';

type TypeSortRowsProps = Readonly<{
  item: RowEditorProps['item'];
  orderKey: OrderKey;
  index: number;
  nodeType: NodeTypeChoice | undefined;
  several: boolean;
  disabled: boolean;
}>;

/**
 * The rules of one of the two orders for the nodes of one of the stage's node
 * types. A sort rule READS an attribute rather than writing it, so it sits
 * outside the writer-exclusivity rule entirely: every attribute of the type is
 * offered, including ones that a form elsewhere collects.
 *
 * `properties` is `undefined` until the stage has a node type, which
 * `SortOrderRows` reads as "this family does not know its properties yet".
 */
function TypeSortRows({
  item,
  orderKey,
  index,
  nodeType,
  several,
  disabled,
}: TypeSortRowsProps) {
  const intl = useAppIntl();
  const protocolContext = useProtocolContext();
  const name = typedSortFieldName(orderKey, index);
  const properties = useMemo<readonly SortableProperty[] | undefined>(
    () =>
      nodeType === undefined
        ? undefined
        : Object.entries(
            variablesForSubject(protocolContext, {
              entity: 'node',
              type: nodeType.id,
            }),
          ).map(([value, variable]) => ({ value, label: variable.name })),
    [nodeType, protocolContext],
  );
  const bucket = orderKey === 'bucketSortOrder';
  const title =
    several && nodeType !== undefined
      ? intl.formatMessage(
          bucket
            ? messages.bucketOrderTitleForType
            : messages.binOrderTitleForType,
          { nodeType: nodeType.label },
        )
      : intl.formatMessage(
          bucket ? binMessages.bucketOrderTitle : binMessages.binOrderTitle,
        );

  return (
    <SortOrderRows
      name={name}
      title={title}
      description={intl.formatMessage(
        bucket
          ? messages.askedOrderDescription
          : messages.choiceOrderDescription,
      )}
      label={intl.formatMessage(
        bucket ? binMessages.bucketOrderLabel : binMessages.binOrderLabel,
      )}
      hint={intl.formatMessage(
        bucket
          ? censusMessages.sortRulesAddedHint
          : binMessages.sortRulesDroppedHint,
      )}
      addButtonLabel={intl.formatMessage(
        bucket ? binMessages.bucketOrderAddLabel : binMessages.binOrderAddLabel,
      )}
      emptyStateMessage={intl.formatMessage(
        bucket
          ? binMessages.bucketOrderEmptyState
          : binMessages.binOrderEmptyState,
      )}
      properties={properties}
      disabled={disabled}
      committedRules={item[name]}
    />
  );
}

/**
 * One One-to-Many Dyad Census question: what to ask, what an affirmative
 * answer creates, which way that edge points when its type is directed, and
 * the two orders the nodes are met in.
 *
 * Both orders are about the stage's node types, not the edge type: they order
 * the nodes that the participant is asked about one at a time and the nodes
 * that they choose between. On a stage that shows several node types each
 * type has its own rules, and the order the types are listed in is set too.
 */
function OneToManyDyadCensusPromptEditor({ item }: RowEditorProps) {
  const intl = useAppIntl();
  const protocolContext = useProtocolContext();
  const nodeTypeIds = useStageNodeTypes();
  const { createEdge } = useFormValue([CREATE_EDGE_FIELD] as const);
  const chosenEdge = typeof createEdge === 'string' && createEdge !== '';
  const directed =
    chosenEdge && isDirectedEdgeType(protocolContext.codebook, createEdge);

  const nodeTypes = useMemo<NodeTypeChoice[]>(
    () =>
      nodeTypeIds.map((id) => ({
        id,
        label: protocolContext.codebook.node?.[id]?.name ?? id,
      })),
    [nodeTypeIds, protocolContext],
  );
  const several = nodeTypes.length > 1;
  // A stage with no node type yet still shows one sort group for each order,
  // which waits for it.
  const perType: (NodeTypeChoice | undefined)[] =
    nodeTypes.length === 0 ? [undefined] : nodeTypes;
  const committedBucketTypeOrder = useStableIdList(
    asIdList(item[BUCKET_NODE_TYPE_ORDER_FIELD]),
  );
  const committedBinTypeOrder = useStableIdList(
    asIdList(item[BIN_NODE_TYPE_ORDER_FIELD]),
  );
  const focalRoleOptions = useMemo(
    () => [
      { value: 'source', label: intl.formatMessage(messages.focalRoleSource) },
      { value: 'target', label: intl.formatMessage(messages.focalRoleTarget) },
    ],
    [intl],
  );

  return (
    <>
      {/*
        The edge type sits INSIDE the prompt group, as Architect's does:
        the group's own description is what says a selection creates one.
      */}
      <PromptTextField
        item={item}
        guidance={<OneToManyGuidance />}
        placeholder={intl.formatMessage(messages.placeholder)}
        title={intl.formatMessage(censusMessages.promptConfigurationTitle)}
        description={intl.formatMessage(messages.promptTextDescription)}
      >
        <EdgeTypeSection
          label={intl.formatMessage(censusMessages.edgeLabel)}
          requiredMessage={intl.formatMessage(
            censusMessages.affirmativeRequired,
          )}
        />
        {directed && (
          <Field<typeof RadioGroupField>
            name={FOCAL_ROLE_FIELD}
            label={intl.formatMessage(messages.focalRoleLabel)}
            hint={intl.formatMessage(messages.focalRoleHint)}
            component={RadioGroupField}
            options={focalRoleOptions}
            initialValue={
              item[FOCAL_ROLE_FIELD] === 'target' ? 'target' : 'source'
            }
          />
        )}
      </PromptTextField>
      {/*
        Both orders wait on the edge type, as Architect's do: until one is
        chosen the prompt does not yet describe a task to order anything within.
      */}
      {several && (
        <Field<typeof NodeTypeOrderField>
          name={BUCKET_NODE_TYPE_ORDER_FIELD}
          label={intl.formatMessage(messages.bucketNodeTypeOrderLabel)}
          hint={intl.formatMessage(messages.bucketNodeTypeOrderHint)}
          component={NodeTypeOrderField}
          types={nodeTypes}
          initialValue={committedBucketTypeOrder}
          disabled={!chosenEdge}
        />
      )}
      {perType.map((nodeType, index) => (
        <TypeSortRows
          key={nodeType?.id ?? index}
          item={item}
          orderKey="bucketSortOrder"
          index={index}
          nodeType={nodeType}
          several={several}
          disabled={!chosenEdge}
        />
      ))}
      {several && (
        <Field<typeof NodeTypeOrderField>
          name={BIN_NODE_TYPE_ORDER_FIELD}
          label={intl.formatMessage(messages.binNodeTypeOrderLabel)}
          hint={intl.formatMessage(messages.binNodeTypeOrderHint)}
          component={NodeTypeOrderField}
          types={nodeTypes}
          initialValue={committedBinTypeOrder}
          disabled={!chosenEdge}
        />
      )}
      {perType.map((nodeType, index) => (
        <TypeSortRows
          key={nodeType?.id ?? index}
          item={item}
          orderKey="binSortOrder"
          index={index}
          nodeType={nodeType}
          several={several}
          disabled={!chosenEdge}
        />
      ))}
    </>
  );
}

/**
 * The questions a One-to-Many Dyad Census asks about one person and the group.
 *
 * A prompt that orders nobody in particular carries no sort keys at all, and
 * this section does nothing to arrange that: closing an optional group clears
 * the fields inside it, and `OptionalList` answers `undefined` rather than an
 * empty array for a list the researcher emptied — so both routes already leave
 * the prompt in the state the schema recognises.
 */
export default function OneToManyDyadCensusPromptsSection() {
  const codebook = useProtocolContext().codebook;
  const types = useStageNodeTypes();

  const expand = useCallback(
    (row: RowValues): RowValues =>
      expandTypedSortRules(
        expandTypedSortRules(row, 'bucketSortOrder', types),
        'binSortOrder',
        types,
      ),
    [types],
  );

  /**
   * The saved shape of a prompt: each order's rules joined into one list with
   * each rule naming its type, a node type order only on a stage that shows
   * several types, and a focal role only when it is the target of a directed
   * edge type.
   */
  const collapseRow = useCallback(
    (row: unknown): unknown => {
      if (!isRecord(row)) return row;
      const {
        [FOCAL_ROLE_FIELD]: focalRole,
        [BUCKET_NODE_TYPE_ORDER_FIELD]: bucketNodeTypeOrder,
        [BIN_NODE_TYPE_ORDER_FIELD]: binNodeTypeOrder,
        ...rest
      } = collapseTypedSortRules(
        collapseTypedSortRules(row, 'bucketSortOrder', types),
        'binSortOrder',
        types,
      );
      const createEdge = rest[CREATE_EDGE_FIELD];
      const keepFocalRole =
        focalRole === 'target' &&
        typeof createEdge === 'string' &&
        isDirectedEdgeType(codebook, createEdge);
      const bucketOrder = nodeTypeOrderToSave(bucketNodeTypeOrder, types);
      const binOrder = nodeTypeOrderToSave(binNodeTypeOrder, types);
      return {
        ...rest,
        ...(keepFocalRole ? { [FOCAL_ROLE_FIELD]: 'target' } : {}),
        ...(bucketOrder === undefined
          ? {}
          : { [BUCKET_NODE_TYPE_ORDER_FIELD]: bucketOrder }),
        ...(binOrder === undefined
          ? {}
          : { [BIN_NODE_TYPE_ORDER_FIELD]: binOrder }),
      };
    },
    [codebook, types],
  );

  const beforeSave = useCallback(
    (row: RowValues): RowSaveOutcome => {
      const issue = missingEdgeTypeIssue(
        codebook.edge ?? {},
        row[CREATE_EDGE_FIELD],
      );
      return issue === undefined
        ? { row }
        : { refused: { fieldErrors: { [CREATE_EDGE_FIELD]: [issue] } } };
    },
    [codebook],
  );

  return (
    <PromptsSection
      PromptEditor={OneToManyDyadCensusPromptEditor}
      PromptPreview={PromptTextPreview}
      beforeSave={beforeSave}
      expand={expand}
      collapseRow={collapseRow}
    />
  );
}
