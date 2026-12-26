import { Plus } from 'lucide-react';
import { useId, useMemo, useRef, useState } from 'react';
import { v4 as uuid } from 'uuid';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Button, IconButton } from '@codaco/fresco-ui/Button';
import { useDialogSession } from '@codaco/fresco-ui/dialogs/useDialogSession';
import UnconnectedField from '@codaco/fresco-ui/form/Field/UnconnectedField';
import { useRemovalConfirmation } from '@codaco/fresco-ui/form/fields/ArrayField/useRemovalConfirmation';
import SelectField from '@codaco/fresco-ui/form/fields/Select/Styled';
import { cx } from '@codaco/fresco-ui/utils/cva';
import {
  type ConditionRole,
  createProtocolObjectId,
  isConditionRole,
} from '@codaco/protocol-validation';

import {
  type ConditionDraft,
  conditionCodebook,
  conditionTargets,
} from '../../localization/conditionText.ts';
import { useEditingLanguage } from '../../localization/ProtocolLocalization.tsx';
import {
  ABOUT_LABELS,
  aboutOf,
  conditionProblems,
  ruleReadingOf,
} from '../../rules/conditionScope.ts';
import type { RuleDraft } from '../../rules/rule.ts';
import {
  FunctionRulesProvider,
  RuleCodebookProvider,
} from '../../rules/ruleCodebookSource.ts';
import { describeRule, duplicateRuleIds } from '../../rules/ruleDescription.ts';
import RuleEditorDialog from '../../rules/RuleEditorDialog.tsx';
import { ruleTypeOptions } from '../../rules/ruleMessages.ts';
import RuleRow from '../../rules/RuleRow.tsx';
import { joinOptions } from '../../rules/ruleSet.ts';
import { FORM_DOCUMENT_POPUP } from '../../sections/form-document/formDocumentEnvironment.ts';
import { useLatest } from '../../state/useLatest.ts';
import { useDynamicTextEnvironment } from './editorEnvironment.ts';

const messages = defineMessages({
  addRule: {
    id: 'protocolBuilder.caseRules.addRule',
    defaultMessage: 'Add a rule',
    description:
      'Button that opens the dialog where a researcher writes the first rule of a case of conditional text, of a conditional section or of a dynamic attribute. The case applies when its rules are met.',
  },
  aboutLabel: {
    id: 'protocolBuilder.conditionRules.aboutLabel',
    defaultMessage: 'Check rules against',
    description:
      'Label of the control where a researcher chooses which node the rules of a case are checked against. It is shown when the text refers to more than one node, such as a pair of nodes.',
  },
  aboutHint: {
    id: 'protocolBuilder.conditionRules.aboutHint',
    defaultMessage:
      'This text refers to two nodes. Rules about a node or an edge are checked against the node that you choose here.',
    description:
      'Guidance under the “Check rules against” control, where a researcher chooses which node the rules of a case are checked against.',
  },
});

type CaseRulesProps = Readonly<{
  /** Unique among the controls on screen. */
  name: string;
  condition: ConditionDraft;
  onChange: (condition: ConditionDraft) => void;
  /**
   * Whether what is wrong with the rules is drawn as a problem. That a case
   * has no rules yet is said either way.
   */
  showsProblem: boolean;
  readOnly: boolean;
  /** Where they go in the layout of the case. */
  className?: string;
}>;

/** One opening of the rule dialog: on the rule at `index`, or on a new one. */
type RuleSession = Readonly<{
  /** Gives each opening fields of its own. */
  key: string;
  index: number | null;
  seed: RuleDraft;
}>;

/**
 * The rules of one case, each drawn in a few words (`RulePreview`, without the
 * entity that the case is about) beside the button that opens the rule dialog,
 * and a button that adds another. With more than one rule, each can be deleted,
 * and a control says whether all or any must match. For text that refers to two
 * nodes, a control above them says which node the rules are checked against.
 * Rules that can only be read have no buttons.
 *
 * In a row that wraps, it asks for the width that its longest rule takes on one
 * line, and goes under what introduces it (“If”) before a rule is broken.
 */
export function CaseRules({
  name,
  condition,
  onChange,
  showsProblem,
  readOnly,
  className,
}: CaseRulesProps) {
  const intl = useAppIntl();
  const { localization } = useEditingLanguage();
  const { conditions, locale } = useDynamicTextEnvironment();
  const { scope } = conditions;
  const { aboutChoices, codebook, subject, allowEgoRules, functionRules } =
    scope;
  // A condition records what its rules are checked against only once a rule
  // is (`storedCondition`), so what is chosen before then is kept here.
  const [chosenAbout, setChosenAbout] = useState<ConditionRole>();
  const about = aboutOf(condition.about ?? chosenAbout, aboutChoices);
  const ruleCodebook = useMemo(
    () => conditionCodebook(codebook, subject, about, allowEgoRules),
    [codebook, subject, about, allowEgoRules],
  );
  const ruleCodebooks = useMemo(
    () => ({ codebook: ruleCodebook, wholeCodebook: codebook ?? ruleCodebook }),
    [codebook, ruleCodebook],
  );
  const targets = useMemo(
    () => conditionTargets(subject, about, allowEgoRules),
    [subject, about, allowEgoRules],
  );
  const ruleTypes = useMemo(
    () => ruleTypeOptions(targets, about === 'edge' ? 'edge' : 'node', intl),
    [targets, about, intl],
  );
  const { session, openSession, closeSession } =
    useDialogSession<RuleSession>();
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const confirmRemoval = useRemovalConfirmation();
  // Read as a removal is confirmed, which can be after the rules can no
  // longer be changed.
  const isReadOnly = useLatest(readOnly);

  const { rules } = condition;
  const { aboutEdge = false, ...reading } = ruleReadingOf(scope, about, {
    localization,
    locale,
  });
  /** The button that opens the rule at `index`. */
  const editButton = (index: number) =>
    root.current?.querySelector<HTMLElement>(`[data-case-rule="${index}"]`) ??
    null;
  const addButton = () =>
    root.current?.querySelector<HTMLElement>('[data-add-case-rule]') ?? null;
  /** What the rule at `index` and the dialog that edits it share. */
  const layoutIdOf = (index: number) => `${id}-rule-${index}`;
  const openRule = (index: number | null) => {
    const rule = index === null ? undefined : rules[index];
    openSession({
      key: uuid(),
      index,
      seed: rule ?? { id: createProtocolObjectId(), type: '' },
    });
  };
  const writeRules = (next: readonly RuleDraft[]) => {
    const { join } = condition;
    onChange({
      ...(about !== undefined && { about }),
      rules: next,
      ...(next.length > 1 && { join: join ?? 'AND' }),
    });
  };
  const removeRule = (index: number) => {
    const remove = () => writeRules(rules.filter((_, at) => at !== index));
    // The button that was pressed goes with its rule, so the keyboard goes to
    // the rule that takes its place, or to the one before it.
    const next = () => editButton(Math.min(index, rules.length - 2));
    if (scope.undoable === true) {
      // Either neighbour stays as it is while this rule goes.
      editButton(index === rules.length - 1 ? index - 1 : index + 1)?.focus();
      remove();
      return;
    }
    void confirmRemoval({
      remove,
      isUnavailable: isReadOnly,
      finalFocus: next,
      dataAttributes: FORM_DOCUMENT_POPUP.attributes,
    });
  };
  const problems = conditionProblems(condition, scope, intl);
  const addRuleButton = readOnly ? null : (
    <IconButton
      icon={<Plus />}
      aria-label="Add another rule"
      variant="text"
      size="sm"
      className="shrink-0"
      data-add-case-rule
      onClick={() => openRule(null)}
    />
  );

  return (
    <div
      ref={root}
      data-case-rules={name}
      className={cx(
        'flex min-w-0 flex-auto flex-col items-start',
        // On a line of its own, as the control for the node needs the room.
        aboutChoices.length > 1 && 'basis-full',
        className,
      )}
    >
      {aboutChoices.length > 1 && (
        <UnconnectedField
          name={`${name}-about`}
          label={intl.formatMessage(messages.aboutLabel)}
          hint={intl.formatMessage(messages.aboutHint)}
          inline
          inlineControlWidth="half"
          component={SelectField}
          size="sm"
          options={aboutChoices.map((role) => ({
            value: role,
            label: intl.formatMessage(ABOUT_LABELS[role]),
          }))}
          value={about}
          readOnly={readOnly}
          onChange={(next) => {
            if (!isConditionRole(next) || next === about) return;
            setChosenAbout(next);
            if (rules.length > 0) onChange({ ...condition, about: next });
          }}
        />
      )}
      <div className="flex w-full min-w-0 flex-col items-start gap-2">
        {rules.length > 0 && (
          // As wide as the longest rule where there is room, with the buttons
          // of each rule at its end on any width.
          <div className="flex max-w-full min-w-0 items-center gap-2">
            <div className="flex min-w-0 flex-col gap-1">
              {rules.map((rule, index) => (
                <RuleRow
                  key={typeof rule.id === 'string' ? rule.id : index}
                  rule={{
                    description: describeRule({ ...reading, rule, intl }),
                    codebook: reading.codebook,
                    brief: true,
                    aboutEdge,
                  }}
                  caseRule={index}
                  layoutId={layoutIdOf(index)}
                  isBeingEdited={
                    session?.open === true && session.index === index
                  }
                  {...(!readOnly && {
                    onEdit: () => openRule(index),
                    ...(rules.length > 1 && {
                      onDelete: () => removeRule(index),
                    }),
                  })}
                />
              ))}
            </div>
            {rules.length === 1 && addRuleButton !== null && (
              // Apart from the button that edits the rule, as it does not act
              // on the rule.
              <div className="border-outline border-s ps-2">
                {addRuleButton}
              </div>
            )}
          </div>
        )}
        {rules.length > 1 && (
          // What is about all of the rules, under them: beside the last one,
          // the button that adds a rule would read as that rule's.
          <div className="flex max-w-full items-center gap-1">
            <SelectField
              name={`${name}-join`}
              aria-label="Rule matching"
              size="sm"
              className="w-auto max-w-full min-w-0"
              options={[...joinOptions(intl)]}
              value={condition.join ?? 'AND'}
              readOnly={readOnly}
              onChange={(next) => {
                if (typeof next === 'string') {
                  onChange({ ...condition, join: next });
                }
              }}
            />
            {addRuleButton}
          </div>
        )}
        {rules.length === 0 && (
          <Button
            data-add-case-rule
            size="sm"
            icon={<Plus aria-hidden />}
            disabled={readOnly}
            onClick={() => openRule(null)}
          >
            {intl.formatMessage(messages.addRule)}
          </Button>
        )}
        {(rules.length === 0 || showsProblem) &&
          problems.map((problem, index) => (
            <p
              key={index}
              className={cx(
                'text-sm',
                // As wide as there is room, without asking for more of it.
                rules.length > 0 && 'w-0 min-w-full',
                showsProblem ? 'text-destructive-ink' : 'opacity-70',
              )}
            >
              {problem}
            </p>
          ))}
      </div>
      <RuleCodebookProvider value={ruleCodebooks}>
        <FunctionRulesProvider value={functionRules}>
          {session !== null && (
            <RuleEditorDialog
              key={session.key}
              open={session.open}
              seed={session.seed}
              ruleTypes={ruleTypes}
              allowedTargets={targets}
              idIsShared={
                typeof session.seed.id === 'string' &&
                duplicateRuleIds(rules).has(session.seed.id)
              }
              onSave={
                readOnly
                  ? undefined
                  : (rule) => {
                      writeRules(
                        session.index === null
                          ? [...rules, rule]
                          : rules.map((each, index) =>
                              index === session.index ? rule : each,
                            ),
                      );
                      closeSession();
                    }
              }
              onCancel={closeSession}
              finalFocus={() =>
                session.index === null ? addButton() : editButton(session.index)
              }
              {...(session.index !== null && {
                layoutId: layoutIdOf(session.index),
              })}
            />
          )}
        </FunctionRulesProvider>
      </RuleCodebookProvider>
    </div>
  );
}
