import { isEqual } from 'es-toolkit';
import {
  type ReactNode,
  useContext,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
} from 'react';

import FormStoreProvider, {
  FormStoreContext,
} from '@codaco/fresco-ui/form/store/formStoreProvider';
import type { Variable } from '@codaco/protocol-validation';

import { ATTRIBUTE_PARAMETERS_FIELD } from '../AttributeParameterFields.tsx';
import { ATTRIBUTE_OPTIONS_FIELD } from '../AttributeValueFields.tsx';
import type { FieldCodebookWrites } from './fieldCodebookWrites.ts';
import { useFormStageEnvironment } from './formDocumentEnvironment.ts';

type InlineAttributeDraftProps = Readonly<{
  variableId: string;
  /** The attribute as the stage's codebook has it now. */
  variable: Readonly<Variable>;
  /** The input control that the attribute is collected with now. */
  component: string;
  /**
   * The controls that edit the attribute's options and the settings of its
   * input control (`AttributeValueFields`, `AttributeParameterFields`).
   */
  children: ReactNode;
}>;

/** What the draft writes: the attribute's options and its control's settings. */
type Written = Readonly<{ options: unknown; parameters: unknown }>;

/**
 * The options of a field's attribute and the settings of its input control,
 * edited in a popup of the field and written as they are edited: each change
 * that the controls accept is written to the attribute at once. Like every
 * codebook change made in a stage editor, it is kept with the stage until the
 * stage is saved (Save stage writes it, Cancel throws it away).
 *
 * The one writer of both popups of a field (its settings and its input
 * control's popup), in place of a dialog with its own Save.
 *
 * The controls work on a draft of their own, seeded from the attribute as it
 * is when the popup opens. A value that the controls refuse, such as an
 * option that has a label and no value yet, stays on the screen and is not
 * written; a write does not seed the draft again, so focus and half-written
 * rows stay as they are. The draft is seeded again when the field's
 * attribute changes or the attribute's control does: settings drawn for one
 * control from the values of another would be written back wrong.
 */
export function InlineAttributeDraft(props: InlineAttributeDraftProps) {
  return (
    <AttributeDraft key={`${props.variableId}:${props.component}`} {...props} />
  );
}

function AttributeDraft({
  variableId,
  variable,
  component,
  children,
}: InlineAttributeDraftProps) {
  const { writes } = useFormStageEnvironment();
  // Read once: the draft is not seeded again by its own writes.
  const [seed] = useState(() => {
    const options: unknown = Reflect.get(variable, 'options');
    const parameters: unknown = Reflect.get(variable, 'parameters');
    return {
      ...(options === undefined ? {} : { [ATTRIBUTE_OPTIONS_FIELD]: options }),
      ...(parameters === undefined
        ? {}
        : { [ATTRIBUTE_PARAMETERS_FIELD]: parameters }),
    };
  });
  const [refusal, setRefusal] = useState<string | undefined>(undefined);

  return (
    <FormStoreProvider initialValues={seed}>
      <DraftWriter
        variableId={variableId}
        variable={variable}
        component={component}
        writes={writes}
        seed={{
          options: seed[ATTRIBUTE_OPTIONS_FIELD],
          parameters: seed[ATTRIBUTE_PARAMETERS_FIELD],
        }}
        onRefusal={setRefusal}
      />
      {children}
      {refusal !== undefined && (
        <p role="alert" className="text-destructive text-sm">
          {refusal}
        </p>
      )}
    </FormStoreProvider>
  );
}

/**
 * Writes each change of the draft that the controls accept, one write at a
 * time and always from the draft as it is when the write starts, so a quick
 * run of changes ends with the last of them written.
 */
function DraftWriter({
  variableId,
  variable,
  component,
  writes,
  seed,
  onRefusal,
}: Readonly<{
  variableId: string;
  variable: Readonly<Variable>;
  component: string;
  writes: FieldCodebookWrites;
  seed: Written;
  onRefusal: (message: string | undefined) => void;
}>) {
  const store = useContext(FormStoreContext);
  const lastWritten = useRef<Written>(seed);

  // Writes the draft as it is now, where it differs from what was last
  // written: each control's value where the control is drawn and accepts it,
  // and the attribute's own (as it is after the writes made so far)
  // otherwise.
  const writeDraft = useEffectEvent(async () => {
    if (store === undefined) return;
    const state = store.getState();
    const failing = await state.evaluateFields();
    // A field fails where it, or any of its parts (one option's label),
    // does.
    const fails = (field: string) =>
      Object.keys(failing).some(
        (name) =>
          name === field ||
          name.startsWith(`${field}[`) ||
          name.startsWith(`${field}.`),
      );
    const read = (field: string, kept: unknown): unknown =>
      state.getFieldState(field) === undefined || fails(field)
        ? kept
        : state.getValue(field);
    const held: unknown = Reflect.get(variable, 'options');
    const draft: Written = {
      options: read(ATTRIBUTE_OPTIONS_FIELD, held),
      parameters: read(
        ATTRIBUTE_PARAMETERS_FIELD,
        Reflect.get(variable, 'parameters'),
      ),
    };
    if (isEqual(draft, lastWritten.current)) return;
    lastWritten.current = draft;
    const outcome = await writes.setOptionsAndSettings(variableId, {
      component,
      options: draft.options,
      // What is stored now, which a list left as it is is compared with, and
      // which a Boolean attribute's answers keep their values from.
      optionsAsOpened: held,
      parameters: draft.parameters,
    });
    onRefusal(outcome.status === 'refused' ? outcome.message : undefined);
  });

  useEffect(() => {
    if (store === undefined) return undefined;
    // Whether the popup has closed, or the draft is seeded again.
    const life = { stopped: false, running: false, again: false };
    const write = async () => {
      if (life.running) {
        life.again = true;
        return;
      }
      life.running = true;
      try {
        do {
          life.again = false;
          await writeDraft();
        } while (life.again && !life.stopped);
      } finally {
        life.running = false;
      }
    };
    // The values last seen: the store's getters read the store as it is
    // now, so the state that a change replaced cannot be asked.
    const read = () => {
      const state = store.getState();
      return [
        state.getValue(ATTRIBUTE_OPTIONS_FIELD),
        state.getValue(ATTRIBUTE_PARAMETERS_FIELD),
      ] as const;
    };
    let seen = read();
    const unsubscribe = store.subscribe(() => {
      const now = read();
      if (now[0] === seen[0] && now[1] === seen[1]) return;
      seen = now;
      void write();
    });
    return () => {
      life.stopped = true;
      unsubscribe();
    };
  }, [store]);

  return null;
}
