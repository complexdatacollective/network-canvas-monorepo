import { ArrowLeft } from 'lucide-react';
import { type ReactNode, useEffect, useId, useRef, useState } from 'react';

import { isolateDirection } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { IconButton } from '@codaco/fresco-ui/Button';
import { dropdownItemVariants } from '@codaco/fresco-ui/styles/controlVariants';
import { cx } from '@codaco/fresco-ui/utils/cva';
import type { VariableType } from '@codaco/protocol-validation';

import type { OptionSeed } from '../../codebook/optionRowChoice.ts';
import { VariableKindMark } from '../../fields/VariablePill.tsx';
import type { CodebookSubject } from '../../protocol-context.ts';
import {
  controlsForType,
  isOptionType,
  needsCodebookEditorToCreate,
  TYPE_OPTIONS,
} from '../collectableTypes.ts';
import { useCreateVariableEditor } from '../create-variable/useCreateVariableEditor.tsx';
import type { FieldCodebookWrites } from './fieldCodebookWrites.ts';
import { useFormDocumentEnvironment } from './formDocumentEnvironment.ts';
import { formDocumentMessages as messages } from './formDocumentMessages.ts';

/** What each type of attribute is, as the type step explains it. */
const TYPE_DESCRIPTIONS = {
  text: messages.textType,
  number: messages.numberType,
  datetime: messages.datetimeType,
  boolean: messages.booleanType,
  categorical: messages.categoricalType,
  ordinal: messages.ordinalType,
  scalar: messages.scalarType,
} as const;

/** The types a form can collect, in the order the type step lists them. */
const TYPE_ORDER = [
  'text',
  'number',
  'datetime',
  'boolean',
  'categorical',
  'ordinal',
  'scalar',
] as const;

const COLLECTABLE_TYPES = TYPE_ORDER.flatMap((type) => {
  const option = TYPE_OPTIONS.find(({ value }) => value === type);
  return option === undefined ? [] : [{ value: type, label: option.label }];
});

/**
 * Creates an attribute through the codebook's own editor, for a type that a
 * name cannot finish (a list of options, a scale), as soon as it is drawn.
 */
function EditorCreate({
  subject,
  name,
  type,
  component,
  seedOptions,
  givesFocusBack,
  onDone,
}: Readonly<{
  subject: CodebookSubject | undefined;
  name: string;
  type: VariableType;
  /** The input control chosen for the field, if one was. */
  component: string | undefined;
  /** The options that the new attribute starts with, if any. */
  seedOptions: readonly OptionSeed[] | undefined;
  /** A cancelled editor gives the keyboard back to what opened it. */
  givesFocusBack: boolean;
  onDone: (variableId: string | undefined) => void;
}>) {
  const intl = useAppIntl();
  const created = useRef<string | undefined>(undefined);
  const seedComponent = component ?? controlsForType(type)[0]?.value;
  const editorPath = useCreateVariableEditor({
    subject: subject ?? null,
    variableTypes: [type],
    // A form collects the attribute: it is made with the control chosen for
    // the field, or else with the first control its type offers, as an
    // attribute that a name finishes is.
    ...(seedComponent !== undefined && { seedComponent }),
    ...(seedOptions !== undefined && { seedOptions }),
    title: intl.formatMessage(messages.newAttributeTitle, { name }),
    // Once the attribute is created, whoever asked for it says where the
    // keyboard goes, as the type that opened the editor goes with its step.
    // A cancelled editor gives the keyboard back to that type.
    finalFocus: () => givesFocusBack && created.current === undefined,
    onCreated: (variableId) => {
      created.current = variableId;
    },
  });
  const { createOption } = editorPath;
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  });
  useEffect(() => {
    void (async () => {
      const outcome = await createOption(name);
      done.current(outcome.status === 'created' ? created.current : undefined);
    })();
  }, [createOption, name]);
  return editorPath.editor;
}

/** What became of `createAs`. */
type NewAttributeOutcome =
  /** Created, or handed to the codebook's own editor, which creates it. */
  | Readonly<{ status: 'created' }>
  | Readonly<{ status: 'refused'; message: string }>;

type NewAttribute = Readonly<{
  createAs: (
    name: string,
    type: VariableType,
    component?: string,
  ) => Promise<NewAttributeOutcome>;
  refusal: string | undefined;
  clearRefusal: () => void;
  editor: ReactNode;
}>;

/**
 * Creates a new attribute of `subject` once its type is known: at once, with
 * `createAttribute`, for a type that a name finishes, and through the
 * codebook's own editor (`editor`, to be drawn by the caller) for one that
 * needs options or a scale. The attribute is collected with `component`, the
 * input control chosen for it, where one was, and an attribute with options
 * starts with `seedOptions`. `created` is told the new attribute's id.
 * Without `createAttribute` (outside a stage editor), nothing is created.
 * `clearRefusal` clears a refused create, for a caller that leaves the type
 * step and stays mounted. `cancelled` is told that the codebook's editor was
 * cancelled, for a caller in a popover: what is in the popover cannot take
 * focus until the editor has gone, so the caller puts it there.
 */
export function useNewAttribute({
  subject,
  createAttribute,
  created,
  seedOptions,
  cancelled,
}: Readonly<{
  subject: CodebookSubject | undefined;
  createAttribute: FieldCodebookWrites['createAttribute'] | undefined;
  created: (variableId: string) => void;
  seedOptions?: readonly OptionSeed[] | undefined;
  cancelled?: () => void;
}>): NewAttribute {
  const [escalated, setEscalated] = useState<
    | Readonly<{ name: string; type: VariableType; component?: string }>
    | undefined
  >(undefined);
  const [refusal, setRefusal] = useState<string | undefined>(undefined);
  const createAs = async (
    name: string,
    type: VariableType,
    component?: string,
  ): Promise<NewAttributeOutcome> => {
    setRefusal(undefined);
    if (needsCodebookEditorToCreate(type)) {
      setEscalated({
        name,
        type,
        ...(component !== undefined && { component }),
      });
      return { status: 'created' };
    }
    if (createAttribute === undefined) return { status: 'created' };
    const outcome = await createAttribute(name, type, component);
    if (outcome.status === 'refused') {
      setRefusal(outcome.message);
      return outcome;
    }
    created(outcome.variableId);
    return { status: 'created' };
  };
  return {
    createAs,
    refusal,
    clearRefusal: () => setRefusal(undefined),
    editor:
      escalated === undefined ? null : (
        <EditorCreate
          subject={subject}
          name={escalated.name}
          type={escalated.type}
          component={escalated.component}
          seedOptions={isOptionType(escalated.type) ? seedOptions : undefined}
          givesFocusBack={cancelled === undefined}
          onDone={(variableId) => {
            setEscalated(undefined);
            if (variableId === undefined) cancelled?.();
            else created(variableId);
          }}
        />
      ),
  };
}

/** Creates a form field's new attribute (`useNewAttribute`). */
export function useNewFieldAttribute(
  createAttribute: FieldCodebookWrites['createAttribute'] | undefined,
  created: (variableId: string) => void,
  cancelled: () => void,
): NewAttribute {
  // The translation table draws the form too, and creates no attribute there.
  const { editing } = useFormDocumentEnvironment();
  const subject = editing.kind === 'stage' ? editing.subject : undefined;
  return useNewAttribute({ subject, createAttribute, created, cancelled });
}

/**
 * The step in which the type of a new attribute is chosen, after its name is
 * typed in the attribute list: a heading naming it, a button back to the
 * list, and a row for each type that a form can collect, or for each of
 * `types` alone, which focus moves to as the step opens. Shown by a field's
 * settings, and by the table that maps the columns of a data file, which
 * gives the types that can store a column.
 */
export function NewAttributeTypeStep({
  name,
  types,
  onBack,
  onChoose,
  refusal,
}: Readonly<{
  name: string;
  /** The types listed, in the step's own order. Every type when absent. */
  types?: readonly VariableType[];
  onBack: () => void;
  onChoose: (type: VariableType) => void;
  refusal: string | undefined;
}>) {
  const intl = useAppIntl();
  const titleId = useId();
  const listed = COLLECTABLE_TYPES.filter(
    ({ value }) => types === undefined || types.includes(value),
  );
  const rows = useRef<HTMLDivElement>(null);
  // The highlighted row: the one that the arrow keys move from, that has
  // focus, that Tab stops on (one stop for the list, as a menu has), and
  // that the pointer is over when it moves. One row at a time is
  // highlighted, however it got there.
  const [current, setCurrent] = useState(0);
  const moveTo = (index: number) => {
    const items =
      rows.current?.querySelectorAll<HTMLElement>('[role="menuitem"]');
    const count = items?.length ?? 0;
    if (count === 0) return;
    const next = ((index % count) + count) % count;
    setCurrent(next);
    const item = items?.[next];
    item?.focus({ preventScroll: true });
    // The rows scroll when the popup is too short for all of them.
    item?.scrollIntoView({ block: 'nearest' });
  };
  const firstType = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    firstType.current?.focus({ preventScroll: true });
  }, []);
  const KEY_MOVES: Readonly<Record<string, (at: number) => number>> = {
    ArrowDown: (at) => at + 1,
    ArrowUp: (at) => at - 1,
    Home: () => 0,
    End: () => -1,
  };
  return (
    // The step shrinks to the popup it is in, and its rows scroll, so that
    // every type can be reached in a popup shorter than the list.
    <div className="flex min-h-0 flex-col gap-2 p-2" data-type-step="">
      <div className="flex items-start gap-2">
        <IconButton
          size="sm"
          variant="text"
          aria-label="Back to the attributes"
          icon={<ArrowLeft aria-hidden className="rtl:-scale-x-100" />}
          onClick={onBack}
        />
        <div>
          <p id={titleId} className="font-heading font-bold">
            {intl.formatMessage(messages.newAttributeTitle, {
              // The name is isolated in the direction that the heading would
              // isolate it in as text, so a name such as "2024" reads right
              // to left in a right-to-left heading.
              name: (
                <span
                  key="name"
                  dir={isolateDirection(name, intl.direction)}
                  className="text-match-parent font-mono"
                >
                  {name}
                </span>
              ),
            })}
          </p>
          <p className="text-sm text-current/70">
            {intl.formatMessage(messages.newAttributeDescription)}
          </p>
        </div>
      </div>
      {/* The arrow keys move between the rows, as they do in the list of
          attributes before this step. */}
      <div
        ref={rows}
        role="menu"
        // Focus is on its rows, never on the list itself.
        tabIndex={-1}
        aria-labelledby={titleId}
        aria-orientation="vertical"
        className="flex min-h-0 flex-col overflow-y-auto"
        onKeyDown={(event) => {
          const move = KEY_MOVES[event.key];
          if (move === undefined) return;
          event.preventDefault();
          moveTo(move(current));
        }}
      >
        {listed.map(({ value, label }, index) => (
          <button
            key={value}
            ref={index === 0 ? firstType : undefined}
            type="button"
            role="menuitem"
            tabIndex={index === current ? 0 : -1}
            data-highlighted={index === current || undefined}
            className={cx(
              dropdownItemVariants(),
              // The highlight is the row's fill, and the pointer moves it:
              // a row the pointer rests on is not filled while the arrow
              // keys have moved the highlight on.
              'not-data-selected:not-data-checked:hover:bg-transparent not-data-selected:not-data-checked:hover:text-current',
              'flex w-full items-center gap-4 text-start',
            )}
            onPointerMove={() => {
              if (index !== current) moveTo(index);
            }}
            onFocus={() => setCurrent(index)}
            onClick={() => onChoose(value)}
          >
            <VariableKindMark kind={value} size="lg" />
            <span className="flex flex-col">
              <span className="font-bold">{intl.formatMessage(label)}</span>
              <span className="text-sm text-current/70">
                {intl.formatMessage(TYPE_DESCRIPTIONS[value])}
              </span>
            </span>
          </button>
        ))}
      </div>
      {refusal !== undefined && (
        <p role="alert" className="text-destructive text-sm">
          {refusal}
        </p>
      )}
    </div>
  );
}
