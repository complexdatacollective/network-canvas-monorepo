import { Plus, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Button, IconButton } from '@codaco/fresco-ui/Button';
import UnconnectedField from '@codaco/fresco-ui/form/Field/UnconnectedField';
import { useRemovalConfirmation } from '@codaco/fresco-ui/form/fields/ArrayField/useRemovalConfirmation';
import SelectField from '@codaco/fresco-ui/form/fields/Select/Styled';
import { useInterfaceLanguage } from '@codaco/fresco-ui/interfaceLanguage';
import {
  type PresentationalText,
  presentationalTextValue,
} from '@codaco/fresco-ui/PresentationalText';
import { cx } from '@codaco/fresco-ui/utils/cva';
import {
  type ConditionRole,
  createProtocolObjectId,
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
  conditionProblem,
  isConditionRole,
  ruleReadingOf,
} from '../../rules/conditionScope.ts';
import type { RuleDraft } from '../../rules/rule.ts';
import {
  EdgeCountRulesProvider,
  FunctionRulesProvider,
  RuleCodebookProvider,
} from '../../rules/ruleCodebookSource.ts';
import RuleEditorDialog from '../../rules/RuleEditorDialog.tsx';
import {
  joinOptions,
  ruleSetAllowsEncryptedAttributes,
} from '../../rules/ruleSet.ts';
import { shortRuleSentence } from '../../rules/shortRuleSentence.ts';
import { FORM_DOCUMENT_POPUP } from '../../sections/form-document/formDocumentEnvironment.ts';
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
  targetNode: {
    id: 'protocolBuilder.ruleSet.conditionTargetNode',
    defaultMessage: 'Node - compare one of the attributes of the node.',
    description:
      'Choice offered when a researcher starts a rule for a case of conditional text, of a conditional section or of a dynamic attribute: the rule compares an attribute of the node (network member) that the text refers to.',
  },
  targetEdges: {
    id: 'protocolBuilder.ruleSet.conditionTargetEdge',
    defaultMessage:
      'Edges - whether the node has an edge, how many it has, or an attribute of one.',
    description:
      'Choice offered when a researcher starts a rule for a case of conditional text, of a conditional section or of a dynamic attribute: the rule is about the edges (relationships) that join the node that the text refers to with other nodes.',
  },
  targetEdge: {
    id: 'protocolBuilder.ruleSet.conditionTargetOwnEdge',
    defaultMessage: 'Edge - compare one of the attributes of the edge.',
    description:
      'Choice offered when a researcher starts a rule for a case of text that refers to one edge (a relationship between two network members): the rule compares an attribute of that edge.',
  },
  targetEgo: {
    id: 'protocolBuilder.ruleSet.conditionTargetEgo',
    defaultMessage: 'Ego - compare one of the attributes of the ego.',
    description:
      'Choice offered when a researcher starts a rule for a case of conditional text, of a conditional section or of a dynamic attribute: the rule compares an attribute recorded for the ego, which is the term of social network analysis for the person being interviewed.',
  },
});

/**
 * What a version of logic is called, drawn among words in another language
 * (the protocol's text, or the settings of its logic): the interface's words
 * in the interface's language, and an answer (an option's label) in the
 * language that the protocol words it in.
 */
export function VersionLabel({
  label,
  className,
}: Readonly<{ label: PresentationalText; className?: string }>) {
  const language = useInterfaceLanguage(label);
  return (
    <span {...language} className={className}>
      {presentationalTextValue(label)}
    </span>
  );
}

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
}>;

/** One opening of the rule dialog: on the rule at `index`, or on a new one. */
type RuleSession = Readonly<{
  id: number;
  index: number | null;
  seed: RuleDraft;
  open: boolean;
}>;

/**
 * The rules of one case, each written as a sentence in a button that opens
 * the rule dialog, with a button that adds another. With more than one rule,
 * each can be removed, and a control says whether all or any must match. For
 * text that refers to two nodes, a control above them says which node the
 * rules are checked against.
 *
 * It is laid out beside what introduces it (“If”), in a row that wraps: it
 * asks for the width that its longest sentence takes on one line, and goes
 * under what introduces it before a sentence is broken.
 */
export function CaseRules({
  name,
  condition,
  onChange,
  showsProblem,
  readOnly,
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
  const targets = useMemo(
    () => conditionTargets(subject, about, allowEgoRules),
    [subject, about, allowEgoRules],
  );
  const ruleTypes = useMemo(() => {
    const labels = {
      node: messages.targetNode,
      edge: about === 'edge' ? messages.targetEdge : messages.targetEdges,
      ego: messages.targetEgo,
    } as const;
    return targets.map((target) => ({
      value: target,
      label: intl.formatMessage(labels[target]),
    }));
  }, [targets, about, intl]);
  const [session, setSession] = useState<RuleSession | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const confirmRemoval = useRemovalConfirmation();
  // Read as a removal is confirmed, which can be after the rules can no
  // longer be changed.
  const latestReadOnly = useRef(readOnly);
  useEffect(() => {
    latestReadOnly.current = readOnly;
  });

  const { rules } = condition;
  const reading = ruleReadingOf(scope, about, { localization, locale });
  const sentenceOf = (rule: RuleDraft) =>
    shortRuleSentence(intl, rule, reading);
  const ruleButton = (index: number) =>
    root.current?.querySelector<HTMLElement>(`[data-case-rule="${index}"]`) ??
    null;
  const openRule = (index: number | null) => {
    const rule = index === null ? undefined : rules[index];
    setSession({
      id: (session?.id ?? 0) + 1,
      index,
      seed: rule ?? { id: createProtocolObjectId(), type: '' },
      open: true,
    });
  };
  const closeRule = () =>
    setSession((current) =>
      current === null ? null : { ...current, open: false },
    );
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
    const next = () => ruleButton(Math.min(index, rules.length - 2));
    if (scope.undoable === true) {
      // Either neighbour stays as it is while this rule goes.
      ruleButton(index === rules.length - 1 ? index - 1 : index + 1)?.focus();
      remove();
      return;
    }
    void confirmRemoval({
      remove,
      isUnavailable: () => latestReadOnly.current,
      finalFocus: next,
      dataAttributes: FORM_DOCUMENT_POPUP.attributes,
    });
  };
  const problem = conditionProblem(condition, scope, intl);

  return (
    <div
      ref={root}
      data-case-rules={name}
      className={cx(
        'flex min-w-0 flex-auto flex-col items-start',
        // On a line of its own, as the control for the node needs the room.
        aboutChoices.length > 1 && 'basis-full',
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
      <div className="flex w-full min-w-0 flex-col items-start gap-1.5">
        {rules.map((rule, index) => (
          <div
            key={typeof rule.id === 'string' ? rule.id : index}
            // The buttons go under a sentence before it is broken.
            className="flex max-w-full flex-wrap items-center gap-1"
          >
            <Button
              data-case-rule={index}
              // A sentence wider than the row wraps between its words.
              className="h-auto min-h-10 px-4 py-1.5 text-start text-wrap"
              disabled={readOnly}
              onClick={() => openRule(index)}
            >
              {sentenceOf(rule)}
            </Button>
            {rules.length > 1 && !readOnly && (
              <IconButton
                icon={<X />}
                // Read only by a screen reader, so English.
                aria-label={`Remove rule: ${sentenceOf(rule)}`}
                variant="text"
                className="shrink-0"
                onClick={() => removeRule(index)}
              />
            )}
            {index === rules.length - 1 && !readOnly && (
              <IconButton
                icon={<Plus />}
                aria-label="Add another rule"
                variant="text"
                className="shrink-0"
                onClick={() => openRule(null)}
              />
            )}
          </div>
        ))}
        {rules.length > 1 && (
          <SelectField
            name={`${name}-join`}
            aria-label="Rule matching"
            size="sm"
            className="w-auto max-w-full"
            options={[...joinOptions(intl)]}
            value={condition.join ?? 'AND'}
            readOnly={readOnly}
            onChange={(next) => {
              if (typeof next === 'string') {
                onChange({ ...condition, join: next });
              }
            }}
          />
        )}
        {rules.length === 0 && (
          <Button
            data-case-rule={0}
            icon={<Plus aria-hidden />}
            disabled={readOnly}
            onClick={() => openRule(null)}
          >
            {intl.formatMessage(messages.addRule)}
          </Button>
        )}
        {problem !== undefined && (rules.length === 0 || showsProblem) && (
          <p
            className={cx(
              'text-sm',
              // As wide as there is room, without asking for more of it.
              rules.length > 0 && 'w-0 min-w-full',
              showsProblem ? 'text-destructive-ink' : 'opacity-70',
            )}
          >
            {problem}
          </p>
        )}
      </div>
      <RuleCodebookProvider value={ruleCodebook}>
        <FunctionRulesProvider value={functionRules}>
          {/* Edges are counted for a node, so only its rules may count them. */}
          <EdgeCountRulesProvider value={about !== 'edge'}>
            {session !== null && (
              <RuleEditorDialog
                key={session.id}
                open={session.open}
                seed={session.seed}
                ruleTypes={ruleTypes}
                allowedTargets={targets}
                allowEncryptedAttributes={ruleSetAllowsEncryptedAttributes(
                  'query',
                )}
                onSave={(rule) => {
                  writeRules(
                    session.index === null
                      ? [...rules, rule]
                      : rules.map((each, index) =>
                          index === session.index ? rule : each,
                        ),
                  );
                  closeRule();
                }}
                onCancel={closeRule}
                finalFocus={() =>
                  ruleButton(session.index ?? Math.max(rules.length - 1, 0))
                }
              />
            )}
          </EdgeCountRulesProvider>
        </FunctionRulesProvider>
      </RuleCodebookProvider>
    </div>
  );
}
