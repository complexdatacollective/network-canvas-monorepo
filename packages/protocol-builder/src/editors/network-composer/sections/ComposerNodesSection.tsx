import { useCallback, useMemo } from 'react';

import { useAppIntl } from '@codaco/app-i18n/react';
import { Alert, AlertDescription } from '@codaco/fresco-ui/Alert';
import { Badge } from '@codaco/fresco-ui/Badge';
import Field from '@codaco/fresco-ui/form/Field/Field';
import UnconnectedField from '@codaco/fresco-ui/form/Field/UnconnectedField';
import ArrayField from '@codaco/fresco-ui/form/fields/ArrayField/ArrayField';
import { useFormValue } from '@codaco/fresco-ui/form/hooks/useFormValue';
import { messageRuleValidation } from '@codaco/fresco-ui/form/validation/helpers';
import Section from '@codaco/fresco-ui/Section';
import { asLocalizedString } from '@codaco/protocol-builder-core/operations/localizedStrings';

import {
  attributeAvailabilityMessages,
  markListed,
} from '../../../codebook/attributeAvailability.ts';
import CodebookVariableValidationSection from '../../../codebook/validation/CodebookVariableValidationSection.tsx';
import {
  buildVariableRoleMap,
  hasConflictingUse,
} from '../../../codebook/variableRoles.ts';
import {
  crossClassConflictMessage,
  variableDisplayName,
} from '../../../codebook/variableValidation.ts';
import { EntitySubjectPickerField } from '../../../fields/EntityTypePickerField.tsx';
import { LocalizedInputField } from '../../../fields/LocalizedStringField.tsx';
import VariablePickerField from '../../../fields/VariablePickerField.tsx';
import {
  RowDialog,
  RowList,
  RowListItem,
  rowId,
  rowsOf,
  rowTemplate,
  type RowEditorProps,
  type RowListConfig,
  type RowPreviewProps,
  type RowSaveContext,
  type RowSaveOutcome,
  type RowValues,
} from '../../../form/rowDialog.tsx';
import { useStageEditorForm } from '../../../form/stageEditorContext.ts';
import { useStageValue } from '../../../form/stageFormHooks.ts';
import { localizedFromText } from '../../../localization/localizedText.ts';
import {
  useLocalizedText,
  useProtocolLocalization,
} from '../../../localization/ProtocolLocalization.tsx';
import {
  type AttributeSubject,
  variablesForSubject,
} from '../../../protocol-context.ts';
import BuilderSection from '../../../sections/BuilderSection.tsx';
import {
  TEXT_TYPE,
  TEXT_TYPES,
  useVariableChoices,
} from '../../../sections/canvas/codebookChoices.ts';
import { asText } from '../../../sections/canvas/rowValues.ts';
import { useCreateAttributeForSlot } from '../../../sections/create-variable/useCreateAttributeForSlot.ts';
import { composerFormFieldMessages } from '../../../sections/form-fields/composerFormFieldMessages.ts';
import { ComposerFormFieldsControl } from '../../../sections/form-fields/ComposerFormFields.tsx';
import { useProtocolContext } from '../../../state/protocolContext.ts';
import { useLatest } from '../../../state/useLatest.ts';
import { composerMessages as messages } from './composerMessages.ts';
import {
  connectionsWithoutPair,
  nodeEntryFields,
  nodeEntryForDialog,
  nodeEntryForStage,
  nodeEntryType,
  withNodeEntry,
  withNodeEntryFields,
} from './composerNodeEntries.ts';
import { useSetStageValue } from './useSetStageValue.ts';

const NODES_FIELD = 'nodes';
const EDGES_FIELD = 'edges';
const SUBJECT_FIELD = 'subject';
const LABEL_FIELD = 'label';
const CONVEX_HULL_FIELD = 'convexHullVariable';

/**
 * A quick-add attribute must hold a value from the moment the node exists:
 * that value is the only thing the participant gave, and a node created
 * without it has no name at all. Architect seeds the same rule here
 * (`sections/NodeConfiguration/NodeConfiguration.tsx`).
 */
const QUICK_ADD_VALIDATION = Object.freeze({ required: true });

type VariableRoleMap = ReturnType<typeof buildVariableRoleMap>;

/**
 * Why an entry's quick add may not be saved, or `undefined` while it may: it
 * is missing, or the rest of the protocol writes it around the codebook's
 * rules, which a quick add collects through.
 */
const quickAddProblem = (
  roleMap: VariableRoleMap,
  type: string,
  quickAdd: string | undefined,
  variables: Parameters<typeof variableDisplayName>[0],
  requiredMessage: string,
): string | undefined => {
  if (quickAdd === undefined) return requiredMessage;
  return hasConflictingUse(
    roleMap,
    { entity: 'node', type },
    quickAdd,
    'validated',
  )
    ? crossClassConflictMessage.validated(
        variableDisplayName(variables, quickAdd),
      )
    : undefined;
};

const typesOf = (entries: readonly RowValues[]): string[] =>
  entries.flatMap((entry) => {
    const type = nodeEntryType(entry);
    return type === undefined ? [] : [type];
  });

/**
 * The kinds of node the participant may add on this canvas, and what each one
 * asks.
 *
 * The stage's `nodes`: each entry names a node type, the words on its add
 * button, the attribute its quick-add box fills in, and the questions asked
 * about a selected node of that type. The stage's node types are its entries'
 * types, so this section is also where they are chosen; the stage has no
 * subject of its own.
 *
 * A node type is offered to one entry only. Pointing an entry at another type
 * drops its quick add, its questions and the grouping attribute, which record
 * attributes of the old type. Pointing an entry at another type, or removing
 * it, is refused when a connection type could then join no pair of the
 * stage's node types. Adding a second entry removes the grouping attribute,
 * which only a stage with one node type has.
 */
export default function ComposerNodesSection() {
  const intl = useAppIntl();
  const held = useStageValue(NODES_FIELD);
  const entries = useMemo(() => rowsOf(held), [held]);
  const edges = useStageValue(EDGES_FIELD);
  const protocolContext = useProtocolContext();
  const localization = useProtocolLocalization();
  const setStageValue = useSetStageValue();
  const nodeTypes = useMemo(() => typesOf(entries), [entries]);

  const edgeTypeNames = useCallback(
    (types: readonly string[]) =>
      intl.formatList(
        types.map(
          (type) => protocolContext.codebook.edge?.[type]?.name ?? type,
        ),
        { type: 'conjunction' },
      ),
    [intl, protocolContext],
  );

  // A connection type that already joins no pair is not a change's doing;
  // the warning below says so. A change is refused only for the connection
  // types it would leave without a pair.
  const newlyStranded = useCallback(
    (remaining: readonly string[]) => {
      const alreadyStranded = connectionsWithoutPair(
        protocolContext.codebook,
        edges,
        nodeTypes,
      );
      return connectionsWithoutPair(
        protocolContext.codebook,
        edges,
        remaining,
      ).filter((edgeType) => !alreadyStranded.includes(edgeType));
    },
    [edges, nodeTypes, protocolContext],
  );

  const rowList = useMemo<RowListConfig>(
    () => ({
      ...NODE_ENTRY_ROWS,
      beforeSave: (
        submitted: RowValues,
        context: RowSaveContext,
      ): RowSaveOutcome => {
        const type = nodeEntryType(submitted);
        if (type === undefined) return { row: submitted };
        const taken = entries.some(
          (sibling, index) =>
            index !== context.editIndex && nodeEntryType(sibling) === type,
        );
        if (taken) {
          return {
            refused: {
              fieldErrors: {
                [SUBJECT_FIELD]: intl.formatMessage(
                  messages.duplicateNodeEntryRefusal,
                ),
              },
            },
          };
        }
        const openedOn = nodeEntryType(context.openedOn);
        const retyped = openedOn !== type;
        if (retyped && context.editIndex !== undefined) {
          const remaining = typesOf(
            entries.map((entry, index) =>
              index === context.editIndex ? submitted : entry,
            ),
          );
          const stranded = newlyStranded(remaining);
          if (stranded.length > 0) {
            return {
              refused: {
                fieldErrors: {
                  [SUBJECT_FIELD]: intl.formatMessage(
                    messages.nodeEntryRetypeRefusal,
                    { connections: edgeTypeNames(stranded) },
                  ),
                },
              },
            };
          }
        }
        // A label left empty is written from the type's name, and so is one
        // left as it was while the entry was pointed at another type, because
        // those words named the old type.
        const typeName = protocolContext.codebook.node?.[type]?.name;
        const keepsLabel =
          !(
            retyped &&
            JSON.stringify(submitted[LABEL_FIELD]) ===
              JSON.stringify(context.openedOn[LABEL_FIELD])
          ) && asLocalizedString(submitted[LABEL_FIELD]) !== undefined;
        const { [LABEL_FIELD]: _label, ...unlabelled } = submitted;
        const labelled = keepsLabel
          ? submitted
          : localization === undefined || typeName === undefined
            ? unlabelled
            : {
                ...unlabelled,
                [LABEL_FIELD]: localizedFromText(localization, typeName),
              };
        if (context.editIndex === undefined && entries.length > 0) {
          setStageValue(CONVEX_HULL_FIELD, undefined);
        }
        if (!retyped) return { row: labelled };
        // The grouping attribute names an attribute of the old type.
        if (context.editIndex !== undefined) {
          setStageValue(CONVEX_HULL_FIELD, undefined);
        }
        // The quick add and the questions record attributes of the old type.
        const { quickAdd: _quickAdd, form: _form, ...repointed } = labelled;
        return { row: repointed };
      },
      refuseRemoval: (removed: RowValues) => {
        const removedType = nodeEntryType(removed);
        const stranded = newlyStranded(
          nodeTypes.filter((type) => type !== removedType),
        );
        if (stranded.length === 0) return undefined;
        return {
          title: intl.formatMessage(messages.nodeEntryRemovalRefusedTitle),
          description: intl.formatMessage(
            messages.nodeEntryRemovalRefusedDescription,
            { connections: edgeTypeNames(stranded) },
          ),
        };
      },
    }),
    [
      edgeTypeNames,
      entries,
      intl,
      localization,
      newlyStranded,
      nodeTypes,
      protocolContext,
      setStageValue,
    ],
  );

  // The quick adds are chosen below the list, outside any field of their own,
  // so the list is what refuses the save; each picker says why.
  const { identity } = useStageEditorForm();
  const roleMap = useMemo(
    () => buildVariableRoleMap(protocolContext, identity.id),
    [identity.id, protocolContext],
  );
  const judgeEntries = useLatest((value: unknown): string | undefined => {
    const failing = rowsOf(value).some((entry) => {
      const type = nodeEntryType(entry);
      if (type === undefined) return false;
      return (
        quickAddProblem(
          roleMap,
          type,
          asText(entry.quickAdd),
          variablesForSubject(protocolContext, { entity: 'node', type }),
          '',
        ) !== undefined
      );
    });
    return failing
      ? intl.formatMessage(messages.nodeEntriesQuickAddProblem)
      : undefined;
  });
  const entriesValidation = useMemo(
    () => ({
      custom: messageRuleValidation([
        (value: unknown) => judgeEntries()(value),
      ]),
    }),
    [judgeEntries],
  );

  const stranded = useMemo(
    () => connectionsWithoutPair(protocolContext.codebook, edges, nodeTypes),
    [edges, nodeTypes, protocolContext],
  );

  return (
    <BuilderSection
      sectionKey="composer-nodes"
      title={intl.formatMessage(messages.nodesTitle)}
      description={intl.formatMessage(messages.nodesDescription)}
    >
      <Section
        title={intl.formatMessage(messages.nodeEntriesSectionTitle)}
        description={intl.formatMessage(messages.nodeEntriesSectionDescription)}
      >
        <RowList config={rowList}>
          <Field<typeof ArrayField<RowValues>>
            name={NODES_FIELD}
            component={ArrayField}
            label={intl.formatMessage(messages.nodeEntriesLabel)}
            getId={rowId}
            addButtonLabel={intl.formatMessage(messages.nodeEntriesAddLabel)}
            itemLabel={messages.nodeEntryNoun}
            emptyStateMessage={intl.formatMessage(
              messages.nodeEntriesEmptyState,
            )}
            itemComponent={RowListItem}
            editorComponent={RowDialog}
            itemTemplate={rowTemplate()}
            sortable
            {...entriesValidation}
          />
        </RowList>
        {stranded.length > 0 && (
          <Alert variant="warning" className="mb-8">
            <AlertDescription>
              {intl.formatMessage(messages.connectionsWithoutPairWarning, {
                connections: edgeTypeNames(stranded),
              })}
            </AlertDescription>
          </Alert>
        )}
      </Section>
      {entries.map((entry) => {
        const type = nodeEntryType(entry);
        if (type === undefined) return null;
        return (
          <NodeEntryDetails
            // The type rather than the entry's id: the schema keeps the types
            // unique, and says nothing about entry ids.
            key={type}
            type={type}
            entry={entry}
            entries={entries}
          />
        );
      })}
    </BuilderSection>
  );
}

/**
 * The type one entry adds and the words on its add button.
 *
 * A type another entry adds cannot be chosen; the type this entry has can
 * always be, so a protocol authored elsewhere still shows what it says.
 */
function ComposerNodeEntryFields({ editIndex }: RowEditorProps) {
  const intl = useAppIntl();
  const entries = rowsOf(useStageValue(NODES_FIELD));
  const { [SUBJECT_FIELD]: subject } = useFormValue([SUBJECT_FIELD] as const);
  const ownType = nodeEntryType({ [SUBJECT_FIELD]: subject });
  const usedElsewhere = new Set(
    typesOf(entries.filter((_entry, index) => index !== editIndex)),
  );
  const unavailableReason = useLatest((typeId: string): string | undefined =>
    typeId !== ownType && usedElsewhere.has(typeId)
      ? intl.formatMessage(messages.nodeEntryTypeInUse)
      : undefined,
  );

  return (
    <Section
      title={intl.formatMessage(messages.nodeEntryButtonTitle)}
      description={intl.formatMessage(messages.nodeEntryButtonDescription)}
    >
      <Field<typeof EntitySubjectPickerField>
        name={SUBJECT_FIELD}
        component={EntitySubjectPickerField}
        entityType="node"
        label={intl.formatMessage(messages.nodeEntryTypeLabel)}
        hint={intl.formatMessage(messages.nodeEntryTypeHint)}
        required={intl.formatMessage(messages.nodeEntryTypeRequired)}
        unavailableReason={(typeId: string) => unavailableReason()(typeId)}
        editUnavailableTypes={false}
      />
      <Field<typeof LocalizedInputField>
        name={LABEL_FIELD}
        component={LocalizedInputField}
        label={intl.formatMessage(messages.nodeEntryLabelLabel)}
        hint={intl.formatMessage(messages.nodeEntryLabelHint)}
      />
    </Section>
  );
}

/**
 * How one node entry reads in the list when its dialog is closed: the words
 * on its add button, beside the node type it adds.
 */
function ComposerNodeEntryPreview({ item }: RowPreviewProps) {
  const intl = useAppIntl();
  const protocolContext = useProtocolContext();
  const localize = useLocalizedText();
  const type = nodeEntryType(item);
  const definition =
    type === undefined ? undefined : protocolContext.codebook.node?.[type];
  const label = localize(item[LABEL_FIELD]);

  if (type === undefined) {
    return <span>{intl.formatMessage(messages.nodeEntryUnnamedPreview)}</span>;
  }

  return (
    <div className="flex flex-wrap items-center gap-2.5">
      {label.text !== '' && (
        <span lang={label.lang} dir={label.dir}>
          {label.text}
        </span>
      )}
      <Badge
        tone={definition ? 'neutral' : 'warning'}
        dir={definition ? 'auto' : undefined}
        className={definition ? 'text-match-parent' : undefined}
      >
        {definition?.name ??
          intl.formatMessage(messages.nodeEntryMissingType, {
            nodeTypeId: type,
          })}
      </Badge>
    </div>
  );
}

const NODE_ENTRY_ROWS: RowListConfig = {
  expand: nodeEntryForDialog,
  normalize: nodeEntryForStage,
  Preview: ComposerNodeEntryPreview,
  Editor: ComposerNodeEntryFields,
  addTitle: messages.nodeEntryAddTitle,
  editTitle: messages.nodeEntryEditTitle,
  formId: 'composer-node-entry',
  name: NODES_FIELD,
};

/**
 * The quick-add attribute and the questions of one node entry.
 *
 * Below the list rather than inside its dialog, because the form is a list of
 * its own and a list inside a row dialog would be a dialog inside a dialog.
 * Written back through the one `nodes` value, as the connection forms write
 * back through `edges`.
 *
 * The quick add and the form collect through the codebook's rules, so
 * neither may take an attribute something writes around them: the grouping
 * attribute of the stage (when this is its only entry), or an attribute the
 * rest of the protocol writes that way.
 */
function NodeEntryDetails({
  type,
  entry,
  entries,
}: Readonly<{
  type: string;
  entry: RowValues;
  entries: readonly RowValues[];
}>) {
  const intl = useAppIntl();
  const protocolContext = useProtocolContext();
  const { identity, readOnly } = useStageEditorForm();
  const setStageValue = useSetStageValue();
  const subject = useMemo<AttributeSubject>(
    () => ({ entity: 'node', type }),
    [type],
  );
  const typeName = protocolContext.codebook.node?.[type]?.name ?? type;

  const roleMap = useMemo(
    () => buildVariableRoleMap(protocolContext, identity.id),
    [identity.id, protocolContext],
  );
  const allVariables = useMemo(
    () => variablesForSubject(protocolContext, subject),
    [protocolContext, subject],
  );

  const quickAdd = asText(entry.quickAdd);
  const hull = asText(useStageValue(CONVEX_HULL_FIELD));
  const draftUnvalidated = useMemo(
    () => (entries.length === 1 && hull !== undefined ? [hull] : []),
    [entries.length, hull],
  );

  const quickAddOffered = useVariableChoices({
    subject,
    types: TEXT_TYPES,
    writerClass: 'validated',
    ...(quickAdd === undefined ? {} : { currentValue: quickAdd }),
  });
  const draftUnvalidatedReason = intl.formatMessage(
    attributeAvailabilityMessages.draftUnvalidatedHere,
  );
  const quickAddOptions = useMemo(
    () =>
      markListed(
        quickAddOffered,
        draftUnvalidated,
        draftUnvalidatedReason,
        quickAdd,
      ),
    [draftUnvalidated, draftUnvalidatedReason, quickAdd, quickAddOffered],
  );

  const quickAddErrors = useMemo(() => {
    const problem = quickAddProblem(
      roleMap,
      type,
      quickAdd,
      allVariables,
      intl.formatMessage(messages.quickAddRequired),
    );
    return problem === undefined ? [] : [problem];
  }, [allVariables, intl, quickAdd, roleMap, type]);

  const writeEntry = useCallback(
    (change: (current: RowValues) => RowValues) => {
      setStageValue(NODES_FIELD, withNodeEntry(entries, type, change));
    },
    [entries, setStageValue, type],
  );
  const bindQuickAdd = useCallback(
    (variableId: string | undefined) =>
      writeEntry((current) => {
        if (variableId === undefined) {
          const { quickAdd: _quickAdd, ...rest } = current;
          return rest;
        }
        return { ...current, quickAdd: variableId };
      }),
    [writeEntry],
  );
  const quickAddCreate = useCreateAttributeForSlot({
    subject,
    variableType: TEXT_TYPE,
    title: intl.formatMessage(messages.quickAddCreateLabel),
    seedValidation: QUICK_ADD_VALIDATION,
    onCreated: bindQuickAdd,
  });

  return (
    <Section
      title={intl.formatMessage(messages.nodeEntryDetailsTitle, { typeName })}
      description={intl.formatMessage(messages.quickAddSectionDescription)}
    >
      <UnconnectedField<typeof VariablePickerField>
        name={`composer-node-quick-add-${type}`}
        component={VariablePickerField}
        label={intl.formatMessage(messages.quickAddLabel)}
        value={quickAdd}
        onChange={bindQuickAdd}
        options={quickAddOptions}
        emptyMessage={intl.formatMessage(messages.quickAddEmpty)}
        errors={quickAddErrors}
        showErrors={quickAddErrors.length > 0}
        disabled={readOnly}
        required
        {...quickAddCreate.createProps}
      />
      {quickAddCreate.editor}
      <CodebookVariableValidationSection
        subject={subject}
        variableId={quickAdd}
        // The field dialog of this type's form has a Validation section of
        // its own, so a screen reader names this one after its setting.
        accessibleName={
          entries.length > 1
            ? `Quick add attribute validation for ${typeName}`
            : 'Quick add attribute validation'
        }
        // Named for its type when the stage shows one for each node type.
        {...(entries.length > 1 && {
          title: intl.formatMessage(messages.quickAddValidationTitle, {
            typeName,
          }),
        })}
      />
      <ComposerFormFieldsControl
        name={`composer-node-form-${type}`}
        entity="node"
        subject={subject}
        value={nodeEntryFields(entry)}
        onChange={(fields) =>
          writeEntry((current) => withNodeEntryFields(current, fields))
        }
        draftUnvalidatedVariables={draftUnvalidated}
        label={intl.formatMessage(messages.nodeFormLabel, { typeName })}
        hint={intl.formatMessage(messages.nodeFormHint)}
        addButtonLabel={intl.formatMessage(messages.nodeFormAddLabel)}
        emptyStateMessage={intl.formatMessage(messages.nodeFormEmptyState)}
        addTitle={composerFormFieldMessages.addSubmitTitle}
        editTitle={composerFormFieldMessages.editTitle}
        formId={`composer-node-form-field-${type}`}
      />
    </Section>
  );
}
