import { Trash2 } from 'lucide-react';
import { useEffect, useRef, useSyncExternalStore } from 'react';

import { commonMessages } from '@codaco/app-i18n/common';
import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Alert, AlertDescription } from '@codaco/fresco-ui/Alert';
import { Button } from '@codaco/fresco-ui/Button';
import useDialog from '@codaco/fresco-ui/dialogs/useDialog';
import {
  firstSettingsControlIn,
  type RichTextInsertState,
  type RichTextInsertTools,
  RichTextVersionField,
  type RichTextVersionsHandle,
} from '@codaco/fresco-ui/form/fields/RichTextEditor';
import { presentationalTextValue } from '@codaco/fresco-ui/PresentationalText';

import { useFinishStageStep } from '../../form/StageHistoryProvider.tsx';
import type { ConditionDraft } from '../../localization/conditionText.ts';
import { inlineLogicMetaOf } from '../../localization/messageDocument.ts';
import { FORM_DOCUMENT_POPUP } from '../../sections/form-document/formDocumentEnvironment.ts';
import { attributeInsertItem } from './attributeInsertItem.ts';
import { AttributeMenu } from './AttributeMenu.tsx';
import { useDynamicTextEnvironment } from './editorEnvironment.ts';
import {
  inlineLogicChange,
  inlineLogicOf,
  inlineLogicStateOf,
} from './inlineLogicModel.ts';
import {
  contentAfterChange,
  type LogicBlockState,
  logicBlockWithKind,
  newConditionVersion,
} from './logicBlockModel.ts';
import type { LogicKind } from './logicOptions.ts';
import {
  LogicKindChoice,
  LogicSettingsControls,
  logicWithoutRules,
  useVersionDropConfirmation,
  writeConditionsTo,
} from './LogicSettingsControls.tsx';
import { inlineLogicLabels } from './versionLabels.ts';

const messages = defineMessages({
  nothingShown: {
    id: 'protocolBuilder.inlineLogic.nothingShown',
    defaultMessage: 'Nothing is shown',
    description:
      'Shown in an empty field of the settings of conditional text, where the words of one case are written: in that case, the participant sees nothing in its place.',
  },
  wordingOnly: {
    id: 'protocolBuilder.inlineLogic.wordingOnly',
    defaultMessage: 'Only the words of each case can be changed here.',
    description:
      'Note in the settings of conditional text, where its rules and cases are shown but cannot be changed.',
  },
  remove: {
    id: 'protocolBuilder.inlineLogic.remove',
    defaultMessage: 'Delete conditional text',
    description:
      'Button that deletes conditional text from the text, with the words of all of its cases.',
  },
  removeTitle: {
    id: 'protocolBuilder.inlineLogic.removeTitle',
    defaultMessage: 'Delete conditional text?',
    description:
      'Title of the dialog that asks a researcher to confirm deleting conditional text whose cases contain words.',
  },
  removeDescription: {
    id: 'protocolBuilder.inlineLogic.removeDescription',
    defaultMessage: 'The words of all of its cases are deleted with it.',
    description:
      'Explanation in the dialog that asks a researcher to confirm deleting conditional text whose cases contain words. “It” is the conditional text.',
  },
});

/** The list that the Attribute item of a Show field's Insert menu opens. */
const attributeList = (insert: RichTextInsertState) => (
  <AttributeMenu insert={insert} />
);

/** Whether any version of the element shows something. */
const hasContent = (handle: RichTextVersionsHandle): boolean =>
  handle.attributes()?.versions.some(({ content }) => content.length > 0) ??
  false;

type InlineLogicSettingsProps = Readonly<{
  /** The element of inline logic, as the editor gave it (`onActivate`). */
  handle: RichTextVersionsHandle;
  /** Whether it was put in as the settings opened. */
  justPutIn: boolean;
  /**
   * Whether the researcher has still to choose what the cases of conditional
   * text just put in depend on: the settings are then that choice alone.
   */
  choosing: boolean;
  /** Called once that choice is made. */
  onChosen: () => void;
}>;

/**
 * The settings of conditional text, drawn in the page under the line that
 * contains it (`RichTextVersionsOptions.settings`): what its cases depend on
 * and a row for each case, shared with conditional sections
 * (`LogicSettingsControls`), with the words of each case written in a Show
 * field (one line, with Bold, Italic, Emoji and the Attribute menu), and the
 * button that deletes it. Each change is an edit of the text that undo
 * reverses, in one history with the text around it. A change that leaves no
 * place for the words of a case, and deleting conditional text with words,
 * ask first.
 */
export function InlineLogicSettings({
  handle,
  justPutIn,
  choosing,
  onChosen,
}: InlineLogicSettingsProps) {
  const intl = useAppIntl();
  const { confirm } = useDialog();
  const environment = useDynamicTextEnvironment();
  const confirmDrop = useVersionDropConfirmation('wording');
  const attributes = useSyncExternalStore(handle.subscribe, handle.attributes);
  const meta = inlineLogicMetaOf(attributes?.meta);
  useFinishStageStep(
    justPutIn &&
      attributes !== undefined &&
      meta !== undefined &&
      (choosing ||
        logicWithoutRules(
          inlineLogicStateOf(
            meta,
            attributes.versions.map(({ key }) => key),
          ),
          environment.conditions.values,
        )),
  );
  // Once the choice is made, the keyboard goes to the settings that take its
  // place.
  const root = useRef<HTMLDivElement>(null);
  const wasChoosing = useRef(choosing);
  useEffect(() => {
    if (wasChoosing.current && !choosing && root.current !== null) {
      firstSettingsControlIn(root.current)?.focus({ preventScroll: true });
    }
    wasChoosing.current = choosing;
  }, [choosing]);
  if (attributes === undefined || meta === undefined) return null;

  const labels = inlineLogicLabels({
    intl,
    naming: environment.naming,
    locale: environment.locale,
  });
  const cases = attributes.versions.map(({ key, content }) => ({
    key,
    filled: content.length > 0,
  }));
  const keys = attributes.versions.map(({ key }) => key);
  const state = inlineLogicStateOf(meta, keys);
  // Named afresh rather than from the element, whose names were given as
  // it was read and may be in another language, or none.
  const headingOf = (key: string) => labels.versionLabel(meta, key);

  const apply = async (
    next: LogicBlockState,
    written: Readonly<Record<string, ConditionDraft>> = {},
  ): Promise<boolean> => {
    const { from, dropped } = contentAfterChange(
      state,
      next,
      cases,
      inlineLogicOf(next, environment.locale).keys,
    );
    if (!(await confirmDrop(dropped))) return false;
    // The text is changed first and the owner after it, as the field hands
    // the editor its own document back only while it writes the message.
    handle.update(
      inlineLogicChange(
        next,
        environment.locale,
        labels,
        (key) =>
          attributes.versions.find((version) => version.key === from.get(key))
            ?.content,
      ),
    );
    writeConditionsTo(environment, written);
    return true;
  };

  const choose = async (kind: LogicKind) => {
    if (kind !== state.kind) {
      const written: Record<string, ConditionDraft> = {};
      const next = logicBlockWithKind(state, kind, environment.choices, () => {
        const added = newConditionVersion();
        written[added.conditionVersion.conditionId] = added.condition;
        return added.conditionVersion;
      });
      if (!(await apply(next, written))) return;
    }
    onChosen();
  };

  const remove = async () => {
    if (hasContent(handle)) {
      const confirmed = await confirm({
        title: intl.formatMessage(messages.removeTitle),
        description: intl.formatMessage(messages.removeDescription),
        confirmLabel: intl.formatMessage(messages.remove),
        cancelLabel: intl.formatMessage(commonMessages.cancel),
        intent: 'destructive',
        dataAttributes: FORM_DOCUMENT_POPUP.attributes,
        onConfirm: () => undefined,
      });
      if (confirmed !== true) return;
    }
    // The settings close with it.
    handle.remove();
  };

  if (choosing) {
    return (
      <div data-inline-logic-choice="" className="pb-2">
        <LogicKindChoice
          name="inline-logic-kind"
          subject="wording"
          onChoose={(kind) => void choose(kind)}
        />
      </div>
    );
  }

  // What a Show field offers besides marks and emoji.
  const showFieldTools: RichTextInsertTools = {
    items: (insert) => [attributeInsertItem(intl, insert)],
    list: attributeList,
  };

  // The case's words, written in its Show field.
  const showField = (key: string) => (
    <RichTextVersionField
      versions={handle}
      versionKey={key}
      // Read only by a screen reader, so English (see `@codaco/app-i18n`),
      // with the case's heading as it is shown.
      aria-label={`Show: ${presentationalTextValue(headingOf(key))}`}
      placeholder={intl.formatMessage(messages.nothingShown)}
      insertTools={showFieldTools}
    />
  );

  // Conditional text is not a block, and has no tab: it is deleted from its
  // settings.
  const removeButton = environment.changesLogic ? (
    <Button
      color="destructive"
      icon={<Trash2 aria-hidden />}
      onClick={() => void remove()}
    >
      {intl.formatMessage(messages.remove)}
    </Button>
  ) : undefined;

  // The fields are spaced by their own margins, as every list of fields is.
  return (
    <div ref={root} data-inline-logic-settings="">
      <LogicSettingsControls
        name="inline-logic"
        subject="wording"
        state={state}
        justPutIn={justPutIn}
        apply={(next, written) => void apply(next, written)}
        keys={keys}
        heading={headingOf}
        content={showField}
        footer={removeButton}
      />
      {/* Says why the logic, shown above, cannot be changed. */}
      {!environment.changesLogic && environment.editable && (
        <div className="pt-2 pb-4">
          <Alert variant="info">
            <AlertDescription>
              {intl.formatMessage(messages.wordingOnly)}
            </AlertDescription>
          </Alert>
        </div>
      )}
    </div>
  );
}
