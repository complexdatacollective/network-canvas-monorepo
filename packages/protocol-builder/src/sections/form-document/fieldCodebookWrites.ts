import { isEqual } from 'es-toolkit';
import { useCallback } from 'react';

import type { VariableType } from '@codaco/protocol-validation';

import {
  useCreateCodebookVariable,
  useSetVariableComponent,
  useSetVariableOptions,
} from '../../codebook/useCodebookVariableEdits.ts';
import {
  optionsForShape,
  optionsShapeFor,
} from '../../codebook/variableOptions.ts';
import {
  parametersForShape,
  parameterShapeFor,
} from '../../codebook/variableParameters.ts';
import {
  type AttributeSubject,
  variablesForSubject,
} from '../../protocol-context.ts';
import { useProtocolContext } from '../../state/protocolContext.ts';
import { controlsForType } from '../collectableTypes.ts';
import { controlOf, storedControlOf } from './fieldDefinition.ts';

/** What became of a codebook write the field settings asked for. */
type FieldCodebookOutcome =
  | Readonly<{ status: 'written' | 'unchanged' }>
  | Readonly<{ status: 'refused'; message: string }>;

type CreatedAttributeOutcome =
  | Readonly<{ status: 'created'; variableId: string }>
  | Readonly<{ status: 'refused'; message: string }>;

/**
 * The options and the control's settings of a field's attribute, as the
 * field's popups (its settings, its input control's popup) show them, to be
 * written (`InlineAttributeDraft`).
 */
type FieldOptionsDraft = Readonly<{
  /** The input control that the attribute is collected with. */
  component: string;
  /** The options as a popup shows them, or undefined where it shows none. */
  options: unknown;
  /**
   * The attribute's options as they are stored now: a list that is the same
   * as these is not written, and a Boolean attribute's two answers keep
   * their values from them.
   */
  storedOptions: unknown;
  /** The control's settings as a popup shows them. */
  parameters: unknown;
}>;

/**
 * What a write of `draft` stores as the options and the control's settings
 * of an attribute of `type`: `undefined` for options where the draft shows
 * none (they are not written), and for settings where the control has none.
 * What `setOptionsAndSettings` writes, and how `InlineAttributeDraft` tells
 * its own writes from a collaborator's change.
 */
export const storedOptionsAndSettings = (
  type: VariableType | undefined,
  draft: FieldOptionsDraft,
): Readonly<{
  options: unknown;
  parameters: Record<string, unknown> | undefined;
}> => {
  const shape = parameterShapeFor(type, draft.component);
  return {
    options:
      draft.options === undefined
        ? undefined
        : optionsForShape(
            optionsShapeFor(type, draft.component),
            draft.options,
            draft.storedOptions,
          ),
    parameters:
      shape === null ? undefined : parametersForShape(shape, draft.parameters),
  };
};

export type FieldCodebookWrites = Readonly<{
  /**
   * Collects `variableId` with `component`. Settings of the control that the
   * new control cannot use are dropped with it (see `useSetVariableComponent`).
   */
  setControl: (
    variableId: string,
    component: string,
  ) => Promise<FieldCodebookOutcome>;
  /**
   * Collects `variableId` with the input control its type offers first, when
   * it is stored with none: called as a field takes the attribute, so that a
   * field never shows a control that is not stored. Writes nothing for an
   * attribute that has a control.
   */
  setDefaultControl: (variableId: string) => Promise<FieldCodebookOutcome>;
  /** Writes the options and the control's settings of `variableId`. */
  setOptionsAndSettings: (
    variableId: string,
    draft: FieldOptionsDraft,
  ) => Promise<FieldCodebookOutcome>;
  /**
   * Adds an attribute that a name and a type finish (a text, a number, a
   * date, a Boolean), collected with `component` where one was chosen for
   * the field, or else with the first control that its type offers.
   */
  createAttribute: (
    name: string,
    type: VariableType,
    component?: string,
  ) => Promise<CreatedAttributeOutcome>;
}>;

/**
 * The codebook writes of the form editor: the input control, options,
 * settings and validation of a field belong to its attribute, not to the
 * field. Inside a stage editor each write is kept with the stage (see
 * `StagedCodebookStore`): Save stage writes it with the stage, and Cancel
 * throws it away.
 *
 * Extracted from the form field dialog that the form editor replaced, whose
 * row save made the same writes.
 */
export function useFieldCodebookWrites(
  subject: AttributeSubject | undefined,
): FieldCodebookWrites {
  const protocolContext = useProtocolContext();
  const createVariable = useCreateCodebookVariable(subject);
  const setComponent = useSetVariableComponent(subject);
  const setOptions = useSetVariableOptions();

  const heldVariable = useCallback(
    (variableId: string) =>
      subject === undefined
        ? undefined
        : variablesForSubject(protocolContext, subject)[variableId],
    [protocolContext, subject],
  );

  const setControl = useCallback(
    (variableId: string, component: string): Promise<FieldCodebookOutcome> =>
      setComponent(variableId, component),
    [setComponent],
  );

  const setDefaultControl = useCallback(
    (variableId: string): Promise<FieldCodebookOutcome> => {
      const held = heldVariable(variableId);
      const component =
        held === undefined || storedControlOf(held) !== undefined
          ? undefined
          : controlOf(held);
      // Written only while the attribute has no control: one that a
      // collaborator gives it before the stage is saved stands.
      return component === undefined
        ? Promise.resolve({ status: 'unchanged' })
        : setComponent(variableId, component, undefined, 'default');
    },
    [heldVariable, setComponent],
  );

  const setOptionsAndSettings = useCallback(
    async (
      variableId: string,
      draft: FieldOptionsDraft,
    ): Promise<FieldCodebookOutcome> => {
      const held = heldVariable(variableId);
      const shape = parameterShapeFor(held?.type, draft.component);
      const { options: writing, parameters: parametersWriting } =
        storedOptionsAndSettings(held?.type, draft);
      const parametersHeld =
        shape === null || held === undefined
          ? undefined
          : parametersForShape(shape, Reflect.get(held, 'parameters'));
      const control = await setComponent(
        variableId,
        draft.component,
        shape !== null && !isEqual(parametersWriting, parametersHeld)
          ? { parameters: parametersWriting }
          : undefined,
      );
      if (control.status === 'refused') return control;
      if (draft.options === undefined) return control;
      // A list the researcher left as they found it is not written: a write
      // of the same list is a revision a collaborator has to merge.
      if (isEqual(writing, draft.storedOptions)) return control;
      const written = await setOptions(subject, variableId, writing);
      if (written.status === 'refused') return written;
      return written.status === 'unchanged' ? control : written;
    },
    [heldVariable, setComponent, setOptions, subject],
  );

  const createAttribute = useCallback(
    (
      name: string,
      type: VariableType,
      chosen?: string,
    ): Promise<CreatedAttributeOutcome> => {
      const component = chosen ?? controlsForType(type)[0]?.value;
      return createVariable({
        name,
        type,
        ...(component === undefined ? {} : { component }),
      });
    },
    [createVariable],
  );

  return {
    setControl,
    setDefaultControl,
    setOptionsAndSettings,
    createAttribute,
  };
}
