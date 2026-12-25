import { commonMessages } from '@codaco/app-i18n/common';
import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import useDialog from '@codaco/fresco-ui/dialogs/useDialog';
import {
  ConditionalSectionSettingsRow,
  type RichTextConditionalSectionActions,
  type RichTextLogicBranch,
  type RichTextLogicBranchSettingsProps,
} from '@codaco/fresco-ui/form/fields/RichTextEditor';

import type { ConditionDraft } from '../../localization/conditionText.ts';
import {
  type FormAnswerScope,
  formAnswerScopeOf,
  FormAnswerScopeProvider,
} from '../../rules/formAnswerScope.ts';
import { FORM_DOCUMENT_POPUP } from '../../sections/form-document/formDocumentEnvironment.ts';
import {
  contentAfterChange,
  type ConditionalSectionState,
  conditionalSectionOf,
  conditionalSectionStateOf,
} from './conditionalSectionModel.ts';
import { useDynamicTextEnvironment } from './editorEnvironment.ts';
import {
  LogicCaseControl,
  useVersionDropConfirmation,
  writeConditionsTo,
} from './LogicSettingsControls.tsx';

export const sectionMessages = defineMessages({
  remove: {
    id: 'protocolBuilder.logicBlock.remove',
    defaultMessage: 'Delete conditional section',
    description:
      'Button that deletes a conditional section from the text, with all of its content.',
  },
  removeTitle: {
    id: 'protocolBuilder.logicBlock.removeTitle',
    defaultMessage: 'Delete conditional section?',
    description:
      'Title of the dialog that asks a researcher to confirm deleting a conditional section that contains content.',
  },
  removeDescription: {
    id: 'protocolBuilder.logicBlock.removeDescription',
    defaultMessage:
      'This conditional section contains content, which is deleted with it.',
    description:
      'Explanation in the dialog that asks a researcher to confirm deleting a conditional section that contains content, such as text or fields, in its cases.',
  },
});

/**
 * Deletes the section, asking first when any of its cases contains content
 * (`branchesWithContent`, fresco-ui's), as a change that removes cases with
 * content does.
 */
export const useConditionalSectionRemoval = (
  remove: () => void,
  branchesWithContent: () => readonly string[],
): (() => Promise<void>) => {
  const intl = useAppIntl();
  const { confirm } = useDialog();
  return async () => {
    if (branchesWithContent().length > 0) {
      const confirmed = await confirm({
        title: intl.formatMessage(sectionMessages.removeTitle),
        description: intl.formatMessage(sectionMessages.removeDescription),
        confirmLabel: intl.formatMessage(sectionMessages.remove),
        cancelLabel: intl.formatMessage(commonMessages.cancel),
        intent: 'destructive',
        // Answered without leaving the form that the section may be in.
        dataAttributes: FORM_DOCUMENT_POPUP.attributes,
        onConfirm: () => undefined,
      });
      if (confirmed !== true) return;
    }
    remove();
  };
};

type ConditionalSectionSettings = Readonly<{
  state: ConditionalSectionState;
  /**
   * Makes a change of the logic, with the conditions that it adds, and
   * resolves to whether it was made.
   */
  change: (
    next: ConditionalSectionState,
    written?: Readonly<Record<string, ConditionDraft>>,
  ) => Promise<boolean>;
  /**
   * In a form, the answers that the rules can read as the participant types
   * them: those of the fields outside the section.
   */
  formScope: FormAnswerScope | undefined;
}>;

/**
 * The logic of a conditional section, and how its settings change it. Each
 * change is made at once, as an edit of the text that undo reverses. Where
 * what the cases depend on changes, the content of the cases goes to the new
 * cases (`contentAfterChange`); a change that leaves content without a place
 * asks first.
 */
export const useConditionalSectionSettings = (
  meta: unknown,
  branches: readonly RichTextLogicBranch[],
  {
    update,
    branchesWithContent,
    fieldScope,
  }: RichTextConditionalSectionActions,
): ConditionalSectionSettings => {
  const confirmDrop = useVersionDropConfirmation('content');
  const environment = useDynamicTextEnvironment();
  const { locale, formFieldVariable, newSections } = environment;
  const state = conditionalSectionStateOf(meta, branches);
  return {
    state,
    change: async (next, written = {}) => {
      const changed = conditionalSectionOf(next, locale);
      const filled = new Set(branchesWithContent());
      const { from, dropped } = contentAfterChange(
        state,
        next,
        branches.map(({ key }) => ({ key, filled: filled.has(key) })),
        changed.branches.map(({ key }) => key),
      );
      if (!(await confirmDrop(dropped))) return false;
      newSections.replace(meta, changed.meta);
      // The text is changed first and the owner after it, as the field hands
      // the editor its own document back only while it writes the message.
      update(
        changed.meta,
        changed.branches.map((branch) => {
          const source = from.get(branch.key);
          return source === undefined ? branch : { ...branch, from: source };
        }),
      );
      writeConditionsTo(environment, written);
      return true;
    },
    formScope:
      formFieldVariable === undefined
        ? undefined
        : formAnswerScopeOf(fieldScope(), formFieldVariable),
  };
};

/**
 * The settings of one case of a conditional section, in the place of its
 * caption: what selects the case, as the settings of conditional text show it
 * (`LogicCaseControl`).
 */
export function ConditionalSectionCaseSettings({
  blockMeta,
  branches,
  branch,
  index,
  ...actions
}: RichTextLogicBranchSettingsProps) {
  const { casesAtOpening } = useDynamicTextEnvironment();
  const { state, change, formScope } = useConditionalSectionSettings(
    blockMeta,
    branches,
    actions,
  );
  return (
    <ConditionalSectionSettingsRow
      place="branch"
      // Read only by a screen reader, so English.
      name={`Case ${index + 1} settings`}
    >
      <FormAnswerScopeProvider value={formScope}>
        <LogicCaseControl
          name="conditional-section"
          state={state}
          apply={(next, written) => void change(next, written)}
          caseKey={branch.key}
          hadAtOpening={casesAtOpening.has(branch.key)}
        />
      </FormAnswerScopeProvider>
    </ConditionalSectionSettingsRow>
  );
}
