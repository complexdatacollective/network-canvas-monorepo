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
import {
  type FieldCodebookWrites,
  storedOptionsAndSettings,
} from './fieldCodebookWrites.ts';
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
 * control from the values of another would be written back wrong. It is
 * also seeded again when a collaborator's revision changes the attribute's
 * options or its control's settings while the popup is open: the popup then
 * shows them, and the next change made in it is written over them rather
 * than over the values that they replaced.
 *
 * A change that the codebook refuses, such as removing an option that a
 * Minimum number selected rule needs, also stays on the screen, with the refusal
 * under it. It is written again each time the attribute changes while the
 * refusal is shown, so that the change goes through once the cause is
 * settled (the minimum made smaller in the validation section of the same
 * settings, for example).
 */
export function InlineAttributeDraft(props: InlineAttributeDraftProps) {
  return (
    <AttributeDraft key={`${props.variableId}:${props.component}`} {...props} />
  );
}

/** The attribute's options and its control's settings, as it stores them. */
const storedOf = (variable: Readonly<Variable>): Written => ({
  options: Reflect.get(variable, 'options'),
  parameters: Reflect.get(variable, 'parameters'),
});

function AttributeDraft({
  variableId,
  variable,
  component,
  children,
}: InlineAttributeDraftProps) {
  const { writes } = useFormStageEnvironment();
  // What the draft is seeded from: the attribute as it is when the popup
  // opens, and again after each change that a collaborator makes. The draft
  // is not seeded again by its own writes.
  const [seeding, setSeeding] = useState(() => ({
    times: 0,
    from: storedOf(variable),
  }));
  const [refusal, setRefusal] = useState<string | undefined>(undefined);
  const { options, parameters } = seeding.from;
  const seed = {
    ...(options === undefined ? {} : { [ATTRIBUTE_OPTIONS_FIELD]: options }),
    ...(parameters === undefined
      ? {}
      : { [ATTRIBUTE_PARAMETERS_FIELD]: parameters }),
  };

  return (
    <FormStoreProvider key={seeding.times} initialValues={seed}>
      <DraftWriter
        variableId={variableId}
        variable={variable}
        component={component}
        writes={writes}
        seed={seeding.from}
        onChangedElsewhere={() => {
          setRefusal(undefined);
          setSeeding(({ times }) => ({
            times: times + 1,
            from: storedOf(variable),
          }));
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
 *
 * Tells `onChangedElsewhere` when the attribute's stored options or settings
 * change to something that none of its own writes stored: a collaborator's
 * revision, which the draft does not show. Its own writes can reach the
 * attribute after the draft has moved on (a write that was made while the
 * researcher went on typing), so each of them is remembered for as long as
 * the draft lives.
 */
function DraftWriter({
  variableId,
  variable,
  component,
  writes,
  seed,
  onChangedElsewhere,
  onRefusal,
}: Readonly<{
  variableId: string;
  variable: Readonly<Variable>;
  component: string;
  writes: FieldCodebookWrites;
  seed: Written;
  onChangedElsewhere: () => void;
  onRefusal: (message: string | undefined) => void;
}>) {
  const store = useContext(FormStoreContext);
  const lastWritten = useRef<Written>(seed);
  // `written` as the attribute stores it, read as a write of it would be.
  const asStored = (written: Written): Written =>
    storedOptionsAndSettings(variable.type, {
      component,
      options: written.options,
      storedOptions: written.options,
      parameters: written.parameters,
    });
  // What the attribute stored when the draft last looked, and every value
  // that a write of the draft has stored since it was seeded.
  const lastStored = useRef<Written | undefined>(undefined);
  const ownValues = useRef<Written[]>([]);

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
    if (isEqual(draft, lastWritten.current)) {
      // The change that was refused has been taken back, by Cancel or by
      // hand, so there is nothing left to refuse or to write again.
      if (refusedWith.current !== undefined) {
        refusedWith.current = undefined;
        onRefusal(undefined);
      }
      return;
    }
    lastWritten.current = draft;
    const writing = {
      component,
      options: draft.options,
      storedOptions: held,
      parameters: draft.parameters,
    };
    ownValues.current.push(storedOptionsAndSettings(variable.type, writing));
    const outcome = await writes.setOptionsAndSettings(variableId, writing);
    if (outcome.status === 'refused') {
      // Nothing was written, so the same draft is written again when it is
      // retried.
      refusedWith.current = variable;
      lastWritten.current = storedOf(variable);
    } else refusedWith.current = undefined;
    onRefusal(outcome.status === 'refused' ? outcome.message : undefined);
  });

  // The attribute as it was when the last write was refused, and the way to
  // write the draft again.
  const refusedWith = useRef<Readonly<Variable> | undefined>(undefined);
  const writeAgain = useRef<(() => void) | undefined>(undefined);
  const retryRefusedWrite = useEffectEvent((now: Readonly<Variable>) => {
    const refusal = refusedWith.current;
    if (refusal !== undefined && refusal !== now) writeAgain.current?.();
  });
  useEffect(() => {
    retryRefusedWrite(variable);
  }, [variable]);

  // The attribute's options and settings as stored, each time they change:
  // a part that changed to a value that none of the draft's writes stored
  // was changed by someone else.
  const stored = storedOf(variable);
  const changedElsewhere = useEffectEvent(
    (options: unknown, parameters: unknown) => {
      const now = asStored({ options, parameters });
      const before = lastStored.current;
      lastStored.current = now;
      if (before === undefined) {
        ownValues.current.push(now);
        return;
      }
      const changedBySomeoneElse = (part: keyof Written) =>
        !isEqual(now[part], before[part]) &&
        !ownValues.current.some((own) => isEqual(own[part], now[part]));
      if (
        changedBySomeoneElse('options') ||
        changedBySomeoneElse('parameters')
      ) {
        onChangedElsewhere();
      }
    },
  );
  useEffect(() => {
    changedElsewhere(stored.options, stored.parameters);
  }, [stored.options, stored.parameters]);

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
    writeAgain.current = () => void write();
    const unsubscribe = store.subscribe(() => {
      const now = read();
      if (now[0] === seen[0] && now[1] === seen[1]) return;
      seen = now;
      void write();
    });
    return () => {
      life.stopped = true;
      writeAgain.current = undefined;
      unsubscribe();
    };
  }, [store]);

  return null;
}
