import { Trash2 } from 'lucide-react';
import { useRef, useSyncExternalStore } from 'react';

import { commonMessages } from '@codaco/app-i18n/common';
import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Alert, AlertDescription } from '@codaco/fresco-ui/Alert';
import { Button } from '@codaco/fresco-ui/Button';
import useDialog from '@codaco/fresco-ui/dialogs/useDialog';
import {
  LogicIcon,
  type RichTextInsertState,
  type RichTextInsertTools,
  RichTextVersionField,
  type RichTextVersionsHandle,
} from '@codaco/fresco-ui/form/fields/RichTextEditor';
import { Popover } from '@codaco/fresco-ui/Popover';
import { presentationalTextValue } from '@codaco/fresco-ui/PresentationalText';

import { useFinishStageStep } from '../../form/StageHistoryProvider.tsx';
import type { ConditionDraft } from '../../localization/conditionText.ts';
import { inlineLogicMetaOf } from '../../localization/messageDocument.ts';
import { FORM_DOCUMENT_POPUP } from '../../sections/form-document/formDocumentEnvironment.ts';
import { type TakeOut, takeOutNow, takeOutOnClose } from '../takeOutOnClose.ts';
import { attributeInsertItem } from './attributeInsertItem.ts';
import { AttributeMenu } from './AttributeMenu.tsx';
import { useDynamicTextEnvironment } from './editorEnvironment.ts';
import {
  inlineLogicChange,
  inlineLogicOf,
  inlineLogicStateOf,
} from './inlineLogicModel.ts';
import type { LogicBlockState } from './logicBlockModel.ts';
import {
  LogicSettingsControls,
  logicWithoutRules,
  useVersionDropConfirmation,
  writeConditionsTo,
} from './LogicSettingsControls.tsx';
import {
  PillPopoverContent,
  PillPopoverHeading,
} from './PillPopoverContent.tsx';
import { inlineLogicLabels } from './versionLabels.ts';

const messages = defineMessages({
  title: {
    id: 'protocolBuilder.inlineLogic.title',
    defaultMessage: 'Logic',
    description:
      'Heading of the popover where the settings of logic inside a sentence are edited: wording that changes with the case, such as “Are you” for the participant and “Is this person” for anyone else. Also the toolbar button that puts such logic into text.',
  },
  show: {
    id: 'protocolBuilder.inlineLogic.show',
    defaultMessage: 'Show',
    description:
      'Label of the field in the settings of logic inside a sentence where the researcher writes the wording that is shown in one case.',
  },
  nothingShown: {
    id: 'protocolBuilder.inlineLogic.nothingShown',
    defaultMessage: 'Nothing is shown',
    description:
      'Shown in an empty field of the settings of logic inside a sentence: in that case, the participant sees nothing in its place.',
  },
  wordingOnly: {
    id: 'protocolBuilder.inlineLogic.wordingOnly',
    defaultMessage: 'Only the wording of each case can be changed here.',
    description:
      'Note in the settings of logic inside a sentence, where its rules and cases are shown but cannot be changed.',
  },
  remove: {
    id: 'protocolBuilder.inlineLogic.remove',
    defaultMessage: 'Delete logic',
    description:
      'Button that deletes logic inside a sentence from the text, with the wording of all of its cases.',
  },
  removeTitle: {
    id: 'protocolBuilder.inlineLogic.removeTitle',
    defaultMessage: 'Delete logic?',
    description:
      'Title of the dialog that asks a researcher to confirm deleting logic inside a sentence whose cases contain wording.',
  },
  removeDescription: {
    id: 'protocolBuilder.inlineLogic.removeDescription',
    defaultMessage: 'This logic contains wording, which is deleted with it.',
    description:
      'Explanation in the dialog that asks a researcher to confirm deleting logic inside a sentence whose cases contain wording.',
  },
});

/** The list that the Attribute item of a Show field's Insert menu opens. */
const attributeList = (insert: RichTextInsertState) => (
  <AttributeMenu insert={insert} />
);

/** The keys of the versions of the element that show something. */
const versionsWithContent = (handle: RichTextVersionsHandle): string[] =>
  (handle.attributes()?.versions ?? [])
    .filter(({ content }) => content.length > 0)
    .map(({ key }) => key);

type InlineLogicSettingsProps = Readonly<{
  /** The element of inline logic, as the editor gave it (`onActivate`). */
  handle: RichTextVersionsHandle;
  /**
   * Told while a question that the settings ask (a confirmation) is open
   * over them: they stay open behind it.
   */
  onAsking: (asking: boolean) => void;
  /** Closes the settings, once the logic they belong to is deleted. */
  onClose: () => void;
  /** Whether the logic was put in as the settings opened. */
  justPutIn: boolean;
}>;

/**
 * The settings of inline logic: its logic and rules, shared with logic
 * blocks (`LogicSettingsControls`), the wording of each case written in a
 * Show field (one line, with Bold, Italic, Emoji and the Attribute menu),
 * and Delete logic. Each change is an edit of the text
 * that undo reverses, in one history with the text around it; a change that
 * removes cases with wording, and deleting logic with wording, ask first.
 */
function InlineLogicSettings({
  handle,
  onAsking,
  onClose,
  justPutIn,
}: InlineLogicSettingsProps) {
  const intl = useAppIntl();
  const { confirm } = useDialog();
  const environment = useDynamicTextEnvironment();
  const confirmDrop = useVersionDropConfirmation('wording', onAsking);
  const attributes = useSyncExternalStore(handle.subscribe, handle.attributes);
  const meta = inlineLogicMetaOf(attributes?.meta);
  useFinishStageStep(
    justPutIn &&
      attributes !== undefined &&
      meta !== undefined &&
      logicWithoutRules(
        inlineLogicStateOf(
          meta,
          attributes.versions.map(({ key }) => key),
        ),
        environment.conditions.values,
      ),
  );
  if (attributes === undefined || meta === undefined) return null;

  const labels = inlineLogicLabels({
    intl,
    naming: environment.naming,
    locale: environment.locale,
  });
  const keys = attributes.versions.map(({ key }) => key);
  const state = inlineLogicStateOf(meta, keys);
  // Named afresh rather than from the element, whose names were given as
  // it was read and may be in another language, or none.
  const headingOf = (key: string) => labels.versionLabel(meta, key);

  const apply = async (
    next: LogicBlockState,
    written: Readonly<Record<string, ConditionDraft>> = {},
  ) => {
    const kept = new Set(inlineLogicOf(next, environment.locale).keys);
    const dropped = versionsWithContent(handle).filter((key) => !kept.has(key));
    if (!(await confirmDrop(dropped.length))) return;
    // The text is changed first and the owner after it, as the field hands
    // the editor its own document back only while it writes the message.
    handle.update(inlineLogicChange(next, environment.locale, labels));
    writeConditionsTo(environment, written);
  };

  const remove = async () => {
    if (versionsWithContent(handle).length > 0) {
      onAsking(true);
      const confirmed = await confirm({
        title: intl.formatMessage(messages.removeTitle),
        description: intl.formatMessage(messages.removeDescription),
        confirmLabel: intl.formatMessage(messages.remove),
        cancelLabel: intl.formatMessage(commonMessages.cancel),
        intent: 'destructive',
        dataAttributes: FORM_DOCUMENT_POPUP.attributes,
        onConfirm: () => undefined,
      }).finally(() => onAsking(false));
      if (confirmed !== true) return;
    }
    handle.remove();
    onClose();
  };

  // What a Show field offers besides marks and emoji.
  const showFieldTools: RichTextInsertTools = {
    items: (insert) => [attributeInsertItem(intl, insert)],
    list: attributeList,
  };

  // The case's wording, written in its Show field.
  const showField = (key: string) => (
    <div>
      <p className="mb-1 text-sm font-bold">
        {intl.formatMessage(messages.show)}
      </p>
      <RichTextVersionField
        versions={handle}
        versionKey={key}
        // Read only by a screen reader, so English (see `@codaco/app-i18n`),
        // with the case's heading as it is shown.
        aria-label={`Show: ${presentationalTextValue(headingOf(key))}`}
        placeholder={intl.formatMessage(messages.nothingShown)}
        insertTools={showFieldTools}
      />
    </div>
  );

  // The fields are spaced by their own margins, as every list of fields is.
  return (
    <div className="w-[36rem] max-w-full" data-inline-logic-settings="">
      <LogicSettingsControls
        name="inline-logic"
        subject="wording"
        state={state}
        justPutIn={justPutIn}
        apply={(next, written) => void apply(next, written)}
        cases={{
          keys,
          heading: headingOf,
          content: showField,
        }}
      />
      {/* Says why the logic, shown above, cannot be changed. */}
      {!environment.changesLogic && environment.editable && (
        <Alert variant="info">
          <AlertDescription>
            {intl.formatMessage(messages.wordingOnly)}
          </AlertDescription>
        </Alert>
      )}
      {environment.changesLogic && (
        <div className="flex justify-end">
          {/* Inline logic is not a block, and has no tab: it is deleted
              from its settings. */}
          <Button
            color="destructive"
            icon={<Trash2 aria-hidden />}
            onClick={() => void remove()}
          >
            {intl.formatMessage(messages.remove)}
          </Button>
        </div>
      )}
    </div>
  );
}

/** The name of the inline logic tool and of its settings. */
export const inlineLogicTitle = messages.title;

/**
 * The popover that the pill of inline logic opens, beside the pill: its
 * settings (`InlineLogicSettings`). It stays open while a question that the
 * settings ask is open over it, and closes once the logic is gone (deleted,
 * or undone away).
 */
export function InlineLogicPopover({
  handle,
  open,
  onOpenChange,
  justPutIn = false,
}: Readonly<{
  handle: RichTextVersionsHandle;
  open: boolean;
  /**
   * Told as the popover opens or closes; as it closes, how what the close
   * takes out of the text is taken out (`takeOutOnClose`).
   */
  onOpenChange: (
    open: boolean,
    closing: Readonly<{ takeOut: TakeOut }>,
  ) => void;
  /** Whether the logic was put in as the popover opened. */
  justPutIn?: boolean;
}>) {
  const intl = useAppIntl();
  // Set while the settings ask a question over themselves.
  const asking = useRef(false);
  // In the popup, to tell where the keyboard went as it closes.
  const settingsRef = useRef<HTMLSpanElement>(null);
  const exists =
    useSyncExternalStore(handle.subscribe, handle.attributes) !== undefined;
  const title = intl.formatMessage(messages.title);
  return (
    <Popover
      open={open && exists}
      onOpenChange={(next, details) => {
        if (!next && asking.current) return;
        onOpenChange(next, {
          takeOut: takeOutOnClose(
            details.reason,
            details.event,
            settingsRef.current?.closest('[role="dialog"]') ?? null,
          ),
        });
      }}
    >
      <PillPopoverContent anchor={handle.element()} aria-label={title}>
        <span ref={settingsRef} hidden />
        <PillPopoverHeading>
          <div className="flex items-center gap-2">
            <LogicIcon className="text-info size-5 shrink-0" />
            <span className="text-lg font-bold">{title}</span>
          </div>
        </PillPopoverHeading>
        <InlineLogicSettings
          handle={handle}
          onAsking={(next) => {
            asking.current = next;
          }}
          onClose={() => onOpenChange(false, { takeOut: takeOutNow })}
          justPutIn={justPutIn}
        />
      </PillPopoverContent>
    </Popover>
  );
}
