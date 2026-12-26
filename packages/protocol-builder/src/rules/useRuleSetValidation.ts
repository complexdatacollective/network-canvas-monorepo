import { useEffect, useMemo } from 'react';
import { z } from 'zod/mini';

import type { CustomFieldValidation } from '@codaco/fresco-ui/form/store/types';
import type { RuleSite } from '@codaco/protocol-validation';

import {
  type StageEditorFormContextValue,
  useStageEditorForm,
} from '../form/stageEditorContext.ts';
import { useStageValue } from '../form/stageFormHooks.ts';
import { useLatest } from '../state/useLatest.ts';
import { ruleSetProblem } from './ruleSet.ts';
import { useRuleSetVerdict } from './useRuleSetVerdict.ts';

/**
 * The rule set's own verdict, expressed as the field's validation, for a rule
 * set in any form: `value` is what the field `name` of `storeApi` contains, and
 * `verdict` is what is wrong with it as things are in this render
 * (`useRuleSetVerdict`).
 *
 * A rule set can be wrong in ways no control inside it can see: two rules that
 * never said how they combine, a set emptied down to nothing, a rule whose
 * attribute a collaborator has since deleted or retyped. The protocol schema
 * refuses every one of them, but only when the whole stage is saved, and in
 * its own words — "Too big: expected array to have <=1 items" is a sentence
 * about a Zod array, not about the rules on screen. Running the same verdict
 * as this field's validation is what puts the authored messages under the
 * control that has the problems, marks it invalid, blocks the submit before the
 * schema is reached, and lets the section outline say the section has a
 * problem rather than that it is finished.
 *
 * Returned rather than declared by the control itself because validation
 * belongs to the `Field`, not to what it renders: whatever mounts the rule
 * builder is the thing that can state it.
 */
export function useRuleSetFieldValidation({
  storeApi,
  name,
  value,
  verdict,
}: Readonly<{
  storeApi: StageEditorFormContextValue['storeApi'] | undefined;
  name: string;
  value: unknown;
  verdict: (value: unknown) => readonly string[];
}>): CustomFieldValidation {
  // `useField` memoises its validation function on `JSON.stringify` of the
  // validation props, and a function does not survive that serialisation: a
  // rule rebuilt each render would serialise identically every time and pin
  // the first closure — and its first codebook — forever. One entry for the
  // field's lifetime, reading the current codebook through a getter, keeps the
  // verdict live without ever re-registering the field. The set this field is
  // for and the reader's own formatter are read the same way, so that the one
  // registered validation judges the set this field is for now and states its
  // verdict in the language the researcher is reading right now, not the ones
  // it was registered with.
  const currentVerdict = useLatest(verdict);
  const validation = useMemo<CustomFieldValidation>(
    () => ({
      // The rules are not a shape that can be summarised as an up-front
      // constraint, and no rule-set field asks for validation hints.
      hint: '',
      schema: () =>
        z.unknown().check(
          z.superRefine((fieldValue, ctx) => {
            for (const message of currentVerdict()(fieldValue)) {
              ctx.addIssue({
                code: 'custom',
                input: fieldValue,
                message,
                path: [],
              });
            }
          }),
        ),
    }),
    [currentVerdict],
  );

  const errors = verdict(value);
  // One string, so that the effect below runs when the errors change and not
  // whenever they are worked out again.
  const standing = errors.length === 0 ? undefined : JSON.stringify(errors);
  // A rule that cannot be used was finished before now, here or elsewhere, so
  // it is reported at once. How the rules combine is asked beside them, and can
  // still be about to be answered.
  const hasBrokenRule =
    errors.length > (ruleSetProblem(value) === undefined ? 0 : 1);

  // Field validation runs when the researcher touches a field, and on submit.
  // Neither covers the ways a rule set goes wrong on its own: a stored rule
  // that was wrong already, an edit made somewhere else in the protocol, and a
  // change to the rules that leaves the field's own value looking answered.
  // Re-running the field's validation whenever this verdict changes is what
  // reports a problem the moment it appears rather than at the next save.
  //
  // Only when there is a verdict to report, or an error already standing that
  // it would now clear: validating an untouched empty field would write the
  // "required" error nobody has earned yet, and turn a section that is merely
  // unfinished into one with a problem.
  useEffect(() => {
    const state = storeApi?.getState();
    if (state === undefined) return;
    if (standing === undefined && state.getFieldErrors(name) === null) return;
    void state.validateField(name, { showErrors: hasBrokenRule });
  }, [hasBrokenRule, name, standing, storeApi]);

  return validation;
}

/** The validation of a rule set that the stage has at `name`. */
export function useRuleSetValidation(
  name: string,
  /**
   * Where the rules are, which decides what they may be about. Named
   * by the section rather than inferred from the field, because the section is
   * what mounts the matching control.
   */
  site: RuleSite,
): CustomFieldValidation {
  const { storeApi } = useStageEditorForm();
  const value = useStageValue(name);
  const verdict = useRuleSetVerdict(site);
  return useRuleSetFieldValidation({ storeApi, name, value, verdict });
}
