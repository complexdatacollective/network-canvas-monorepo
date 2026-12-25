import {
  type ReactNode,
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';

import type { ConditionalSectionState } from '../../fields/dynamicText/conditionalSectionModel.ts';
import {
  type TextDefinitions,
  useDynamicTextEnvironment,
} from '../../fields/dynamicText/editorEnvironment.ts';
import {
  LogicCaseRows,
  LogicFooter,
  writeConditionsTo,
} from '../../fields/dynamicText/LogicSettingsControls.tsx';
import {
  asConditionDraft,
  type ConditionDraft,
} from '../../localization/conditionText.ts';
import { OTHERWISE_VERSION } from '../../localization/messageDocument.ts';
import { type CasesDraft, caseKeysIn } from './attributeForm.ts';
import { OwnerEnvironment } from './OwnerEnvironment.tsx';
import type { EditedAttribute } from './ownerValues.ts';

/**
 * The draft of a field that has the conditions and functions of its rules, and
 * what changes it. One action can write twice before it is drawn: a rule, and
 * the function that the rule compares.
 */
export const useDefinitionsDraft = <Draft extends TextDefinitions>(
  draft: Draft,
  onChange: (draft: Draft) => void,
) => {
  const latest = useRef(draft);
  useLayoutEffect(() => {
    latest.current = draft;
  }, [draft]);
  const write = useCallback(
    (change: (current: Draft) => Draft) => {
      latest.current = change(latest.current);
      onChange(latest.current);
    },
    [onChange],
  );
  const writeDefinitions = useCallback(
    (update: (current: TextDefinitions) => TextDefinitions) =>
      write((current) => {
        const { conditions, functions } = update(current);
        return { ...current, conditions, functions };
      }),
    [write],
  );
  return { write, writeDefinitions };
};

type ValueCasesProps<Outcome> = Readonly<{
  /** Unique among the controls on screen. */
  name: string;
  cases: CasesDraft<Outcome>;
  onChange: (cases: CasesDraft<Outcome>) => void;
  edited: EditedAttribute;
  /** Whether what is wrong with each case is drawn as a problem. */
  showsProblems: boolean;
  disabled: boolean;
  /** The control that chooses what the case `key` gives. */
  renderOutcome: (
    chosen: Outcome | undefined,
    onChange: (outcome: Outcome) => void,
    place: Readonly<{ key: string; otherwise: boolean }>,
  ) => ReactNode;
}>;

/**
 * Cases that rules choose between: the rows of conditional text
 * (`LogicCaseRows`, `LogicFooter`), with what each case gives in the place of
 * its words.
 */
export function ValueCases<Outcome>({
  cases,
  onChange,
  edited,
  disabled,
  ...rows
}: ValueCasesProps<Outcome>) {
  const { write, writeDefinitions } = useDefinitionsDraft(cases, onChange);
  return (
    <OwnerEnvironment
      edited={edited}
      definitions={cases}
      writeDefinitions={writeDefinitions}
      disabled={disabled}
    >
      <CaseRows {...rows} cases={cases} write={write} />
    </OwnerEnvironment>
  );
}

function CaseRows<Outcome>({
  name,
  cases,
  write,
  showsProblems,
  renderOutcome,
}: Pick<
  ValueCasesProps<Outcome>,
  'name' | 'cases' | 'showsProblems' | 'renderOutcome'
> &
  Readonly<{
    write: (
      change: (current: CasesDraft<Outcome>) => CasesDraft<Outcome>,
    ) => void;
  }>) {
  const environment = useDynamicTextEnvironment();
  // A new attribute's first case says what it needs, and is drawn as a problem
  // only once its rules have been changed, or Save has been refused.
  const [isNew] = useState(() =>
    cases.conditionVersions.every(
      ({ conditionId }) =>
        asConditionDraft(cases.conditions[conditionId]).rules.length === 0,
    ),
  );
  const state: ConditionalSectionState = {
    kind: 'rules',
    conditionVersions: cases.conditionVersions,
    value: undefined,
    answerKeys: [],
  };
  const apply = (
    next: ConditionalSectionState,
    written: Readonly<Record<string, ConditionDraft>> = {},
  ) => {
    writeConditionsTo(environment, written);
    write((current) => ({
      ...current,
      conditionVersions: next.conditionVersions,
    }));
  };
  return (
    <div className="@container min-w-0">
      <LogicCaseRows
        name={name}
        state={state}
        apply={apply}
        keys={caseKeysIn(cases)}
        justPutIn={isNew}
        showsProblems={showsProblems}
        content={(key) =>
          renderOutcome(
            cases.outcomes[key],
            (next) =>
              write((current) => ({
                ...current,
                outcomes: { ...current.outcomes, [key]: next },
              })),
            { key, otherwise: key === OTHERWISE_VERSION },
          )
        }
      />
      <LogicFooter
        state={state}
        apply={apply}
        className="border-outline border-t"
      />
    </div>
  );
}
