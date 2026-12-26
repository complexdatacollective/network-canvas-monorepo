import { useCallback, useEffect, useMemo, useRef } from 'react';

import { createMessageError, defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Alert, AlertDescription, AlertTitle } from '@codaco/fresco-ui/Alert';
import Field from '@codaco/fresco-ui/form/Field/Field';
import useFormStore from '@codaco/fresco-ui/form/hooks/useFormStore';
import { useFormValue } from '@codaco/fresco-ui/form/hooks/useFormValue';
import Section from '@codaco/fresco-ui/Section';
import { asLocalizedString } from '@codaco/protocol-builder-core/operations/localizedStrings';
import { tieStrengthCensusPromptSchema } from '@codaco/protocol-validation';
import type { VariableType } from '@codaco/protocol-validation';

import {
  attributeChoices,
  markCrossClassUses,
  markInterfaceOwned,
  onlyTypeReason,
} from '../../../codebook/attributeAvailability.ts';
import {
  buildExclusiveVariableSlotMap,
  buildVariableRoleMap,
  hasValidatedUse,
  interfaceOwnedPickIssue,
} from '../../../codebook/variableRoles.ts';
import CensusNodeTypesField from '../../../fields/CensusNodeTypesField.tsx';
import { LocalizedRichTextField } from '../../../fields/LocalizedStringField.tsx';
import { PromptTextField } from '../../../fields/PromptTextField.tsx';
import VariablePickerField from '../../../fields/VariablePickerField.tsx';
import {
  crossClassPickIssue,
  validatedElsewhereMessage,
} from '../../../form/arrayFields/crossClassPick.ts';
import type {
  RowEditorProps,
  RowSaveContext,
  RowSaveOutcome,
  RowValues,
} from '../../../form/rowDialog.tsx';
import { useStageEditorForm } from '../../../form/stageEditorContext.ts';
import { markdownTextShapeAt } from '../../../localization/textShape.ts';
import { variablesForSubject } from '../../../protocol-context.ts';
import { useRowValue } from '../../../sections/AttributeCodebookControls.tsx';
import AttributeValueFields, {
  attributeOptionsFieldFor,
} from '../../../sections/AttributeValueFields.tsx';
import { useCreateAttributeForSlot } from '../../../sections/create-variable/useCreateAttributeForSlot.ts';
import PromptsSection from '../../../sections/PromptsSection.tsx';
import { useOptionsRowCommit } from '../../../sections/useOptionsRowCommit.ts';
import { useProtocolContext } from '../../../state/protocolContext.ts';
import { censusMessages } from '../../dyad-census/sections/censusMessages.ts';
import {
  NODE_TYPES_FIELD,
  nodeTypesOf,
  useNewPromptNodeTypes,
} from '../../dyad-census/sections/censusNodeTypes.ts';
import {
  CensusPromptPreview,
  DyadCensusPairs,
} from '../../dyad-census/sections/DyadCensusPairs.tsx';
import EdgeTypeSection, {
  CREATE_EDGE_FIELD,
  edgeSubjectOf,
  missingEdgeTypeIssue,
  unusableEdgeTypeIssue,
} from '../../dyad-census/sections/EdgeTypeSection.tsx';
import {
  knownEdgeType,
  useCensusPairs,
} from '../../dyad-census/sections/useCensusPairs.ts';
import { useEntityTypeNames } from '../../one-to-many-dyad-census/sections/useEntityTypeNames.ts';

const DECLINE_SHAPE = markdownTextShapeAt(tieStrengthCensusPromptSchema, [
  'negativeLabel',
]);

const SCALE_FIELD = 'edgeVariable';
const DECLINE_FIELD = 'negativeLabel';

/** The strength is a point on a scale, so only an ordinal attribute holds it. */
const SCALE_TYPE = 'ordinal' as const satisfies VariableType;

/**
 * How many points the scale itself can carry. The decline answer is drawn
 * beside them and is not counted: it is not one of the attribute's values, so
 * counting it would make the warning speak about a control it cannot see.
 * Architect counts the same way, though its wording claims otherwise.
 */
const SCALE_LIMIT = 5;

/** What only a Tie-Strength Census says; the shared words are in `censusMessages`. */
export const tieStrengthPromptMessages = defineMessages({
  placeholder: {
    id: 'protocolBuilder.censusPrompts.tieStrengthPlaceholder',
    defaultMessage: 'Enter text for the prompt here...',
    description:
      'Placeholder shown in the empty box where a researcher writes a Tie-Strength Census prompt. The trailing dots are an ellipsis written as three full stops.',
  },
  promptTextDescription: {
    id: 'protocolBuilder.censusPrompts.tieStrengthPromptTextDescription',
    defaultMessage:
      'Explain the relationship participants should evaluate for each pair.',
    description:
      'Description of the group holding the question one Tie-Strength Census prompt shows the participant.',
  },
  promptTextHint: {
    id: 'protocolBuilder.censusPrompts.tieStrengthPromptTextHint',
    defaultMessage:
      'Refer clearly to the two nodes shown. Phrase the prompt so that every point of the scale is a sensible answer, and so is the decline response, which participants choose to say that the two nodes are not connected. To show the labels of the two nodes in the prompt, open the Insert menu and choose Attribute, then “First node: label” or “Second node: label”.',
    description:
      'Guidance under the box where a researcher writes a Tie-Strength Census prompt, saying what the question has to name and what answers it has to suit: the points of the scale set by the response attribute, and the decline response that the participant uses to say the two nodes are not connected. A node is one entity in the network, which may not be a person. “Insert” is the label of a button in the toolbar, whose menu contains “Attribute”; each must match its own translation. The two quoted names are entries in the list that Attribute opens, and must match those entries’ own translations.',
  },
  edgeLabel: {
    id: 'protocolBuilder.censusPrompts.tieStrengthEdgeLabel',
    defaultMessage: 'Edge type',
    description:
      'Label of the control that picks which kind of connection a Tie-Strength Census prompt rates. Architect names this control differently here than in the two censuses whose answer is a yes or a no.',
  },
  responseTitle: {
    id: 'protocolBuilder.censusPrompts.tieStrengthResponseTitle',
    defaultMessage: 'Tie-strength response',
    description:
      'Heading of the group in a tie-strength prompt’s dialog holding everything an affirmative answer creates. Also names the group to assistive technology.',
  },
  responseDescription: {
    id: 'protocolBuilder.censusPrompts.tieStrengthResponseDescription',
    defaultMessage:
      'Configure the edge and ordinal value created by an affirmative response.',
    description:
      'Description of the tie-strength response group. An ordinal value is one point of a scale the participant answers on.',
  },
  edgeTitle: {
    id: 'protocolBuilder.censusPrompts.tieStrengthEdgeTitle',
    defaultMessage: 'Edge creation',
    description:
      'Heading of the group that says which kind of connection the participant’s answer on the scale describes.',
  },
  edgeDescription: {
    id: 'protocolBuilder.censusPrompts.tieStrengthEdgeDescription',
    defaultMessage: 'Choose the edge type created between the two nodes.',
    description:
      'Description of the group that says what answering on the scale records between the two people a Tie-Strength Census prompt asked about.',
  },
  edgeHint: {
    id: 'protocolBuilder.censusPrompts.tieStrengthEdgeHint',
    defaultMessage:
      'Select or create the edge type before configuring its ordinal attribute.',
    description:
      'Guidance under the control that picks what answering on the scale records between the two people a Tie-Strength Census prompt asked about.',
  },
  edgeRequired: {
    id: 'protocolBuilder.censusPrompts.tieStrengthEdgeRequired',
    defaultMessage: 'Choose the type of connection this prompt creates.',
    description:
      'Refusal shown when a researcher saves a Tie-Strength Census prompt without saying what an answer on the scale records.',
  },
  scaleTitle: {
    id: 'protocolBuilder.censusPrompts.tieStrengthScaleTitle',
    defaultMessage: 'Response attribute',
    description:
      'Heading of the group that picks the attribute whose ordered values the participant answers on — the points running from least to most.',
  },
  scaleDescription: {
    id: 'protocolBuilder.censusPrompts.tieStrengthScaleDescription',
    defaultMessage:
      'Choose the ordinal attribute whose options participants use to rate the relationship.',
    description:
      'Description of the group that picks the attribute whose ordered values are the points of the scale. The attribute belongs to the connection this prompt creates, not to either person.',
  },
  scaleLabel: {
    id: 'protocolBuilder.censusPrompts.tieStrengthScaleLabel',
    defaultMessage: 'Ordinal attribute',
    description:
      'Label of the control that picks which attribute of the connection holds the participant’s answer. An attribute is one thing an interview records.',
  },
  scaleRequired: {
    id: 'protocolBuilder.censusPrompts.tieStrengthScaleRequired',
    defaultMessage: 'Choose the attribute the participant answers on.',
    description:
      'Refusal shown when a researcher saves a Tie-Strength Census prompt without saying which attribute holds the strength.',
  },
  scaleEmpty: {
    id: 'protocolBuilder.censusPrompts.tieStrengthScaleEmpty',
    defaultMessage:
      'This connection type has no ordinal attributes yet. Create one to say what the scale is.',
    description:
      'Shown in place of the attribute picker’s options when the kind of connection this prompt creates has no attribute whose answers run in an order.',
  },
  scaleCreateLabel: {
    id: 'protocolBuilder.censusPrompts.tieStrengthScaleCreateLabel',
    defaultMessage: 'Create a new attribute',
    description:
      'Names the act of inventing the attribute whose ordered values become the points of the scale, and titles the codebook editor the attribute picker’s create row opens for it.',
  },
  scaleGoneRefusal: {
    id: 'protocolBuilder.censusPrompts.tieStrengthScaleGoneRefusal',
    defaultMessage:
      'This attribute can no longer be the scale for this connection. Choose another one.',
    description:
      'Refusal shown on the attribute picker when a researcher saves a Tie-Strength Census prompt whose scale has been deleted from the codebook, moved to another kind of answer, or belongs to a different connection type.',
  },
  scaleLimitTitle: {
    id: 'protocolBuilder.censusPrompts.tieStrengthScaleLimitTitle',
    defaultMessage: 'More answers than fit on one screen',
    description:
      'Heading of the warning shown when the attribute a Tie-Strength Census prompt uses offers more values than the interview screen can draw as points on its scale.',
  },
  scaleLimitDescription: {
    id: 'protocolBuilder.censusPrompts.tieStrengthScaleLimitDescription',
    defaultMessage:
      'This interface is designed for up to five points on the scale, with the decline answer beside them. Beyond that they become hard to read and hard to tap, which costs data quality.',
    description:
      'Body of the warning shown when a Tie-Strength Census prompt would draw more points on its scale than its interview screen is designed for. The decline answer is the extra control the participant uses to say the two people are not connected.',
  },
  declineTitle: {
    id: 'protocolBuilder.censusPrompts.tieStrengthDeclineTitle',
    defaultMessage: 'Decline response',
    description:
      'Heading of the group holding the words the participant chooses to say the two people in front of them are not connected.',
  },
  declineDescription: {
    id: 'protocolBuilder.censusPrompts.tieStrengthDeclineDescription',
    defaultMessage: 'Set the option participants use to decline edge creation.',
    description:
      'Description of the group holding the words the participant chooses to say the two people in front of them are not connected.',
  },
  declineLabel: {
    id: 'protocolBuilder.censusPrompts.tieStrengthDeclineLabel',
    defaultMessage: 'Decline option',
    description:
      'Label of the box a researcher writes the words the participant chooses to say the two people are not connected into.',
  },
  declineHint: {
    id: 'protocolBuilder.censusPrompts.tieStrengthDeclineHint',
    defaultMessage: 'This option appears on the far right of the screen.',
    description:
      'Guidance under the box a researcher writes the decline answer into, saying where the participant sees it and what choosing it does.',
  },
  declinePlaceholder: {
    id: 'protocolBuilder.censusPrompts.tieStrengthDeclinePlaceholder',
    defaultMessage: 'Enter text for the negative label here...',
    description:
      'Placeholder shown in the empty box where a researcher writes the decline answer. The trailing dots are an ellipsis written as three full stops.',
  },
  declineRequired: {
    id: 'protocolBuilder.censusPrompts.tieStrengthDeclineRequired',
    defaultMessage: 'Write how the participant says there is no connection.',
    description:
      'Refusal shown when a researcher saves a Tie-Strength Census prompt without wording for the decline answer.',
  },
});

const SCALE_GONE = createMessageError(
  tieStrengthPromptMessages.scaleGoneRefusal,
);

const asString = (value: unknown): string | undefined =>
  typeof value === 'string' ? value : undefined;

/**
 * Throws the scale away when the connection it describes changes.
 *
 * `edgeVariable` names an attribute OF `createEdge`, so a prompt keeping its
 * scale across a change of connection type names an attribute the new type
 * does not have. Nothing downstream can explain that: the picker can only say
 * a stale pick is not available here, never that it belongs to the type the
 * researcher just moved away from.
 *
 * An effect rather than an `onChange`, because a caller's `onChange` on a
 * Fresco field REPLACES the store's own write rather than running beside it.
 * The connection type ARRIVING is not a change: a prompt opened on a saved row
 * begins with nothing here, and clearing on that first value would throw the
 * saved scale away the moment the researcher opened the prompt to read it.
 */
function useClearScaleOnConnectionChange(createEdge: unknown): void {
  const clearValue = useFormStore((state) => state.clearValue);
  const seenEdge = useRef(createEdge);

  useEffect(() => {
    const previous = seenEdge.current;
    seenEdge.current = createEdge;
    if (previous === undefined || previous === '' || previous === createEdge) {
      return;
    }
    clearValue(SCALE_FIELD);
  }, [clearValue, createEdge]);
}

/**
 * The attribute of this connection type whose ordered values are the scale.
 *
 * An UNVALIDATED writer: the participant taps one of the values and it is
 * written straight onto the connection. So the pool drops any attribute a form
 * elsewhere validates, and any one an interface derives for itself —
 * re-offering what this prompt already saved is never a new contradiction,
 * which is what the committed pick escapes.
 */
function ScaleField({
  committed,
}: Readonly<{ committed: string | undefined }>) {
  const intl = useAppIntl();
  const { identity } = useStageEditorForm();
  const protocolContext = useProtocolContext();
  const setFieldValue = useFormStore((state) => state.setFieldValue);
  const { createEdge, edgeVariable } = useFormValue([
    CREATE_EDGE_FIELD,
    SCALE_FIELD,
  ] as const);
  const subject = useMemo(() => edgeSubjectOf(createEdge), [createEdge]);
  const { createProps, editor } = useCreateAttributeForSlot({
    subject,
    variableType: SCALE_TYPE,
    title: intl.formatMessage(tieStrengthPromptMessages.scaleCreateLabel),
    onCreated: (variableId) => setFieldValue(SCALE_FIELD, variableId),
  });
  const picked = asString(edgeVariable) ?? committed;

  const allVariables = useMemo(
    () =>
      subject === undefined
        ? {}
        : variablesForSubject(protocolContext, subject),
    [protocolContext, subject],
  );

  const options = useMemo(() => {
    if (subject === undefined) return [];
    // The role map excludes the stage being edited: this form's own unsaved
    // prompts are the authority on what this stage writes, and the saved copy
    // of them is stale the moment editing begins.
    const roleMap = buildVariableRoleMap(protocolContext, identity.id);
    const pool = attributeChoices(
      allVariables,
      (type) => type === SCALE_TYPE,
      onlyTypeReason(intl, SCALE_TYPE),
    );
    return markCrossClassUses(
      roleMap,
      subject,
      markInterfaceOwned(
        buildExclusiveVariableSlotMap(protocolContext),
        subject,
        pool,
        intl,
        picked,
      ),
      'unvalidated',
      intl,
      picked,
    );
  }, [allVariables, identity.id, intl, picked, protocolContext, subject]);

  // The list the researcher is LOOKING at. The points are edited inline in
  // this dialog and saving closes it, so a warning counted from the stored
  // list would appear only once they can no longer see the list it is about —
  // which is after the decision it exists to inform.
  //
  // The codebook's own list stands in wherever there is no control holding
  // one: an attribute whose values another interface owns is shown read-only,
  // and a collaborator adding a sixth still changes what this stage draws.
  const pickedVariable =
    picked === undefined ? undefined : allVariables[picked];
  const draftedPoints = useRowValue(attributeOptionsFieldFor(SCALE_FIELD));
  const valueCount = Array.isArray(draftedPoints)
    ? draftedPoints.length
    : pickedVariable?.type === SCALE_TYPE
      ? pickedVariable.options.length
      : 0;

  // An attribute whose VALUES another interface owns is still a legitimate
  // scale — a family pedigree's relationship kinds, say — but its points are
  // that interface's to decide, so they are shown rather than offered for
  // editing.

  // The scale belongs to the connection, so there is nothing to choose from
  // until the connection type is known — and it is that type's own attributes
  // that are offered, never the person's.
  if (subject === undefined) return null;

  return (
    <Section
      title={intl.formatMessage(tieStrengthPromptMessages.scaleTitle)}
      description={intl.formatMessage(
        tieStrengthPromptMessages.scaleDescription,
      )}
    >
      <Field<typeof VariablePickerField>
        name={SCALE_FIELD}
        component={VariablePickerField}
        label={intl.formatMessage(tieStrengthPromptMessages.scaleLabel)}
        options={options}
        emptyMessage={intl.formatMessage(tieStrengthPromptMessages.scaleEmpty)}
        initialValue={committed}
        required={intl.formatMessage(tieStrengthPromptMessages.scaleRequired)}
        {...createProps}
      />
      {/*
        The create row escalates to the codebook's own attribute editor rather
        than creating from the typed name: an ordinal attribute IS its list of
        ordered values, and the schema refuses one with fewer than two.
      */}
      {editor}
      <AttributeValueFields
        subject={subject}
        variableId={picked}
        optionsField={attributeOptionsFieldFor(SCALE_FIELD)}
      />
      {valueCount > SCALE_LIMIT && (
        <Alert variant="warning" className="mt-6">
          <AlertTitle>
            {intl.formatMessage(tieStrengthPromptMessages.scaleLimitTitle)}
          </AlertTitle>
          <AlertDescription>
            {intl.formatMessage(
              tieStrengthPromptMessages.scaleLimitDescription,
            )}
          </AlertDescription>
        </Alert>
      )}
    </Section>
  );
}

/**
 * One Tie-Strength Census question: what to ask, what an answer connects, how
 * strong that connection is said to be, and how the participant says there is
 * none.
 */
function TieStrengthCensusPromptEditor({ item }: RowEditorProps) {
  const intl = useAppIntl();
  const { codebook } = useProtocolContext();
  const names = useEntityTypeNames();
  const { createEdge, nodeTypes: nodeTypesValue } = useFormValue([
    CREATE_EDGE_FIELD,
    NODE_TYPES_FIELD,
  ] as const);
  // Until the fields register, the form has no values, so the first render
  // reads the prompt being edited.
  const edgeType = knownEdgeType(
    codebook,
    createEdge ?? item[CREATE_EDGE_FIELD],
  );
  const nodeTypes = nodeTypesOf(nodeTypesValue ?? item[NODE_TYPES_FIELD]);
  const pairs = useCensusPairs(edgeType, nodeTypes);

  useClearScaleOnConnectionChange(createEdge);

  return (
    <>
      <PromptTextField
        item={item}
        placeholder={intl.formatMessage(tieStrengthPromptMessages.placeholder)}
        title={intl.formatMessage(censusMessages.promptTextTitle)}
        description={intl.formatMessage(
          tieStrengthPromptMessages.promptTextDescription,
        )}
        hint={intl.formatMessage(tieStrengthPromptMessages.promptTextHint)}
      />
      <Section
        title={intl.formatMessage(tieStrengthPromptMessages.responseTitle)}
        description={intl.formatMessage(
          tieStrengthPromptMessages.responseDescription,
        )}
      >
        <Section
          title={intl.formatMessage(tieStrengthPromptMessages.edgeTitle)}
          description={intl.formatMessage(
            tieStrengthPromptMessages.edgeDescription,
          )}
        >
          <EdgeTypeSection
            label={intl.formatMessage(tieStrengthPromptMessages.edgeLabel)}
            hint={intl.formatMessage(tieStrengthPromptMessages.edgeHint)}
            requiredMessage={intl.formatMessage(
              tieStrengthPromptMessages.edgeRequired,
            )}
            nodeTypes={nodeTypes}
          />
          <CensusNodeTypesField
            item={item}
            edgeType={edgeType}
            chosen={nodeTypes}
            names={names}
          />
          {edgeType !== undefined && pairs !== undefined && (
            <DyadCensusPairs
              pairs={pairs}
              nodeTypes={nodeTypes}
              edgeType={edgeType}
              names={names}
            />
          )}
        </Section>
        <ScaleField committed={asString(item[SCALE_FIELD])} />
        <Section
          title={intl.formatMessage(tieStrengthPromptMessages.declineTitle)}
          description={intl.formatMessage(
            tieStrengthPromptMessages.declineDescription,
          )}
        >
          <Field<typeof LocalizedRichTextField>
            name={DECLINE_FIELD}
            component={LocalizedRichTextField}
            shape={DECLINE_SHAPE}
            dynamicValues="prompt"
            label={intl.formatMessage(tieStrengthPromptMessages.declineLabel)}
            hint={intl.formatMessage(tieStrengthPromptMessages.declineHint)}
            placeholder={intl.formatMessage(
              tieStrengthPromptMessages.declinePlaceholder,
            )}
            initialValue={asLocalizedString(item[DECLINE_FIELD])}
            required={intl.formatMessage(
              tieStrengthPromptMessages.declineRequired,
            )}
          />
        </Section>
      </Section>
    </>
  );
}

const PROMPT_NODE_TYPE_KEYS = [NODE_TYPES_FIELD];

/**
 * The questions a Tie-Strength Census asks about every pair of people.
 *
 * Two codebook picks per prompt, both the CONNECTION's rather than the stage
 * subject's: the type of connection the answer records, and the attribute of
 * that type whose ordered values the participant answers on.
 */
export default function TieStrengthCensusPromptsSection() {
  const { identity } = useStageEditorForm();
  const protocolContext = useProtocolContext();
  const names = useEntityTypeNames();
  const newPrompt = useNewPromptNodeTypes(PROMPT_NODE_TYPE_KEYS);

  /**
   * The refusals a Tie-Strength prompt can earn that no control can raise for
   * itself, all of them about a pick on offer only because blanking it would
   * hide the reference the researcher has to repair.
   *
   * The connection type is asked about first: the scale hangs off it, so with
   * the type gone there is no codebook to judge the attribute against. A type
   * that cannot connect any two of the prompt's node types is refused as well,
   * because the participant would not be asked about any pair of nodes.
   */
  const scaleOptions = useOptionsRowCommit(SCALE_FIELD, (row) =>
    edgeSubjectOf(row[CREATE_EDGE_FIELD]),
  );
  const beforeSave = useCallback(
    async (
      row: RowValues,
      context: RowSaveContext,
    ): Promise<RowSaveOutcome> => {
      const edgeIssue =
        missingEdgeTypeIssue(
          protocolContext.codebook.edge ?? {},
          row[CREATE_EDGE_FIELD],
        ) ??
        unusableEdgeTypeIssue(
          protocolContext.codebook,
          row[CREATE_EDGE_FIELD],
          nodeTypesOf(row[NODE_TYPES_FIELD]),
          names,
        );
      if (edgeIssue !== undefined) {
        return {
          refused: { fieldErrors: { [CREATE_EDGE_FIELD]: [edgeIssue] } },
        };
      }

      const subject = edgeSubjectOf(row[CREATE_EDGE_FIELD]);
      const variableId = asString(row[SCALE_FIELD]) ?? '';
      if (subject === undefined || variableId === '') return { row };

      const allVariables = variablesForSubject(protocolContext, subject);
      // Deleted, or moved to a kind of answer the scale cannot draw. No escape
      // for a pick this edit did not change: the reference is unusable however
      // it got there.
      if (allVariables[variableId]?.type !== SCALE_TYPE) {
        return { refused: { fieldErrors: { [SCALE_FIELD]: [SCALE_GONE] } } };
      }

      const roleMap = buildVariableRoleMap(protocolContext, identity.id);
      const conflict = crossClassPickIssue({
        variableId,
        originalVariableId: asString(context.openedOn[SCALE_FIELD]) ?? '',
        hasConflictingUse: (candidate) =>
          hasValidatedUse(roleMap, subject, candidate),
        allVariables,
        message: validatedElsewhereMessage,
      });
      if (conflict !== undefined) {
        return { refused: { fieldErrors: { [SCALE_FIELD]: [conflict] } } };
      }

      // And an attribute another interface derives for itself, which has NO
      // unchanged-pick escape: re-saving such a prompt would go on overwriting
      // the value that interface computes.
      const owned = interfaceOwnedPickIssue(
        buildExclusiveVariableSlotMap(protocolContext),
        subject,
        variableId,
      );
      if (owned !== undefined) {
        return { refused: { fieldErrors: { [SCALE_FIELD]: [owned] } } };
      }

      // Last, because the response options are the picked attribute's: a
      // prompt refused for naming an attribute it cannot scale has no list to
      // write anywhere.
      return await scaleOptions.commit(row, context);
    },
    [identity.id, names, protocolContext, scaleOptions],
  );

  return (
    <PromptsSection
      PromptEditor={TieStrengthCensusPromptEditor}
      PromptPreview={CensusPromptPreview}
      beforeSave={beforeSave}
      expand={scaleOptions.expand}
      itemTemplate={newPrompt}
      requiresSubject={false}
    />
  );
}
