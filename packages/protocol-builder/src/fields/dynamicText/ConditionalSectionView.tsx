import { Plus, Trash2 } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Button } from '@codaco/fresco-ui/Button';
import {
  firstSettingsControlIn,
  ConditionalSectionSettingsRow,
  type RichTextConditionalSections,
  type RichTextConditionalSectionViewProps,
  useLeavingConditionalSection,
} from '@codaco/fresco-ui/form/fields/RichTextEditor';

import {
  useFinishStageStep,
  useJoinStageStep,
} from '../../form/StageHistoryProvider.tsx';
import { useLanguageNaming } from '../../localization/LanguageNaming.tsx';
import {
  conditionalSectionWithKind,
  missingNumberCategories,
  numberBranchesIn,
} from './conditionalSectionModel.ts';
import {
  ConditionalSectionCaseSettings,
  sectionMessages,
  useConditionalSectionRemoval,
  useConditionalSectionSettings,
} from './ConditionalSectionSettings.tsx';
import { useDynamicTextEnvironment } from './editorEnvironment.ts';
import { LogicCaption } from './LogicCaption.tsx';
import { type LogicKind, logicMessages } from './logicOptions.ts';
import {
  LOGIC_FOOTER_BUTTON,
  LogicFooter,
  LogicKindChoice,
  LogicKindRow,
  LogicWordingOnly,
  logicWithoutRules,
} from './LogicSettingsControls.tsx';
import type { NewSectionPhase } from './newConditionalSections.ts';

const messages = defineMessages({
  addNumberForms: {
    id: 'protocolBuilder.logicBlock.addNumberForms',
    defaultMessage: 'Add a case for each number form of {language}',
    description:
      'Button at the foot of a conditional section that has a case for singular or plural numbers, shown when the section lacks cases for some of the number forms of the language being edited, which can happen when the section was copied from another language. It adds the missing cases, empty. language is the name of the language being edited, such as “Arabic”.',
  },
});

/**
 * A conditional section in researcher text. At rest it is its cases, each
 * under a caption that says when it is shown (`LogicCaption`). While it is
 * selected, or the caret is in one of its cases, it shows its settings in
 * place, as conditional text shows its own: above the cases, what they depend
 * on; in the place of each caption, what selects the case
 * (`ConditionalSectionCaseSettings`), with the content of the case below it; and under
 * the cases, the buttons that add a case and delete the section, which asks
 * first when the section has content.
 *
 * A section just put in shows only the choice of what its cases depend on,
 * until that is chosen. It is taken back, as if it had never been put in, if
 * the researcher leaves it before that, or leaves it with cases that depend
 * on rules, none of which has a rule, and nothing written in any: a condition
 * with no rules cannot be saved. Moving it does not leave it: the editor then
 * draws it with a new view, which goes on from what `newSections` says.
 */
function ConditionalSectionView({
  meta,
  branches,
  content,
  open,
  update,
  remove,
  takeBack,
  fieldScope,
  branchesWithContent,
}: RichTextConditionalSectionViewProps) {
  const intl = useAppIntl();
  const environment = useDynamicTextEnvironment();
  const { newSections, setCasesAtOpening, changesLogic } = environment;
  const { name: languageName } = useLanguageNaming();
  const { state, change, formScope } = useConditionalSectionSettings(
    meta,
    branches,
    {
      update,
      fieldScope,
      branchesWithContent,
    },
  );
  const removeBlock = useConditionalSectionRemoval(remove, branchesWithContent);
  const root = useRef<HTMLDivElement>(null);
  const [phase, setPhase] = useState<NewSectionPhase | null>(
    () => newSections.of(meta)?.phase ?? null,
  );
  const choosing = phase === 'choosing';

  // Its `meta` changes with what its cases depend on.
  const knownAs = useRef(meta);
  useLayoutEffect(() => {
    const keyboardIn = newSections.of(knownAs.current)?.keyboardIn ?? null;
    if (knownAs.current !== meta) newSections.end(knownAs.current);
    knownAs.current = meta;
    if (phase === null) newSections.end(meta);
    else newSections.record(meta, { phase, keyboardIn });
  }, [newSections, meta, phase]);

  // Part of putting the block in, for the stage's Undo, not a deletion.
  const join = useJoinStageStep();
  const withoutRules = logicWithoutRules(state, environment.conditions.values);
  useFinishStageStep(choosing || (phase === 'settings' && withoutRules));
  useLeavingConditionalSection(phase !== null, () => {
    setPhase(null);
    if (choosing || (withoutRules && branchesWithContent().length === 0)) {
      // The keyboard stays where the researcher moved it.
      join(() => takeBack({ focus: false }));
    }
  });

  // The cases that it has as its settings open.
  const latestKeys = useRef<readonly string[]>([]);
  useLayoutEffect(() => {
    latestKeys.current = branches.map(({ key }) => key);
  });
  const isNew = phase !== null;
  useLayoutEffect(() => {
    if (open) setCasesAtOpening(new Set(isNew ? [] : latestKeys.current));
  }, [open, isNew, setCasesAtOpening]);

  // A block just put in takes the keyboard to the choice, and then to the
  // settings that take its place: once each, so not as the block is moved.
  const shown = choosing ? 'choice' : open ? 'settings' : null;
  useEffect(() => {
    if (phase === null || shown === null || root.current === null) return;
    if (newSections.of(knownAs.current)?.keyboardIn === shown) return;
    newSections.record(knownAs.current, { phase, keyboardIn: shown });
    const control = firstSettingsControlIn(root.current);
    control?.focus({ preventScroll: true });
    control
      ?.closest('[data-logic-settings]')
      ?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [newSections, phase, shown]);

  const choose = async (kind: LogicKind) => {
    if (kind !== state.kind) {
      const changed = conditionalSectionWithKind(
        state,
        kind,
        environment.choices,
      );
      if (!(await change(changed.state, changed.written))) return;
    }
    setPhase('settings');
  };
  const apply: Parameters<typeof LogicKindRow>[0]['apply'] = (next, written) =>
    void change(next, written);

  // Each language is its own text, so a block copied from another language
  // has that language's number forms.
  const missingNumbers =
    state.kind === 'number'
      ? missingNumberCategories(branches, environment.locale)
      : [];

  return (
    <div ref={root} data-conditional-section={state.kind}>
      {choosing && (
        <ConditionalSectionSettingsRow
          place="start"
          name="Conditional section settings"
          onEscape={() => {
            setPhase(null);
            join(() => takeBack());
          }}
        >
          <LogicKindChoice
            name="conditional-section-kind"
            subject="content"
            onChoose={(kind) => void choose(kind)}
          />
        </ConditionalSectionSettingsRow>
      )}
      {open && !choosing && (
        <ConditionalSectionSettingsRow
          place="start"
          name="Conditional section settings"
        >
          <LogicKindRow
            name="conditional-section"
            subject="content"
            state={state}
            apply={apply}
            {...(formScope !== undefined && { formScope })}
          />
        </ConditionalSectionSettingsRow>
      )}
      {/* Its cases stay in the page, as the editor writes in them. */}
      <div hidden={choosing}>{content}</div>
      {open && !choosing && (
        <ConditionalSectionSettingsRow
          place="end"
          name="Conditional section actions"
        >
          {changesLogic ? (
            <LogicFooter state={state} apply={apply} className="p-0">
              {missingNumbers.length > 0 && (
                <Button
                  variant="text"
                  className={LOGIC_FOOTER_BUTTON}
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
              )}
              <Button
                color="destructive"
                className={LOGIC_FOOTER_BUTTON}
                icon={<Trash2 aria-hidden />}
                onClick={() => void removeBlock()}
              >
                {intl.formatMessage(sectionMessages.remove)}
              </Button>
            </LogicFooter>
          ) : (
            <LogicWordingOnly />
          )}
        </ConditionalSectionSettingsRow>
      )}
    </div>
  );
}

/** The conditional sections of researcher text, for `RichTextEditorField`. */
export const useConditionalSections = (): RichTextConditionalSections => {
  const intl = useAppIntl();
  return {
    View: ConditionalSectionView,
    BranchLabel: LogicCaption,
    BranchSettings: ConditionalSectionCaseSettings,
    emptyBranchText: intl.formatMessage(logicMessages.emptyBranch),
  };
};
