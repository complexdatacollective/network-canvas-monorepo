import { commonMessages } from '@codaco/app-i18n/common';
import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Alert, AlertDescription } from '@codaco/fresco-ui/Alert';
import useDialog from '@codaco/fresco-ui/dialogs/useDialog';
import {
  BlockDeleteButton,
  type RichTextLogicBlockFieldScope,
} from '@codaco/fresco-ui/form/fields/RichTextEditor';

import type { ConditionDraft } from '../../localization/conditionText.ts';
import { formAnswerScopeOf } from '../../rules/formAnswerScope.ts';
import { FORM_DOCUMENT_POPUP } from '../../sections/form-document/formDocumentEnvironment.ts';
import { useDynamicTextEnvironment } from './editorEnvironment.ts';
import { type LogicBlockState, logicBlockOf } from './logicBlockModel.ts';
import {
  LogicSettingsControls,
  useVersionDropConfirmation,
  writeConditionsTo,
} from './LogicSettingsControls.tsx';

export const logicBlockMessages = defineMessages({
  title: {
    id: 'protocolBuilder.logicBlock.title',
    defaultMessage: 'Logic block',
    description:
      'Name of a logic block: content in a text that is shown only in some cases. Heading of the block in the text, and of the popover where its settings are edited.',
  },
  remove: {
    id: 'protocolBuilder.logicBlock.remove',
    defaultMessage: 'Delete logic block',
    description:
      'Button that deletes a logic block from the text, with all of its content.',
  },
  formAnswersCleared: {
    id: 'protocolBuilder.logicBlock.formAnswersCleared',
    defaultMessage:
      'When the participant submits the form, the answers to any fields in versions that are not shown are cleared.',
    description:
      'Note in the settings of a logic block in a form. A version is one of the alternative contents of the logic block, of which the participant is shown one.',
  },
  removeTitle: {
    id: 'protocolBuilder.logicBlock.removeTitle',
    defaultMessage: 'Delete logic block?',
    description:
      'Title of the dialog that asks a researcher to confirm deleting a logic block that contains content.',
  },
  removeDescription: {
    id: 'protocolBuilder.logicBlock.removeDescription',
    defaultMessage:
      'This logic block contains content, which is deleted with it.',
    description:
      'Explanation in the dialog that asks a researcher to confirm deleting a logic block that contains content, such as text or fields, in its versions.',
  },
});

/**
 * Deletes the logic block, asking first when any of its versions contains
 * content (`branchesWithContent`, fresco-ui's), as a change that removes
 * versions with content does. Resolves to whether it was deleted.
 * `onAsking` is told while the question is open.
 */
const useLogicBlockRemoval = (
  remove: () => void,
  branchesWithContent: () => readonly string[],
  onAsking?: (asking: boolean) => void,
): (() => Promise<boolean>) => {
  const intl = useAppIntl();
  const { confirm } = useDialog();
  return async () => {
    if (branchesWithContent().length > 0) {
      onAsking?.(true);
      const confirmed = await confirm({
        title: intl.formatMessage(logicBlockMessages.removeTitle),
        description: intl.formatMessage(logicBlockMessages.removeDescription),
        confirmLabel: intl.formatMessage(logicBlockMessages.remove),
        cancelLabel: intl.formatMessage(commonMessages.cancel),
        intent: 'destructive',
        // Answered without leaving the form that the block may be in.
        dataAttributes: FORM_DOCUMENT_POPUP.attributes,
        onConfirm: () => undefined,
      }).finally(() => onAsking?.(false));
      if (confirmed !== true) return false;
    }
    remove();
    return true;
  };
};

type LogicBlockSettingsProps = Readonly<{
  state: LogicBlockState;
  update: (
    meta: unknown,
    branches: readonly Readonly<{ key: string; meta: unknown }>[],
  ) => void;
  remove: () => void;
  /** The keys of the block's versions that show something (fresco-ui's). */
  branchesWithContent: () => readonly string[];
  /** Where the document's fields are, seen from the block (fresco-ui's). */
  fieldScope: () => RichTextLogicBlockFieldScope;
  /**
   * Told while a question that the settings ask (a confirmation) is open
   * over them: they stay open behind it rather than closing as it takes the
   * keyboard.
   */
  onAsking: (asking: boolean) => void;
  /** Closes the settings, once the block they belong to is deleted. */
  onClose: () => void;
  /** Whether the block was put in as the settings opened. */
  justPutIn?: boolean;
}>;

/**
 * The settings of a logic block, drawn in the popover attached to the
 * settings button in its header (`BlockSettingsPopover`): its logic and rules
 * (`LogicSettingsControls`), and Delete logic block. Each change is made at
 * once, as an edit of the text that undo reverses; a change that removes
 * versions with content, and deleting a block with content, ask first.
 */
export function LogicBlockSettings({
  state,
  update,
  remove,
  branchesWithContent,
  fieldScope,
  onAsking,
  onClose,
  justPutIn = false,
}: LogicBlockSettingsProps) {
  const intl = useAppIntl();
  const removeBlock = useLogicBlockRemoval(
    remove,
    branchesWithContent,
    onAsking,
  );
  const confirmDrop = useVersionDropConfirmation('content', onAsking);
  const environment = useDynamicTextEnvironment();
  const { changesLogic, locale } = environment;

  const apply = async (
    next: LogicBlockState,
    written: Readonly<Record<string, ConditionDraft>> = {},
  ) => {
    const { meta, branches } = logicBlockOf(next, locale);
    const kept = new Set(branches.map(({ key }) => key));
    const dropped = branchesWithContent().filter((key) => !kept.has(key));
    if (!(await confirmDrop(dropped.length))) return;
    writeConditionsTo(environment, written);
    update(meta, branches);
  };

  // In a form, the answers that the block's rules can read as the
  // participant types them: those of the fields outside the block.
  const formFieldVariable = environment.formFieldVariable;
  const formScope =
    formFieldVariable === undefined
      ? undefined
      : formAnswerScopeOf(fieldScope(), formFieldVariable);

  // The fields are spaced by their own margins, as every list of fields is,
  // in a block whose margins collapse into each other.
  return (
    <div className="w-[40rem] max-w-full">
      <LogicSettingsControls
        name="logic-block"
        subject="content"
        state={state}
        justPutIn={justPutIn}
        apply={(next, written) => void apply(next, written)}
        {...(formScope !== undefined && { formScope })}
      />
      {environment.isForm && (
        <Alert variant="info">
          <AlertDescription>
            {intl.formatMessage(logicBlockMessages.formAnswersCleared)}
          </AlertDescription>
        </Alert>
      )}
      {changesLogic && (
        <div className="flex justify-end">
          <BlockDeleteButton
            onClick={async () => {
              if (await removeBlock()) onClose();
            }}
          >
            {intl.formatMessage(logicBlockMessages.remove)}
          </BlockDeleteButton>
        </div>
      )}
    </div>
  );
}
