import { useCallback, useMemo } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Alert, AlertDescription } from '@codaco/fresco-ui/Alert';
import Field from '@codaco/fresco-ui/form/Field/Field';
import RadioGroupField from '@codaco/fresco-ui/form/fields/RadioGroup';
import { useFormValue } from '@codaco/fresco-ui/form/hooks/useFormValue';
import { isDirectedEdgeType } from '@codaco/protocol-validation/edge-type-rules';

import {
  PromptTextField,
  PromptTextPreview,
} from '../../../fields/PromptTextField.tsx';
import type {
  RowEditorProps,
  RowSaveOutcome,
  RowValues,
} from '../../../form/rowDialog.tsx';
import SortRulesSection from '../../../sections/prompts/SortRulesSection.tsx';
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

/**
 * One One-to-Many Dyad Census question: what to ask, what an affirmative
 * answer creates, which way that edge points when its type is directed, and
 * the two orders the nodes are met in.
 *
 * Both orders are about the stage's node types, not the edge type: they order
 * the nodes that the participant is asked about one at a time and the nodes
 * that they choose between. A sort rule reads an attribute rather than
 * writing it, so every attribute of the stage's node types is offered,
 * including attributes that a form elsewhere collects.
 */
function OneToManyDyadCensusPromptEditor({ item }: RowEditorProps) {
  const intl = useAppIntl();
  const protocolContext = useProtocolContext();
  const { createEdge } = useFormValue([CREATE_EDGE_FIELD] as const);
  const chosenEdge = typeof createEdge === 'string' && createEdge !== '';
  const directed =
    chosenEdge && isDirectedEdgeType(protocolContext.codebook, createEdge);

  const nodeTypes = useStageNodeTypes();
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
        nodeTypes={nodeTypes}
        typed
        disabled={!chosenEdge}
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
        nodeTypes={nodeTypes}
        typed
        disabled={!chosenEdge}
        committedRules={item.binSortOrder}
      />
    </>
  );
}

/**
 * The questions a One-to-Many Dyad Census asks about one person and the group.
 *
 * A prompt that orders nobody in particular carries no sort keys at all, and
 * this section does nothing to arrange that: closing an optional group clears
 * the fields inside it, and a list of sort rules answers `undefined` rather
 * than an empty array for a list the researcher emptied — so both routes already leave
 * the prompt in the state the schema recognises.
 */
export default function OneToManyDyadCensusPromptsSection() {
  const codebook = useProtocolContext().codebook;

  /**
   * The saved shape of a prompt: a focal role only when it is the target of a
   * directed edge type.
   */
  const collapseRow = useCallback(
    (row: unknown): unknown => {
      if (!isRecord(row)) return row;
      const { [FOCAL_ROLE_FIELD]: focalRole, ...rest } = row;
      const createEdge = rest[CREATE_EDGE_FIELD];
      const keepFocalRole =
        focalRole === 'target' &&
        typeof createEdge === 'string' &&
        isDirectedEdgeType(codebook, createEdge);
      return {
        ...rest,
        ...(keepFocalRole ? { [FOCAL_ROLE_FIELD]: 'target' } : {}),
      };
    },
    [codebook],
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
      collapseRow={collapseRow}
    />
  );
}
