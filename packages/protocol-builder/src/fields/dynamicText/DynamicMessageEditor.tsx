import {
  type RefObject,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import RichTextEditorField, {
  type RichTextAssetBlocks,
  type RichTextCommands,
  type RichTextFieldBlocks,
  type RichTextInlineValueHandle,
  type RichTextInlineValues,
  type RichTextInsertAbility,
  type RichTextInsertItem,
  type RichTextInsertState,
  type RichTextVersion,
  type RichTextVersionsHandle,
  type RichTextVersionsSettings,
  LogicBlockIcon,
  LogicIcon,
} from '@codaco/fresco-ui/form/fields/RichTextEditor';
import { FormStoreContext } from '@codaco/fresco-ui/form/store/formStoreProvider';
import {
  dynamicValueNamesIn,
  findSiteMessageProblem,
  type LocaleTag,
  missingContextualValuesOf,
  parseDynamicValueName,
  type TextHeadingLevel,
} from '@codaco/protocol-validation';

import {
  useJoinStageStep,
  useStageRestoreCount,
} from '../../form/StageHistoryProvider.tsx';
import type { ConditionDraft } from '../../localization/conditionText.ts';
import {
  type DynamicValueChoice,
  isFlagChoice,
} from '../../localization/dynamicValueCatalog.ts';
import {
  documentToMessage,
  type FieldText,
  type InlineLogicLabels,
  inlineLogicMetaOf,
  type MessageDocumentFormat,
  messageToDocument,
} from '../../localization/messageDocument.ts';
import {
  PLAIN_TEXT_TOOLBAR,
  richTextToolbarFor,
} from '../../localization/textShape.ts';
import { useMessageDocument } from '../../localization/useMessageDocument.ts';
import type { RichTextContent } from '../../markdown/markdownAdapter.ts';
import { type TakeOut, takeOutNow, takeOutOnClose } from '../takeOutOnClose.ts';
import { attributeInsertItem } from './attributeInsertItem.ts';
import { AttributeMenu } from './AttributeMenu.tsx';
import {
  type CodebookDefinitionSlot,
  useCodebookDefinitionSlot,
  type ValueEditorProps,
} from './codebookDefinitionSlot.ts';
import { DynamicTextEnvironmentContext } from './editorEnvironment.ts';
import { FunctionPopover } from './FunctionPopover.tsx';
import {
  inlineLogicChange,
  inlineLogicStateOf,
  isAsPutIn,
  versionWithoutValue,
} from './inlineLogicModel.ts';
import { InlineLogicSettings } from './InlineLogicSettings.tsx';
import {
  type LogicBlockState,
  logicBlockOf,
  logicBlockWithKind,
  newConditionVersion,
} from './logicBlockModel.ts';
import { useLogicBlocks } from './LogicBlockView.tsx';
import { firstAvailableLogicKind } from './logicOptions.ts';
import {
  logicWithoutRules,
  writeConditionsTo,
} from './LogicSettingsControls.tsx';
import type { DynamicMessageSite } from './messageSite.ts';
import { useEditorEnvironment } from './useEditorEnvironment.ts';
import { useFunctionPills } from './useFunctionPills.tsx';
import {
  inlineLogicCaseCaption,
  inlineLogicLabels,
  inlineLogicTitle,
} from './versionLabels.ts';

const messages = defineMessages({
  logicBlock: {
    id: 'protocolBuilder.dynamicText.logicBlockButton',
    defaultMessage: 'Conditional section',
    description:
      'Item of a text editor’s Insert menu that puts in a conditional section: paragraphs or questions that are shown only in some cases, such as only when the participant is over 18.',
  },
  logicBlockDescription: {
    id: 'protocolBuilder.dynamicText.logicBlockDescription',
    defaultMessage: 'Show paragraphs or questions only in some cases.',
    description:
      'What “Conditional section” does, under its name in the Insert menu of the editor of a form.',
  },
  logicBlockTextDescription: {
    id: 'protocolBuilder.dynamicText.logicBlockTextDescription',
    defaultMessage: 'Show paragraphs only in some cases.',
    description:
      'What “Conditional section” does, under its name in the Insert menu of a text editor that has no form fields.',
  },
  logicDescription: {
    id: 'protocolBuilder.dynamicText.logicDescription',
    defaultMessage:
      'Change words in a sentence, such as “friend” or “friends”.',
    description:
      'What “Conditional text” does, under its name in the Insert menu of a text editor.',
  },
  logicUnavailable: {
    id: 'protocolBuilder.dynamicText.logicUnavailable',
    defaultMessage:
      'Conditional text and conditional sections cannot be added here.',
    description:
      'Shown under “Conditional text” and “Conditional section” in the Insert menu of a text editor in which neither can be added, such as a translation.',
  },
  unreadable: {
    id: 'protocolBuilder.dynamicText.unreadable',
    defaultMessage:
      'This wording cannot be edited here, because the editor does not support the way it is written. It is shown below as it is stored.',
    description:
      'Shown in place of a text editor when the stored text cannot be opened, such as text in an imported or hand-written protocol that chooses between versions inside a sentence in a way that the editor does not recognise.',
  },
});

/**
 * The fields of a form, for the text of a form (the form section's
 * document): how their blocks are drawn, the question, hint and settings of
 * each, and where the ones the researcher writes go.
 */
type DynamicMessageFields = Readonly<{
  blocks: RichTextFieldBlocks;
  /** The field each field block names, as `messageToDocument` reads it. */
  fieldText: (fieldId: string) => FieldText | undefined;
  /**
   * The question, hint and settings of each field the text places, by field
   * id, each time the text changes: called before `onMessageChange`. Not
   * called where the blocks contain no text (`blocks.text`).
   */
  onFieldTextsChange?: (fieldTexts: ReadonlyMap<string, FieldText>) => void;
  /** The Insert menu's item that puts in a field. */
  insertItem: (insert: RichTextInsertAbility) => RichTextInsertItem;
}>;

type DynamicMessageEditorProps = Readonly<{
  id: string;
  name: string;
  ariaDescribedBy: string;
  ariaLabelledBy?: string;
  ariaInvalid?: boolean;
  ariaRequired?: boolean;
  placeholder?: string;
  autoFocus?: boolean;
  disabled?: boolean;
  readOnly: boolean;
  markdown: boolean;
  singleLine: boolean;
  /**
   * How the files the text holds as blocks are drawn and chosen, for text
   * declared to hold them (`textFieldPropsFor`). Absent for any other text,
   * where an image written into it is read as its description.
   */
  assetBlocks?: RichTextAssetBlocks;
  /**
   * The largest heading that the text may contain, for text declared to be
   * shown under a title (`textFieldPropsFor`): the toolbar offers no larger
   * one. Absent, it offers every level.
   */
  topHeadingLevel?: TextHeadingLevel;
  /** For the text of a form: its fields, as blocks of the text. */
  fields?: DynamicMessageFields;
  message: string;
  onMessageChange: (message: string | undefined) => void;
  /**
   * The message that the editor's history starts from, for an editor that
   * opens on a change that is not saved yet: the first Undo puts it back
   * (see the rich text editor's `historyStart`).
   */
  historyStart?: string;
  /**
   * Whether the toolbar offers emoji, and typing `:` suggests them, as the
   * rich text editor's `emojiMenu` says. Offered by default.
   */
  emojiMenu?: boolean;
  locale: LocaleTag;
  site: DynamicMessageSite;
  /**
   * False where the host says what is wrong with the text itself, as the
   * translation table does once the researcher leaves the cell.
   */
  showsProblems?: boolean;
  /** Classes for the editor's own frame, which holds its text and toolbar. */
  className?: string;
  /**
   * Given the editor's commands (`RichTextCommands`), for a host that changes
   * the text from outside the toolbar.
   */
  commandsRef?: RefObject<RichTextCommands | null>;
  /**
   * Given what the text calls its inline logic (`InlineLogicLabels`), for a
   * host that puts in content read outside the editor, such as a field's
   * block with its question.
   */
  logicLabelsRef?: RefObject<InlineLogicLabels | null>;
}>;

/**
 * What the pill of the value `valueName` opens: a function's parameters, in a
 * popover, and the editor of the Label or of a dynamic attribute (one of an
 * entity's type or of the interview) where the slot around the text has one
 * (`CodebookDefinitionSlot`). Undefined where it opens nothing, as an
 * attribute's pill does.
 */
const valueEditorOf = (
  valueName: string,
  slot: CodebookDefinitionSlot,
): 'function' | 'label' | 'dynamicAttribute' | undefined => {
  switch (parseDynamicValueName(valueName)?.kind) {
    case 'function':
      return 'function';
    case 'label':
      return slot.LabelEditor === undefined ? undefined : 'label';
    case 'dynamicAttribute':
    case 'interviewDynamicAttribute':
      return slot.DynamicAttributeEditor === undefined
        ? undefined
        : 'dynamicAttribute';
    case 'attribute':
    case 'condition':
    case 'contextual':
    case 'intrinsic':
    case undefined:
    default:
      return undefined;
  }
};

/**
 * A value whose editor opens, the pill it opens from, and where its
 * “Remove from this wording” takes it out: the text, or the case of
 * conditional text whose Show field the pill is in.
 */
type OpenValue = Readonly<{
  valueName: string;
  anchor: HTMLElement;
  placedIn: 'text' | Readonly<{ logic: RichTextVersionsHandle; key: string }>;
  /** The pill, whose data a function's popover shows and changes. */
  handle: RichTextInlineValueHandle;
}>;

/**
 * The value whose editor was opened last, whether it is still open, and which
 * opening it is: each opening starts afresh.
 */
type OpenedValue = OpenValue & Readonly<{ open: boolean; opening: number }>;

/** Conditional text whose settings are open. */
type OpenLogic = Readonly<{
  handle: RichTextVersionsHandle;
  /**
   * For conditional text that the Insert menu put in as the settings opened:
   * the words that it wrapped (`RichTextVersionsInsert.wrapSelection`), and
   * whether what its cases depend on is still to be chosen.
   */
  putIn?: Readonly<{ wrapped: RichTextVersion['content']; choosing: boolean }>;
}>;

const EMPTY_DOCUMENT: RichTextContent = {
  type: 'doc',
  content: [{ type: 'paragraph' }],
};

/**
 * One translation of text that a participant reads, with values that the
 * interview fills in. Values show as pills; the Attribute menu (the toolbar
 * button, or typing `{`) offers what this place can show. A function's
 * parameters are written in the slots of its pill (`useFunctionPills`), or
 * in the popover that its pill opens; a Label's or a dynamic attribute's
 * pill opens its own editor, where the slot around the text has one
 * (`CodebookDefinitionSlot`). Conditional text chooses the words of part of a
 * line by rules, an answer or a number; its pill opens its settings in the
 * page, under its line (`InlineLogicSettings`). Text of several lines can
 * also contain conditional sections: content shown only in some cases.
 *
 * The conditions that its logic creates are written to the owner of the
 * text (`EditorOwner`): the stage, or the node type whose Label the text is.
 */
export function DynamicMessageEditor({
  id,
  name,
  ariaDescribedBy,
  ariaLabelledBy,
  ariaInvalid,
  ariaRequired,
  placeholder,
  autoFocus,
  disabled,
  readOnly,
  markdown,
  singleLine,
  assetBlocks,
  topHeadingLevel,
  fields,
  message,
  onMessageChange,
  historyStart,
  emojiMenu = true,
  locale,
  site,
  showsProblems = true,
  className,
  commandsRef,
  logicLabelsRef,
}: DynamicMessageEditorProps) {
  const intl = useAppIntl();
  const holdsAssetBlocks = assetBlocks !== undefined;
  const format = useMemo(
    (): MessageDocumentFormat => ({
      markdown,
      singleLine,
      assetBlocks: holdsAssetBlocks,
    }),
    [markdown, singleLine, holdsAssetBlocks],
  );
  const multiLine = markdown && !singleLine;
  const { context } = site;
  // The editor's commands, for the logic blocks the toolbar puts in: the
  // host's ref, if it asks for them too.
  const ownCommands = useRef<RichTextCommands | null>(null);
  const commands = commandsRef ?? ownCommands;

  const logicBlocks = useLogicBlocks();
  const slot = useCodebookDefinitionSlot();
  // The conditional text whose settings are open, outermost first, as one can
  // be inside a case of another; and the value whose editor is open.
  const [openLogic, setOpenLogic] = useState<readonly OpenLogic[]>([]);
  // Set while the Insert menu puts in conditional text, whose settings open
  // at once (`versions.onActivate`).
  const puttingInLogic = useRef(false);
  const [openValue, setOpenValue] = useState<OpenedValue | null>(null);
  const openValueFrom = (value: OpenValue) =>
    setOpenValue((last) => ({
      ...value,
      open: true,
      opening: (last?.opening ?? 0) + 1,
    }));
  // What a close takes out of the text is part of what put it there, for the
  // stage's Undo, not a deletion.
  const join = useJoinStageStep();

  // A rule changed from this editor is a step of its own undo history,
  // which only its own field takes in (`useDefinitionsHistory`).
  const { environment, naming, choices, pillLabelsKey, outsideHistory } =
    useEditorEnvironment({
      site,
      locale,
      readOnly,
      disabled,
      formFieldVariable:
        fields === undefined
          ? undefined
          : (fieldId: string) => fields.fieldText(fieldId)?.variable,
    });
  const conditionValues = environment.conditions.values;
  const writesConditions = environment.conditions.writes;
  const { setPendingLogicBlock } = environment;

  const pillsKey = JSON.stringify([
    pillLabelsKey,
    message === '' ? [] : dynamicValueNamesIn(message),
  ]);

  const logicLabels = inlineLogicLabels({ intl, naming, locale });
  useEffect(() => {
    if (logicLabelsRef !== undefined) logicLabelsRef.current = logicLabels;
  });

  const functionPills = useFunctionPills({ environment, naming, commands });

  const inlineValues: RichTextInlineValues = {
    spec: functionPills.spec,
    text: functionPills.text,
    // Pills are drawn with slots only while their parameters can be written.
    version: `${pillsKey}:${functionPills.editable}`,
    // Only what the text can show as words can be typed as `{name}`.
    written: choices
      .filter(
        (choice: DynamicValueChoice) =>
          !isFlagChoice(choice) && choice.unshowable !== 'chooses',
      )
      .map((choice) => ({ id: choice.name, text: `{${choice.name}}` })),
    ...(functionPills.slots !== undefined && { slots: functionPills.slots }),
    onActivate: (valueName, anchor, handle) => {
      if (valueEditorOf(valueName, slot) === undefined) return;
      // A pill in a Show field is in a case of conditional text whose
      // settings are open.
      const showField = anchor.closest('[data-version-field]');
      if (showField === null) {
        openValueFrom({ valueName, anchor, placedIn: 'text', handle });
        return;
      }
      const key = showField.getAttribute('data-version-field');
      const logic = openLogic.find(
        (each) => each.handle.id === showField.getAttribute('data-version-of'),
      )?.handle;
      if (key === null || logic === undefined) return;
      openValueFrom({ valueName, anchor, placedIn: { logic, key }, handle });
    },
  };

  const restores = useStageRestoreCount(useContext(FormStoreContext));
  const opened = useMessageDocument({
    text: message,
    // The fields' text is read as the document opens; the message decides it,
    // except when Undo or Redo puts the stage back: the questions of the
    // fields can then change under a message that stays the same.
    // What inline logic is called follows the interface's language and the
    // language being edited.
    openKey: `${markdown}:${singleLine}:${holdsAssetBlocks}:${fields?.blocks.text ?? ''}:${intl.locale}:${locale}:${restores}`,
    open: (text) =>
      messageToDocument(text, format, {
        inlineLogic: logicLabels,
        inlineValueData: functionPills.inlineValueData,
        ...(fields !== undefined && {
          fieldText: fields.fieldText,
          fieldBlockText: fields.blocks.text ?? 'editable',
        }),
      }),
    write: (next) => {
      const written = documentToMessage(next, format);
      fields?.onFieldTextsChange?.(written.fieldTexts);
      functionPills.write(next);
      return written.message;
    },
    // A condition that the text no longer uses stays with its owner until
    // the owner is saved (`withoutUnusedTextDefinitions`), so logic cut from
    // one text and pasted into another, or brought back by an undo, keeps its
    // rules.
    onWrite: onMessageChange,
    historyStart,
  });

  // While a slot has the keyboard, the uses of its pill are being written:
  // the problem line does not report them.
  const skip = functionPills.skipIn(opened.content);
  const skipKey = JSON.stringify([...(skip ?? [])]);
  const problem = useMemo(() => {
    if (!showsProblems || message === '') return undefined;
    return findSiteMessageProblem(message, context, locale, skip);
    // `skipKey` stands for the set, which is new on every render.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [showsProblems, message, context, locale, skipKey]);

  if (opened.problem !== undefined) {
    return (
      <div className="flex flex-col gap-2" data-unreadable-text={name}>
        <p className="text-destructive text-sm">
          {intl.formatMessage(messages.unreadable)}
        </p>
        <pre className="text-sm break-words whitespace-pre-wrap">{message}</pre>
      </div>
    );
  }

  const insertLogicBlock = () => {
    const kind = firstAvailableLogicKind({ writesConditions, choices });
    if (kind === undefined) return;
    const written: Record<string, ConditionDraft> = {};
    const empty: LogicBlockState = {
      kind,
      conditionVersions: [],
      value: undefined,
      answerKeys: [],
    };
    const state = logicBlockWithKind(empty, kind, choices, () => {
      const added = newConditionVersion();
      written[added.conditionVersion.conditionId] = added.condition;
      return added.conditionVersion;
    });
    const { meta, branches } = logicBlockOf(state, locale);
    const element = commands.current?.insertLogicBlock(meta, branches) ?? null;
    // The text is changed first and the owner after it, as the field hands
    // the editor its own document back only while it writes the message.
    if (element !== null) writeConditionsTo(environment, written);
    setPendingLogicBlock(element);
  };

  // Takes the value whose editor is open out of the wording that it is in.
  const removeOpenValue = ({ valueName, placedIn }: OpenValue) => {
    if (placedIn === 'text') {
      commands.current?.removeInlineValues(valueName);
      return;
    }
    const attributes = placedIn.logic.attributes();
    if (attributes === undefined) return;
    placedIn.logic.update(
      versionWithoutValue(attributes, placedIn.key, valueName),
    );
  };

  // New logic only where logic can be changed (`changesLogic`).
  const logicKind = environment.changesLogic
    ? firstAvailableLogicKind({ writesConditions, choices })
    : undefined;

  // Wraps the line, or what is selected, in new conditional text whose first
  // case contains it, and opens its settings.
  const insertInlineLogic = (insert: RichTextInsertAbility) => {
    if (logicKind === undefined) return;
    const written: Record<string, ConditionDraft> = {};
    const empty: LogicBlockState = {
      kind: logicKind,
      conditionVersions: [],
      value: undefined,
      answerKeys: [],
    };
    const state = logicBlockWithKind(empty, logicKind, choices, () => {
      const added = newConditionVersion();
      written[added.conditionVersion.conditionId] = added.condition;
      return added.conditionVersion;
    });
    puttingInLogic.current = true;
    const element = insert.commands.insertVersions({
      ...inlineLogicChange(state, locale, logicLabels),
      wrapSelection: true,
    });
    if (element === null) {
      puttingInLogic.current = false;
      return;
    }
    // The text is changed first and the owner after it, as the field hands
    // the editor its own document back only while it writes the message.
    writeConditionsTo(environment, written);
  };

  /**
   * Whether conditional text that was just put in is taken back as its
   * settings close: what its cases depend on was never chosen, or they
   * depend on rules, have none, and nothing has been written in it. As
   * cancelling would, that leaves nothing, and conditional text with no rules
   * cannot be saved. Words that were written are kept, and saving then says
   * that a rule is missing.
   */
  const isUnfinished = ({ handle, putIn }: OpenLogic): boolean => {
    const attributes = handle.attributes();
    const meta = inlineLogicMetaOf(attributes?.meta);
    if (putIn === undefined || attributes === undefined || meta === undefined) {
      return false;
    }
    if (putIn.choosing) return true;
    const { versions } = attributes;
    const state = inlineLogicStateOf(
      meta,
      versions.map(({ key }) => key),
    );
    return (
      logicWithoutRules(state, conditionValues) &&
      isAsPutIn(versions, putIn.wrapped)
    );
  };

  // The settings of `logic` have closed, and with them those of conditional
  // text inside it. What was not finished is taken back, with the words that
  // it wrapped put back, so that Undo does not bring it back.
  const closeLogic = (
    logic: OpenLogic,
    { takeOut }: Readonly<{ takeOut: TakeOut }>,
  ) => {
    setOpenLogic((current) =>
      current.filter(
        ({ handle }) =>
          handle !== logic.handle && !handle.isInside(logic.handle),
      ),
    );
    const { putIn } = logic;
    if (putIn === undefined || !isUnfinished(logic)) return;
    // The keyboard stays where the researcher moved it, if they closed the
    // settings by moving it to something else on the page.
    takeOut((focus) => join(() => logic.handle.takeBack(putIn.wrapped, focus)));
  };

  const onActivateLogic = (handle: RichTextVersionsHandle) => {
    const isPutIn = puttingInLogic.current;
    puttingInLogic.current = false;
    const putIn = isPutIn
      ? {
          wrapped: handle.attributes()?.versions[0]?.content ?? [],
          choosing: true,
        }
      : undefined;
    // The settings of conditional text around it stay open. Any others close
    // by themselves, as what they belong to is no longer selected.
    setOpenLogic((current) => {
      const known = current.find((each) => each.handle === handle);
      return [
        ...current.filter(
          (each) => each.handle !== handle && !each.handle.isInside(handle),
        ),
        known ?? { handle, ...(putIn !== undefined && { putIn }) },
      ];
    });
  };

  const logicSettings = openLogic.map((logic): RichTextVersionsSettings => {
    const { handle, putIn } = logic;
    return {
      handle,
      name: 'Conditional text settings',
      // As with a block just put in, a press anywhere else on the page closes
      // the settings of conditional text that the close takes back.
      closesOnOutsidePress: () => isUnfinished(logic),
      onClose: (change) => closeLogic(logic, change),
      children: (
        <InlineLogicSettings
          handle={handle}
          justPutIn={putIn !== undefined}
          choosing={putIn?.choosing === true}
          onChosen={() =>
            setOpenLogic((current) =>
              current.map((each) =>
                each.handle === handle && each.putIn !== undefined
                  ? { ...each, putIn: { ...each.putIn, choosing: false } }
                  : each,
              ),
            )
          }
        />
      ),
    };
  });

  // Built-in wording that must show a contextual attribute, in a version
  // that leaves it out: the Insert menu's Attribute item and its list mark
  // it (`attributeInsertItem`, `AttributeMenu`).
  const missing =
    context.contextual === undefined || message === ''
      ? []
      : missingContextualValuesOf(message, context.contextual, locale);

  const attributeList = (insert: RichTextInsertState) => (
    <AttributeMenu insert={insert} missing={missing} />
  );
  const noLogic = logicKind === undefined && {
    reason: intl.formatMessage(messages.logicUnavailable),
  };
  const insertItems = (
    insert: RichTextInsertAbility,
  ): readonly RichTextInsertItem[] => [
    attributeInsertItem(intl, insert, missing),
    {
      key: 'logic',
      group: 'content',
      place: 'sentence',
      icon: <LogicIcon />,
      label: intl.formatMessage(inlineLogicTitle),
      description: intl.formatMessage(messages.logicDescription),
      disabled: !insert.canInsertVersions || logicKind === undefined,
      ...noLogic,
      onSelect: () => insertInlineLogic(insert),
    },
    ...(multiLine
      ? [
          {
            key: 'logicBlock',
            group: 'content' as const,
            place: 'ownLine' as const,
            icon: <LogicBlockIcon />,
            label: intl.formatMessage(messages.logicBlock),
            description: intl.formatMessage(
              fields === undefined
                ? messages.logicBlockTextDescription
                : messages.logicBlockDescription,
            ),
            disabled: !insert.canInsertLogicBlocks || logicKind === undefined,
            ...noLogic,
            onSelect: insertLogicBlock,
          },
        ]
      : []),
    ...(fields === undefined ? [] : [fields.insertItem(insert)]),
  ];

  const toolbarOptions = markdown
    ? richTextToolbarFor(singleLine, [], topHeadingLevel)
    : PLAIN_TEXT_TOOLBAR;

  return (
    <DynamicTextEnvironmentContext value={environment}>
      <div className="flex flex-col gap-1">
        <RichTextEditorField
          id={id}
          name={name}
          aria-describedby={ariaDescribedBy}
          aria-labelledby={ariaLabelledBy}
          aria-invalid={ariaInvalid === true || problem !== undefined}
          aria-required={ariaRequired}
          placeholder={placeholder}
          autoFocus={autoFocus}
          disabled={disabled}
          readOnly={readOnly}
          singleLine={singleLine}
          changeMode="input"
          toolbarOptions={toolbarOptions}
          emojiMenu={emojiMenu}
          inlineValues={inlineValues}
          versions={{
            onActivate: (_meta, _element, _position, handle) =>
              onActivateLogic(handle),
            settings: logicSettings,
            caseLabel: (meta, key) => {
              const logic = inlineLogicMetaOf(meta);
              return logic === undefined
                ? undefined
                : inlineLogicCaseCaption(
                    {
                      intl,
                      naming,
                      locale,
                      conditionSentence: environment.conditionSentence,
                      hasCondition: (conditionId) =>
                        Object.hasOwn(conditionValues, conditionId),
                    },
                    logic,
                    key,
                  );
            },
          }}
          insertTools={{ items: insertItems, list: attributeList }}
          {...(multiLine && { logicBlocks })}
          {...(fields !== undefined && { fieldBlocks: fields.blocks })}
          {...(assetBlocks !== undefined && { assetBlocks })}
          {...(opened.historyStart !== undefined && {
            historyStart: opened.historyStart,
          })}
          {...(outsideHistory !== undefined && { outsideHistory })}
          value={opened.content ?? EMPTY_DOCUMENT}
          onChange={(next) => {
            opened.onDocumentChange(next);
            // The text is changed first and the owner after it, as the field
            // hands the editor its own document back only while it writes
            // the message.
            functionPills.flush();
          }}
          className={className}
          commandsRef={commands}
        />
        {problem !== undefined && (
          <output aria-live="polite" className="text-destructive block text-sm">
            {problem}
          </output>
        )}
        {functionPills.controlsFor(opened.content)}
        {openValue !== null && (
          <ValueEditor
            key={openValue.opening}
            {...openValue}
            slot={slot}
            onClose={(takeOut) => {
              // Stays mounted until another pill is opened, so that a dialog
              // is drawn as it closes and then returns the keyboard.
              setOpenValue({ ...openValue, open: false });
              // A function's parameters that the popover left incomplete
              // are taken back or put back, as when a slot is left, once the
              // press that closed it has landed (`takeOutOnClose`): the
              // keyboard stays wherever it went.
              if (
                parseDynamicValueName(openValue.valueName)?.kind === 'function'
              ) {
                takeOut(() => join(() => openValue.handle.leave()));
              }
            }}
            {...(!readOnly &&
              disabled !== true && {
                onRemove: () => removeOpenValue(openValue),
              })}
          />
        )}
      </div>
    </DynamicTextEnvironmentContext>
  );
}

/** The editor of the value whose pill was activated (`valueEditorOf`). */
function ValueEditor({
  valueName,
  anchor,
  handle,
  open,
  slot,
  onClose,
  onRemove,
}: OpenedValue &
  Readonly<{
    slot: CodebookDefinitionSlot;
    /** The editor closed: `takeOut` takes out what the close takes out. */
    onClose: (takeOut: TakeOut) => void;
    onRemove?: () => void;
  }>) {
  const props: ValueEditorProps = {
    anchor,
    open,
    onOpenChange: (next, closing) => {
      if (!next) {
        onClose(
          closing === undefined
            ? takeOutNow
            : takeOutOnClose(closing.reason, closing.event, null),
        );
      }
    },
    valueName,
    ...(onRemove !== undefined && { onRemove }),
  };
  const editor = valueEditorOf(valueName, slot);
  if (editor === 'function') {
    return <FunctionPopover {...props} handle={handle} />;
  }
  if (editor === 'label' && slot.LabelEditor !== undefined) {
    return <slot.LabelEditor {...props} />;
  }
  if (
    editor === 'dynamicAttribute' &&
    slot.DynamicAttributeEditor !== undefined
  ) {
    return <slot.DynamicAttributeEditor {...props} />;
  }
  return null;
}
