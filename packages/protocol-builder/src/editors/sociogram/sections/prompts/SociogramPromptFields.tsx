import { useEffect, useMemo } from 'react';

import { useAppIntl } from '@codaco/app-i18n/react';
import Field from '@codaco/fresco-ui/form/Field/Field';
import RichSelectGroupField, {
  type RichSelectOption,
} from '@codaco/fresco-ui/form/fields/RichSelectGroup';
import ToggleField from '@codaco/fresco-ui/form/fields/ToggleField';
import useFormStore from '@codaco/fresco-ui/form/hooks/useFormStore';
import { useFormValue } from '@codaco/fresco-ui/form/hooks/useFormValue';
import { RenderMarkdown } from '@codaco/fresco-ui/RenderMarkdown';
import Section from '@codaco/fresco-ui/Section';
import { sociogramStage } from '@codaco/protocol-validation';
import { edgeTypeAllowsAnyPair } from '@codaco/protocol-validation/edge-type-rules';

import type { EdgeRulesCodebook } from '../../../../codebook/edgeTypeDraft.ts';
import { DynamicTextPreview } from '../../../../fields/DynamicTextPreview.tsx';
import EntityTypePickerField from '../../../../fields/EntityTypePickerField.tsx';
import { LocalizedRichTextField } from '../../../../fields/LocalizedStringField.tsx';
import NodeTypeOrderField from '../../../../fields/NodeTypeOrderField.tsx';
import NominationField from '../../../../fields/NominationField.tsx';
import type { SortableProperty } from '../../../../fields/sortOrderOptions.ts';
import type {
  RowEditorProps,
  RowPreviewProps,
} from '../../../../form/rowDialog.tsx';
import { asLocalizedString } from '../../../../localization/localizedText.ts';
import { useLocalizedText } from '../../../../localization/ProtocolLocalization.tsx';
import { markdownTextShapeAt } from '../../../../localization/textShape.ts';
import {
  type CodebookSubject,
  variablesForSubject,
} from '../../../../protocol-context.ts';
import { canvasMessages } from '../../../../sections/canvas/canvasMessages.ts';
import { useEdgeTypeChoices } from '../../../../sections/canvas/codebookChoices.ts';
import OptionalTickList from '../../../../sections/canvas/OptionalTickList.tsx';
import {
  asIdList,
  asNestedIdList,
  asNestedText,
  asText,
  useStableIdList,
} from '../../../../sections/canvas/rowValues.ts';
import { useLostReferences } from '../../../../sections/canvas/useLostReferences.ts';
import SortOrderRows from '../../../../sections/prompts/SortOrderRows.tsx';
import { typedSortFieldName } from '../../../../sections/prompts/typedSortRules.ts';
import { useStageNodeTypes } from '../../../../sections/useStageSubject.ts';
import { useProtocolContext } from '../../../../state/protocolContext.ts';
import { sociogramPromptMessages as messages } from './sociogramPromptMessages.ts';

const PROMPT_TEXT_SHAPE = markdownTextShapeAt(sociogramStage, [
  'prompts',
  0,
  'text',
]);

const TEXT_FIELD = 'text';
export const NODE_TYPE_ORDER_FIELD = 'nodeTypeOrder';
const DISPLAY_EDGES_FIELD = 'edges.display';
const CREATE_EDGE_FIELD = 'edges.create';
/**
 * The task this prompt sets, held only in the dialog. The saved prompt has no
 * such field: `SociogramPromptsSection` reads it from the prompt's
 * `highlight` and `edges.create` when the dialog opens, and keeps only the
 * fields of the chosen task when the row is saved.
 */
export const TASK_FIELD = 'task';
/**
 * Whether a nomination or connect task also lets the participant position
 * nodes. The saved prompt keeps it only when it is off, as
 * `allowPositioning: false`.
 */
export const ALLOW_POSITIONING_FIELD = 'allowPositioning';
/**
 * The node types a nomination prompt lets participants nominate, and the
 * attribute that records each. The dialog field is the saved `highlight` list.
 */
export const HIGHLIGHT_FIELD = 'highlight';

/**
 * The dialog field holding the sort rules for the stage's node type at
 * `index`. The saved prompt keeps every type's rules in one `sortOrder` list,
 * each rule naming its type; `SociogramPromptsSection` splits and joins them.
 */
const sortFieldName = (index: number) => typedSortFieldName('sortOrder', index);

const EntityTypePicker = EntityTypePickerField;

export const TASK_LAYOUT = 'layout';
export const TASK_HIGHLIGHT = 'highlight';
export const TASK_CONNECT = 'connect';

type SociogramTask =
  | typeof TASK_LAYOUT
  | typeof TASK_HIGHLIGHT
  | typeof TASK_CONNECT;

const asTask = (value: unknown): SociogramTask | undefined =>
  value === TASK_LAYOUT || value === TASK_HIGHLIGHT || value === TASK_CONNECT
    ? value
    : undefined;

type NodeTypeChoice = Readonly<{ id: string; label: string }>;

type PerTypeProps = Readonly<{
  item: RowEditorProps['item'];
  index: number;
  /** Undefined while the stage has no node type yet. */
  nodeType: NodeTypeChoice | undefined;
  /** Whether the stage shows several node types. */
  several: boolean;
}>;

const subjectOf = (
  nodeType: NodeTypeChoice | undefined,
): CodebookSubject | undefined =>
  nodeType === undefined ? undefined : { entity: 'node', type: nodeType.id };

/**
 * The rules that order the unplaced nodes of one of the stage's node types.
 *
 * The package's shared sort-order group, told which key this type's rules
 * are kept at. What a sort order IS — an ordered list of property-and-direction
 * rules, cleared altogether by closing the group, and refused while a rule
 * still names an attribute the codebook has lost — is the same question a bin
 * or a census prompt asks. What the sociogram owns is the key, the attributes
 * on offer and the words.
 *
 * `properties` is therefore the LIVE codebook and nothing else. Folding a
 * deleted attribute into it would read as a fix and be a regression: the
 * shared helper judges "no longer in the codebook" against exactly this list.
 * It is `undefined` until the stage has been told WHAT it collects, which
 * `SortOrderRows` reads as "this family does not know its properties yet".
 */
function TypeSortRows({ item, index, nodeType, several }: PerTypeProps) {
  const intl = useAppIntl();
  const protocolContext = useProtocolContext();
  const name = sortFieldName(index);
  const sortableProperties = useMemo<SortableProperty[] | undefined>(() => {
    const subject = subjectOf(nodeType);
    return subject === undefined
      ? undefined
      : Object.entries(variablesForSubject(protocolContext, subject)).map(
          ([value, variable]) => ({ value, label: variable.name }),
        );
  }, [nodeType, protocolContext]);

  return (
    <SortOrderRows
      name={name}
      title={
        several && nodeType !== undefined
          ? intl.formatMessage(messages.promptSortTitleForType, {
              nodeType: nodeType.label,
            })
          : intl.formatMessage(messages.promptSortTitle)
      }
      description={intl.formatMessage(messages.promptSortDescription)}
      label={intl.formatMessage(messages.promptSortLabel)}
      addButtonLabel={intl.formatMessage(messages.promptSortAddLabel)}
      emptyStateMessage={intl.formatMessage(messages.promptSortEmptyState)}
      properties={sortableProperties}
      committedRules={item[name]}
    />
  );
}

/**
 * One task this sociogram sets, and everything the canvas does while it is on
 * screen.
 *
 * A prompt is one of three tasks: the participant places nodes (layout), taps
 * nodes to nominate them (stored as `highlight`), or taps two nodes to connect
 * them (connect). A nomination or connect task also lets the participant place
 * nodes unless the researcher turns that off. The attributes and edge types
 * the task names are read from the protocol here, so a collaborator's change
 * to the codebook changes what this dialog offers. On a stage that shows
 * several node types, nomination and the sort rules are set for each type,
 * and the order the types are handed over in is set too.
 */
export function SociogramPromptFields({ item }: RowEditorProps) {
  const intl = useAppIntl();
  const nodeTypeIds = useStageNodeTypes();
  const protocolContext = useProtocolContext();
  const setRowValue = useFormStore((store) => store.setFieldValue);
  const edgeChoicesOffered = useEdgeTypeChoices();

  const nodeTypes = useMemo<NodeTypeChoice[]>(
    () =>
      nodeTypeIds.map((id) => ({
        id,
        label: protocolContext.codebook.node?.[id]?.name ?? id,
      })),
    [nodeTypeIds, protocolContext],
  );
  const several = nodeTypes.length > 1;
  // A stage with no node type yet still shows one sort group, which waits for
  // it.
  const perType: (NodeTypeChoice | undefined)[] =
    nodeTypes.length === 0 ? [undefined] : nodeTypes;

  // An edge type whose endpoint rules allow no pair of the stage's node types
  // could never be drawn here, so it is not offered.
  const offerEdgeType = useMemo(
    () =>
      nodeTypeIds.length === 0
        ? undefined
        : (edgeType: string, codebook: EdgeRulesCodebook) =>
            edgeTypeAllowsAnyPair(codebook, edgeType, nodeTypeIds),
    [nodeTypeIds],
  );
  const committedNodeTypeOrder = useStableIdList(
    asIdList(item[NODE_TYPE_ORDER_FIELD]),
  );
  const hasSortRules =
    committedNodeTypeOrder !== undefined ||
    perType.some((_nodeType, index) => {
      const rules = item[sortFieldName(index)];
      return Array.isArray(rules) && rules.length > 0;
    });

  const committedCreate = asNestedText(item.edges, 'create');
  const committedTask = asTask(item[TASK_FIELD]) ?? TASK_LAYOUT;
  const committedAllowPositioning = item[ALLOW_POSITIONING_FIELD] !== false;
  // The type a connect task creates is always shown, so the list opens with it
  // ticked even when the stored prompt does not list it.
  const storedDisplay = asNestedIdList(item.edges, 'display') ?? [];
  // Held as the same array while its contents do not change: a field's
  // starting value is part of its registration, and a new array every render
  // re-registers the field — which supersedes the validation a submit is
  // running and silently refuses the save.
  const committedDisplay = useStableIdList(
    committedTask === TASK_CONNECT &&
      committedCreate !== undefined &&
      !storedDisplay.includes(committedCreate)
      ? [...storedDisplay, committedCreate]
      : asNestedIdList(item.edges, 'display'),
  );

  const live = useFormValue([
    TASK_FIELD,
    CREATE_EDGE_FIELD,
    DISPLAY_EDGES_FIELD,
  ] as const);
  const task = asTask(live[TASK_FIELD]) ?? committedTask;
  const createdEdge =
    task === TASK_CONNECT ? asText(live[CREATE_EDGE_FIELD]) : undefined;
  const displayedEdges = useMemo(
    () =>
      Array.isArray(live[DISPLAY_EDGES_FIELD])
        ? live[DISPLAY_EDGES_FIELD].filter(
            (entry): entry is string => typeof entry === 'string',
          )
        : [],
    [live],
  );

  // The interview always shows the edges that a prompt creates, so the type
  // chosen here is ticked in the list as soon as it is chosen.
  useEffect(() => {
    if (createdEdge === undefined) return;
    if (displayedEdges.includes(createdEdge)) return;
    setRowValue(DISPLAY_EDGES_FIELD, [...displayedEdges, createdEdge]);
  }, [createdEdge, displayedEdges, setRowValue]);

  /**
   * The connection types on offer, plus the ones this prompt names and the
   * codebook has lost.
   *
   * Named is read from the field, which starts at the committed value and
   * carries every tick since, so a type ticked in this dialog and deleted by a
   * collaborator a moment later is lost the same way as one the prompt arrived
   * with — see `useLostReferences`.
   */
  const knownEdgeTypes = useMemo(
    () => new Set(edgeChoicesOffered.map((option) => option.value)),
    [edgeChoicesOffered],
  );
  const lostEdgeTypes = useLostReferences(displayedEdges, knownEdgeTypes);

  const edgeChoices = useMemo(() => {
    // The type that this prompt creates is ticked and cannot be unticked.
    const offered = edgeChoicesOffered.map((option) =>
      option.value === createdEdge
        ? { value: option.value, label: option.label, disabled: true }
        : { value: option.value, label: option.label },
    );
    if (lostEdgeTypes.length === 0) return offered;
    return [
      ...offered,
      ...lostEdgeTypes.map((id) => ({
        value: id,
        label: intl.formatMessage(canvasMessages.missingEdgeType, {
          edgeTypeId: id,
        }),
      })),
    ];
  }, [createdEdge, edgeChoicesOffered, intl, lostEdgeTypes]);

  // Held for as long as the reader's language does not change: the control's
  // options are part of what it registers with, and a fresh array every render
  // re-registers it.
  const taskOptions = useMemo<RichSelectOption[]>(
    () => [
      {
        value: TASK_LAYOUT,
        label: intl.formatMessage(messages.taskLayoutLabel),
        description: intl.formatMessage(messages.taskLayoutDescription),
      },
      {
        value: TASK_HIGHLIGHT,
        label: intl.formatMessage(messages.taskNominateLabel),
        description: intl.formatMessage(messages.taskNominateDescription),
      },
      {
        value: TASK_CONNECT,
        label: intl.formatMessage(messages.taskConnectLabel),
        description: intl.formatMessage(messages.taskConnectDescription),
      },
    ],
    [intl],
  );

  return (
    <>
      <Section
        title={intl.formatMessage(messages.configurePromptTitle)}
        description={intl.formatMessage(messages.configurePromptDescription)}
      >
        <Field<typeof LocalizedRichTextField>
          name={TEXT_FIELD}
          label={intl.formatMessage(messages.promptTextLabel)}
          hint={intl.formatMessage(messages.promptTextHint)}
          component={LocalizedRichTextField}
          shape={PROMPT_TEXT_SHAPE}
          dynamicValues="prompt"
          placeholder={intl.formatMessage(messages.promptTextPlaceholder)}
          initialValue={asLocalizedString(item[TEXT_FIELD])}
          required={intl.formatMessage(messages.promptTextRequired)}
        />
        <Field<typeof RichSelectGroupField>
          name={TASK_FIELD}
          label={intl.formatMessage(messages.taskLabel)}
          hint={intl.formatMessage(messages.taskHint)}
          component={RichSelectGroupField}
          options={taskOptions}
          initialValue={committedTask}
          required={intl.formatMessage(messages.taskRequired)}
        />
        {task !== TASK_LAYOUT && (
          <Field<typeof ToggleField>
            name={ALLOW_POSITIONING_FIELD}
            component={ToggleField}
            label={intl.formatMessage(messages.taskAllowPositioningLabel)}
            hint={intl.formatMessage(messages.taskAllowPositioningHint)}
            inline
            initialValue={committedAllowPositioning}
          />
        )}
      </Section>

      {task === TASK_HIGHLIGHT && (
        <Section
          title={intl.formatMessage(messages.nominationTitle)}
          description={intl.formatMessage(messages.nominationDescription)}
        >
          <NominationField
            name={HIGHLIGHT_FIELD}
            label={intl.formatMessage(messages.nominationLabel)}
            hint={intl.formatMessage(messages.nominationHint)}
            nodeTypes={nodeTypeIds}
            committed={item[HIGHLIGHT_FIELD]}
          />
        </Section>
      )}

      <Section
        toggleable
        defaultOpen={hasSortRules}
        title={intl.formatMessage(messages.promptPositionsTitle)}
        description={intl.formatMessage(messages.promptPositionsDescription)}
      >
        {several && (
          <Field<typeof NodeTypeOrderField>
            name={NODE_TYPE_ORDER_FIELD}
            label={intl.formatMessage(messages.promptNodeTypeOrderLabel)}
            hint={intl.formatMessage(messages.promptNodeTypeOrderHint)}
            component={NodeTypeOrderField}
            types={nodeTypes}
            initialValue={committedNodeTypeOrder}
          />
        )}
        {perType.map((nodeType, index) => (
          <TypeSortRows
            key={nodeType?.id ?? index}
            item={item}
            index={index}
            nodeType={nodeType}
            several={several}
          />
        ))}
      </Section>

      <Section
        title={intl.formatMessage(messages.promptEdgesTitle)}
        description={intl.formatMessage(messages.promptEdgesDescription)}
      >
        <Field<typeof OptionalTickList>
          name={DISPLAY_EDGES_FIELD}
          label={intl.formatMessage(messages.promptDisplayEdgesLabel)}
          hint={intl.formatMessage(messages.promptDisplayEdgesHint)}
          component={OptionalTickList}
          options={edgeChoices}
          initialValue={committedDisplay}
        />
        {task === TASK_CONNECT && (
          <Field<typeof EntityTypePicker>
            name={CREATE_EDGE_FIELD}
            label={intl.formatMessage(messages.promptCreateEdgeLabel)}
            hint={intl.formatMessage(messages.promptCreateEdgeHint)}
            component={EntityTypePicker}
            entityType="edge"
            {...(offerEdgeType === undefined
              ? {}
              : { offerType: offerEdgeType })}
            initialValue={committedCreate}
            required={intl.formatMessage(messages.promptCreateEdgeRequired)}
          />
        )}
      </Section>
    </>
  );
}

/**
 * How one prompt reads in the list when its dialog is closed.
 *
 * Through the markdown renderer, because the text was WRITTEN through the
 * markdown editor: a researcher who emphasised a word in the dialog would
 * otherwise meet their own asterisks in the list, and the prompt lists of
 * every other interface render the same text the same way.
 */
export function SociogramPromptPreview({ item }: RowPreviewProps) {
  const intl = useAppIntl();
  const localize = useLocalizedText();
  const text = localize(item[TEXT_FIELD]);
  if (text.text === '') {
    return (
      <RenderMarkdown render={<div />}>
        {intl.formatMessage(messages.promptEmptyPreview)}
      </RenderMarkdown>
    );
  }
  return <DynamicTextPreview value={item[TEXT_FIELD]} />;
}
