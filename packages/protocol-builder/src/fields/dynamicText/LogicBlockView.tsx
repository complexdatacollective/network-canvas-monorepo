import { Plus } from 'lucide-react';
import { useRef, useState } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Button } from '@codaco/fresco-ui/Button';
import {
  BlockDeleteButton,
  BlockSettingsButton,
  BlockShelf,
  BlockShelfRoot,
  BlockTab,
  LogicBlockIcon,
  type RichTextLogicBlocks,
  type RichTextLogicBlockViewProps,
  type RichTextLogicBranchLabelProps,
} from '@codaco/fresco-ui/form/fields/RichTextEditor';
import { useInterfaceLanguage } from '@codaco/fresco-ui/interfaceLanguage';

import {
  useFinishStageStep,
  useJoinStageStep,
} from '../../form/StageHistoryProvider.tsx';
import { useLanguageNaming } from '../../localization/LanguageNaming.tsx';
import {
  logicBlockMetaOf,
  conditionVersionMetaOf,
} from '../../localization/messageDocument.ts';
import { type TakeOut, takeOutNow } from '../takeOutOnClose.ts';
import { VariablePill } from '../VariablePill.tsx';
import { VersionLabel } from './ConditionVersions.tsx';
import { useDynamicTextEnvironment } from './editorEnvironment.ts';
import {
  caseKeysOf,
  logicBlockStateOf,
  missingNumberCategories,
  numberBranchesIn,
} from './logicBlockModel.ts';
import {
  logicBlockMessages,
  LogicBlockSettings,
  useLogicBlockRemoval,
} from './LogicBlockPopover.tsx';
import { logicHeading, logicMessages } from './logicOptions.ts';
import { logicWithoutRules } from './LogicSettingsControls.tsx';
import { logicVersionLabel } from './versionLabels.ts';

const messages = defineMessages({
  addAnswer: {
    id: 'protocolBuilder.logicBlock.addAnswer',
    defaultMessage: 'Add a version for another answer',
    description:
      'Button at the foot of a logic block that has different content for each answer. It opens the block’s settings, where the researcher chooses which answers have content of their own.',
  },
  addNumberForms: {
    id: 'protocolBuilder.logicBlock.addNumberForms',
    defaultMessage: 'Add a version for each number form of {language}',
    description:
      'Button at the foot of a logic block that has a version for singular or plural numbers, shown when the block lacks versions for some of the number forms of the language being edited, which can happen when the block was copied from another language. It adds the missing versions, empty. language is the name of the language being edited, such as “Arabic”.',
  },
});

/**
 * A logic block in researcher text: its heading (what decides which branch
 * is shown), its branches, and its settings, which open in its shelf
 * (`BlockShelf`) under the heading, from the settings button in its tab
 * (`BlockTab`), as every other block's do, and as the block is put in. After
 * the settings button, the tab has the button that deletes the block, which
 * asks first when the block has content. The tab shows while the block
 * shows its chrome: while the pointer is over it, while it is selected, or
 * while its shelf is open.
 */
function LogicBlockView({
  meta,
  branches,
  content,
  editable,
  update,
  remove,
  takeBack,
  selectKeepingFocus,
  fieldScope,
  branchesWithContent,
}: RichTextLogicBlockViewProps) {
  const intl = useAppIntl();
  const environment = useDynamicTextEnvironment();
  const { pendingLogicBlock, setPendingLogicBlock } = environment;
  const { name: languageName } = useLanguageNaming();
  // The block's heading and buttons are in the interface's words, drawn in
  // text in the language being edited.
  const interfaceLanguage = useInterfaceLanguage();
  const [open, setOpen] = useState(false);
  // Counts the openings of the settings, so that each starts afresh.
  const [openings, setOpenings] = useState(0);
  // Set while the settings ask a question over themselves.
  const asking = useRef(false);
  // Whether the block was put in from the toolbar as its settings opened,
  // until they close.
  const [justPutIn, setJustPutIn] = useState(false);
  const state = logicBlockStateOf(meta, branches);
  const removeBlock = useLogicBlockRemoval(
    remove,
    branchesWithContent,
    (next) => {
      asking.current = next;
    },
  );
  const changesLogic = editable && environment.changesLogic;

  // Part of putting the block in, for the stage's Undo, not a deletion.
  const join = useJoinStageStep();
  useFinishStageStep(
    open &&
      justPutIn &&
      logicWithoutRules(state, environment.conditions.values),
  );
  const setSettingsOpen = (
    next: boolean,
    { takeOut = takeOutNow }: Readonly<{ takeOut?: TakeOut }> = {},
  ) => {
    if (!next && asking.current) return;
    if (next && !open) {
      setOpenings((count) => count + 1);
      selectKeepingFocus();
    }
    setOpen(next);
    if (next || !justPutIn) return;
    setJustPutIn(false);
    // A block whose rules were never written is taken back as its settings
    // close, as cancelling the rules of new logic leaves nothing: a
    // condition with no rules cannot be saved. Undo does not bring it back.
    // The keyboard stays where the researcher moved it, if they closed the
    // settings by moving it to something else on the page.
    if (logicWithoutRules(state, environment.conditions.values)) {
      takeOut((focus) => join(() => takeBack(focus)));
    }
  };
  const openSettings = () => setSettingsOpen(true);
  const pill =
    (state.option === 'answers' || state.option === 'number') &&
    state.value !== undefined &&
    state.value !== '' ? (
      <VariablePill
        {...environment.naming.pillFor(state.value)}
        size="sm"
        describeKind
      />
    ) : null;
  const missingAnswers =
    state.option === 'answers'
      ? caseKeysOf(environment.choices, state.value).filter(
          (key) => !state.answerKeys.includes(key),
        )
      : [];
  // Each language is its own text, so a block copied from another language
  // has that language's number forms.
  const missingNumbers =
    state.option === 'number'
      ? missingNumberCategories(branches, environment.locale)
      : [];

  return (
    <BlockShelfRoot
      open={open && changesLogic}
      onOpenChange={(next, { takeOut }) => setSettingsOpen(next, { takeOut })}
      // A block just put in, whose rules are still to be written, is taken
      // back by a press anywhere else on the page, as a new field that is
      // still empty is.
      closesOnOutsidePress={
        justPutIn && logicWithoutRules(state, environment.conditions.values)
      }
    >
      <div
        // Opens the settings of a block just put in from the toolbar, once it
        // is drawn. A new function on each render, so React calls it again
        // after the toolbar names the block.
        ref={(node) => {
          // The toolbar names the block by the element the editor drew it in,
          // which contains this one.
          if (
            node === null ||
            pendingLogicBlock === null ||
            !pendingLogicBlock.contains(node)
          ) {
            return;
          }
          setPendingLogicBlock(null);
          setJustPutIn(true);
          openSettings();
        }}
        className="group/logic-block flex flex-col"
        data-logic-block={state.option}
      >
        {changesLogic && (
          <BlockTab>
            <BlockSettingsButton name="Logic block settings" />
            <BlockDeleteButton
              name="Delete logic block"
              onClick={async () => {
                if (!(await removeBlock())) return;
                // The block is gone already, and its settings with it.
                setJustPutIn(false);
                setOpen(false);
              }}
            />
          </BlockTab>
        )}
        {/*
          The heading wraps rather than cutting off what decides the block:
          in a narrow editor the kind of logic and its attribute's pill go
          onto the next line.
        */}
        <div
          {...interfaceLanguage}
          contentEditable={false}
          data-logic-block-heading=""
          className="bg-info/10 border-info/40 flex items-center gap-2 border-b border-dashed px-4 py-2 text-sm select-none"
        >
          <LogicBlockIcon className="text-info size-4 shrink-0" />
          <span className="text-info shrink-0 font-bold">
            {intl.formatMessage(logicBlockMessages.title)}
          </span>
          <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-1.5 gap-y-1">
            {logicHeading(
              intl,
              state.option,
              'content',
              pill === null ? null : (
                <span key="attribute" className="max-w-full min-w-0 shrink-0">
                  {pill}
                </span>
              ),
            )}
          </span>
        </div>
        <BlockShelf
          name="Logic block settings"
          className="border-info/40 border-b border-dashed"
        >
          <LogicBlockSettings
            key={openings}
            state={state}
            update={update}
            branchesWithContent={branchesWithContent}
            fieldScope={fieldScope}
            onAsking={(next) => {
              asking.current = next;
            }}
            justPutIn={justPutIn}
          />
        </BlockShelf>
        {content}
        {changesLogic && missingAnswers.length > 0 && (
          <div
            {...interfaceLanguage}
            contentEditable={false}
            className="px-3 pb-2 select-none"
          >
            <Button
              // Drawn in the text itself, whatever the editor is mounted in.
              size="sm"
              variant="text"
              icon={<Plus aria-hidden />}
              onClick={openSettings}
            >
              {intl.formatMessage(messages.addAnswer)}
            </Button>
          </div>
        )}
        {changesLogic && missingNumbers.length > 0 && (
          <div
            {...interfaceLanguage}
            contentEditable={false}
            className="px-3 pb-2 select-none"
          >
            <Button
              // Drawn in the text itself, whatever the editor is mounted in.
              size="sm"
              variant="text"
              icon={<Plus aria-hidden />}
              onClick={() =>
                update(
                  meta,
                  numberBranchesIn(
                    state.value ?? '',
                    branches,
                    environment.locale,
                  ),
                )
              }
            >
              {intl.formatMessage(messages.addNumberForms, {
                language: languageName(environment.locale),
              })}
            </Button>
          </div>
        )}
      </div>
    </BlockShelfRoot>
  );
}

/** The label at the top of a branch: the case in which it is shown. */
function LogicBranchLabel({
  blockMeta,
  branch,
  index,
}: RichTextLogicBranchLabelProps) {
  const intl = useAppIntl();
  const environment = useDynamicTextEnvironment();
  const meta = logicBlockMetaOf(blockMeta) ?? { kind: 'conditions' };
  const conditionVersion = conditionVersionMetaOf(branch.meta);
  const label = logicVersionLabel(
    {
      intl,
      naming: environment.naming,
      locale: environment.locale,
      conditionSentence: environment.conditionSentence,
      hasCondition: (conditionId) =>
        Object.hasOwn(environment.conditions.values, conditionId),
    },
    meta,
    branch.key,
    conditionVersion,
    index,
  );
  return <VersionLabel label={label} className="text-info text-sm font-bold" />;
}

/** The logic blocks of researcher text, for `RichTextEditorField`. */
export const useLogicBlocks = (): RichTextLogicBlocks => {
  const intl = useAppIntl();
  return {
    View: LogicBlockView,
    BranchLabel: LogicBranchLabel,
    emptyBranchText: intl.formatMessage(logicMessages.emptyBranch),
  };
};
