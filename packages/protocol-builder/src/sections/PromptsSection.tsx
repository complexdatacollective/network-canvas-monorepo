import { type ReactNode, useMemo } from 'react';

import { createMessageError, defineMessages } from '@codaco/app-i18n/messages';
import type { MessageDescriptor } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import Field from '@codaco/fresco-ui/form/Field/Field';
import ArrayField from '@codaco/fresco-ui/form/fields/ArrayField/ArrayField';

import { withoutAbsentCollapsed } from '../form/absentValues.ts';
import OptionalRowList from '../form/arrayFields/OptionalRowList.tsx';
import {
  RowDialog,
  RowList,
  RowListItem,
  rowId,
  rowTemplate,
  type RowEditorComponent,
  type RowListConfig,
  type RowPreviewComponent,
  type RowValues,
} from '../form/rowDialog.tsx';
import { useStageValue } from '../form/stageFormHooks.ts';
import BuilderSection from './BuilderSection.tsx';
import type { SectionKey } from './sectionKeys.ts';

/** Every interface that asks questions keeps them here. */
const PROMPTS_FIELD = 'prompts';

export const promptsSectionMessages = defineMessages({
  atLeastOne: {
    id: 'protocolBuilder.promptsSection.atLeastOne',
    defaultMessage:
      'Create at least one prompt. A stage with no prompts asks the participant nothing.',
    description:
      'Refusal shown above the prompt list when a researcher saves a stage that asks nothing. A prompt is one question a participant is asked; a stage is one step of an interview.',
  },
  title: {
    id: 'protocolBuilder.promptsSection.title',
    defaultMessage: 'Prompts',
    description:
      'Heading of the section holding the questions this step of the interview asks the participant.',
  },
  description: {
    id: 'protocolBuilder.promptsSection.description',
    defaultMessage:
      'Prompts define and explain the task to the interview participant.',
    description:
      'Description of the prompts section. A stage is one step of an interview.',
  },
  fieldLabel: {
    id: 'protocolBuilder.promptsSection.fieldLabel',
    defaultMessage: 'Create or edit prompts for this stage',
    description:
      'Label of the list of questions inside the prompts section. The same word as the section heading, and translated once for each: the heading names the part of the stage, and this names the control.',
  },
  fieldHint: {
    id: 'protocolBuilder.promptsSection.fieldHint',
    defaultMessage:
      'Create at least one prompt by clicking the button below. You can drag prompts to change the order that they are shown to the participant.',
    description: 'Guidance under the list of prompts.',
  },
  addLabel: {
    id: 'protocolBuilder.promptsSection.addLabel',
    defaultMessage: 'Create new prompt',
    description:
      'Button that opens the dialog for writing one more question. Whole rather than a generic "Add", because a stage editor shows several lists at once and they would otherwise be indistinguishable to anyone navigating by a list of buttons.',
  },
  addTitle: {
    id: 'protocolBuilder.promptsSection.addTitle',
    defaultMessage: 'Create prompt',
    description:
      'Title of the dialog a researcher fills in to write one more question.',
  },
  editTitle: {
    id: 'protocolBuilder.promptsSection.editTitle',
    defaultMessage: 'Edit prompt',
    description:
      'Title of the dialog a researcher fills in to change a question they have already written.',
  },
  itemNoun: {
    id: 'protocolBuilder.promptsSection.itemNoun',
    defaultMessage: 'prompt',
    description:
      'What one row of the prompt list is called inside things said ABOUT it — "Edit prompt", "Delete this prompt?" — so it is lower case and singular. A prompt is one question a participant is asked.',
  },
  emptyState: {
    id: 'protocolBuilder.promptsSection.emptyState',
    defaultMessage: 'No items have been created yet.',
    description:
      'Shown in place of the prompt list while a stage asks nothing yet.',
  },
});

const AT_LEAST_ONE_PROMPT = createMessageError(
  promptsSectionMessages.atLeastOne,
);

export type PromptsSectionProps = Readonly<{
  /**
   * The family's own prompt fields, rendered inside the row dialog.
   *
   * Everything a stage's prompts differ by lives here — which variable they
   * set, which edge they create, how their options are sorted — and everything
   * they have in common is this section. The editor reads the stage's subject,
   * codebook and validation from the package's own context, exactly as a
   * section does: the dialog's form store is nested inside the stage form, but
   * the stage editor context is not re-provided, so a control in the dialog can
   * still see the stage around it.
   */
  PromptEditor: RowEditorComponent;
  /** How one prompt reads in the list when its dialog is closed. */
  PromptPreview: RowPreviewComponent;
  /**
   * The prompts describe the stage's subject, so there is nothing to write
   * until one is chosen.
   *
   * `false` for an interface whose prompts stand alone — an ego form's, for
   * instance, which describe the participant rather than a type.
   */
  requiresSubject?: boolean;
  /**
   * A refusal only the family's own prompt can earn, checked when the row
   * dialog is submitted.
   *
   * Rules a control can state for itself belong on that control. This is for
   * the ones that need the whole row AND the row as the dialog opened on it —
   * the attribute-exclusivity gates a bin or census prompt runs, which must
   * not refuse a pick that was already there before this edit. Only this is
   * given both (see `RowSaveContext`).
   */
  beforeSave?: RowListConfig['beforeSave'];
  /**
   * What a prompt's dialog opens holding beyond the row itself.
   *
   * For working state a control is seeded with from somewhere other than the
   * row — the answers a bound codebook attribute offers, which the prompt
   * edits inline. `beforeSave` is handed the expanded row back as `openedOn`,
   * which is how its gate tells a list the researcher wrote from one the
   * control merely showed them. See `useOptionsRowCommit`.
   */
  expand?: RowListConfig['expand'];
  /**
   * What a prompt this interface is adding starts out holding.
   *
   * For the parts of a row the researcher never chooses and no control in the
   * dialog can supply: an ordinal bin's prompt carries the color its bins are
   * drawn in, picked by the interface so the first bin has a color at all. Its
   * `id` is the list's own business and is filled in whether one is given or
   * not.
   *
   * Only for a row being ADDED. A prompt the stage already holds keeps what it
   * was saved with — a seed applied to an existing row would silently rewrite
   * a researcher's answer on the way into its own editor.
   */
  itemTemplate?: () => Partial<RowValues>;
  /**
   * The family's own collapse of a saved prompt.
   *
   * Composed with, not instead of, this section's own rule that a control the
   * researcher left empty is spelled by the key not being there — the same way
   * `PageContentSection.slots.collapse` is, and under the same name, because
   * the two sections are asking a family the same question and a family author
   * moving between them should not get a different answer for writing the same
   * thing.
   *
   * What a family adds is the part only the field owning a value can decide: a
   * prompt carrying an optional LIST drops that list when it is empty, because
   * the shared rule deliberately keeps empty arrays — it cannot tell "emptied
   * on purpose" from "never used" — and a prompt that assigns nothing should
   * carry no key at all rather than an empty one.
   */
  collapseRow?: (row: unknown) => unknown;
  /**
   * Sentences this interface's prompts need instead of the generic ones.
   *
   * DESCRIPTORS, and named one at a time rather than bundled behind a `copy`
   * object — see `src/__tests__/hostCopyOverrides.test.ts`. A string handed
   * across a seam like this is invisible to extraction, absent from the
   * catalogs and covered by no guard, so the words an interface cared enough
   * to write for itself would be the only words that stayed English. A
   * descriptor declared in the interface's own messages file is extracted,
   * translated and guarded exactly like this section's own.
   *
   * Whole sentences per interface rather than a noun swapped into a shared
   * frame: a sociogram's prompts set TASKS performed on a canvas and a
   * geospatial stage's ask WHERE something is, and neither reads as the
   * generic "question the participant answers" with one word changed.
   *
   * Deliberately only these four for an interface whose prompts are THE
   * prompts of its stage. The section's own heading, its field label and
   * everything about the dialog stay shared, so a researcher moving between two
   * interfaces is not learning two vocabularies for one control. The one
   * exception is a stage that has a second kind of question beside its
   * prompts, which names its list with `title`, `fieldLabel`, `addLabel`,
   * `addTitle`, `editTitle` and `itemNoun` below.
   *
   * Each is formatted with NO VALUES. A descriptor carrying a placeholder —
   * `'Ask about {relative} in this order.'`, the obvious thing to write —
   * renders the pattern on screen, braces and all. The types cannot refuse
   * one: `extractMessages` only sees `defineMessages`, and `defineMessages`
   * widens `defaultMessage` to `string`, so no conditional type can read the
   * braces and a descriptor declared through a helper that kept the literal
   * would be invisible to extraction. What says so instead is
   * `sections/__tests__/namedDescriptorProps.test.tsx`, which lands with the
   * form-fields section — the first surface to take a whole set of them — and
   * the locale sweep, which fails on an unformatted placeholder wherever one
   * reaches the screen.
   */
  description?: MessageDescriptor;
  /**
   * Said instead of `description` while the section waits on a subject.
   *
   * No default: Architect keeps one sentence for both states and only
   * disables the section, so a family wanting a second one says so.
   */
  waitingDescription?: MessageDescriptor;
  /**
   * What one prompt's own dialog says under its title.
   *
   * For a family whose prompt dialog has a single topic: the dialog says it
   * once, above the fields, rather than a group inside it restating the title
   * it was opened under. A family whose dialog holds several topics keeps its
   * sections and leaves this out.
   */
  rowDescription?: MessageDescriptor;
  fieldHint?: MessageDescriptor;
  emptyState?: MessageDescriptor;
  /**
   * Where the stage keeps these prompts. Every interface that asks questions
   * keeps them at `prompts`; a stage that asks another kind of question as well
   * names its own list here.
   */
  name?: string;
  /**
   * The stage may go without any of these prompts.
   *
   * Emptying the list removes the key rather than leaving an empty array, and
   * a stage holding none is not refused. Left out, a stage must ask something.
   */
  optional?: boolean;
  /**
   * What the section and its list call themselves, where the stage has more
   * than one list of questions and the shared words would name them all alike.
   *
   * Named one at a time, like the sentences above, and for the same reason.
   * Absent, the shared words stand: a stage with a single list of prompts has
   * no need of a second vocabulary.
   */
  title?: MessageDescriptor;
  /**
   * The section's stable name, which travels with its title: a caller that
   * gives the section other words because it is a different section gives it
   * its own key.
   */
  sectionKey?: SectionKey;
  fieldLabel?: MessageDescriptor;
  addLabel?: MessageDescriptor;
  addTitle?: MessageDescriptor;
  editTitle?: MessageDescriptor;
  itemNoun?: MessageDescriptor;
  /** Shown in the section below the list, such as a warning about the list. */
  children?: ReactNode;
}>;

/**
 * The ordered questions this stage asks.
 *
 * Every prompt list in every interface is this section: one ordered list, one
 * row dialog, one rule that a stage must ask something. What each interface's
 * prompts SAY is the only part that differs, and it arrives as the editor
 * rendered inside the row dialog.
 *
 * Rows are addressed by their own id rather than by the index they were drawn
 * at, so an insertion, a removal or a reorder is committed to the stage
 * document as the operation it actually was and survives being replayed onto a
 * list a collaborator has since changed.
 */
export default function PromptsSection({
  PromptEditor,
  PromptPreview,
  requiresSubject = true,
  beforeSave,
  expand,
  itemTemplate,
  collapseRow,
  description = promptsSectionMessages.description,
  waitingDescription,
  rowDescription,
  fieldHint = promptsSectionMessages.fieldHint,
  emptyState = promptsSectionMessages.emptyState,
  name = PROMPTS_FIELD,
  optional = false,
  title = promptsSectionMessages.title,
  sectionKey = 'prompts',
  fieldLabel = promptsSectionMessages.fieldLabel,
  addLabel = promptsSectionMessages.addLabel,
  addTitle = promptsSectionMessages.addTitle,
  editTitle = promptsSectionMessages.editTitle,
  itemNoun = promptsSectionMessages.itemNoun,
  children,
}: PromptsSectionProps) {
  const intl = useAppIntl();
  const subject = useStageValue('subject');
  // A subject counts once its type field exists, even before it names a type:
  // the sociogram's sort rules have to answer for that state.
  const hasSubject =
    typeof subject === 'object' &&
    subject !== null &&
    (Reflect.get(subject, 'entity') === 'node'
      ? Array.isArray(Reflect.get(subject, 'types'))
      : typeof Reflect.get(subject, 'type') === 'string');
  const waiting = requiresSubject && !hasSubject;

  const rowList = useMemo<RowListConfig>(
    () => ({
      Preview: PromptPreview,
      Editor: PromptEditor,
      addTitle,
      editTitle,
      ...(rowDescription === undefined ? {} : { description: rowDescription }),
      formId: 'prompt-editor',
      name,
      ...(beforeSave === undefined ? {} : { beforeSave }),
      ...(expand === undefined ? {} : { expand }),
      // The family's collapse runs FIRST, for the reason `PageContentSection`
      // gives: it decides what each key becomes, and an emptied one has to be
      // able to clear it.
      normalize: (row) =>
        withoutAbsentCollapsed(
          collapseRow === undefined ? row : collapseRow(row),
          row,
        ),
    }),
    [
      PromptEditor,
      PromptPreview,
      addTitle,
      beforeSave,
      collapseRow,
      editTitle,
      expand,
      name,
      rowDescription,
    ],
  );

  return (
    <BuilderSection
      sectionKey={sectionKey}
      title={intl.formatMessage(title)}
      description={intl.formatMessage(
        waiting ? (waitingDescription ?? description) : description,
      )}
      disabled={waiting}
    >
      <RowList config={rowList}>
        <Field<typeof ArrayField<RowValues>>
          name={name}
          label={intl.formatMessage(fieldLabel)}
          hint={intl.formatMessage(fieldHint)}
          component={optional ? OptionalRowList : ArrayField}
          getId={rowId}
          addButtonLabel={intl.formatMessage(addLabel)}
          itemLabel={itemNoun}
          emptyStateMessage={intl.formatMessage(emptyState)}
          itemComponent={RowListItem}
          editorComponent={RowDialog}
          itemTemplate={rowTemplate(itemTemplate)}
          sortable
          {...(optional ? {} : { required: AT_LEAST_ONE_PROMPT })}
        />
      </RowList>
      {children}
    </BuilderSection>
  );
}
