import { useCallback, useContext, useEffect, useMemo, useRef } from 'react';

import { createMessageError, defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Alert, AlertDescription, AlertTitle } from '@codaco/fresco-ui/Alert';
import Field from '@codaco/fresco-ui/form/Field/Field';
import RadioGroupField from '@codaco/fresco-ui/form/fields/RadioGroup';
import { useFormValue } from '@codaco/fresco-ui/form/hooks/useFormValue';
import { FormStoreContext } from '@codaco/fresco-ui/form/store/formStoreProvider';
import { messageRuleValidation } from '@codaco/fresco-ui/form/validation/helpers';
import {
  type FocalRole,
  getListedNodeTypes,
  isDirectedEdgeType,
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
import { useStageValue } from '../../../form/stageFormHooks.ts';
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
      '{count, plural, one {The node type {nodeTypes} is not on this stage. Remove it from the focal node types.} other {These node types are not on this stage: {nodeTypes}. Remove them from the focal node types.}}',
    description:
      'Error under the list of focal node types in the One-to-Many Dyad Census prompt dialog when a ticked type is no longer one of the stage’s node types. nodeTypes is the name of one node type, or a list of names; count is how many there are.',
  },
  focalTypesConnectNothing: {
    id: 'protocolBuilder.censusPrompts.oneToManyFocalTypesConnectNothing',
    defaultMessage:
      '{count, plural, one {This edge type cannot connect {nodeTypes} to any node type on this stage.} other {This edge type cannot connect any of these node types to a node type on this stage: {nodeTypes}.}}',
    description:
      'Error under the list of focal node types in the One-to-Many Dyad Census prompt dialog when the allowed connections of the chosen edge type rule out every node that a focal node of the named type could be asked about. nodeTypes is the name of one node type, or a list of names; count is how many there are.',
  },
  focalTypesSeparatePrompts: {
    id: 'protocolBuilder.censusPrompts.oneToManyFocalTypesSeparatePrompts',
    defaultMessage:
      'No direction of this edge type works for every focal node type. Ask about {fromTypes} in one prompt and about {toTypes} in another.',
    description:
      'Error under the list of focal node types in the One-to-Many Dyad Census prompt dialog. The chosen edge type is directed, and its allowed connections let edges go only from nodes of the types in fromTypes, and only to nodes of the types in toTypes, so no single direction works for all of them. fromTypes and toTypes are each the name of a node type or a list of names.',
  },
  directionLabel: {
    id: 'protocolBuilder.censusPrompts.oneToManyDirectionLabel',
    defaultMessage: 'Edges created on this prompt',
    description:
      'Label of the two-choice control in the One-to-Many Dyad Census prompt dialog, read by the researcher designing the stage. It is shown only when the chosen edge type is directed. Each choice completes the sentence that the label begins, for example “Edges created on this prompt go from the focal node to the listed nodes”.',
  },
  directionHint: {
    id: 'protocolBuilder.censusPrompts.oneToManyDirectionHint',
    defaultMessage:
      'The focal node is the node that the participant is asked about. The listed nodes are the nodes that the participant can select.',
    description:
      'Guidance under the control that decides the direction of the edges created by a One-to-Many Dyad Census prompt, in the prompt dialog. Read by the researcher designing the stage.',
  },
  directionFromFocal: {
    id: 'protocolBuilder.censusPrompts.oneToManyDirectionFromFocal',
    defaultMessage: 'go from the focal node to the listed nodes',
    description:
      'One choice of the control labelled “Edges created on this prompt” in the One-to-Many Dyad Census prompt dialog. It completes the sentence that the label begins. With this choice, each edge points from the focal node to a node that the participant selects.',
  },
  directionToFocal: {
    id: 'protocolBuilder.censusPrompts.oneToManyDirectionToFocal',
    defaultMessage: 'go from the listed nodes to the focal node',
    description:
      'One choice of the control labelled “Edges created on this prompt” in the One-to-Many Dyad Census prompt dialog. It completes the sentence that the label begins. With this choice, each edge points from a node that the participant selects to the focal node.',
  },
  directionFromFocalProblem: {
    id: 'protocolBuilder.censusPrompts.oneToManyDirectionFromFocalProblem',
    defaultMessage:
      '{count, plural, one {This edge type cannot go from a node of type {nodeTypes} to any node type on this stage. Choose the other direction.} other {This edge type cannot go from nodes of these types to any node type on this stage: {nodeTypes}. Choose the other direction.}}',
    description:
      'Error under the direction control in the One-to-Many Dyad Census prompt dialog when the edges go from the focal node and the allowed connections of the edge type rule this out for a focal node type. nodeTypes is the name of one node type, or a list of names; count is how many there are.',
  },
  directionToFocalProblem: {
    id: 'protocolBuilder.censusPrompts.oneToManyDirectionToFocalProblem',
    defaultMessage:
      '{count, plural, one {This edge type cannot go to a node of type {nodeTypes} from any node type on this stage. Choose the other direction.} other {This edge type cannot go to nodes of these types from any node type on this stage: {nodeTypes}. Choose the other direction.}}',
    description:
      'Error under the direction control in the One-to-Many Dyad Census prompt dialog when the edges go to the focal node and the allowed connections of the edge type rule this out for a focal node type. nodeTypes is the name of one node type, or a list of names; count is how many there are.',
  },
  edgeTypeConnectsNothingOneType: {
    id: 'protocolBuilder.censusPrompts.oneToManyEdgeTypeConnectsNothingOneType',
    defaultMessage:
      'This edge type cannot connect two nodes of type {nodeType}. Choose another edge type, or change the allowed connections of this one.',
    description:
      'Error under the edge type picker in the One-to-Many Dyad Census prompt dialog, on a stage with one node type, when the allowed connections of the chosen edge type do not include that node type with itself. nodeType is the name of the node type. Allowed connections is the name of a section in the edge type editor, and must match its translation.',
  },
  edgeTypeConnectsNothingSeveralTypes: {
    id: 'protocolBuilder.censusPrompts.oneToManyEdgeTypeConnectsNothingSeveralTypes',
    defaultMessage:
      'This edge type cannot connect any two of the node types on this stage. Choose another edge type, or change the allowed connections of this one.',
    description:
      'Error under the edge type picker in the One-to-Many Dyad Census prompt dialog, on a stage with several node types, when the allowed connections of the chosen edge type include no pair of those node types. Allowed connections is the name of a section in the edge type editor, and must match its translation.',
  },
  summaryTitle: {
    id: 'protocolBuilder.censusPrompts.oneToManySummaryTitle',
    defaultMessage: 'Who is asked about whom',
    description:
      'Heading of the read-only summary in the One-to-Many Dyad Census prompt dialog, which lists, for each focal node type, the node types that its nodes are asked about.',
  },
  summaryLine: {
    id: 'protocolBuilder.censusPrompts.oneToManySummaryLine',
    defaultMessage: 'Each {focalType} is asked about: {listedTypes}.',
    description:
      'One line of the read-only summary in the One-to-Many Dyad Census prompt dialog. focalType is the name of a node type whose nodes take turns as the focal node, and listedTypes is the name of a node type, or a list of names, whose nodes are listed for the participant to select. For example: “Each Person is asked about: Person and Organisation.”',
  },
  summaryLeftOut: {
    id: 'protocolBuilder.censusPrompts.oneToManySummaryLeftOut',
    defaultMessage:
      '{count, plural, one {Nodes of type {nodeTypes} are not part of this prompt, because the type is not a focal node type and no focal node is asked about nodes of that type.} other {Nodes of these types are not part of this prompt, because the types are not focal node types and no focal node is asked about nodes of those types: {nodeTypes}.}}',
    description:
      'Warning in the read-only summary of a One-to-Many Dyad Census prompt when some of the stage’s node types are neither focal nor listed for any focal node. nodeTypes is the name of one node type, or a list of names; count is how many there are.',
  },
  summaryAskedTwice: {
    id: 'protocolBuilder.censusPrompts.oneToManySummaryAskedTwice',
    defaultMessage:
      'This edge type is undirected, so a pair of focal nodes is asked about twice, once from each node. To ask about each pair once, choose “{removeLabel}” under {sectionTitle}.',
    description:
      'Note in the read-only summary of a One-to-Many Dyad Census prompt. removeLabel is the name of a choice in the stage editor, and sectionTitle is the name of the section that contains it; both are inserted with their own translations.',
  },
});

const FOCAL_ROLE_FIELD = 'focalRole';
const FOCAL_TYPES_FIELD = 'focalTypes';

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

/** The names of node types, as the codebook calls them. */
function useNodeTypeNames(): (types: readonly string[]) => string[] {
  const { codebook } = useProtocolContext();
  return useCallback(
    (types) =>
      types.map((type) =>
        codebookLabel(
          codebook.node !== undefined && Object.hasOwn(codebook.node, type)
            ? codebook.node[type]?.name
            : undefined,
          type,
        ),
      ),
    [codebook],
  );
}

/**
 * What the prompt asks, as the researcher has set it up so far: for each
 * focal node type, the node types that its nodes are asked about, with a
 * warning about any node type of the stage that the prompt leaves out.
 */
function OneToManyPromptSummary({
  verdict,
}: Readonly<{ verdict: OneToManyPromptVerdict }>) {
  const intl = useAppIntl();
  const namesOf = useNodeTypeNames();
  const removeAfterConsideration =
    useStageValue('behaviours.removeAfterConsideration') === true;

  const lines = verdict.asked.filter(({ listed }) => listed.length > 0);
  if (!verdict.chosen || lines.length === 0) return null;
  const leftOut = namesOf(verdict.leftOut);

  return (
    <>
      <Alert variant="default">
        <AlertTitle>{intl.formatMessage(messages.summaryTitle)}</AlertTitle>
        <AlertDescription>
          <ul>
            {lines.map(({ focalType, listed }) => (
              <li key={focalType}>
                {intl.formatMessage(messages.summaryLine, {
                  focalType: namesOf([focalType]).join(''),
                  listedTypes: intl.formatList(namesOf(listed)),
                })}
              </li>
            ))}
          </ul>
        </AlertDescription>
      </Alert>
      {leftOut.length > 0 && (
        <Alert variant="warning">
          <AlertDescription>
            {intl.formatMessage(messages.summaryLeftOut, {
              count: leftOut.length,
              nodeTypes: intl.formatList(leftOut),
            })}
          </AlertDescription>
        </Alert>
      )}
      {verdict.pairsAskedTwice && !removeAfterConsideration && (
        <Alert variant="info">
          <AlertDescription>
            {intl.formatMessage(messages.summaryAskedTwice, {
              removeLabel: intl.formatMessage(
                removeAfterConsiderationMessages.removeLabel,
              ),
              sectionTitle: intl.formatMessage(
                removeAfterConsiderationMessages.title,
              ),
            })}
          </AlertDescription>
        </Alert>
      )}
    </>
  );
}

/**
 * The errors that the verdict on a prompt puts on its fields, each as a
 * message error so that it is shown in the language of the moment.
 */
function verdictErrors(
  verdict: OneToManyPromptVerdict,
  stageNodeTypes: readonly string[],
  namesOf: (types: readonly string[]) => string[],
): Readonly<{
  edgeType?: string;
  focalTypes?: string;
  focalRole?: string;
}> {
  const list = (types: readonly string[]) => ({ list: namesOf(types) });

  const edgeType = !verdict.edgeTypeConnectsNothing
    ? undefined
    : stageNodeTypes.length === 1
      ? createMessageError(messages.edgeTypeConnectsNothingOneType, {
          nodeType: namesOf(stageNodeTypes).join(''),
        })
      : createMessageError(messages.edgeTypeConnectsNothingSeveralTypes);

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
          : problem.kind === 'connectsNothing'
            ? createMessageError(messages.focalTypesConnectNothing, {
                count: problem.types.length,
                nodeTypes: list(problem.types),
              })
            : createMessageError(messages.focalTypesSeparatePrompts, {
                fromTypes: list(problem.sourceOnly),
                toTypes: list(problem.targetOnly),
              });

  const roleTypes = verdict.roleProblem;
  const focalRole =
    roleTypes === undefined
      ? undefined
      : createMessageError(
          verdict.workingRoles.includes('target')
            ? messages.directionFromFocalProblem
            : messages.directionToFocalProblem,
          { count: roleTypes.length, nodeTypes: list(roleTypes) },
        );

  return { edgeType, focalTypes, focalRole };
}

/**
 * One One-to-Many Dyad Census question: what to ask, what an affirmative
 * answer creates, whose nodes take turns as the focal node, which way the
 * edges point when their type is directed, and the two orders the nodes are
 * met in.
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
  const createEdge =
    typeof values.createEdge === 'string' && values.createEdge !== ''
      ? values.createEdge
      : undefined;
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
  const namesOf = useNodeTypeNames();
  const errors = verdictErrors(verdict, stageNodeTypes, namesOf);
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
  const focalRoleValidation = useMemo(
    () => ({
      custom: messageRuleValidation([() => latestErrors().focalRole]),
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
  useEffect(
    () => showErrors(FOCAL_ROLE_FIELD, errors.focalRole),
    [errors.focalRole, showErrors],
  );

  // When only one direction works for every focal type, it is chosen for the
  // researcher; the field stays, so that the choice is visible.
  const onlyRole =
    verdict.directed && verdict.workingRoles.length === 1
      ? verdict.workingRoles[0]
      : undefined;
  const latestRole = useLatest(focalRole);
  useEffect(() => {
    if (onlyRole === undefined || storeApi === undefined) return;
    if (latestRole() === onlyRole) return;
    storeApi.getState().setFieldValue(FOCAL_ROLE_FIELD, onlyRole);
  }, [latestRole, onlyRole, storeApi]);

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
        getListedNodeTypes(codebook, createEdge, type, stageNodeTypes, 'source')
          .length > 0 ||
        getListedNodeTypes(codebook, createEdge, type, stageNodeTypes, 'target')
          .length > 0,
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

  const focalSortTypes = verdict.asked.map(({ focalType }) => focalType);
  const listedTypes = new Set(verdict.asked.flatMap(({ listed }) => listed));
  const listedSortTypes = stageNodeTypes.filter((type) =>
    listedTypes.has(type),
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
        {verdict.directed && (
          <Field<typeof RadioGroupField>
            name={FOCAL_ROLE_FIELD}
            label={intl.formatMessage(messages.directionLabel)}
            hint={intl.formatMessage(messages.directionHint)}
            component={RadioGroupField}
            options={directionOptions}
            initialValue={focalRoleOf(item[FOCAL_ROLE_FIELD])}
            {...focalRoleValidation}
          />
        )}
        <OneToManyPromptSummary verdict={verdict} />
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
        nodeTypes={focalSortTypes.length > 0 ? focalSortTypes : stageNodeTypes}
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
          listedSortTypes.length > 0 ? listedSortTypes : stageNodeTypes
        }
        typed
        disabled={createEdge === undefined}
        committedRules={item.binSortOrder}
      />
    </>
  );
}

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
  const namesOf = useNodeTypeNames();

  /**
   * The saved shape of a prompt: focal node types only on a stage with
   * several node types, and a focal role only when it is the target of a
   * directed edge type.
   */
  const collapseRow = useCallback(
    (row: unknown): unknown => {
      if (!isRecord(row)) return row;
      const {
        [FOCAL_ROLE_FIELD]: focalRole,
        [FOCAL_TYPES_FIELD]: focalTypes,
        ...rest
      } = row;
      const createEdge = rest[CREATE_EDGE_FIELD];
      const keepFocalRole =
        focalRole === 'target' &&
        typeof createEdge === 'string' &&
        isDirectedEdgeType(codebook, createEdge);
      const keptFocalTypes = severalTypes ? stringsOf(focalTypes) : undefined;
      return {
        ...rest,
        ...(keptFocalTypes === undefined
          ? {}
          : { [FOCAL_TYPES_FIELD]: keptFocalTypes }),
        ...(keepFocalRole ? { [FOCAL_ROLE_FIELD]: 'target' } : {}),
      };
    },
    [codebook, severalTypes],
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
      const verdict = judgeOneToManyPrompt({
        codebook,
        edgeType: typeof createEdge === 'string' ? createEdge : undefined,
        stageNodeTypes,
        focalTypes: severalTypes
          ? (stringsOf(row[FOCAL_TYPES_FIELD]) ?? stageNodeTypes)
          : undefined,
        focalRole: focalRoleOf(row[FOCAL_ROLE_FIELD]),
      });
      const errors = verdictErrors(verdict, stageNodeTypes, namesOf);
      if (errors.edgeType !== undefined && missing === undefined) {
        fieldErrors[CREATE_EDGE_FIELD] = [errors.edgeType];
      }
      if (errors.focalTypes !== undefined) {
        fieldErrors[FOCAL_TYPES_FIELD] = [errors.focalTypes];
      }
      if (errors.focalRole !== undefined) {
        fieldErrors[FOCAL_ROLE_FIELD] = [errors.focalRole];
      }
      return Object.keys(fieldErrors).length === 0
        ? { row }
        : { refused: { fieldErrors } };
    },
    [codebook, namesOf, severalTypes, stageNodeTypes],
  );

  return (
    <PromptsSection
      PromptEditor={OneToManyDyadCensusPromptEditor}
      PromptPreview={PromptTextPreview}
      beforeSave={beforeSave}
      collapseRow={collapseRow}
    />
  );
}
