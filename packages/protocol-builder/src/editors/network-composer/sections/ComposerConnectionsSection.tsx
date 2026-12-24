import { useCallback, useMemo, useState } from 'react';

import { useAppIntl } from '@codaco/app-i18n/react';
import { Alert, AlertDescription } from '@codaco/fresco-ui/Alert';
import { Badge } from '@codaco/fresco-ui/Badge';
import Field from '@codaco/fresco-ui/form/Field/Field';
import ArrayField from '@codaco/fresco-ui/form/fields/ArrayField/ArrayField';
import Section from '@codaco/fresco-ui/Section';
import { asLocalizedString } from '@codaco/protocol-builder-core/operations/localizedStrings';

import type { EdgeRulesCodebook } from '../../../codebook/edgeTypeDraft.ts';
import { EntitySubjectPickerField } from '../../../fields/EntityTypePickerField.tsx';
import { LocalizedInputField } from '../../../fields/LocalizedStringField.tsx';
import {
  RowDialog,
  RowList,
  RowListItem,
  rowId,
  rowsOf,
  rowTemplate,
  type RowListConfig,
  type RowPreviewProps,
  type RowSaveContext,
  type RowSaveOutcome,
  type RowValues,
} from '../../../form/rowDialog.tsx';
import { useStageValue } from '../../../form/stageFormHooks.ts';
import { localizedFromText } from '../../../localization/localizedText.ts';
import { useProtocolLocalization } from '../../../localization/ProtocolLocalization.tsx';
import BuilderSection from '../../../sections/BuilderSection.tsx';
import { canvasMessages } from '../../../sections/canvas/canvasMessages.ts';
import { asNestedText } from '../../../sections/canvas/rowValues.ts';
import { composerFormFieldMessages } from '../../../sections/form-fields/composerFormFieldMessages.ts';
import { ComposerFormFieldsControl } from '../../../sections/form-fields/ComposerFormFields.tsx';
import { useEdgeTypeConnectionsReason } from '../../../sections/useEdgeTypeConnectionsReason.ts';
import { useStageNodeTypes } from '../../../sections/useStageSubject.ts';
import { useProtocolContext } from '../../../state/protocolContext.ts';
import { useLatest } from '../../../state/useLatest.ts';
import { composerMessages as messages } from './composerMessages.ts';
import { useSetStageValue } from './useSetStageValue.ts';

const EDGES_FIELD = 'edges';
const SUBJECT_FIELD = 'subject';
const LABEL_FIELD = 'label';

/** The connection type one entry stands for, however tolerantly it arrived. */
const typeOf = (entry: RowValues): string | undefined =>
  asNestedText(entry[SUBJECT_FIELD], 'type');

/** The questions that entry already asks, read as tolerantly as the entry. */
const fieldsOf = (entry: RowValues): RowValues[] => {
  const form = entry.form;
  if (typeof form !== 'object' || form === null) return [];
  return rowsOf(Reflect.get(form, 'fields'));
};

/**
 * The entries with one entry's questions replaced, or with the form removed
 * when it asks nothing.
 *
 * Addressed by the connection TYPE, which is the only identity the schema
 * guarantees is unique: `edges` is refined for duplicate types and says nothing
 * about entry ids, so a protocol authored elsewhere can hold two entries
 * carrying the same `id`, and one form's edit would land on both — giving the
 * second connection type the first's questions, which name attributes it does
 * not have.
 *
 * A form with no fields is spelled by the key not being there. An empty one
 * would say something else — a configured form holding nothing.
 */
const withFormFields = (
  entries: readonly RowValues[],
  type: string,
  fields: readonly RowValues[],
): RowValues[] =>
  entries.map((entry) => {
    if (typeOf(entry) !== type) return entry;
    if (fields.length === 0) {
      const { form: _form, ...rest } = entry;
      return rest;
    }
    const held = entry.form;
    const form = typeof held === 'object' && held !== null ? held : {};
    return { ...entry, form: { ...form, fields: [...fields] } };
  });

/**
 * The connections this canvas lets the participant draw, and what it asks
 * about each of them.
 *
 * The stage's `edges` and nothing else. Each entry is a kind of connection the
 * participant may draw, and it carries more than the type it names: an id of
 * its own, and the questions asked when a connection of that kind is selected.
 * Both belong to the entry, so an entry is created and removed as a whole
 * rather than rebuilt from its type — which is also why removing one is what
 * removes its questions, and why the list asks before it does.
 */
export default function ComposerConnectionsSection() {
  const intl = useAppIntl();
  const held = useStageValue(EDGES_FIELD);
  const entries = useMemo(() => rowsOf(held), [held]);
  const protocolContext = useProtocolContext();
  const localization = useProtocolLocalization();
  /**
   * How many questions the last re-point took away, for the notice below, and
   * WHICH re-point took them.
   *
   * The count alone is the same value twice when two re-points each drop one,
   * and a live region whose text has not changed announces nothing — so the
   * second one would be silent, which is the state this notice exists to end.
   * The act's own number keys the notice, so each save replaces the node.
   */
  const [dropped, setDropped] = useState({ questions: 0, act: 0 });

  /**
   * One kind of connection may only be drawable once, and an entry pointed at
   * another kind does not keep the questions it used to ask.
   *
   * The protocol schema refuses duplicate types in `edges` outright, and a
   * second entry for a type would carry questions the interview could never
   * reach — it resolves a selected connection's form by TYPE. Asked of the
   * LIVE rows, so a type freed by an entry just deleted can be chosen at once.
   *
   * The questions go because this dialog renders the type and nothing else:
   * `documentFromSubmission` keeps what an editor never rendered, which is
   * right for a value the researcher cannot see and wrong for one whose whole
   * meaning is the type beside it. Every field of the old form records an
   * attribute of the OLD edge type, and carrying them over left the stage
   * asking a "family" connection for what only a "knows" connection has.
   * Cleared rather than refused: the researcher came here to change the type,
   * and the questions are asked again below the list once it has.
   *
   * An entry that arrived naming NO type is the same act: `edges` tolerates
   * one — `typeOf` reads it, the preview names it, and its questions are
   * invisible until a type is given — so the questions it carries are the old
   * type's just as much, and answering "unchanged" for it left them recording
   * attributes the chosen type does not have. A row being ADDED reaches the
   * same branch with no form to lose.
   *
   * What it drops is said, because nothing else here reports it: the dialog
   * shows the type alone, so the questions go from a list the researcher
   * cannot see while they press Save.
   */
  const rowList = useMemo<RowListConfig>(
    () => ({
      ...CONNECTION_ROWS,
      beforeSave: (
        submitted: RowValues,
        context: RowSaveContext,
      ): RowSaveOutcome => {
        const type = typeOf(submitted);
        if (type === undefined) return { row: submitted };
        // A label left empty is written from the type's name: participants
        // pick the connection by these words, and the researcher may never
        // word them separately. So is one the researcher left as it was while
        // pointing the entry at another type, because those words named the
        // old type.
        const typeName = protocolContext.codebook.edge?.[type]?.name;
        const repointedLabel =
          typeOf(context.openedOn) !== type &&
          JSON.stringify(submitted[LABEL_FIELD]) ===
            JSON.stringify(context.openedOn[LABEL_FIELD]);
        const keepsLabel =
          !repointedLabel &&
          asLocalizedString(submitted[LABEL_FIELD]) !== undefined;
        const { [LABEL_FIELD]: _label, ...unlabelled } = submitted;
        const row = keepsLabel
          ? submitted
          : localization === undefined || typeName === undefined
            ? unlabelled
            : {
                ...unlabelled,
                [LABEL_FIELD]: localizedFromText(localization, typeName),
              };
        const taken = entries.some(
          (sibling, index) =>
            index !== context.editIndex && typeOf(sibling) === type,
        );
        if (taken) {
          return {
            refused: {
              fieldErrors: {
                [SUBJECT_FIELD]: intl.formatMessage(
                  messages.duplicateConnectionRefusal,
                ),
              },
            },
          };
        }
        const openedOn = typeOf(context.openedOn);
        if (openedOn === type) return { row };
        setDropped((previous) => ({
          questions: fieldsOf(context.openedOn).length,
          act: previous.act + 1,
        }));
        const { form: _form, ...repointed } = row;
        return { row: repointed };
      },
    }),
    [entries, intl, localization, protocolContext],
  );

  return (
    <BuilderSection
      sectionKey="composer-connections"
      title={intl.formatMessage(messages.connectionsTitle)}
      description={intl.formatMessage(messages.connectionsDescription)}
    >
      <Section
        title={intl.formatMessage(messages.connectionTypesSectionTitle)}
        description={intl.formatMessage(
          messages.connectionTypesSectionDescription,
        )}
      >
        <RowList config={rowList}>
          <Field<typeof ArrayField<RowValues>>
            name={EDGES_FIELD}
            component={ArrayField}
            label={intl.formatMessage(messages.connectionsLabel)}
            getId={rowId}
            addButtonLabel={intl.formatMessage(messages.connectionsAddLabel)}
            itemLabel={messages.connectionNoun}
            emptyStateMessage={intl.formatMessage(
              messages.connectionsEmptyState,
            )}
            itemComponent={RowListItem}
            editorComponent={RowDialog}
            itemTemplate={rowTemplate()}
            sortable
          />
        </RowList>
        {/* Always mounted, so a screen reader is watching this region before the
            notice appears: a live region added to the page at the same moment as
            its own content is not reliably announced. The `Alert` inside it is
            presentational because its `info` variant is a `role="status"` of its
            own, and a second polite region inside this one is announced twice. */}
        <output aria-live="polite" className="block">
          {dropped.questions > 0 && (
            <Alert
              key={dropped.act}
              variant="info"
              role="presentation"
              className="mb-8"
            >
              <AlertDescription>
                {intl.formatMessage(messages.connectionQuestionsDropped, {
                  questionCount: dropped.questions,
                })}
              </AlertDescription>
            </Alert>
          )}
        </output>
      </Section>
      <ConnectionForms entries={entries} />
    </BuilderSection>
  );
}

/**
 * One kind of connection the participant may draw, and the words participants
 * choose it by.
 *
 * What the connection RECORDS is asked below the list, because
 * each form is a list of its own and a list inside a row dialog would be a
 * dialog inside a dialog.
 *
 * The picker states no `initialValue`. The row document is what seeds every
 * field of a row dialog, and `subject` is a key it already holds — a field
 * `initialValue` is for one the document does NOT hold. Restated here it was a
 * fresh object per render, which is a dependency of the registration effect
 * every field runs: the control re-registered on every render, marking a row
 * nobody had touched dirty and dropping the submission that was in flight.
 */
function ComposerConnectionFields() {
  const intl = useAppIntl();
  const nodeTypes = useStageNodeTypes();
  // Only connection types that some pair of the stage's node types may be
  // joined by can be chosen. Asked through the latest value, because a field
  // memoises its props on a JSON of them, which drops functions.
  const unavailableReason = useLatest(useEdgeTypeConnectionsReason(nodeTypes));

  return (
    <>
      <Field<typeof EntitySubjectPickerField>
        name={SUBJECT_FIELD}
        component={EntitySubjectPickerField}
        entityType="edge"
        label={intl.formatMessage(messages.connectionTypeLabel)}
        hint={intl.formatMessage(messages.connectionTypeHint)}
        required={intl.formatMessage(messages.connectionTypeRequired)}
        unavailableReason={(edgeType: string, codebook: EdgeRulesCodebook) =>
          unavailableReason()(edgeType, codebook)
        }
      />
      <Field<typeof LocalizedInputField>
        name={LABEL_FIELD}
        component={LocalizedInputField}
        label={intl.formatMessage(messages.connectionLabelLabel)}
        hint={intl.formatMessage(messages.connectionLabelHint)}
      />
    </>
  );
}

/** How one connection type reads in the list when its dialog is closed. */
function ComposerConnectionPreview({ item }: RowPreviewProps) {
  const intl = useAppIntl();
  const protocolContext = useProtocolContext();
  const type = typeOf(item);
  const definition =
    type === undefined ? undefined : protocolContext.codebook.edge?.[type];

  if (type === undefined) {
    return <span>{intl.formatMessage(messages.connectionUnnamedPreview)}</span>;
  }

  return (
    <Badge
      tone={definition ? 'neutral' : 'warning'}
      dir={definition ? 'auto' : undefined}
      className={definition ? 'text-match-parent' : undefined}
    >
      {definition?.name ??
        // The type the entry still names and the codebook no longer defines.
        // Shown rather than hidden, for the reason every dangling reference in
        // this package is: the researcher cannot resolve what they cannot see.
        intl.formatMessage(canvasMessages.missingEdgeType, {
          edgeTypeId: type,
        })}
    </Badge>
  );
}

/**
 * The list's renderers, which never change. The section adds the one rule that
 * does: a refusal read from the rows as they stand.
 */
const CONNECTION_ROWS: RowListConfig = {
  Preview: ComposerConnectionPreview,
  Editor: ComposerConnectionFields,
  addTitle: messages.connectionAddTitle,
  editTitle: messages.connectionEditTitle,
  formId: 'composer-connection-type',
  name: EDGES_FIELD,
};

/**
 * The attributes the participant fills in for each kind of connection.
 *
 * One list per entry, because each records the attributes of its OWN edge
 * type: a field on a "knows" connection may not record something only a
 * "family" connection has.
 *
 * Deliberately not a field per entry. `edges` is one value with one field
 * registered for it — which is what stops a removed entry's questions from
 * being replayed into the stage out of a value parked at its old position — so
 * these lists write back through the same value the list above them holds.
 */
function ConnectionForms({
  entries,
}: Readonly<{ entries: readonly RowValues[] }>) {
  const intl = useAppIntl();
  const protocolContext = useProtocolContext();
  const setStageValue = useSetStageValue();

  const writeFields = useCallback(
    (type: string, fields: readonly RowValues[]) => {
      setStageValue(EDGES_FIELD, withFormFields(entries, type, fields));
    },
    [entries, setStageValue],
  );

  if (entries.length === 0) return null;

  return (
    <BuilderSection
      sectionKey="composer-connection-forms"
      title={intl.formatMessage(messages.connectionFormsTitle)}
      description={intl.formatMessage(messages.connectionFormsDescription)}
    >
      {entries.map((entry) => {
        const type = typeOf(entry);
        if (type === undefined) return null;
        const typeName = protocolContext.codebook.edge?.[type]?.name ?? type;
        return (
          <ComposerFormFieldsControl
            // The type rather than the entry's id: two entries may carry the
            // same id, and a duplicate key would make their identity unstable.
            key={type}
            name={`connection-form-${type}`}
            entity="edge"
            subject={{ entity: 'edge', type }}
            value={fieldsOf(entry)}
            onChange={(fields) => writeFields(type, fields)}
            label={intl.formatMessage(messages.connectionFormLabel, {
              typeName,
            })}
            hint={intl.formatMessage(messages.connectionFormHint)}
            addButtonLabel={intl.formatMessage(
              messages.connectionFormAddLabel,
              { typeName },
            )}
            emptyStateMessage={intl.formatMessage(
              messages.connectionFormEmptyState,
            )}
            addTitle={composerFormFieldMessages.addSubmitTitle}
            editTitle={composerFormFieldMessages.editTitle}
            formId={`composer-connection-form-field-${type}`}
          />
        );
      })}
    </BuilderSection>
  );
}
