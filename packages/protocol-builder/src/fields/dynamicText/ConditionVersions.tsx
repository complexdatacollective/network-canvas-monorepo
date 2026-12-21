import { CornerDownRight, X } from 'lucide-react';
import type { ReactNode } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Button } from '@codaco/fresco-ui/Button';
import { useInterfaceLanguage } from '@codaco/fresco-ui/interfaceLanguage';
import {
  type PresentationalText,
  presentationalTextValue,
} from '@codaco/fresco-ui/PresentationalText';

import type { ConditionDraft } from '../../localization/conditionText.ts';
import type { ConditionVersionMeta } from '../../localization/messageDocument.ts';
import { ConditionRulesControl } from '../../rules/ConditionRulesControl.tsx';
import { useDynamicTextEnvironment } from './editorEnvironment.ts';
import { newConditionVersion } from './logicBlockModel.ts';

const conditionVersionsMessages = defineMessages({
  rules: {
    id: 'protocolBuilder.conditionRows.rules',
    defaultMessage: 'Rules',
    description:
      'Heading of the rules of an “If” of a dynamic attribute or a logic block that has one “If” only.',
  },
  rulesForIf: {
    id: 'protocolBuilder.conditionRows.rulesForIf',
    defaultMessage: 'Rules for “If”',
    description:
      'Heading of the rules of the first “If” of a dynamic attribute or a logic block that also has one or more “Else if” rows.',
  },
  rulesForElseIf: {
    id: 'protocolBuilder.conditionRows.rulesForElseIf',
    defaultMessage: 'Rules for “Else if” {number, number}',
    description:
      'Heading of the rules of one “Else if” of a dynamic attribute or a logic block. {number} is the position of this “Else if” among the “Else if” rows, counted from 1.',
  },
  addElseIf: {
    id: 'protocolBuilder.dynamicText.addElseIf',
    defaultMessage: 'Add else if',
    description:
      'Button that adds an “Else if” to a dynamic attribute or a logic block: a version shown when the versions above it do not apply and new rules are met.',
  },
  removeRow: {
    id: 'protocolBuilder.dynamicText.removeIfRow',
    defaultMessage: 'Remove this case',
    description:
      'Button that removes one “Else if” (its rules and its version) from a dynamic attribute or a logic block.',
  },
});

/**
 * The heading of the rules of the condition version at `index` of `count`
 * condition versions.
 */
const versionRulesLabel = (
  intl: ReturnType<typeof useAppIntl>,
  index: number,
  count: number,
): string => {
  if (count === 1) return intl.formatMessage(conditionVersionsMessages.rules);
  return index === 0
    ? intl.formatMessage(conditionVersionsMessages.rulesForIf)
    : intl.formatMessage(conditionVersionsMessages.rulesForElseIf, {
        number: index,
      });
};

type ConditionVersionsProps = Readonly<{
  /** Unique among the controls on screen. */
  name: string;
  conditionVersions: readonly ConditionVersionMeta[];
  conditions: Readonly<Record<string, ConditionDraft>>;
  onChange: (
    conditionVersions: readonly ConditionVersionMeta[],
    conditions: Readonly<Record<string, ConditionDraft>>,
  ) => void;
  /** Each condition version's problem, by its condition id. */
  problems?: Readonly<Record<string, string>>;
  /**
   * For logic whose versions are written in its settings (inline logic):
   * each condition version is drawn as a case with a heading, its rules,
   * and then what `content` draws, the version that it shows.
   */
  cases?: Readonly<{
    heading: (conditionVersion: ConditionVersionMeta) => PresentationalText;
    content: (conditionVersion: ConditionVersionMeta) => ReactNode;
  }>;
}>;

/** The frame of one case of logic whose versions are written in its settings. */
export const LOGIC_CASE_CLASSES =
  'border-outline not-last:mb-4 rounded-sm border p-4';

/** The heading of one case of logic whose versions are written in its settings. */
export function LogicCaseHeading({
  children,
}: Readonly<{ children: PresentationalText }>) {
  return (
    <p className="text-info mb-3 text-sm font-bold">
      <VersionLabel label={children} />
    </p>
  );
}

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

/**
 * The rules of each condition version of an “If” (the first condition version,
 * then each “Else if”), with a button to remove each “Else if”, and one to add
 * another.
 */
export function ConditionVersions({
  name,
  conditionVersions,
  conditions,
  onChange,
  problems = {},
  cases,
}: ConditionVersionsProps) {
  const intl = useAppIntl();
  const environment = useDynamicTextEnvironment();
  const { scope } = environment.conditions;
  const readOnly = !environment.changesLogic;
  return (
    // Spaced by the margins of the fields in it, as every list of fields is,
    // with the same space below each version and below the whole.
    <div className="not-last:mb-8">
      {conditionVersions.map((conditionVersion, index) => (
        <div
          key={conditionVersion.conditionId}
          data-condition-version={conditionVersion.conditionId}
          className={cases === undefined ? 'not-last:mb-8' : LOGIC_CASE_CLASSES}
        >
          {cases !== undefined && (
            <LogicCaseHeading>
              {cases.heading(conditionVersion)}
            </LogicCaseHeading>
          )}
          <ConditionRulesControl
            name={`${name}-${conditionVersion.conditionId}`}
            label={
              cases === undefined
                ? versionRulesLabel(intl, index, conditionVersions.length)
                : intl.formatMessage(conditionVersionsMessages.rules)
            }
            condition={
              conditions[conditionVersion.conditionId] ?? { rules: [] }
            }
            onChange={(condition) =>
              onChange(conditionVersions, {
                ...conditions,
                [conditionVersion.conditionId]: condition,
              })
            }
            problem={problems[conditionVersion.conditionId]}
            readOnly={readOnly}
            {...scope}
          />
          {index > 0 && !readOnly && (
            <Button
              size="sm"
              icon={<X aria-hidden />}
              onClick={() => {
                const { [conditionVersion.conditionId]: _removed, ...kept } =
                  conditions;
                onChange(
                  conditionVersions.filter(
                    (each) => each.conditionId !== conditionVersion.conditionId,
                  ),
                  kept,
                );
              }}
            >
              {intl.formatMessage(conditionVersionsMessages.removeRow)}
            </Button>
          )}
          {cases?.content(conditionVersion)}
        </div>
      ))}
      {!readOnly && (
        <AddElseIfButton
          onAdd={() => {
            const added = newConditionVersion();
            onChange([...conditionVersions, added.conditionVersion], {
              ...conditions,
              [added.conditionVersion.conditionId]: added.condition,
            });
          }}
        />
      )}
    </div>
  );
}

function AddElseIfButton({ onAdd }: Readonly<{ onAdd: () => void }>) {
  const intl = useAppIntl();
  return (
    <Button
      size="sm"
      icon={<CornerDownRight aria-hidden className="rtl:-scale-x-100" />}
      className="self-start"
      onClick={onAdd}
    >
      {intl.formatMessage(conditionVersionsMessages.addElseIf)}
    </Button>
  );
}
