import { Plus, X } from 'lucide-react';
import { type ReactNode, useState } from 'react';

import { commonMessages } from '@codaco/app-i18n/common';
import {
  defineMessages,
  type MessageDescriptor,
} from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Alert, AlertDescription } from '@codaco/fresco-ui/Alert';
import { Button, IconButton } from '@codaco/fresco-ui/Button';
import useDialog from '@codaco/fresco-ui/dialogs/useDialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@codaco/fresco-ui/DropdownMenu';
import UnconnectedField from '@codaco/fresco-ui/form/Field/UnconnectedField';
import RichSelectGroupField from '@codaco/fresco-ui/form/fields/RichSelectGroup';
import SelectField from '@codaco/fresco-ui/form/fields/Select/Styled';
import {
  type PresentationalText,
  presentationalTextValue,
} from '@codaco/fresco-ui/PresentationalText';
import { cx } from '@codaco/fresco-ui/utils/cva';

import {
  type ConditionDraft,
  conditionIn,
} from '../../localization/conditionText.ts';
import {
  type ConditionVersionMeta,
  conditionVersionKey,
} from '../../localization/messageDocument.ts';
import { storedCondition } from '../../rules/conditionScope.ts';
import {
  type FormAnswerScope,
  attributesThenFunctions,
  formAnswerGroups,
} from '../../rules/formAnswerScope.ts';
import { FORM_DOCUMENT_POPUP } from '../../sections/form-document/formDocumentEnvironment.ts';
import VariablePickerField from '../VariablePickerField.tsx';
import type { VariablePickerOption } from '../VariablePickerField.tsx';
import {
  focusAfterCaseRemoval,
  useFocusAfterCaseRemoval,
} from './caseFocus.ts';
import { CaseLabel } from './CaseLabel.tsx';
import { CaseRules } from './CaseRules.tsx';
import { conditionalTextOf } from './conditionalTextModel.ts';
import {
  type DynamicTextEnvironment,
  useDynamicTextEnvironment,
} from './editorEnvironment.ts';
import { choiceOption } from './entityGroups.ts';
import {
  caseKeysOf,
  type LogicState,
  logicWithKind,
  logicWithValue,
  newConditionVersion,
} from './logicModel.ts';
import {
  answerChoices,
  isLogicKind,
  type LogicKind,
  logicKindChoices,
  logicMessages,
  type LogicSubject,
  numberChoices,
} from './logicOptions.ts';
import { conditionalTextLabels, ruleCaseHeading } from './versionLabels.ts';

const messages = defineMessages({
  attribute: {
    id: 'protocolBuilder.logicBlock.attribute',
    defaultMessage: 'Attribute',
    description:
      'Label of the control where a researcher chooses the attribute whose answer (or number) decides which case of conditional text, of a conditional section or of a dynamic attribute applies.',
  },
  addCase: {
    id: 'protocolBuilder.logic.addCase',
    defaultMessage: 'Add case',
    description:
      'Button under the cases of conditional text, of a conditional section or of a dynamic attribute. Where the cases depend on rules, it adds a case with rules of its own. Where they depend on an answer, it opens a list of the answers that have no case.',
  },
  wordingOnly: {
    id: 'protocolBuilder.inlineLogic.wordingOnly',
    defaultMessage: 'Only the words of each case can be changed here.',
    description:
      'Note in the settings of conditional text or of a conditional section, where its rules and cases are shown but cannot be changed.',
  },
  dropTitle: {
    id: 'protocolBuilder.logicBlock.dropTitle',
    defaultMessage: 'Delete content?',
    description:
      'Title of the dialog that asks a researcher to confirm a change to a conditional section that removes cases that contain content, such as paragraphs or questions.',
  },
  dropDescription: {
    id: 'protocolBuilder.logicBlock.dropDescription',
    defaultMessage:
      'This change removes {count, plural, one {a case that contains content} other {# cases that contain content}}. The content is deleted with {count, plural, one {it} other {them}}.',
    description:
      'Explanation in the dialog that asks a researcher to confirm a change to a conditional section. count is how many cases with content the change removes. The content is paragraphs or questions.',
  },
  dropConfirm: {
    id: 'protocolBuilder.logicBlock.dropConfirm',
    defaultMessage: 'Delete content',
    description:
      'Button that confirms a change to a conditional section that deletes the content of some of its cases.',
  },
  dropWordingTitle: {
    id: 'protocolBuilder.inlineLogic.dropTitle',
    defaultMessage: 'Delete words?',
    description:
      'Title of the dialog that asks a researcher to confirm a change to conditional text that removes cases that contain words.',
  },
  dropWordingDescription: {
    id: 'protocolBuilder.inlineLogic.dropDescription',
    defaultMessage:
      'This change removes {count, plural, one {a case that contains words} other {# cases that contain words}}. The words are deleted with {count, plural, one {it} other {them}}.',
    description:
      'Explanation in the dialog that asks a researcher to confirm a change to conditional text. count is how many cases with words the change removes.',
  },
  dropWordingConfirm: {
    id: 'protocolBuilder.inlineLogic.dropConfirm',
    defaultMessage: 'Delete words',
    description:
      'Button that confirms a change to conditional text that deletes the words of some of its cases.',
  },
});

/** What the question before removing cases says, by what they contain. */
const dropMessagesFor = (subject: LogicSubject): LogicDeletionWords =>
  subject === 'content'
    ? {
        title: messages.dropTitle,
        description: messages.dropDescription,
        confirm: messages.dropConfirm,
      }
    : {
        title: messages.dropWordingTitle,
        description: messages.dropWordingDescription,
        confirm: messages.dropWordingConfirm,
      };

/**
 * Writes the conditions `written` (by id) to the owner of the text, beside
 * those that it declares already: a stage's, or a codebook entity type's
 * (`TextOwner`). Each is stored as its rules allow (`storedCondition`).
 */
export const writeConditionsTo = (
  environment: DynamicTextEnvironment,
  written: Readonly<Record<string, ConditionDraft>>,
) => {
  const entries = Object.entries(written);
  if (entries.length === 0) return;
  const { aboutChoices } = environment.conditions.scope;
  const stored = Object.fromEntries(
    entries.map(([id, condition]) => [
      id,
      storedCondition(condition, aboutChoices),
    ]),
  );
  const { writeDefinitions } = environment;
  if (writeDefinitions !== undefined) {
    writeDefinitions((current) => ({
      ...current,
      conditions: { ...current.conditions, ...stored },
    }));
    return;
  }
  environment.conditions.set?.({ ...environment.conditions.values, ...stored });
};

/**
 * Whether the cases depend on rules and none of them has a rule in
 * `conditions` (the owner's): logic that cannot be saved, as a condition
 * needs at least one rule. Logic just put in is like this until its first
 * rule is saved, and closing its settings before then takes it out again, as
 * cancelling the rules would.
 */
export const logicWithoutRules = (
  state: LogicState,
  conditions: Readonly<Record<string, unknown>>,
): boolean =>
  state.kind === 'rules' &&
  state.conditionVersions.every(
    ({ conditionId }) =>
      conditionIn(conditions, conditionId).rules.length === 0,
  );

/** What the question before deleting something that the logic contains says. */
type LogicDeletionWords = Readonly<{
  title: MessageDescriptor;
  /** It can name how many cases are deleted, as `count`. */
  description: MessageDescriptor;
  confirm: MessageDescriptor;
}>;

/**
 * Asks before something that the logic contains is deleted, and resolves to
 * whether it may be. The question takes the keyboard but not the selection of
 * the text, and is answered without leaving the form that the logic may be in,
 * so the settings stay open behind it.
 */
export const useLogicDeletionQuestion = () => {
  const intl = useAppIntl();
  const { confirm } = useDialog();
  return async (
    words: LogicDeletionWords,
    {
      count = 1,
      finalFocus,
    }: Readonly<{
      count?: number;
      finalFocus?: ReturnType<typeof focusAfterCaseRemoval>;
    }> = {},
  ): Promise<boolean> => {
    const confirmed = await confirm({
      title: intl.formatMessage(words.title),
      description: intl.formatMessage(words.description, { count }),
      confirmLabel: intl.formatMessage(words.confirm),
      cancelLabel: intl.formatMessage(commonMessages.cancel),
      intent: 'destructive',
      dataAttributes: FORM_DOCUMENT_POPUP.attributes,
      ...(finalFocus !== undefined && { finalFocus }),
      onConfirm: () => undefined,
    });
    return confirmed === true;
  };
};

/**
 * Asks before a change to logic deletes cases that contain something:
 * content (a conditional section) or words (conditional text), as `subject`
 * says. Resolves to whether the change may go ahead.
 */
export const useVersionDropConfirmation = (
  subject: LogicSubject,
): ((dropped: number) => Promise<boolean>) => {
  const ask = useLogicDeletionQuestion();
  return async (dropped) =>
    dropped === 0 ||
    ask(dropMessagesFor(subject), {
      count: dropped,
      // Found before the question opens.
      finalFocus: focusAfterCaseRemoval(document.activeElement),
    });
};

/**
 * Makes the cases of logic just put in depend on `kind`, and resolves to
 * whether they now do: `change` can ask first, and be refused.
 */
export const changeLogicKind = async (
  kind: LogicKind,
  state: LogicState,
  choices: DynamicTextEnvironment['choices'],
  change: (
    next: LogicState,
    written: Readonly<Record<string, ConditionDraft>>,
  ) => Promise<boolean>,
): Promise<boolean> => {
  if (kind === state.kind) return true;
  const changed = logicWithKind(state, kind, choices);
  return change(changed.state, changed.written);
};

/** The attribute options of logic that reads an attribute's answers or number. */
const attributeOptionsFor = (
  { choices, naming }: DynamicTextEnvironment,
  kind: Exclude<LogicKind, 'rules'>,
): VariablePickerOption[] =>
  (kind === 'answers' ? answerChoices : numberChoices)(choices).map((choice) =>
    choiceOption(naming, choice),
  );

/** What each part of the settings of logic is given. */
type LogicPartProps = Readonly<{
  /** Unique among the controls on screen. */
  name: string;
  state: LogicState;
  /**
   * Makes a change of the logic, with the conditions that it adds (new
   * condition versions, whose conditions have no rules yet).
   */
  apply: (
    next: LogicState,
    written?: Readonly<Record<string, ConditionDraft>>,
  ) => void;
}>;

type LogicKindRowProps = LogicPartProps &
  Readonly<{
    subject: LogicSubject;
    /**
     * In a form, the answers that the rules can read as the participant types
     * them (see `formAnswerScopeOf`).
     */
    formScope?: FormAnswerScope;
  }>;

/**
 * What the cases depend on, and the attribute that they read, each with its
 * label beside it, side by side where the container has room for both labels
 * beside their controls, and for the name of a function in the second. Each is
 * alone in its column, so that neither adds the space that a field has below it:
 * what draws the row spaces it from the cases, the same for every kind. Where
 * one is above the other, the first column has that space, and the labels have
 * the same least width, so that the controls start at the same place. The field
 * stays where it is, with focus in it, as it changes.
 */
export function LogicKindRow({
  name,
  subject,
  state,
  apply,
  formScope,
}: LogicKindRowProps) {
  const intl = useAppIntl();
  const environment = useDynamicTextEnvironment();
  const { choices, changesLogic } = environment;
  const readOnly = !changesLogic;
  const { kind } = state;
  const variableOfChoice = (option: VariablePickerOption) =>
    choices.find((choice) => choice.name === option.value)?.variableId ?? '';
  const attributeOptions =
    kind === 'rules' ? [] : attributeOptionsFor(environment, kind);
  return (
    <div className="grid gap-x-6 @max-[52rem]:[--inline-label-width:min(45%,14rem)] @min-[52rem]:grid-cols-[minmax(20rem,2fr)_minmax(20rem,3fr)]">
      <div className="min-w-0 not-last:mb-8 @min-[52rem]:not-last:mb-0">
        <UnconnectedField
          name={`${name}-logic`}
          label={intl.formatMessage(logicMessages.logicLabel)}
          inline
          inlineControlWidth="fill"
          component={SelectField}
          readOnly={readOnly}
          options={logicKindChoices(
            intl,
            subject,
            { writesConditions: environment.conditions.writes, choices },
            kind,
          )}
          value={kind}
          onChange={(next) => {
            if (!isLogicKind(next) || next === kind) return;
            const changed = logicWithKind(state, next, choices);
            apply(changed.state, changed.written);
          }}
        />
      </div>
      {kind !== 'rules' && (
        <div className="min-w-0">
          <UnconnectedField
            name={`${name}-attribute`}
            label={intl.formatMessage(messages.attribute)}
            inline
            inlineControlWidth="fill"
            component={VariablePickerField}
            {...(formScope === undefined
              ? attributesThenFunctions(attributeOptions, intl)
              : {
                  groups: formAnswerGroups(
                    attributeOptions,
                    formScope,
                    intl,
                    variableOfChoice,
                  ),
                })}
            optionPill={({ value }) => environment.naming.pillFor(value)}
            readOnly={readOnly}
            value={state.value}
            onChange={(next) => {
              if (
                typeof next === 'string' &&
                next !== '' &&
                next !== state.value
              ) {
                apply(logicWithValue(state, next, choices));
              }
            }}
          />
        </div>
      )}
    </div>
  );
}

/**
 * The first question about logic just put in: what its cases depend on, each
 * choice a card that says what it does, or why it cannot be chosen here. The
 * arrow keys move between the cards, and Space or Enter chooses one.
 */
export function LogicKindChoice({
  name,
  subject,
  onChoose,
}: Readonly<{
  /** Unique among the controls on screen. */
  name: string;
  subject: LogicSubject;
  onChoose: (kind: LogicKind) => void;
}>) {
  const intl = useAppIntl();
  const { conditions, choices } = useDynamicTextEnvironment();
  return (
    <UnconnectedField
      name={name}
      label={intl.formatMessage(logicMessages.logicLabel)}
      component={RichSelectGroupField}
      size="sm"
      options={logicKindChoices(intl, subject, {
        writesConditions: conditions.writes,
        choices,
      })}
      onChange={(next) => {
        if (isLogicKind(next)) onChoose(next);
      }}
    />
  );
}

type LogicCaseControlProps = LogicPartProps &
  Readonly<{
    /** The key of the case, as the text records it. */
    caseKey: string;
    /** What the case is called, where what draws it names it itself. */
    heading?: PresentationalText;
    /**
     * Whether the logic had the case as its settings opened. What is wrong
     * with its rules is then drawn as a problem at once; for a case added
     * here, only once its rules have been changed.
     */
    hadAtOpening: boolean;
    /**
     * Whether it is in a row of the cases (`LogicCaseRows`), whose columns its
     * parts then go in.
     */
    inCaseRow?: boolean;
  }>;

/**
 * What selects one case: for rules, the If or If not choice and the rules,
 * each drawn beside a button that opens the rule dialog; for an answer or a
 * number, its name. A case that can be removed has a button for that, at the
 * end of the first row: beside the rules where there is room, and in a narrow
 * place beside the If or If not choice alone, with the rules under both, so that
 * the rules do not lose the width of the button.
 */
export function LogicCaseControl({
  name,
  state,
  apply,
  caseKey,
  heading,
  hadAtOpening,
  inCaseRow = false,
}: LogicCaseControlProps) {
  const intl = useAppIntl();
  const environment = useDynamicTextEnvironment();
  // Where only the wording can be changed, the logic is shown, not offered
  // for change.
  const readOnly = !environment.changesLogic;
  const [touched, setTouched] = useState(false);
  const removing = useFocusAfterCaseRemoval();
  const index = state.conditionVersions.findIndex(
    ({ conditionId }) => conditionVersionKey(conditionId) === caseKey,
  );
  const conditionVersion = state.conditionVersions[index];

  /** The button that removes the case, leaving the logic `next`. */
  const removeButton = (label: string, next: LogicState) => (
    <IconButton
      icon={<X />}
      // Read only by a screen reader, so English.
      aria-label={label}
      variant="text"
      size="sm"
      className={cx(
        'col-start-2 row-start-1 shrink-0',
        inCaseRow && '@min-[34rem]:col-start-3',
      )}
      onClick={(event) => {
        removing(event.currentTarget);
        apply(next);
      }}
    />
  );

  if (conditionVersion === undefined) {
    const { meta } = conditionalTextOf(state, environment.locale);
    const label =
      heading ??
      conditionalTextLabels({
        intl,
        naming: environment.naming,
        locale: environment.locale,
      }).versionLabel(meta, caseKey);
    const labelled = (
      <CaseLabel
        label={label}
        className="min-w-0 flex-1 text-sm font-bold wrap-break-word"
      />
    );
    const remove =
      state.answerKeys.includes(caseKey) &&
      !readOnly &&
      removeButton(`Remove the case: ${presentationalTextValue(label)}`, {
        ...state,
        answerKeys: state.answerKeys.filter((each) => each !== caseKey),
      });
    if (inCaseRow) {
      return (
        <>
          <div
            // Level with the control in what the case gives, where that is
            // beside it, whatever is under that control.
            className="col-start-1 row-start-1 flex min-h-10 min-w-0 items-center @min-[34rem]:min-h-12"
          >
            {labelled}
          </div>
          {remove !== false && (
            <div className="contents @min-[34rem]:[&>*]:my-1">{remove}</div>
          )}
        </>
      );
    }
    return (
      <div className="flex min-h-10 min-w-0 items-center gap-2">
        {labelled}
        {remove}
      </div>
    );
  }

  const { conditionId, when } = conditionVersion;
  const whenOption = (value: ConditionVersionMeta['when']) => ({
    value,
    label: ruleCaseHeading(intl, value, index),
  });
  const whenChoice = (
    <SelectField
      name={`${name}-${conditionId}-when`}
      // Read only by a screen reader, so English.
      aria-label={`When case ${index + 1} is shown`}
      size="sm"
      className="w-auto max-w-full shrink-0 justify-self-start font-bold"
      readOnly={readOnly}
      options={[whenOption('met'), whenOption('notMet')]}
      value={when}
      onChange={(next) => {
        if ((next !== 'met' && next !== 'notMet') || next === when) return;
        apply({
          ...state,
          conditionVersions: state.conditionVersions.map((each) =>
            each.conditionId === conditionId ? { ...each, when: next } : each,
          ),
        });
      }}
    />
  );
  const rules = (
    <CaseRules
      name={`${name}-${conditionId}`}
      condition={conditionIn(environment.conditions.values, conditionId)}
      readOnly={readOnly}
      showsProblem={touched || hadAtOpening}
      // In a narrow place, under the choice and the button that removes the
      // case.
      className={cx(
        'col-span-full row-start-2',
        inCaseRow &&
          '@min-[34rem]:col-span-1 @min-[34rem]:col-start-2 @min-[34rem]:row-start-1',
      )}
      onChange={(condition) => {
        setTouched(true);
        writeConditionsTo(environment, { [conditionId]: condition });
      }}
    />
  );
  const remove =
    index > 0 &&
    !readOnly &&
    removeButton(`Remove case ${index + 1}`, {
      ...state,
      conditionVersions: state.conditionVersions.filter(
        (each) => each.conditionId !== conditionId,
      ),
    });
  if (inCaseRow) {
    return (
      <div className="contents text-sm">
        {whenChoice}
        {rules}
        {remove}
      </div>
    );
  }
  return (
    <div className="@container w-full min-w-0">
      <div className="grid min-h-10 min-w-0 grid-cols-[minmax(0,1fr)_auto] items-start gap-2 text-sm @min-[28rem]:flex">
        <div className="contents min-w-0 flex-1 flex-wrap items-start gap-2 @min-[28rem]:flex">
          {whenChoice}
          {rules}
        </div>
        {remove}
      </div>
    </div>
  );
}

/**
 * The button that adds a case: with rules of its own, or, where the cases
 * depend on an answer, from a list of the answers that have none. Null where
 * there is no case to add. Like each button under the cases, its words wrap
 * where the settings are narrower than it (a cell of the translation table).
 */
const useAddCase = ({
  state,
  apply,
}: Pick<LogicPartProps, 'state' | 'apply'>): ReactNode => {
  const intl = useAppIntl();
  const { choices, changesLogic, naming, locale } = useDynamicTextEnvironment();
  if (!changesLogic) return null;
  const addCaseLabel = intl.formatMessage(messages.addCase);
  if (state.kind === 'rules') {
    return (
      <Button
        color="primary"
        wrap
        icon={<Plus aria-hidden />}
        onClick={() => {
          const added = newConditionVersion();
          apply(
            {
              ...state,
              conditionVersions: [
                ...state.conditionVersions,
                added.conditionVersion,
              ],
            },
            { [added.conditionVersion.conditionId]: added.condition },
          );
        }}
      >
        {addCaseLabel}
      </Button>
    );
  }
  const answers =
    state.kind === 'answers' ? caseKeysOf(choices, state.value) : [];
  const removed = answers.filter((key) => !state.answerKeys.includes(key));
  if (removed.length === 0) return null;
  const { meta } = conditionalTextOf(state, locale);
  const labels = conditionalTextLabels({ intl, naming, locale });
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={<Button color="primary" wrap icon={<Plus aria-hidden />} />}
      >
        {addCaseLabel}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        {removed.map((key) => (
          <DropdownMenuItem
            key={key}
            onClick={() =>
              apply({
                ...state,
                // In the attribute's order, whatever order they are added in.
                answerKeys: answers.filter(
                  (each) => each === key || state.answerKeys.includes(each),
                ),
              })
            }
          >
            <CaseLabel label={labels.versionLabel(meta, key)} />
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

/** Under the settings where only the wording can be changed: says so. */
export function LogicWordingOnly() {
  const intl = useAppIntl();
  const { changesLogic, editable } = useDynamicTextEnvironment();
  if (changesLogic || !editable) return null;
  return (
    <div className="pt-2 pb-4">
      <Alert variant="info">
        <AlertDescription>
          {intl.formatMessage(messages.wordingOnly)}
        </AlertDescription>
      </Alert>
    </div>
  );
}

/**
 * The row under the cases: Add case, or, where the logic has no case to add of
 * its own, the button in its place that the owner of the settings gives
 * (`addCase`), and at the far end what else the owner gives (`children`), such
 * as the button that deletes the logic.
 * Draws nothing where it has neither. Its own padding keeps the buttons, with
 * the ring of the one that has focus, clear of the edge of whatever scrolls.
 */
export function LogicFooter({
  state,
  apply,
  className,
  addCase,
  children,
}: Pick<LogicPartProps, 'state' | 'apply'> &
  Readonly<{
    className?: string;
    addCase?: ReactNode;
    children?: ReactNode;
  }>) {
  const add = useAddCase({ state, apply }) ?? addCase;
  if (add === undefined && children === undefined) return null;
  return (
    <div
      data-logic-footer=""
      className={cx('flex flex-wrap items-center gap-2 pt-3 pb-2', className)}
    >
      {add}
      {children !== undefined && (
        <div className="ms-auto flex min-w-0 flex-wrap items-center justify-end gap-2">
          {children}
        </div>
      )}
    </div>
  );
}

type LogicCaseRowsProps = LogicPartProps &
  Readonly<{
    /** The keys of the cases, in order. */
    keys: readonly string[];
    /** What each case is called, where what draws the rows names them. */
    heading?: (key: string) => PresentationalText;
    /**
     * Whether the logic was put in as its settings opened. The problems of
     * its cases are then shown only once their rules have been changed here;
     * otherwise the problems of the cases that it already had are shown at
     * once.
     */
    justPutIn?: boolean;
    /**
     * Whether the problems of every case are shown whatever `justPutIn` says:
     * once a form that the logic is in has refused to be saved.
     */
    showsProblems?: boolean;
    /** What a case gives: its words, or its value. */
    content?: (key: string) => ReactNode;
  }>;

/**
 * A row for each case: what selects it (`LogicCaseControl`) and, with
 * `content`, what it gives. It needs a `DynamicTextEnvironment` and an
 * ancestor that is a size container, and no text editor.
 *
 * Where the container has room, what introduces each case (“If”, or an answer)
 * is in a first column that is as wide as the widest of them, so that
 * everything after it starts at the same place in every row: the rules with
 * what the case gives under them, which a sentence and a function in a string
 * are often too long to share a line with, or, beside an answer, what the case
 * gives alone. The button that removes a case is at the end of its first line.
 * Elsewhere they are one under the other.
 *
 * That a case has no rules is always said. It is drawn as a problem at once
 * for a case that the logic already had as its settings opened, since that
 * problem already stops the text from being saved. For a case added here,
 * and for logic just put in, any problem is drawn as one only once the
 * case's rules have been changed.
 */
export function LogicCaseRows({
  name,
  state,
  apply,
  keys,
  heading,
  justPutIn = false,
  showsProblems = false,
  content,
}: LogicCaseRowsProps) {
  // The cases that the logic had as its settings opened.
  const [hadAtOpening] = useState<ReadonlySet<string>>(
    () => new Set(justPutIn ? [] : keys),
  );
  const { changesLogic } = useDynamicTextEnvironment();
  const removable = state.kind === 'answers' && changesLogic;
  const hasRules = (key: string) =>
    state.conditionVersions.some(
      ({ conditionId }) => conditionVersionKey(conditionId) === key,
    );
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 @min-[34rem]:grid-cols-[fit-content(14rem)_minmax(0,1fr)_auto]">
      {keys.map((key) => (
        <div
          key={key}
          data-logic-case={key}
          className="border-outline col-span-full grid grid-cols-subgrid items-start gap-y-3 border-t py-3"
        >
          <LogicCaseControl
            name={name}
            state={state}
            apply={apply}
            caseKey={key}
            {...(heading !== undefined && { heading: heading(key) })}
            hadAtOpening={showsProblems || hadAtOpening.has(key)}
            inCaseRow
          />
          {content !== undefined && (
            <div
              className={cx(
                'col-span-full min-w-0',
                hasRules(key)
                  ? '@min-[34rem]:col-start-2'
                  : '@min-[34rem]:col-start-2 @min-[34rem]:row-start-1',
                // Ends where those beside a button end.
                removable && '@min-[34rem]:col-end-3',
              )}
            >
              {content(key)}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

type LogicSettingsControlsProps = Omit<LogicKindRowProps, 'formScope'> &
  LogicCaseRowsProps &
  Readonly<{
    /** Drawn at the far end of the row under the cases. */
    footer?: ReactNode;
  }>;

/**
 * The settings of logic in one piece: what the cases depend on
 * (`LogicKindRow`), a row for each case (`LogicCaseRows`), and the row that
 * adds a case (`LogicFooter`).
 */
export function LogicSettingsControls({
  subject,
  footer,
  ...rows
}: LogicSettingsControlsProps) {
  const { name, state, apply } = rows;
  return (
    <div className="@container">
      <div className="mb-3">
        <LogicKindRow
          name={name}
          subject={subject}
          state={state}
          apply={apply}
        />
      </div>
      <LogicCaseRows {...rows} />
      <LogicFooter
        state={state}
        apply={apply}
        className="border-outline border-t"
      >
        {footer}
      </LogicFooter>
    </div>
  );
}
