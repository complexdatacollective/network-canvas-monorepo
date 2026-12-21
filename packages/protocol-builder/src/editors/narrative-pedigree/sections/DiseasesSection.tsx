import { useCallback, useEffect, useMemo } from 'react';

import { createMessageError } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import Field from '@codaco/fresco-ui/form/Field/Field';
import ArrayField from '@codaco/fresco-ui/form/fields/ArrayField/ArrayField';
import { messageRuleValidation } from '@codaco/fresco-ui/form/validation/helpers';
import {
  findDuplicateDiseaseLabels,
  type LocalizedString,
} from '@codaco/protocol-validation';

import { withoutAbsentEntries } from '../../../form/absentValues.ts';
import {
  RowDialog,
  RowList,
  RowListItem,
  rowId,
  rowTemplate,
  type RowListConfig,
  type RowSaveOutcome,
  type RowValues,
} from '../../../form/rowDialog.tsx';
import { useStageEditorForm } from '../../../form/stageEditorContext.ts';
import { useStageValue } from '../../../form/stageFormHooks.ts';
import { useRecheckWhenChanged } from '../../../form/useRecheckWhenChanged.ts';
import { asLocalizedString } from '../../../localization/localizedText.ts';
import {
  useLocalizedText,
  useProtocolLocalization,
} from '../../../localization/ProtocolLocalization.tsx';
import BuilderSection from '../../../sections/BuilderSection.tsx';
import { useProtocolContext } from '../../../state/protocolContext.ts';
import { useLatest } from '../../../state/useLatest.ts';
import {
  DiseaseEditor,
  DiseasePreview,
  useDiseaseSubject,
} from './DiseaseRow.tsx';
import {
  diseasePickIssue,
  useDiseaseVariableIndexes,
} from './diseaseVariables.ts';
import { narrativePedigreeMessages } from './narrativePedigreeMessages.ts';
import {
  diseaseMarksNobody,
  sourceStageRecordedVariables,
} from './sourceStage.ts';

const DISEASES_FIELD = 'diseases';
const SOURCE_FIELD = 'sourceStageId';

/**
 * The refusal this list encodes rather than formats.
 *
 * Stated by a rule the field registers, which runs outside React and can see
 * no formatter; the form's own error region decodes it where it is rendered,
 * so a standing refusal follows a change of language.
 */
const AT_LEAST_ONE_DISEASE = createMessageError(
  narrativePedigreeMessages.diseasesAtLeastOne,
);

/** What `unrecordedNames` signs as when no row maps anything unrecorded. */
const NOTHING_UNRECORDED = JSON.stringify([]);

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * The rows nothing would ever mark, by the name the researcher gave them in
 * the editing language.
 *
 * A row with no name of its own is named by the same stand-in its collapsed
 * row shows, carried as a nested message error so the whole refusal is
 * resolved in the reader's language where it is finally rendered.
 */
const unrecordedNames = (
  value: unknown,
  recorded: ReadonlySet<string>,
  localize: (value: unknown) => { text: string },
): (string | Readonly<{ messageError: string }>)[] => {
  if (!Array.isArray(value)) return [];
  return value.flatMap((row: unknown) => {
    if (!diseaseMarksNobody(row, recorded)) return [];
    const name = isRecord(row) ? localize(row.label).text : '';
    return [
      name === ''
        ? {
            messageError: createMessageError(
              narrativePedigreeMessages.diseaseUnnamed,
            ),
          }
        : name,
    ];
  });
};

/** A row's label, where it holds one, in the shape the schema compares. */
const labelled = (row: unknown): { label: LocalizedString }[] => {
  const label = isRecord(row) ? asLocalizedString(row.label) : undefined;
  return label === undefined ? [] : [{ label }];
};

/**
 * The conditions this stage draws on the family it reads.
 *
 * Two rules decide whether a row may be saved that are about the LIST rather
 * than about one attribute, and both are asked of the LIVE rows rather than of
 * the saved stage — a disease added in this session is not saved yet, and one
 * just deleted must free what it held at once:
 *
 * - one attribute per disease. Two rows on one attribute give the pedigree
 *   contradictory answers for a single affected set, and the genetics engine
 *   resolves one inheritance pattern per attribute.
 * - one name per disease, in every language. The name is the key the
 *   participant reads, so two rows sharing one are indistinguishable on screen
 *   whatever they map.
 *
 * Names are compared by the schema's own check, as a participant in each
 * declared language would read them after fallback, so a name this editor
 * accepts is one the saved protocol is still valid under on every device it is
 * opened on.
 *
 * Everything else a row's attribute has to be is `diseasePickIssue`, which the
 * picker in the dialog is built from as well — so the two cannot disagree
 * about which picks are legal, which would read as the editor changing its
 * mind between the pick and the save. The rows in this list ask it again for
 * themselves (`DiseasePreview`), and there it REPORTS: an attribute deleted,
 * re-typed or claimed by a pedigree slot is the codebook's doing rather than
 * this stage's, so the row names the problem while the researcher decides
 * which side to repair. The save is refused until then, by the editor's check
 * of the draft, which refuses whatever the protocol refuses.
 */
export default function DiseasesSection() {
  const intl = useAppIntl();
  const localization = useProtocolLocalization();
  const localize = useLocalizedText();
  const { savedFields, storeApi } = useStageEditorForm();
  const protocolContext = useProtocolContext();
  const { roleMap, slotMap } = useDiseaseVariableIndexes();
  const subject = useDiseaseSubject();
  const sourceStageId = useStageValue(SOURCE_FIELD);
  const rows = useStageValue(DISEASES_FIELD);
  const waiting = subject === null;

  // Read from the protocol context, so a nomination prompt a collaborator adds
  // to or removes from the source pedigree is seen here without this section
  // doing anything.
  const recorded = useMemo(
    () => sourceStageRecordedVariables(protocolContext, sourceStageId),
    [protocolContext, sourceStageId],
  );

  /**
   * This row's own saved attribute, found by the row's stable id.
   *
   * The stage as the protocol last STORED it, not the document the form is
   * working on: what this answers is whether the protocol ALREADY binds the
   * attribute here, and a structural write moves the working document without
   * anything being stored.
   */
  const savedVariableFor = useCallback(
    (id: unknown): string => {
      const saved: unknown = savedFields[DISEASES_FIELD];
      if (!Array.isArray(saved) || typeof id !== 'string') return '';
      const row = saved.find(
        (candidate) => isRecord(candidate) && candidate.id === id,
      );
      const attribute = isRecord(row) ? row.attribute : undefined;
      return typeof attribute === 'string' ? attribute : '';
    },
    [savedFields],
  );

  const beforeSave = useCallback(
    (row: RowValues, context: { editIndex?: number }): RowSaveOutcome => {
      const fieldErrors: Record<string, string[]> = {};

      const attribute = typeof row.attribute === 'string' ? row.attribute : '';
      const liveRows = Array.isArray(rows) ? rows : [];
      const duplicateVariable =
        attribute !== '' &&
        liveRows.some(
          (sibling, index) =>
            index !== context.editIndex &&
            isRecord(sibling) &&
            sibling.attribute === attribute,
        );
      const pickIssue = duplicateVariable
        ? createMessageError(
            narrativePedigreeMessages.diseasesDuplicateVariable,
          )
        : diseasePickIssue({
            context: protocolContext,
            roleMap,
            slotMap,
            subject,
            sourceStageId,
            variableId: row.attribute,
            committedVariable: savedVariableFor(row.id),
          });
      if (pickIssue !== undefined) fieldErrors.attribute = [pickIssue];

      // The row goes last, so any collision it is part of is reported at its
      // own index whichever sibling it repeats.
      const candidate = labelled(row);
      const compared = [
        ...liveRows
          .filter((_, index) => index !== context.editIndex)
          .flatMap(labelled),
        ...candidate,
      ];
      if (
        localization !== undefined &&
        candidate.length > 0 &&
        findDuplicateDiseaseLabels(compared, localization).some(
          (duplicate) => duplicate.index === compared.length - 1,
        )
      ) {
        fieldErrors.label = [
          createMessageError(narrativePedigreeMessages.diseasesDuplicateLabel),
        ];
      }

      // Every refusal the row has earned, in one answer: a researcher
      // repairing an imported row would otherwise be told about one of them,
      // fix it, and be told about the next.
      return Object.keys(fieldErrors).length === 0
        ? { row }
        : { refused: { fieldErrors } };
    },
    [
      savedVariableFor,
      localization,
      protocolContext,
      roleMap,
      rows,
      slotMap,
      sourceStageId,
      subject,
    ],
  );

  /**
   * The recorded set as it is NOW, for the rule below to read when it runs.
   *
   * `useField` memoises a field's validation on a JSON of its props, which
   * drops functions: a rule rebuilt each render serialises identically and
   * pins the first closure — and its first protocol — forever. One entry for
   * the field's lifetime, reading the current set, keeps the rule live without
   * ever re-registering the field.
   */
  const latestRecorded = useLatest(recorded);
  // What the source pedigree records changes with the protocol, not the form,
  // so the editor's check of the draft is asked to judge the rows again.
  useRecheckWhenChanged(recorded);
  // The editing language, read the same way and for the same reason.
  const latestLocalize = useLatest(localize);

  /**
   * What the LIST refuses.
   *
   * The recorded-attribute rule is asked of every row, not only of the one a
   * dialog just saved: `beforeSave` runs when a row is committed and lets the
   * row's own committed attribute through, so a mapping a collaborator
   * invalidated while the editor sat untouched — and one an import brought in
   * — would otherwise reach the host with nothing refusing it. The saved stage
   * then draws an unmarked family in every interview, and the protocol schema
   * accepts it because it checks that the attribute exists and is a boolean,
   * not that anything ever writes it.
   */
  const diseasesValidation = useMemo(
    () => ({
      custom: messageRuleValidation([
        (value: unknown) => {
          const names = unrecordedNames(
            value,
            latestRecorded(),
            latestLocalize(),
          );
          return names.length === 0
            ? undefined
            : createMessageError(narrativePedigreeMessages.diseasesMarkNobody, {
                count: names.length,
                diseaseNames: { list: names },
              });
        },
      ]),
    }),
    [latestLocalize, latestRecorded],
  );

  // Field validation runs when the researcher touches a control, and on
  // submit. Neither covers how this problem appears: a collaborator deletes
  // the nomination prompt behind a disease while this editor sits untouched.
  //
  // Keyed on the refusal the rows would earn rather than on how many rows earn
  // it. The sentence NAMES them, and one change to the source pedigree can
  // invalidate one disease and repair another at the same time — a nomination
  // prompt moved from one condition to the other leaves the count exactly as
  // it was, and the standing sentence would go on naming the row that had just
  // been repaired.
  const unrecordedSignature = JSON.stringify(
    unrecordedNames(rows, recorded, localize),
  );
  useEffect(() => {
    const state = storeApi.getState();
    if (
      unrecordedSignature === NOTHING_UNRECORDED &&
      state.getFieldErrors(DISEASES_FIELD) === null
    ) {
      return;
    }
    void state.validateField(DISEASES_FIELD);
  }, [storeApi, unrecordedSignature]);

  const rowList = useMemo<RowListConfig>(
    () => ({
      Preview: DiseasePreview,
      Editor: DiseaseEditor,
      addTitle: narrativePedigreeMessages.diseasesAddTitle,
      editTitle: narrativePedigreeMessages.diseasesEditTitle,
      description: narrativePedigreeMessages.diseaseDetailsDescription,
      formId: 'disease-editor',
      name: DISEASES_FIELD,
      beforeSave,
      normalize: (row) => withoutAbsentEntries(row),
    }),
    [beforeSave],
  );

  return (
    <BuilderSection
      sectionKey="disease-mappings"
      title={intl.formatMessage(narrativePedigreeMessages.diseasesTitle)}
      description={
        waiting
          ? intl.formatMessage(
              narrativePedigreeMessages.diseasesWaitingDescription,
            )
          : undefined
      }
      disabled={waiting}
    >
      <RowList config={rowList}>
        <Field<typeof ArrayField<RowValues>>
          name={DISEASES_FIELD}
          label={intl.formatMessage(
            narrativePedigreeMessages.diseasesFieldLabel,
          )}
          hint={intl.formatMessage(narrativePedigreeMessages.diseasesFieldHint)}
          component={ArrayField}
          getId={rowId}
          addButtonLabel={intl.formatMessage(
            narrativePedigreeMessages.diseasesAddLabel,
          )}
          // A DESCRIPTOR rather than a word: every sentence the noun goes into
          // is formatted where it is read, so resolving it here would put an
          // English noun into a Spanish sentence.
          itemLabel={narrativePedigreeMessages.diseaseNoun}
          emptyStateMessage={intl.formatMessage(
            narrativePedigreeMessages.diseasesEmptyState,
          )}
          itemComponent={RowListItem}
          editorComponent={RowDialog}
          itemTemplate={rowTemplate()}
          sortable
          required={AT_LEAST_ONE_DISEASE}
          {...diseasesValidation}
        />
      </RowList>
    </BuilderSection>
  );
}
