import { Fragment, useId, useMemo, useState } from 'react';

import { defineMessages, formatMessageError } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import UnconnectedField from '@codaco/fresco-ui/form/Field/UnconnectedField';
import InputField from '@codaco/fresco-ui/form/fields/InputField';
import Hint from '@codaco/fresco-ui/form/Hint';
import { cx } from '@codaco/fresco-ui/utils/cva';
import {
  decimalPlaces,
  type LocalizedString,
  SHORTEST_EMAIL_ADDRESS,
  type VariableType,
  VariableTypes,
} from '@codaco/protocol-validation';
import { datePickerMovedEnds, isRecord, todayYmd } from '@codaco/shared-consts';

import { LocalizedInputField } from '../../fields/LocalizedStringField.tsx';
import type { VariablePickerOption } from '../../fields/VariablePickerField.tsx';
import { markUnavailable } from '../attributeAvailability.ts';
import { validationSectionMessages } from '../codebookMessages.ts';
import { parameterFieldMessages } from '../components/VariableParameterFields.tsx';
import {
  type DateResolution,
  PARAMETERS_BLOCK,
  type ParameterIssues,
} from '../variableParameters.ts';
import {
  completeRuleValues,
  findOfferableReferenceTargets,
  floorIssue,
  formatCommitted,
  getValidationOptionsForVariableType,
  incompleteRuleIssue,
  isRuleValueComplete,
  isValidationWithDecimalValue,
  isValidationWithListValue,
  isValidationWithNumberValue,
  isValidationWithoutValue,
  isValidationWithPatternValue,
  isValidationWithTypedValue,
  parseForRule,
  type PatternRuleDraft,
  patternRegexIssue,
  ruleMapIssueForWrite,
  type StageRendering,
  unansweredRuleIssue,
  type ValidationMap,
  type ValidationOption,
  type ValidationValue,
} from '../variableValidation.ts';
import ValidationRule, { type RuleValueControl } from './ValidationRule.tsx';

type VariableValidationEditorProps = Readonly<{
  'entity': 'node' | 'edge' | 'ego';
  'variableType': string;
  'currentVariableId': string;
  'allVariables': Readonly<Record<string, unknown>>;
  'value': Readonly<ValidationMap>;
  'onChange'(value: ValidationMap): void;
  'readOnly'?: boolean;
  'className'?: string;
  /**
   * Whether the field mounting this editor has refused what it holds.
   *
   * Carried on the editor's own root because the editor IS the field's
   * rendered control: a refusal the field raises — one about the rule map as a
   * whole, which this editor's per-rule verdicts do not cover — is otherwise
   * announced by the field's error region and invisible to everything that
   * finds a refused field by looking for `aria-invalid` (the stage outline's
   * observer, `focusFirstError`).
   *
   * It is also what a save's objection reads as: a rule switched on and left
   * unanswered says so on its own row from the moment the host refuses the
   * map, rather than waiting for the researcher to visit the box first — see
   * `revealedIncomplete`.
   */
  'aria-invalid'?: boolean;
  /**
   * The description list the mounting field injects into its control, naming
   * the field's own hint and error region.
   *
   * Passed through to the editor's root — the element the field's
   * `aria-invalid` lands on — rather than dropped, so the refused control
   * still describes the sentence a researcher can read.
   */
  'aria-describedby'?: string;
  /**
   * How the STAGE renders the attributes this rule map compares, where the
   * codebook does not decide it — see `StageRendering`.
   *
   * Judged against the codebook's renderings instead, a contradiction this one
   * surface is able to author went unreported, and a comparison the form's own
   * renderings make satisfiable was blocked. Omitted wherever the codebook's
   * own control is what the interview renders, which is most callers.
   */
  'stageRendering'?: StageRendering;
  /**
   * Guidance to show beneath particular rules, by rule key, for a host that
   * knows something about a rule the editor cannot — such as what applies when
   * the rule is off. Said whether the rule is on or off. The editor's own
   * explanation of why a rule is unavailable, or of a unique rule that cannot
   * be satisfied, takes precedence.
   */
  'ruleHints'?: Readonly<Record<string, string>>;
  /**
   * Rules the host cannot let the researcher switch on, by rule key, each
   * with the sentence saying why — for a host whose stage decides something
   * the rule would otherwise govern. A rule already on stays on and can be
   * switched off; the sentence is shown beneath it either way.
   */
  'unavailableRules'?: Readonly<Record<string, string>>;
  /**
   * Rules the saved record holds, when it can differ from `value`. One of
   * `unavailableRules` among them stays switchable even while off on screen,
   * so a removal the host refused can be made again; its reason still shows.
   */
  'savedRules'?: readonly string[];
  /**
   * The earliest and latest dates of an attribute collected with a date
   * picker, as "Earliest date" and "Latest date" rows after Required. Given
   * only where the control that renders the attribute HERE is the date picker
   * (never the relative date picker), by whoever stores those `parameters` —
   * see `DateBounds`.
   */
  'dateBounds'?: DateBounds;
}>;

const messages = defineMessages({
  noOtherAttributeOfThisType: {
    id: 'protocolBuilder.variableValidation.noOtherAttributeOfThisType',
    defaultMessage:
      'No other attribute of this type exists to compare against.',
    description:
      'Shown once in the list of validation rules, in place of the rules that compare this attribute with another one, because the type has no other attribute of the same kind. "Attribute" is a codebook variable.',
  },
  everyComparableAttributeWouldMakeThis: {
    id: 'protocolBuilder.variableValidation.everyComparableAttributeWouldMakeThis',
    defaultMessage:
      'Every comparable attribute would make this rule impossible to satisfy.',
    description:
      'Shown beneath a comparison rule whose checkbox the researcher cannot check, because every attribute that the answer could be compared with would contradict the rules that are already set.',
  },
  thisAttributeHasOnlyPossibleValues: {
    id: 'protocolBuilder.variableValidation.uniqueValueCount',
    defaultMessage:
      '{uniqueValueCount, plural, one {This attribute has only # possible value. While ‘Must be unique’ is checked, the preview cannot generate example data if more than # node or edge could have an answer.} other {This attribute has only # possible values. While ‘Must be unique’ is checked, the preview cannot generate example data if more than # nodes or edges could have an answer.}}',
    description:
      'Shown beneath the "Must be unique" rule when the attribute offers so few answers that not every node or edge could have a different one. ‘Must be unique’ is the label of that rule’s checkbox. The preview is the preview of the stage in Architect, and example data is the network that it generates. uniqueValueCount is how many distinct answers the attribute offers.',
  },
});

type VariableMetadata = Readonly<{ name: string; type: string }>;

const NUMERIC_RULE_DEFAULTS: Readonly<Record<string, number>> = {
  minLength: 1,
  maxLength: 1,
  minValue: 0,
  maxValue: 0,
  minSelected: 1,
  maxSelected: 1,
};

const OPPOSITE_BOUND: Readonly<Record<string, string>> = {
  minLength: 'maxLength',
  maxLength: 'minLength',
  minValue: 'maxValue',
  maxValue: 'minValue',
  minSelected: 'maxSelected',
  maxSelected: 'minSelected',
};

const EMPTY_KEYS: ReadonlySet<string> = new Set();

const isVariableMetadata = (value: unknown): value is VariableMetadata =>
  typeof value === 'object' &&
  value !== null &&
  !Array.isArray(value) &&
  typeof Reflect.get(value, 'name') === 'string' &&
  typeof Reflect.get(value, 'type') === 'string';

const holdsRule = (
  validation: Readonly<ValidationMap>,
  ruleKey: string,
): boolean =>
  Object.hasOwn(validation, ruleKey) &&
  (!isValidationWithoutValue(ruleKey) || validation[ruleKey] === true);

const withRule = (
  validation: Readonly<ValidationMap>,
  ruleKey: string,
  value: ValidationValue,
): ValidationMap => ({ ...validation, [ruleKey]: value });

const withoutRule = (
  validation: Readonly<ValidationMap>,
  ruleKey: string,
): ValidationMap => {
  const next = { ...validation };
  delete next[ruleKey];
  return next;
};

/** The rules that set a greatest value; the others set a least one. */
const UPPER_BOUNDS: ReadonlySet<string> = new Set([
  'maxLength',
  'maxValue',
  'maxSelected',
]);

/**
 * `number` moved by `offset`, at `number`'s own decimal places: binary
 * floating point gives 3.14 + 1 as 4.140000000000001, which a rule would
 * store, Architect would show, and the interview would read as a bound with
 * 15 decimal places (its steppers then move by 1e-15).
 */
const offsetAtPlaces = (number: number, offset: number): number =>
  Number((number + offset).toFixed(Math.min(decimalPlaces(number), 100)));

/**
 * The numbers that the contradiction checks compare a number rule with: the
 * defaults of the number rules, the numbers in the rules on screen
 * (`validation`) and in every attribute's rules, the number of options of
 * `variable`, and the length of the shortest email address, each with the
 * numbers on either side of it (a strict comparison is satisfied one away).
 */
const thresholdsFor = (
  validation: Readonly<ValidationMap>,
  allVariables: Readonly<Record<string, unknown>>,
  variable: unknown,
): number[] => {
  const found = new Set<number>([
    SHORTEST_EMAIL_ADDRESS.length,
    ...Object.values(NUMERIC_RULE_DEFAULTS),
  ]);
  const rulesOf = [
    validation,
    ...Object.values(allVariables).map((entry) =>
      isRecord(entry) ? entry.validation : undefined,
    ),
  ];
  for (const rules of rulesOf) {
    if (!isRecord(rules)) continue;
    for (const rule of Object.values(rules)) {
      if (typeof rule === 'number') found.add(rule);
    }
  }
  const options = isRecord(variable) ? variable.options : undefined;
  if (Array.isArray(options)) found.add(options.length);
  return [...found].flatMap((number) => [
    offsetAtPlaces(number, -1),
    number,
    offsetAtPlaces(number, 1),
  ]);
};

/**
 * The value a number rule takes as it is switched on: the other bound of
 * its pair where that is set, so that the two start equal, and otherwise the
 * rule's default. Where that value contradicts the rules already set
 * (`contradicts`), as a maximum length of 1 contradicts the email address
 * rule, it is the nearest value that does not, from the numbers the checks
 * compare it with (`thresholds`), on the side the rule bounds where two are
 * as near; and the first value where none is found.
 */
const initialNumericValue = (
  validation: Readonly<ValidationMap>,
  ruleKey: string,
  thresholds: readonly number[],
  contradicts: (value: number) => boolean,
): number => {
  const opposite = validation[OPPOSITE_BOUND[ruleKey] ?? ''];
  const preferred =
    typeof opposite === 'number'
      ? opposite
      : (NUMERIC_RULE_DEFAULTS[ruleKey] ?? 0);
  if (!contradicts(preferred)) return preferred;
  const upward = UPPER_BOUNDS.has(ruleKey);
  const nearest = [...new Set(thresholds)]
    .filter(
      (value) =>
        value !== preferred && floorIssue(ruleKey, value) === undefined,
    )
    .toSorted((one, other) => {
      const distance = Math.abs(one - preferred) - Math.abs(other - preferred);
      return distance !== 0 ? distance : upward ? other - one : one - other;
    })
    .find((value) => !contradicts(value));
  return nearest ?? preferred;
};

/**
 * How many distinct answers the attribute offers, for the `unique` warning.
 *
 * Only for the two kinds whose domain is finite and small enough to run out:
 * an absent list on a boolean is the unrestricted yes/no pair, while an
 * ordinal with no options configured yet has no domain to report at all.
 * Distinct VALUES rather than entries, because two options may carry the same
 * stored value and the runtime keeps one answer per value.
 */
const uniqueValueCountFor = (
  variableType: string,
  variable: unknown,
): number | undefined => {
  if (variableType !== 'boolean' && variableType !== 'ordinal') {
    return undefined;
  }
  const options =
    typeof variable === 'object' && variable !== null
      ? Reflect.get(variable, 'options')
      : undefined;
  if (!Array.isArray(options)) {
    return variableType === 'boolean' ? 2 : undefined;
  }
  return new Set(
    options
      .map((option) =>
        typeof option === 'object' && option !== null
          ? Reflect.get(option, 'value')
          : undefined,
      )
      .filter((optionValue) => optionValue !== undefined),
  ).size;
};

/**
 * Host-neutral editor for one variable's validation map.
 *
 * The map is controlled as one value. A value-taking rule remains present as
 * `null` while incomplete, so a save gate can reject it and the researcher can
 * correct it instead of the rule being silently discarded.
 *
 * One flat list of rules, in the order the schema lists them for the type:
 * a checkbox per rule, the rule's value at the end of its row, and each row
 * saying what is wrong with itself rather than one verdict over the whole
 * editor.
 */
export default function VariableValidationEditor({
  entity,
  variableType,
  currentVariableId,
  allVariables,
  value,
  onChange,
  readOnly = false,
  className,
  'aria-invalid': ariaInvalid,
  'aria-describedby': fieldDescribedBy,
  stageRendering,
  ruleHints,
  unavailableRules,
  savedRules,
  dateBounds,
}: VariableValidationEditorProps) {
  const intl = useAppIntl();
  const editorId = useId();
  /**
   * What is in each number box, while it differs from what the map holds.
   *
   * A number is held as typing rather than written on every keystroke: a
   * researcher raising a maximum from 5 to 40 passes through 4, which is below
   * the minimum, and a map written at every keypress refuses the intermediate
   * and can clear the box the moment it is emptied. The box commits when the
   * researcher is finished with it — on blur, on Enter, or on a stepper, which
   * always settles a complete value.
   */
  const [drafts, setDrafts] = useState<Readonly<Record<string, string>>>({});
  /**
   * Rules the researcher has already been TOLD are unanswered.
   *
   * Naming a rule as unanswered the instant it is switched on would scold them
   * before they have interacted with its value control. A row only says so
   * once that control has been left empty, or the host has refused the map
   * while the row was unanswered. Membership is per rule, not a single
   * editor-wide flag: a rule switched on AFTER a refusal has not been objected
   * to yet, and must not inherit the standing complaint about a different one.
   */
  const [revealedIncomplete, setRevealedIncomplete] =
    useState<ReadonlySet<string>>(EMPTY_KEYS);
  /**
   * The map these boxes are typing over.
   *
   * Every commit this editor makes clears the drafts before it hands the map
   * on, so a `value` that changes while a draft is still held is a value
   * somebody ELSE replaced — a collaborator's change to the same attribute, a
   * restore. The typing was about a number that is no longer there: left in
   * place it shows text the map does not hold, and the next commit writes it
   * over the replacement.
   *
   * Cleared during render rather than in an effect: a frame of the old text
   * over the new value is a frame of something untrue.
   */
  const [seenValue, setSeenValue] = useState(value);
  if (seenValue !== value) {
    setSeenValue(value);
    setDrafts((current) => (Object.keys(current).length > 0 ? {} : current));
  }
  /**
   * The host's refusal, as the one fact this editor can read about it.
   *
   * A host objects by marking the control invalid and withdraws the objection
   * by unmarking it, so it is the mark CHANGING that reveals whichever rules
   * are unanswered at that moment — compared during render, because a prop
   * change is not an external system to synchronise with and revealing from an
   * effect showed the row's silent state for a frame first. The seed is `null`
   * rather than the first value so that an editor mounted under a standing
   * objection still reveals.
   */
  const [seenInvalid, setSeenInvalid] = useState<{
    value: boolean | undefined;
  } | null>(null);
  if (seenInvalid === null || seenInvalid.value !== ariaInvalid) {
    setSeenInvalid({ value: ariaInvalid });
    if (ariaInvalid === true) {
      setRevealedIncomplete((current) => {
        const next = new Set(current);
        for (const [ruleKey, ruleValue] of Object.entries(value)) {
          if (!isRuleValueComplete(ruleKey, ruleValue)) next.add(ruleKey);
        }
        return next.size === current.size ? current : next;
      });
    } else {
      setRevealedIncomplete((current) =>
        current.size === 0 ? current : EMPTY_KEYS,
      );
    }
  }

  const options = useMemo(
    () => getValidationOptionsForVariableType(variableType, entity, intl),
    [entity, intl, variableType],
  );
  const candidates = useMemo(
    () =>
      Object.entries(allVariables)
        .filter(
          (entry): entry is [string, VariableMetadata] =>
            entry[0] !== currentVariableId &&
            isVariableMetadata(entry[1]) &&
            entry[1].type === variableType,
        )
        .map(([id, variable]) => ({
          id,
          name: variable.name,
          type: variable.type,
        }))
        .toSorted((left, right) => left.name.localeCompare(right.name)),
    [allVariables, currentVariableId, variableType],
  );
  const candidateIds = useMemo(
    () => candidates.map(({ id }) => id),
    [candidates],
  );
  // Offered against the same readings the verdict below is given against: a
  // target the field's own rendering cannot satisfy is not a choice, and
  // neither is one the codebook record this rule is saved on cannot hold —
  // offering either made the researcher pick it to be told so.
  const legalTargets = useMemo(() => {
    const completeValidation = completeRuleValues(value);
    return new Map<string, ReadonlySet<string>>(
      options
        .filter(({ value: ruleKey }) => isValidationWithListValue(ruleKey))
        .map(({ value: ruleKey }) => [
          ruleKey,
          findOfferableReferenceTargets(
            {
              allVariables: { ...allVariables },
              currentVariableId,
              variableType,
              validation: completeValidation,
              ruleKey,
              candidateIds,
            },
            stageRendering,
          ),
        ]),
    );
  }, [
    allVariables,
    candidateIds,
    currentVariableId,
    options,
    stageRendering,
    value,
    variableType,
  ]);

  const uniqueValueCount = uniqueValueCountFor(
    variableType,
    allVariables[currentVariableId],
  );

  /**
   * Every number row's typed-but-uncommitted text, applied to the map.
   *
   * A row a researcher is typing in has not necessarily blurred when another
   * row commits: a stepper settles its own row on click, and Safari does not
   * move focus to a button at all. Any commit therefore carries the whole rule
   * list with it, so an edit cannot be left behind uncommitted while the map
   * moves on without it. A row that is no longer there — switched off, or
   * rolled back by the codebook moving — is skipped: its draft must not
   * resurrect it.
   */
  const applyDrafts = (base: ValidationMap): ValidationMap => {
    const next = { ...base };
    for (const [ruleKey, text] of Object.entries(drafts)) {
      if (!Object.hasOwn(next, ruleKey)) continue;
      next[ruleKey] = parseForRule(ruleKey, text);
    }
    return next;
  };

  /** Hands the whole map on, and clears the typing it now carries. */
  const commit = (change: (base: ValidationMap) => ValidationMap) => {
    if (readOnly) return;
    const next = change(applyDrafts(value));
    setDrafts((current) => (Object.keys(current).length > 0 ? {} : current));
    onChange(next);
  };

  /** What one number box shows: the typing in it, or the committed value. */
  const textFor = (ruleKey: string): string =>
    Object.hasOwn(drafts, ruleKey)
      ? (drafts[ruleKey] ?? '')
      : formatCommitted(value[ruleKey]);

  /**
   * Writes one row's value into the map, keeping it even when it is empty or
   * contradictory: a value discarded because it failed a check takes the
   * researcher's typing off the screen and leaves a map that is trivially
   * consistent, so nothing downstream ever objects to it.
   */
  const commitValue = (ruleKey: string, text: string) => {
    commit((base) =>
      Object.hasOwn(base, ruleKey)
        ? withRule(base, ruleKey, parseForRule(ruleKey, text))
        : base,
    );
  };

  const reveal = (ruleKey: string) => {
    setRevealedIncomplete((current) =>
      current.has(ruleKey) ? current : new Set(current).add(ruleKey),
    );
  };

  const handleValueExit = (ruleKey: string, text: string) => {
    commitValue(ruleKey, text);
    if (isRuleValueComplete(ruleKey, parseForRule(ruleKey, text))) return;
    reveal(ruleKey);
  };

  const forget = (ruleKey: string) => {
    // Switching a rule off answers the complaint about it, so switching it
    // back on later starts from silence again.
    setRevealedIncomplete((current) => {
      if (!current.has(ruleKey)) return current;
      const next = new Set(current);
      next.delete(ruleKey);
      return next;
    });
  };

  const toggleRule = (ruleKey: string, enabled: boolean) => {
    if (readOnly) return;
    if (!enabled) {
      forget(ruleKey);
      commit((base) => withoutRule(base, ruleKey));
      return;
    }
    if (isValidationWithoutValue(ruleKey)) {
      commit((base) => withRule(base, ruleKey, true));
      return;
    }
    if (isValidationWithNumberValue(ruleKey)) {
      commit((base) =>
        withRule(
          base,
          ruleKey,
          initialNumericValue(
            base,
            ruleKey,
            thresholdsFor(base, allVariables, allVariables[currentVariableId]),
            (candidate) =>
              ruleMapIssueForWrite(
                completeRuleValues({ ...base, [ruleKey]: candidate }),
                {
                  allVariables: { ...allVariables },
                  currentVariableId,
                  variableType,
                },
                stageRendering,
              ) !== undefined,
          ),
        ),
      );
      return;
    }
    commit((base) => withRule(base, ruleKey, null));
  };

  /** What a rule holds, as the checks below read it. */
  const heldValue = (ruleKey: string): unknown =>
    isValidationWithTypedValue(ruleKey)
      ? parseForRule(ruleKey, textFor(ruleKey))
      : value[ruleKey];

  /**
   * Why a pattern rule's expression cannot be read, if it cannot. Said under
   * the box that the expression is typed in (`PatternRuleFields`), which it
   * marks as invalid, not under the rule: the rule's hint and error message
   * lie between the two, and in a field's settings popover the rule's foot is
   * out of view while the researcher types.
   */
  const regexIssueFor = (ruleKey: string): string | undefined =>
    isValidationWithPatternValue(ruleKey) && holdsRule(value, ruleKey)
      ? patternRegexIssue(heldValue(ruleKey))
      : undefined;

  /**
   * What is wrong with one rule, in the order a researcher can act on it.
   *
   * Nothing while its expression cannot be read (`regexIssueFor`), because
   * the rule is wrong however the rest of it is filled in; then an unanswered
   * row, and only once they have been told about it; then a value the rule
   * itself cannot take; and last the contradiction the whole map would carry
   * with this row's value in it — which is judged over the map's COMPLETE
   * rules, so a half-set row elsewhere does not make every row state its
   * complaint. A comparison target that is no longer there is said by the
   * attribute picker itself.
   */
  const issuesFor = (ruleKey: string): readonly string[] => {
    if (!holdsRule(value, ruleKey)) return [];
    if (regexIssueFor(ruleKey) !== undefined) return [];
    const parsed = heldValue(ruleKey);
    if (!isRuleValueComplete(ruleKey, parsed)) {
      if (!revealedIncomplete.has(ruleKey)) return [];
      const incomplete = incompleteRuleIssue({ [ruleKey]: parsed });
      return incomplete === undefined ? [] : [incomplete];
    }
    const floor = floorIssue(ruleKey, parsed);
    if (floor !== undefined) return [floor];
    if (
      isValidationWithListValue(ruleKey) &&
      typeof parsed === 'string' &&
      !Object.hasOwn(allVariables, parsed)
    ) {
      return [];
    }
    const contradiction = ruleMapIssueForWrite(
      completeRuleValues({ ...value, [ruleKey]: parsed }),
      {
        allVariables: { ...allVariables },
        currentVariableId,
        variableType,
      },
      stageRendering,
    );
    return contradiction === undefined ? [] : [contradiction];
  };

  const hintFor = (
    ruleKey: string,
    isUnavailable: boolean,
  ): string | undefined => {
    const hostReason = unavailableRules?.[ruleKey];
    if (hostReason !== undefined) return hostReason;
    if (isUnavailable) {
      // With no other attribute of the type, the list says so once.
      return candidateIds.length === 0
        ? undefined
        : intl.formatMessage(messages.everyComparableAttributeWouldMakeThis);
    }
    // About a rule that is on: switched off, it asks nothing of the values.
    if (
      ruleKey === 'unique' &&
      uniqueValueCount !== undefined &&
      holdsRule(value, ruleKey)
    ) {
      return intl.formatMessage(messages.thisAttributeHasOnlyPossibleValues, {
        uniqueValueCount,
      });
    }
    return ruleHints?.[ruleKey];
  };

  /**
   * The attributes a comparison rule can be pointed at: every attribute of the
   * same kind, with the ones that would make the rules impossible to satisfy
   * listed as unavailable, each with the sentence saying why. The target the
   * rule already names is never marked, so a rule that arrives contradictory
   * can still be read and changed.
   */
  const targetOptionsFor = (ruleKey: string): VariablePickerOption[] => {
    const legal = legalTargets.get(ruleKey);
    const offered: VariablePickerOption[] = candidates.map(
      ({ id, name, type }) => ({
        value: id,
        label: name,
        ...(isVariableType(type) ? { type } : {}),
      }),
    );
    return markUnavailable(
      offered,
      ({ value: targetId }) => {
        if (legal?.has(targetId) !== false) return undefined;
        const reason = ruleMapIssueForWrite(
          completeRuleValues({ ...value, [ruleKey]: targetId }),
          {
            allVariables: { ...allVariables },
            currentVariableId,
            variableType,
          },
          stageRendering,
        );
        return reason === undefined
          ? intl.formatMessage(validationSectionMessages.targetWouldContradict)
          : (formatMessageError(reason, intl) ?? reason);
      },
      textFor(ruleKey),
    );
  };

  const noTargetHintId = `${editorId}-no-other-attribute`;
  const firstComparison = options.find(({ value: ruleKey }) =>
    isValidationWithListValue(ruleKey),
  )?.value;

  const ruleRow = ({ value: ruleKey, label }: ValidationOption) => {
    const isOn = holdsRule(value, ruleKey);
    const takesTarget = isValidationWithListValue(ruleKey);
    // With nothing to compare against, the six comparison rows say nothing
    // that one sentence does not say better. A rule that is already on is
    // still drawn, so that it can be switched off.
    if (takesTarget && candidateIds.length === 0 && !isOn) {
      return ruleKey === firstComparison ? (
        <div key={ruleKey} className="mb-0.5 py-1.5 last:mb-0">
          <Hint id={noTargetHintId}>
            {intl.formatMessage(messages.noOtherAttributeOfThisType)}
          </Hint>
        </div>
      ) : null;
    }
    const isUnavailable =
      !isOn &&
      ((Object.hasOwn(unavailableRules ?? {}, ruleKey) &&
        savedRules?.includes(ruleKey) !== true) ||
        (takesTarget && (legalTargets.get(ruleKey)?.size ?? 0) === 0));
    const hint = hintFor(ruleKey, isUnavailable);

    const control = ((): RuleValueControl | undefined => {
      if (isValidationWithNumberValue(ruleKey)) {
        return {
          kind: 'number',
          text: textFor(ruleKey),
          decimal: isValidationWithDecimalValue(ruleKey),
          onTextChange: (text) =>
            setDrafts((current) => ({ ...current, [ruleKey]: text })),
          onCommit: (text) => commitValue(ruleKey, text),
          onExit: (text) => handleValueExit(ruleKey, text),
        };
      }
      if (takesTarget) {
        return {
          kind: 'attribute',
          value: textFor(ruleKey),
          options: targetOptionsFor(ruleKey),
          onChange: (next) => commitValue(ruleKey, next),
          onExit: () => {
            if (!isRuleValueComplete(ruleKey, heldValue(ruleKey))) {
              reveal(ruleKey);
            }
          },
        };
      }
      return undefined;
    })();

    return (
      <ValidationRule
        key={ruleKey}
        ruleKey={ruleKey}
        label={label}
        isOn={isOn}
        isUnavailable={isUnavailable}
        readOnly={readOnly}
        {...(hint === undefined ? {} : { hint })}
        issues={issuesFor(ruleKey)}
        {...(control === undefined ? {} : { control })}
        onToggle={toggleRule}
        {...(takesTarget &&
          candidateIds.length === 0 && { describedBy: noTargetHintId })}
      >
        {isValidationWithPatternValue(ruleKey) ? (
          <PatternRuleFields
            ruleKey={ruleKey}
            value={value[ruleKey]}
            regexIssue={regexIssueFor(ruleKey)}
            readOnly={readOnly}
            onChange={(next) =>
              commit((base) =>
                Object.hasOwn(base, ruleKey)
                  ? withRule(base, ruleKey, next)
                  : base,
              )
            }
            onExit={() => {
              if (!isRuleValueComplete(ruleKey, value[ruleKey])) {
                reveal(ruleKey);
              }
            }}
          />
        ) : undefined}
      </ValidationRule>
    );
  };

  const dateRows =
    dateBounds === undefined ? null : (
      <DateBoundRows dateBounds={dateBounds} readOnly={readOnly} />
    );
  const requiredIndex = options.findIndex(
    ({ value: ruleKey }) => ruleKey === 'required',
  );

  return (
    // The rows are spaced by their own margins, never by a gap on the list.
    <div
      className={cx('w-full', className)}
      aria-describedby={fieldDescribedBy}
      aria-invalid={ariaInvalid}
      data-validation-editor=""
    >
      {requiredIndex === -1 && dateRows}
      {options.map((option, index) => (
        <Fragment key={option.value}>
          {ruleRow(option)}
          {index === requiredIndex && dateRows}
        </Fragment>
      ))}
    </div>
  );
}

/**
 * The bounds of a date picker, as the host that stores them hands them over.
 *
 * Not rules of the map: the protocol stores them in the attribute's (or a
 * Network Composer field's) `parameters`, where the interview reads them, and
 * only the host knows which `parameters` those are. The editor draws them as
 * rules, because the participant meets them as rules ("Must be on or after
 * …"), and hands every change back.
 */
export type DateBounds = Readonly<{
  resolution: DateResolution;
  min: string | undefined;
  max: string | undefined;
  /** `validateParameters('datePicker', …)`'s issues, by bound. */
  issues: ParameterIssues;
  onChange(bound: 'min' | 'max', value: string | undefined): void;
}>;

/**
 * The bounds of a date picker in a Validation section, which has a switch.
 * Switching the section off removes both bounds with the rules.
 */
export type ClearableDateBounds = DateBounds &
  Readonly<{
    /** Removes both bounds. Answers whether they were removed. */
    onClear(): boolean | Promise<boolean>;
  }>;

const DATE_BOUND_ROWS = [
  {
    bound: 'min',
    ruleKey: 'earliestDate',
    label: parameterFieldMessages.minLabel,
    unsetHint: validationSectionMessages.earliestDateUnset,
  },
  {
    bound: 'max',
    ruleKey: 'latestDate',
    label: parameterFieldMessages.maxLabel,
    unsetHint: validationSectionMessages.latestDateUnset,
  },
] as const;

/** `set` with `key` in it or out of it, unchanged when it already is. */
const setMembership = (
  set: ReadonlySet<string>,
  key: string,
  member: boolean,
): ReadonlySet<string> => {
  if (set.has(key) === member) return set;
  const next = new Set(set);
  if (member) next.add(key);
  else next.delete(key);
  return next;
};

/**
 * "Earliest date" and "Latest date", for an attribute collected with a date
 * picker: drawn as rules, written to whatever `parameters` the host stores
 * them in.
 *
 * A row checked with no date in it stays on, unanswered, as a number rule
 * switched on with no number does; the host has nothing to write until it has
 * a date. At month or year resolution, an unset bound still limits the list
 * the participant chooses from, so each row says where that list starts or
 * ends without its date: at its default, unless the date set for the other
 * end lies past that default and moves it (`datePickerMovedEnds`), when the
 * row says nothing about it. The hint is worked out from the other date
 * alone, so it says what removing the row's own date would do, whether or not
 * the row has one.
 */
export function DateBoundRows({
  dateBounds,
  readOnly = false,
}: Readonly<{ dateBounds: DateBounds; readOnly?: boolean }>) {
  const intl = useAppIntl();
  /** Bounds switched on that have no date yet. */
  const [switchedOn, setSwitchedOn] = useState<ReadonlySet<string>>(EMPTY_KEYS);
  /** Bounds the researcher has left empty after switching them on. */
  const [revealed, setRevealed] = useState<ReadonlySet<string>>(EMPTY_KEYS);
  const coarse = dateBounds.resolution !== 'full';
  const today = todayYmd();
  // Whether each end, without its own date, is moved by the other's.
  const movedWithout = {
    min: datePickerMovedEnds({ max: dateBounds.max }, today).min,
    max: datePickerMovedEnds({ min: dateBounds.min }, today).max,
  };

  return (
    <>
      {DATE_BOUND_ROWS.map(({ bound, ruleKey, label, unsetHint }) => {
        const held = dateBounds[bound];
        const isOn = held !== undefined || switchedOn.has(bound);
        const name = intl.formatMessage(label);
        const issues = [
          ...(isOn && held === undefined && revealed.has(bound)
            ? [unansweredRuleIssue(name)]
            : []),
          ...(dateBounds.issues[bound] ?? []),
          ...(bound === 'min'
            ? (dateBounds.issues[PARAMETERS_BLOCK] ?? [])
            : []),
        ];
        return (
          <ValidationRule
            key={ruleKey}
            ruleKey={ruleKey}
            label={name}
            isOn={isOn}
            readOnly={readOnly}
            {...(coarse && !movedWithout[bound]
              ? { hint: intl.formatMessage(unsetHint) }
              : {})}
            issues={issues}
            control={{
              kind: 'date',
              resolution: dateBounds.resolution,
              value: held ?? '',
              onChange: (next) => {
                setSwitchedOn((current) => setMembership(current, bound, true));
                dateBounds.onChange(bound, next);
              },
              onExit: () => {
                if (dateBounds[bound] === undefined) {
                  setRevealed((current) => setMembership(current, bound, true));
                }
              },
            }}
            onToggle={(_ruleKey, enabled) => {
              if (readOnly) return;
              setSwitchedOn((current) =>
                setMembership(current, bound, enabled),
              );
              if (!enabled) {
                setRevealed((current) => setMembership(current, bound, false));
                if (held !== undefined) dateBounds.onChange(bound, undefined);
              }
            }}
          />
        );
      })}
    </>
  );
}

/** A text pattern rule's three parts, under its row while it is on. */
function PatternRuleFields({
  ruleKey,
  value,
  regexIssue,
  readOnly,
  onChange,
  onExit,
}: Readonly<{
  ruleKey: string;
  value: ValidationValue | undefined;
  /** Why the expression cannot be read, said under its box. */
  regexIssue: string | undefined;
  readOnly: boolean;
  onChange(next: PatternRuleDraft): void;
  onExit(): void;
}>) {
  const intl = useAppIntl();
  const held = isPatternDraft(value) ? value : { regex: '' };
  const write = (change: Partial<PatternRuleDraft>) => {
    const next: {
      -readonly [K in keyof PatternRuleDraft]: PatternRuleDraft[K];
    } = { ...held, ...change };
    if (next.hint === undefined) delete next.hint;
    if (next.errorMessage === undefined) delete next.errorMessage;
    onChange(next);
  };

  return (
    <div
      onBlur={(event) => {
        if (
          event.relatedTarget instanceof Node &&
          event.currentTarget.contains(event.relatedTarget)
        ) {
          return;
        }
        onExit();
      }}
    >
      <UnconnectedField
        name={`validation-${ruleKey}-regex`}
        label={intl.formatMessage(validationSectionMessages.patternRegexLabel)}
        hint={intl.formatMessage(validationSectionMessages.patternRegexHint)}
        component={InputField}
        size="sm"
        // An expression is the same in every language, and read from the left.
        dir="ltr"
        spellCheck={false}
        autoComplete="off"
        value={held.regex}
        onChange={(regex: string | undefined) => write({ regex: regex ?? '' })}
        readOnly={readOnly}
        {...(regexIssue !== undefined && {
          'errors': [regexIssue],
          'showErrors': true,
          'aria-invalid': true,
        })}
      />
      <UnconnectedField
        name={`validation-${ruleKey}-hint`}
        label={intl.formatMessage(validationSectionMessages.patternHintLabel)}
        hint={intl.formatMessage(validationSectionMessages.patternHintHint)}
        component={LocalizedInputField}
        size="sm"
        value={held.hint}
        onChange={(hint: LocalizedString | undefined) => write({ hint })}
        readOnly={readOnly}
      />
      <UnconnectedField
        name={`validation-${ruleKey}-error-message`}
        label={intl.formatMessage(validationSectionMessages.patternErrorLabel)}
        hint={intl.formatMessage(validationSectionMessages.patternErrorHint)}
        component={LocalizedInputField}
        size="sm"
        value={held.errorMessage}
        onChange={(errorMessage: LocalizedString | undefined) =>
          write({ errorMessage })
        }
        readOnly={readOnly}
      />
    </div>
  );
}

const isPatternDraft = (value: unknown): value is PatternRuleDraft =>
  typeof value === 'object' &&
  value !== null &&
  !Array.isArray(value) &&
  typeof Reflect.get(value, 'regex') === 'string';

const isVariableType = (type: string): type is VariableType =>
  Object.hasOwn(VariableTypes, type);

export type { VariableValidationEditorProps };
