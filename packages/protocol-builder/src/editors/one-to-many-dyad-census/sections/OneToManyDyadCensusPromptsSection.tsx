import { useCallback, useContext, useEffect, useMemo, useRef } from 'react';

import { createMessageError, defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import Field from '@codaco/fresco-ui/form/Field/Field';
import BooleanField from '@codaco/fresco-ui/form/fields/Boolean';
import RadioGroupField from '@codaco/fresco-ui/form/fields/RadioGroup';
import { useFormValue } from '@codaco/fresco-ui/form/hooks/useFormValue';
import { FormStoreContext } from '@codaco/fresco-ui/form/store/formStoreProvider';
import { messageRuleValidation } from '@codaco/fresco-ui/form/validation/helpers';
import {
  type FocalRole,
  resolveFocalRole,
} from '@codaco/protocol-validation/edge-type-rules';

import { NodeTypeListPickerField } from '../../../fields/EntityTypePickerField.tsx';
import {
  PromptTextField,
  PromptTextPreview,
} from '../../../fields/PromptTextField.tsx';
import type {
  RowEditorProps,
  RowSaveOutcome,
  RowValues,
} from '../../../form/rowDialog.tsx';
import { codebookLabel } from '../../../rules/ruleCodebook.ts';
import SortRulesSection from '../../../sections/prompts/SortRulesSection.tsx';
import PromptsSection from '../../../sections/PromptsSection.tsx';
import { useStageNodeTypes } from '../../../sections/useStageSubject.ts';
import { useProtocolContext } from '../../../state/protocolContext.ts';
import { useLatest } from '../../../state/useLatest.ts';
import { censusMessages } from '../../dyad-census/sections/censusMessages.ts';
import EdgeTypeSection, {
  CREATE_EDGE_FIELD,
  missingEdgeTypeIssue,
} from '../../dyad-census/sections/EdgeTypeSection.tsx';
import { binMessages } from '../../ordinal-bin/sections/binMessages.ts';
import {
  judgeOneToManyPrompt,
  type OneToManyPromptVerdict,
} from './oneToManyPromptVerdict.ts';
import { removeAfterConsiderationMessages } from './removeAfterConsiderationMessages.ts';

/**
 * What only a One-to-Many Dyad Census says. The words it shares with the rest
 * of the census family are in `censusMessages`, and the words of the two
 * sort-order sections Architect mounts here unchanged are in `binMessages`.
 */
const messages = defineMessages({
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
  focalTypesLabel: {
    id: 'protocolBuilder.censusPrompts.oneToManyFocalTypesLabel',
    defaultMessage: 'Focal node types',
    description:
      'Label of the list of node types in the One-to-Many Dyad Census prompt dialog, read by the researcher designing the stage. It is shown only on a stage that has several node types. The focal node is the node that the participant is asked about at that moment, and nodes of the ticked types take turns as the focal node.',
  },
  focalTypesHint: {
    id: 'protocolBuilder.censusPrompts.oneToManyFocalTypesHint',
    defaultMessage:
      'Nodes of these types take turns as the focal node, which is the node that the participant is asked about.',
    description:
      'Guidance under the list of focal node types in the One-to-Many Dyad Census prompt dialog. Read by the researcher designing the stage.',
  },
  focalTypesRequired: {
    id: 'protocolBuilder.censusPrompts.oneToManyFocalTypesRequired',
    defaultMessage: 'Choose at least one focal node type.',
    description:
      'Error under the list of focal node types in the One-to-Many Dyad Census prompt dialog when none is ticked. The focal node is the node that the participant is asked about at that moment.',
  },
  focalTypesNotOnStage: {
    id: 'protocolBuilder.censusPrompts.oneToManyFocalTypesNotOnStage',
    defaultMessage:
      '{count, plural, one {The node type {nodeTypes} is not one of the node types on this stage. Remove it from the focal node types, or add it to the stage.} other {The node types {nodeTypes} are not among the node types on this stage. Remove them from the focal node types, or add them to the stage.}}',
    description:
      'Error under the list of focal node types in the One-to-Many Dyad Census prompt dialog when a ticked type is no longer one of the stage’s node types. nodeTypes is the name of one node type, or a list of names; count is how many there are.',
  },
  focalTypesConnectNothing: {
    id: 'protocolBuilder.censusPrompts.oneToManyFocalTypesConnectNothing',
    defaultMessage:
      '{count, plural, one {The edge type {edgeType} cannot connect a node of type {nodeTypes} to a node of any type on this stage, so the participant would have no nodes to select when a node of type {nodeTypes} is the focal node. Remove {nodeTypes} from the focal node types, or change the allowed connections of {edgeType}.} other {The edge type {edgeType} cannot connect nodes of the types {nodeTypes} to a node of any type on this stage, so the participant would have no nodes to select when a node of one of these types is the focal node. Remove these types from the focal node types, or change the allowed connections of {edgeType}.}}',
    description:
      'Error under the list of focal node types in the One-to-Many Dyad Census prompt dialog when the allowed connections of the chosen edge type rule out every node that a focal node of the named type could be asked about. edgeType is the name of the edge type. nodeTypes is the name of one node type, or a list of names; count is how many there are. The focal node is the node that the participant is asked about at that moment. Allowed connections is the name of a section in the edge type editor, and must match its translation.',
  },
  directionLabel: {
    id: 'protocolBuilder.censusPrompts.oneToManyDirectionLabel',
    defaultMessage: 'Edges created on this prompt',
    description:
      'Label of the two-choice control in the One-to-Many Dyad Census prompt dialog, read by the researcher designing the stage. It is shown only when the chosen edge type is directed and its allowed connections let a focal node type be at either end of an edge. Its two choices say which way the edges point, for example “From the focal node to the listed nodes”.',
  },
  directionHint: {
    id: 'protocolBuilder.censusPrompts.oneToManyDirectionHint',
    defaultMessage:
      '{count, plural, one {This choice applies when a node of type {nodeTypes} is the focal node, because the allowed connections of {edgeType} let a node of type {nodeTypes} be at either end of an edge.} other {This choice applies when a node of one of the types {nodeTypes} is the focal node, because the allowed connections of {edgeType} let nodes of these types be at either end of an edge.}} For any other focal node type, the edges go in the only direction that the allowed connections permit. The focal node is the node that the participant is asked about, and the listed nodes are the nodes that the participant can select.',
    description:
      'Guidance under the control that decides the direction of the edges created by a One-to-Many Dyad Census prompt, in the prompt dialog. Read by the researcher designing the stage. edgeType is the name of the chosen edge type. nodeTypes is the name of one node type, or a list of names, that could be at either end of an edge of that type; count is how many there are. Allowed connections is the name of a section in the edge type editor, and must match its translation.',
  },
  directionFromFocal: {
    id: 'protocolBuilder.censusPrompts.oneToManyDirectionFromFocal',
    defaultMessage: 'From the focal node to the listed nodes',
    description:
      'One choice of the control labelled “Edges created on this prompt” in the One-to-Many Dyad Census prompt dialog. It says which way the edges point. With this choice, each edge points from the focal node to a node that the participant selects.',
  },
  directionToFocal: {
    id: 'protocolBuilder.censusPrompts.oneToManyDirectionToFocal',
    defaultMessage: 'From the listed nodes to the focal node',
    description:
      'One choice of the control labelled “Edges created on this prompt” in the One-to-Many Dyad Census prompt dialog. It says which way the edges point. With this choice, each edge points from a node that the participant selects to the focal node.',
  },
  edgeTypeConnectsNothingOneType: {
    id: 'protocolBuilder.censusPrompts.oneToManyEdgeTypeConnectsNothingOneType',
    defaultMessage:
      'The edge type {edgeType} cannot connect two nodes of type {nodeType}. Choose another edge type, or change the allowed connections of {edgeType}.',
    description:
      'Error under the edge type picker in the One-to-Many Dyad Census prompt dialog, on a stage with one node type, when the allowed connections of the chosen edge type do not include that node type with itself. edgeType is the name of the edge type, and nodeType is the name of the node type. Allowed connections is the name of a section in the edge type editor, and must match its translation.',
  },
  edgeTypeConnectsNothingSeveralTypes: {
    id: 'protocolBuilder.censusPrompts.oneToManyEdgeTypeConnectsNothingSeveralTypes',
    defaultMessage:
      'The edge type {edgeType} cannot connect any two of the node types on this stage, which are {nodeTypes}. Choose another edge type, or change the allowed connections of {edgeType}.',
    description:
      'Error under the edge type picker in the One-to-Many Dyad Census prompt dialog, on a stage with several node types, when the allowed connections of the chosen edge type include no pair of those node types. edgeType is the name of the edge type, and nodeTypes is the list of the names of the stage’s node types. Allowed connections is the name of a section in the edge type editor, and must match its translation.',
  },
});

const FOCAL_ROLE_FIELD = 'focalRole';
const FOCAL_TYPES_FIELD = 'focalTypes';
const REMOVAL_FIELD = 'removeAfterConsideration';

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const stringsOf = (value: unknown): string[] | undefined =>
  Array.isArray(value)
    ? value.filter((entry): entry is string => typeof entry === 'string')
    : undefined;

const focalRoleOf = (value: unknown): FocalRole =>
  value === 'target' ? 'target' : 'source';

const sameTypes = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && a.every((type) => b.includes(type));

type NamesOf = Readonly<{
  nodeTypes: (types: readonly string[]) => string[];
  edgeType: (type: string) => string;
}>;

/** The names of node types and edge types, as the codebook calls them. */
function useEntityTypeNames(): NamesOf {
  const { codebook } = useProtocolContext();
  return useMemo(
    () => ({
      nodeTypes: (types) =>
        types.map((type) =>
          codebookLabel(
            codebook.node !== undefined && Object.hasOwn(codebook.node, type)
              ? codebook.node[type]?.name
              : undefined,
            type,
          ),
        ),
      edgeType: (type) =>
        codebookLabel(
          codebook.edge !== undefined && Object.hasOwn(codebook.edge, type)
            ? codebook.edge[type]?.name
            : undefined,
          type,
        ),
    }),
    [codebook],
  );
}

/**
 * The errors that the verdict on a prompt puts on its fields, each as a
 * message error so that it is shown in the language of the moment.
 */
function verdictErrors(
  verdict: OneToManyPromptVerdict,
  edgeType: string | undefined,
  stageNodeTypes: readonly string[],
  namesOf: NamesOf,
): Readonly<{
  edgeType?: string;
  focalTypes?: string;
}> {
  const list = (types: readonly string[]) => ({
    list: namesOf.nodeTypes(types),
  });
  const edgeTypeName = edgeType === undefined ? '' : namesOf.edgeType(edgeType);

  const edgeTypeError = !verdict.edgeTypeConnectsNothing
    ? undefined
    : stageNodeTypes.length === 1
      ? createMessageError(messages.edgeTypeConnectsNothingOneType, {
          edgeType: edgeTypeName,
          nodeType: namesOf.nodeTypes(stageNodeTypes).join(''),
        })
      : createMessageError(messages.edgeTypeConnectsNothingSeveralTypes, {
          edgeType: edgeTypeName,
          nodeTypes: list(stageNodeTypes),
        });

  const problem = verdict.focalTypesProblem;
  const focalTypes =
    problem === undefined
      ? undefined
      : problem.kind === 'empty'
        ? createMessageError(messages.focalTypesRequired)
        : problem.kind === 'notOnStage'
          ? createMessageError(messages.focalTypesNotOnStage, {
              count: problem.types.length,
              nodeTypes: list(problem.types),
            })
          : createMessageError(messages.focalTypesConnectNothing, {
              count: problem.types.length,
              edgeType: edgeTypeName,
              nodeTypes: list(problem.types),
            });

  return { edgeType: edgeTypeError, focalTypes };
}

/**
 * One One-to-Many Dyad Census question: what to ask, what an affirmative
 * answer creates, whose nodes take turns as the focal node, and the two
 * orders the nodes are met in.
 *
 * Each focal node type is at the end of the edge that the edge type's allowed
 * connections leave it. The direction is asked only when the edge type is
 * directed and a focal type could be at either end, and the removal setting
 * only when a later turn could ask about an edge that an earlier turn asked
 * about. A hidden direction is cleared when the prompt is saved. A hidden
 * removal setting is kept, so that it applies again if a later change to the
 * stage or the codebook shows it.
 *
 * A choice that does not work is never hidden or disabled: it is reported as
 * the error of its field, and the prompt cannot be saved while it stands. The
 * Bucket order sorts the focal nodes, so it reads the focal node types'
 * attributes; the Bin order sorts the listed nodes, so it reads theirs.
 */
function OneToManyDyadCensusPromptEditor({ item, editIndex }: RowEditorProps) {
  const intl = useAppIntl();
  const { codebook } = useProtocolContext();
  const storeApi = useContext(FormStoreContext);
  const stageNodeTypes = useStageNodeTypes();
  const severalTypes = stageNodeTypes.length > 1;
  const values = useFormValue([
    CREATE_EDGE_FIELD,
    FOCAL_TYPES_FIELD,
    FOCAL_ROLE_FIELD,
  ] as const);
  // Until the fields register, the form has no values, so the first render
  // reads the prompt being edited. A field that appears only after that
  // render would supersede the validation that shows another field's error.
  const edgeValue = values.createEdge ?? item[CREATE_EDGE_FIELD];
  const createEdge =
    typeof edgeValue === 'string' && edgeValue !== '' ? edgeValue : undefined;
  const focalTypes = severalTypes
    ? (stringsOf(values.focalTypes) ??
      stringsOf(item[FOCAL_TYPES_FIELD]) ??
      stageNodeTypes)
    : undefined;
  const focalRole = focalRoleOf(values.focalRole ?? item[FOCAL_ROLE_FIELD]);

  const verdict = judgeOneToManyPrompt({
    codebook,
    edgeType: createEdge,
    stageNodeTypes,
    focalTypes,
    focalRole,
  });
  const namesOf = useEntityTypeNames();
  const errors = verdictErrors(verdict, createEdge, stageNodeTypes, namesOf);
  const latestErrors = useLatest(errors);
  const edgeTypeProblem = useCallback(
    () => latestErrors().edgeType,
    [latestErrors],
  );
  const focalTypesValidation = useMemo(
    () => ({
      custom: messageRuleValidation([() => latestErrors().focalTypes]),
    }),
    [latestErrors],
  );

  // Field validation runs when the researcher touches a control and on
  // submit, but a choice in one field can make another field wrong: a new
  // edge type can leave a focal type that it cannot connect. Each field is
  // validated again, with its errors shown, whenever its verdict changes.
  const showErrors = useCallback(
    (field: string, error: string | undefined) => {
      if (storeApi === undefined) return;
      const state = storeApi.getState();
      if (state.getFieldState(field) === undefined) return;
      if (error === undefined && state.getFieldErrors(field) === null) return;
      void state.validateField(field, { showErrors: true });
    },
    [storeApi],
  );
  useEffect(
    () => showErrors(CREATE_EDGE_FIELD, errors.edgeType),
    [errors.edgeType, showErrors],
  );
  useEffect(
    () => showErrors(FOCAL_TYPES_FIELD, errors.focalTypes),
    [errors.focalTypes, showErrors],
  );

  // A new prompt starts with every node type of the stage as a focal type.
  // Once its first edge type is chosen, the focal types become those that
  // the edge type can connect, unless the researcher has already changed
  // them. A prompt that already exists is never changed for them.
  const isNewPrompt = editIndex === undefined;
  const firstEdgeType = useRef(createEdge);
  const latestFocalTypes = useLatest(focalTypes);
  useEffect(() => {
    if (!isNewPrompt || !severalTypes || storeApi === undefined) return;
    if (createEdge === undefined || firstEdgeType.current !== undefined) return;
    firstEdgeType.current = createEdge;
    const current = latestFocalTypes();
    if (current === undefined || !sameTypes(current, stageNodeTypes)) return;
    const possible = stageNodeTypes.filter(
      (type) =>
        resolveFocalRole(codebook, createEdge, type, stageNodeTypes) !==
        undefined,
    );
    if (possible.length === 0 || sameTypes(possible, current)) return;
    storeApi.getState().setFieldValue(FOCAL_TYPES_FIELD, possible);
  }, [
    codebook,
    createEdge,
    isNewPrompt,
    latestFocalTypes,
    severalTypes,
    stageNodeTypes,
    storeApi,
  ]);

  const offerStageType = useCallback(
    (typeId: string) => stageNodeTypes.includes(typeId),
    [stageNodeTypes],
  );
  const directionOptions = useMemo(
    () => [
      {
        value: 'source',
        label: intl.formatMessage(messages.directionFromFocal),
      },
      { value: 'target', label: intl.formatMessage(messages.directionToFocal) },
    ],
    [intl],
  );
  const removalOptions = useMemo(
    () => [
      {
        value: true,
        label: intl.formatMessage(removeAfterConsiderationMessages.removeLabel),
      },
      {
        value: false,
        label: intl.formatMessage(removeAfterConsiderationMessages.keepLabel),
      },
    ],
    [intl],
  );

  const choiceTypes = verdict.focalTypesWithAChoice;

  return (
    <>
      {/*
        The edge type sits INSIDE the prompt group, as Architect's does:
        the group's own description is what says a selection creates one.
      */}
      <PromptTextField
        item={item}
        placeholder={intl.formatMessage(messages.placeholder)}
        title={intl.formatMessage(censusMessages.promptConfigurationTitle)}
        description={intl.formatMessage(messages.promptTextDescription)}
      >
        <EdgeTypeSection
          label={intl.formatMessage(censusMessages.edgeLabel)}
          requiredMessage={intl.formatMessage(
            censusMessages.affirmativeRequired,
          )}
          connectionProblem={edgeTypeProblem}
        />
        {severalTypes && (
          <Field<typeof NodeTypeListPickerField>
            name={FOCAL_TYPES_FIELD}
            label={intl.formatMessage(messages.focalTypesLabel)}
            hint={intl.formatMessage(messages.focalTypesHint)}
            component={NodeTypeListPickerField}
            offerType={offerStageType}
            initialValue={
              stringsOf(item[FOCAL_TYPES_FIELD]) ?? [...stageNodeTypes]
            }
            {...focalTypesValidation}
          />
        )}
        {createEdge !== undefined && choiceTypes.length > 0 && (
          <Field<typeof RadioGroupField>
            name={FOCAL_ROLE_FIELD}
            label={intl.formatMessage(messages.directionLabel)}
            hint={intl.formatMessage(messages.directionHint, {
              count: choiceTypes.length,
              edgeType: namesOf.edgeType(createEdge),
              nodeTypes: intl.formatList(namesOf.nodeTypes(choiceTypes)),
            })}
            component={RadioGroupField}
            options={directionOptions}
            initialValue={focalRoleOf(item[FOCAL_ROLE_FIELD])}
          />
        )}
        {verdict.removalMatters && (
          <Field<typeof BooleanField>
            name={REMOVAL_FIELD}
            label={intl.formatMessage(
              removeAfterConsiderationMessages.fieldLabel,
            )}
            hint={intl.formatMessage(removeAfterConsiderationMessages.hint)}
            component={BooleanField}
            noReset
            options={removalOptions}
            initialValue={item[REMOVAL_FIELD] === true}
          />
        )}
      </PromptTextField>
      {/*
        Both orders wait on the edge type, as Architect's do: until one is
        chosen the prompt does not yet describe a task to order anything within.
      */}
      <SortRulesSection
        name="bucketSortOrder"
        title={intl.formatMessage(binMessages.bucketOrderTitle)}
        description={intl.formatMessage(messages.askedOrderDescription)}
        label={intl.formatMessage(binMessages.bucketOrderLabel)}
        hint={intl.formatMessage(censusMessages.sortRulesAddedHint)}
        addButtonLabel={intl.formatMessage(binMessages.bucketOrderAddLabel)}
        emptyStateMessage={intl.formatMessage(
          binMessages.bucketOrderEmptyState,
        )}
        nodeTypes={
          verdict.focalSortTypes.length > 0
            ? verdict.focalSortTypes
            : stageNodeTypes
        }
        typed
        disabled={createEdge === undefined}
        committedRules={item.bucketSortOrder}
      />
      <SortRulesSection
        name="binSortOrder"
        title={intl.formatMessage(binMessages.binOrderTitle)}
        description={intl.formatMessage(messages.choiceOrderDescription)}
        label={intl.formatMessage(binMessages.binOrderLabel)}
        hint={intl.formatMessage(binMessages.sortRulesDroppedHint)}
        addButtonLabel={intl.formatMessage(binMessages.binOrderAddLabel)}
        emptyStateMessage={intl.formatMessage(binMessages.binOrderEmptyState)}
        nodeTypes={
          verdict.listedSortTypes.length > 0
            ? verdict.listedSortTypes
            : stageNodeTypes
        }
        typed
        disabled={createEdge === undefined}
        committedRules={item.binSortOrder}
      />
    </>
  );
}

/**
 * A new prompt removes a node from the list once it has been the focal node,
 * which is the choice the removal setting starts with wherever it is shown.
 */
const newPromptRemovesConsideredNodes = () => ({ [REMOVAL_FIELD]: true });

/**
 * The questions a One-to-Many Dyad Census asks about one node and the group.
 *
 * A prompt that orders nobody in particular carries no sort keys at all, and
 * this section does nothing to arrange that: closing an optional group clears
 * the fields inside it, and a list of sort rules answers `undefined` rather
 * than an empty array for a list the researcher emptied — so both routes already leave
 * the prompt in the state the schema recognises.
 */
export default function OneToManyDyadCensusPromptsSection() {
  const { codebook } = useProtocolContext();
  const stageNodeTypes = useStageNodeTypes();
  const severalTypes = stageNodeTypes.length > 1;
  const namesOf = useEntityTypeNames();

  const judge = useCallback(
    (row: Readonly<Record<string, unknown>>) => {
      const createEdge = row[CREATE_EDGE_FIELD];
      return judgeOneToManyPrompt({
        codebook,
        edgeType: typeof createEdge === 'string' ? createEdge : undefined,
        stageNodeTypes,
        focalTypes: severalTypes
          ? (stringsOf(row[FOCAL_TYPES_FIELD]) ?? stageNodeTypes)
          : undefined,
        focalRole: focalRoleOf(row[FOCAL_ROLE_FIELD]),
      });
    },
    [codebook, severalTypes, stageNodeTypes],
  );

  /**
   * The saved shape of a prompt: focal node types only on a stage with
   * several node types, a focal role only when it is the target and the
   * prompt asks for a direction, and the removal setting only when it is on,
   * whether or not it is shown.
   */
  const collapseRow = useCallback(
    (row: unknown): unknown => {
      if (!isRecord(row)) return row;
      const verdict = judge(row);
      const {
        [FOCAL_ROLE_FIELD]: focalRole,
        [FOCAL_TYPES_FIELD]: focalTypes,
        [REMOVAL_FIELD]: removal,
        ...rest
      } = row;
      const keepFocalRole =
        focalRole === 'target' && verdict.focalTypesWithAChoice.length > 0;
      const keptFocalTypes = severalTypes ? stringsOf(focalTypes) : undefined;
      return {
        ...rest,
        ...(keptFocalTypes === undefined
          ? {}
          : { [FOCAL_TYPES_FIELD]: keptFocalTypes }),
        ...(keepFocalRole ? { [FOCAL_ROLE_FIELD]: 'target' } : {}),
        ...(removal === true ? { [REMOVAL_FIELD]: true } : {}),
      };
    },
    [judge, severalTypes],
  );

  /**
   * Refuses a prompt whose choices do not work together, with the reason on
   * each field that has to change. The fields say so as the researcher edits;
   * this is the same verdict, asked again of the row being saved.
   */
  const beforeSave = useCallback(
    (row: RowValues): RowSaveOutcome => {
      const fieldErrors: Record<string, string[]> = {};
      const missing = missingEdgeTypeIssue(
        codebook.edge ?? {},
        row[CREATE_EDGE_FIELD],
      );
      if (missing !== undefined) fieldErrors[CREATE_EDGE_FIELD] = [missing];
      const createEdge = row[CREATE_EDGE_FIELD];
      const errors = verdictErrors(
        judge(row),
        typeof createEdge === 'string' ? createEdge : undefined,
        stageNodeTypes,
        namesOf,
      );
      if (errors.edgeType !== undefined && missing === undefined) {
        fieldErrors[CREATE_EDGE_FIELD] = [errors.edgeType];
      }
      if (errors.focalTypes !== undefined) {
        fieldErrors[FOCAL_TYPES_FIELD] = [errors.focalTypes];
      }
      return Object.keys(fieldErrors).length === 0
        ? { row }
        : { refused: { fieldErrors } };
    },
    [codebook, judge, namesOf, stageNodeTypes],
  );

  return (
    <PromptsSection
      PromptEditor={OneToManyDyadCensusPromptEditor}
      PromptPreview={PromptTextPreview}
      beforeSave={beforeSave}
      collapseRow={collapseRow}
      itemTemplate={newPromptRemovesConsideredNodes}
    />
  );
}
