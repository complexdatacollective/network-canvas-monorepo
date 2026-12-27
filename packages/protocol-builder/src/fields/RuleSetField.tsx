import { type ReactNode, useCallback, useMemo } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import type { CreateFormFieldProps } from '@codaco/fresco-ui/form/Field/types';
import type { RuleSite } from '@codaco/protocol-validation';

import type { RuleDraft } from '../rules/rule.ts';
import {
  FunctionRulesProvider,
  useRuleCodebook,
} from '../rules/ruleCodebookSource.ts';
import RuleList from '../rules/RuleList.tsx';
import { ruleTypeOptions } from '../rules/ruleMessages.ts';
import {
  asRuleSetValue,
  isRuleSetJoin,
  type RuleSetJoin,
  type RuleSetValue,
  ruleSetTargets,
} from '../rules/ruleSet.ts';
import { useStageFunctionRules } from '../rules/stageFunctionRules.ts';

const messages = defineMessages({
  addFilterRule: {
    id: 'protocolBuilder.ruleSet.addFilterRule',
    defaultMessage: 'Add new filter rule',
    description:
      'Action that adds a rule to the set narrowing which parts of the interview network a stage works on. A stage is one step of an interview. Named for its own rule set because a stage editor commonly shows two rule builders at once.',
  },
  addSkipLogicRule: {
    id: 'protocolBuilder.ruleSet.addSkipLogicRule',
    defaultMessage: 'Add new skip logic rule',
    description:
      'Action that adds a rule to the set deciding whether a stage is shown to a participant at all. A stage is one step of an interview. Named for its own rule set because a stage editor commonly shows two rule builders at once.',
  },
  filterSentence: {
    id: 'protocolBuilder.ruleSet.filterSentence',
    defaultMessage: 'Show only what matches {choice} of these rules:',
    description:
      'Sentence above the rules of a filter, which decides which nodes and edges are shown during the interview. choice is a small menu with the words “all” and “any”. The rules follow, each on a line of its own.',
  },
});

/**
 * The sentences above the rules of skip logic. The verb agrees with the word
 * that is chosen, so each of the two has a sentence of its own.
 */
const skipLogicSentences = {
  SHOW: defineMessages({
    AND: {
      id: 'protocolBuilder.ruleSet.showIfAll',
      defaultMessage: 'Show this stage if {choice} of these are true:',
      description:
        'Sentence above the rules of skip logic. A stage is one step of an interview. choice is a small menu in which “all” is chosen; the other word in it is “any”. The rules follow, each on a line of its own.',
    },
    OR: {
      id: 'protocolBuilder.ruleSet.showIfAny',
      defaultMessage: 'Show this stage if {choice} of these is true:',
      description:
        'Sentence above the rules of skip logic. A stage is one step of an interview. choice is a small menu in which “any” is chosen; the other word in it is “all”. The rules follow, each on a line of its own.',
    },
  }),
  SKIP: defineMessages({
    AND: {
      id: 'protocolBuilder.ruleSet.skipIfAll',
      defaultMessage: 'Skip this stage if {choice} of these are true:',
      description:
        'Sentence above the rules of skip logic. A stage is one step of an interview. choice is a small menu in which “all” is chosen; the other word in it is “any”. The rules follow, each on a line of its own.',
    },
    OR: {
      id: 'protocolBuilder.ruleSet.skipIfAny',
      defaultMessage: 'Skip this stage if {choice} of these is true:',
      description:
        'Sentence above the rules of skip logic. A stage is one step of an interview. choice is a small menu in which “any” is chosen; the other word in it is “all”. The rules follow, each on a line of its own.',
    },
  }),
  UNKNOWN: defineMessages({
    AND: {
      id: 'protocolBuilder.ruleSet.actIfAll',
      defaultMessage: 'The rules match if {choice} of these are true:',
      description:
        'Sentence above the rules of skip logic, while the researcher has not yet chosen in the control above whether to show the stage or to skip it. choice is a small menu in which “all” is chosen; the other word in it is “any”. The rules follow, each on a line of its own.',
    },
    OR: {
      id: 'protocolBuilder.ruleSet.actIfAny',
      defaultMessage: 'The rules match if {choice} of these is true:',
      description:
        'Sentence above the rules of skip logic, while the researcher has not yet chosen in the control above whether to show the stage or to skip it. choice is a small menu in which “any” is chosen; the other word in it is “all”. The rules follow, each on a line of its own.',
    },
  }),
};

export type RuleSetFieldProps = CreateFormFieldProps<
  RuleSetValue,
  'div',
  {
    /**
     * Where the rules are, which decides what they can be about (`RULE_SITES`):
     * both what is offered here and what a stored rule is reported for.
     */
    site: RuleSite;
    /**
     * What this rule set's one add control is called.
     *
     * Required, and supplied as a whole string, so the two rule builders
     * commonly mounted in one stage editor stay distinguishable to screen
     * readers and voice control.
     */
    addRuleLabel: string;
    /** The sentence above the rules, by how they combine (`JoinedList`). */
    sentence: (choice: ReactNode, join: RuleSetJoin | undefined) => ReactNode;
  }
>;

/**
 * A rule builder as one form field.
 *
 * The whole rule set — the rules and how they combine — is ONE value of the
 * surrounding form, so the parts inside it are not registered fields. That is
 * why the menu that says how the rules combine (`JoinedList`) has no
 * validation of its own: a missing join is reported by the rule set's own
 * validation, and the same message shown twice is worse than shown once.
 *
 * The rule builder is not one control but a region of them, so the identity
 * `Field` injects has to land on a `role="group"` rather than on an input: the
 * group carries the `id` the field's `<label>` points at, takes its accessible
 * name from that label, and describes itself with the required marker and the
 * error region the field renders. Dropping these leaves the label pointing at
 * nothing and the rule builder anonymous and unmarked to assistive technology,
 * while the visible "Rules *" and its error message sit right beside it.
 *
 * The codebook comes from the package's protocol read model, which this
 * control subscribes to where it renders. Nothing about it knows where the
 * protocol is stored, and a codebook edit committed elsewhere reaches every
 * rule preview and every control inside the rule editor as it lands.
 */
const NO_RULES: readonly RuleDraft[] = [];

function RuleSetControl({
  id,
  name,
  value,
  onChange,
  onBlur,
  onFocus,
  site,
  addRuleLabel,
  sentence,
  disabled = false,
  readOnly = false,
  'aria-labelledby': ariaLabelledBy,
  'aria-describedby': ariaDescribedBy,
  'aria-invalid': ariaInvalid,
}: RuleSetFieldProps) {
  const codebook = useRuleCodebook();
  const functionRules = useStageFunctionRules(site);
  const intl = useAppIntl();

  // Read once per value: the reader builds a new array of rules each time it
  // runs, and the callbacks below depend on that array.
  const ruleSet = useMemo(() => asRuleSetValue(value), [value]);
  const rules = ruleSet?.rules ?? NO_RULES;
  const join = ruleSet?.join;
  const chosenJoin = isRuleSetJoin(join) ? join : undefined;

  // What the rules in this set may be ABOUT, which is both what it offers to
  // build and what a stored rule is held to. One answer rather than two: a
  // target this set cannot be about is one the researcher must not be offered
  // AND one a stored rule is reported for, and a set that offered less than it
  // accepted would leave a rule it will not let anyone rebuild.
  const allowedTargets = ruleSetTargets(site);

  const ruleTypes = useMemo(
    () => ruleTypeOptions(allowedTargets, 'network', intl),
    [allowedTargets, intl],
  );

  const updateRules = useCallback(
    (nextRules: RuleDraft[]) => {
      // A single rule combines with nothing, so it carries no join. Keeping a
      // stale one would leave a key in the saved stage that describes a
      // combination the rule set no longer has. A second rule starts the
      // matching on "All". Several rules that were stored without a join stay
      // without one until the researcher chooses, as their error says.
      const nextJoin = rules.length > 1 ? join : 'AND';
      onChange?.(
        nextRules.length === 0
          ? undefined
          : nextRules.length === 1
            ? { rules: nextRules }
            : {
                ...(nextJoin !== undefined && { join: nextJoin }),
                rules: nextRules,
              },
      );
    },
    [join, onChange, rules.length],
  );

  const updateJoin = useCallback(
    (nextJoin: RuleSetJoin) =>
      onChange?.({ join: nextJoin, rules: [...rules] }),
    [onChange, rules],
  );

  return (
    // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- focus and blur bubble up from the controls inside the set; the fieldset only reports them to the form and is not itself operated
    <fieldset
      id={id}
      data-name={name}
      onBlur={onBlur}
      onFocus={onFocus}
      aria-labelledby={ariaLabelledBy}
      aria-describedby={ariaDescribedBy}
      // No `aria-required` here: a fieldset's `group` role may not carry it (axe
      // reports `aria-allowed-attr`), and a rule set that announced it that
      // way would be announcing it in a place assistive technology is entitled
      // to ignore. The field's own "Required" marker is in the description
      // above, which is where it is read.
      aria-invalid={ariaInvalid}
      className="min-w-0"
    >
      <FunctionRulesProvider value={functionRules}>
        <RuleList
          rules={rules}
          codebook={codebook}
          ruleTypes={ruleTypes}
          allowedTargets={allowedTargets}
          addButtonLabel={addRuleLabel}
          join={chosenJoin}
          sentence={(choice) => sentence(choice, chosenJoin)}
          onJoinChange={updateJoin}
          onChange={updateRules}
          hasError={ariaInvalid === true}
          disabled={disabled}
          readOnly={readOnly}
        />
      </FunctionRulesProvider>
    </fieldset>
  );
}

/**
 * The two rule builders a stage editor mounts.
 *
 * Most editors mount BOTH — a network filter and a skip-logic query — so each
 * names its add control after the rule set it builds. The names follow the
 * convention the rest of the builder's list add controls use: "Add new …" for
 * a row assembled by choosing from material that already exists.
 */
export function FilterRuleSetField({
  site = 'stageFilter',
  ...props
}: Omit<RuleSetFieldProps, 'site' | 'addRuleLabel' | 'sentence'> &
  Readonly<{
    /**
     * Which filter this is: a stage's own, a preset's, or one of the two that a
     * side panel can have. They differ only in what their rules can be about.
     */
    site?: Exclude<RuleSite, 'skipLogic'>;
  }>) {
  const intl = useAppIntl();
  return (
    <RuleSetControl
      {...props}
      site={site}
      addRuleLabel={intl.formatMessage(messages.addFilterRule)}
      sentence={(choice) =>
        intl.formatMessage(messages.filterSentence, { choice })
      }
    />
  );
}

export function QueryRuleSetField({
  action,
  ...props
}: Omit<RuleSetFieldProps, 'site' | 'addRuleLabel' | 'sentence'> &
  Readonly<{
    /** What happens when the rules match, which the sentence above them says. */
    action?: 'SHOW' | 'SKIP' | undefined;
  }>) {
  const intl = useAppIntl();
  return (
    <RuleSetControl
      {...props}
      site="skipLogic"
      addRuleLabel={intl.formatMessage(messages.addSkipLogicRule)}
      sentence={(choice, join = 'AND') =>
        intl.formatMessage(skipLogicSentences[action ?? 'UNKNOWN'][join], {
          choice,
        })
      }
    />
  );
}
