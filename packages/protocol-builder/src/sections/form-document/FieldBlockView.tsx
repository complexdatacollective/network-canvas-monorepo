import {
  type FocusEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import { useAppIntl } from '@codaco/app-i18n/react';
import { fieldLayoutClasses } from '@codaco/fresco-ui/form/Field/fieldLayout';
import {
  blockActionProps,
  BlockDeleteButton,
  BlockSettingsButton,
  BlockShelf,
  type BlockShelfChange,
  BlockShelfRoot,
  BlockTab,
  firstSettingsControlIn,
  type RichTextFieldBlockViewProps,
  useBlockShelfOpener,
} from '@codaco/fresco-ui/form/fields/RichTextEditor';
import { useInterfaceLanguage } from '@codaco/fresco-ui/interfaceLanguage';
import { Skeleton } from '@codaco/fresco-ui/Skeleton';
import { cx } from '@codaco/fresco-ui/utils/cva';
import { protocolFieldLayout } from '@codaco/interview';
import type { LocalizedString, Variable } from '@codaco/protocol-validation';

import type { TakeOut } from '../../fields/takeOutOnClose.ts';
import {
  VariablePill,
  variablePillKindOf,
} from '../../fields/VariablePill.tsx';
import { useLatest } from '../../state/useLatest.ts';
import { DrawnFieldControl } from './DrawnFieldControl.tsx';
import {
  FieldControlButton,
  FieldControlSettings,
} from './FieldControlPicker.tsx';
import {
  controlOf,
  fieldDefinitionOf,
  isRecord,
  storedControlOf,
} from './fieldDefinition.ts';
import { FieldInsertPicker } from './FieldInsertPicker.tsx';
import { FieldSettings } from './FieldSettings.tsx';
import { FieldTextInTable } from './FieldTextInTable.tsx';
import {
  useFormDocumentEnvironment,
  useFormStageEnvironment,
} from './formDocumentEnvironment.ts';
import { formDocumentMessages as messages } from './formDocumentMessages.ts';

/** Whether the attribute's rules make an answer required. */
const isRequired = (variable: Readonly<Variable> | undefined): boolean => {
  const rules: unknown =
    variable === undefined ? undefined : Reflect.get(variable, 'validation');
  return isRecord(rules) && rules.required === true;
};

/** A stand-in for the control while the field has no attribute. */
function ControlSkeleton() {
  return <Skeleton className="h-12 w-full rounded-full" />;
}

/** A block whose shelf never shows its input control ignores a refusal. */
const ignoreRefusal = () => undefined;

/**
 * What a field's shelf shows: the attribute list (`attribute`), while the
 * field has no attribute; the field's settings (`settings`); or its input
 * control (`control`).
 */
type ShelfShows = 'attribute' | 'settings' | 'control';

/** What the shelf is called, by what it shows. Plain English. */
const SHELF_NAMES: Readonly<Record<ShelfShows, string>> = {
  attribute: 'Choose an attribute',
  settings: 'Field settings',
  control: 'Input control',
};

/**
 * The field's shelf (`BlockShelf`), drawn as the last row of the field's
 * box: across the box's padding, under a line, with the box's bottom
 * corners.
 */
const FIELD_SHELF_CLASSES = '-mx-5 rounded-b-sm border-t border-current/10';
const FIELD_SHELF_MARGINS = { top: '1rem', bottom: '-1.25rem' } as const;

/**
 * What both views of a field block share: the field's attribute, the block
 * registered for the attribute list, and the list, which opens in the
 * field's shelf. `showControlRefusal` opens the shelf on the field's input
 * control with a refused write, where the view draws one.
 */
function useFieldBlock(
  {
    attributes,
    editable,
    empty,
    update,
    remove,
    select,
    selectKeepingFocus,
    element,
  }: RichTextFieldBlockViewProps,
  showControlRefusal: (message: string) => void = ignoreRefusal,
) {
  const environment = useFormDocumentEnvironment();
  const { fieldId, variable: variableId, component } = attributes;
  const variable =
    variableId === '' ? undefined : environment.variables[variableId];
  const indeterminate = variableId === '';
  const missing = !indeterminate && variable === undefined;
  const picking =
    environment.picking?.fieldId === fieldId ? environment.picking : undefined;

  const pickAttribute = () => {
    if (!editable) return;
    environment.openPicker({ fieldId, ...(missing && { repair: true }) });
  };
  // From the pill, the settings button or a click in the block: the field is
  // selected, so that its shelf stays open.
  const openPicker = () => {
    if (!editable) return;
    selectKeepingFocus();
    pickAttribute();
  };

  // How the open list is dismissed, while it is drawn (`FieldInsertPicker`).
  const dismissal = useRef<((takeOut: TakeOut) => void) | null>(null);
  const registerDismissal = useCallback(
    (dismiss: ((takeOut: TakeOut) => void) | null) => {
      dismissal.current = dismiss;
    },
    [],
  );
  /** Closes the list as its shelf closes, as the list itself is dismissed. */
  const dismissPicker = (takeOut: TakeOut) => {
    if (dismissal.current === null) environment.closePicker({ focus: false });
    else dismissal.current(takeOut);
  };

  // The list finishes the block that it was opened for through these.
  const latest = useLatest({
    pickAttribute,
    update,
    remove,
    select,
    element,
    empty,
    component,
    showControlRefusal,
  });
  const { registerBlock } = environment;
  useEffect(
    () =>
      registerBlock(fieldId, {
        update: (changes) => latest().update(changes),
        remove: (options) => latest().remove(options),
        select: () => latest().select(),
        // A field whose input control was chosen has something to keep.
        isEmpty: () => latest().empty && latest().component === '',
        hasText: () => !latest().empty,
        control: () => latest().component,
        showControlRefusal: (message) => latest().showControlRefusal(message),
        element: () => latest().element(),
        openPicker: () => latest().pickAttribute(),
      }),
    [fieldId, latest, registerBlock],
  );
  const handle = () =>
    ({
      update,
      remove,
      select,
      isEmpty: () => empty && component === '',
      hasText: () => !empty,
      control: () => component,
      showControlRefusal,
      element,
      openPicker: pickAttribute,
    }) as const;

  // The list in the shelf, for the field it was opened for. A choice closes
  // it, with the keyboard back in the text; a dismissal leaves the keyboard
  // where the shelf puts it (back on what opened it, after Escape).
  const pickerList =
    picking === undefined ? null : (
      <FieldInsertPicker
        target={picking}
        block={handle}
        registerDismissal={registerDismissal}
        onClose={(outcome, { focus }) =>
          environment.closePicker({ focus: outcome === 'chosen' && focus })
        }
      />
    );

  return {
    variable,
    indeterminate,
    missing,
    openPicker,
    picking: picking !== undefined,
    dismissPicker,
    closePicker: () => environment.closePicker({ focus: false }),
    pickerList,
  };
}

/**
 * The attribute's pill, at the start of the block's first row. For a field
 * that needs an attribute (`needsAttribute`), a "Choose an attribute" (or
 * deleted attribute) button that opens the attribute list in the field's
 * shelf, or closes it again: a disclosure button, which says whether the
 * list is shown (`aria-expanded`). For a field with an attribute, a button
 * that opens the field's settings (`openSettings`). Both are for the
 * pointer, and kept out of the Tab order: the settings button in the
 * field's tab does the same from the keyboard. A "Choose an attribute" pill
 * is hidden from a screen reader too, as that button has the same name.
 * Both show at once that they can be clicked, as the pointer reaches them.
 */
function FieldPill({
  variable,
  indeterminate,
  missing,
  needsAttribute,
  editable,
  picking,
  togglePicker,
  openSettings,
}: Readonly<{
  variable: Readonly<Variable> | undefined;
  indeterminate: boolean;
  missing: boolean;
  needsAttribute: boolean;
  editable: boolean;
  /** The attribute list is shown in the field's shelf. */
  picking: boolean;
  togglePicker: () => void;
  /** Opens the field's settings; absent where the field has none. */
  openSettings: (() => void) | undefined;
}>) {
  const intl = useAppIntl();
  const shelf = useBlockShelfOpener();
  // A pill that says what the field lacks is in the interface's words,
  // drawn in the form's text in the language being edited.
  const interfaceLanguage = useInterfaceLanguage();
  if (needsAttribute) {
    return (
      <button
        type="button"
        contentEditable={false}
        disabled={!editable}
        tabIndex={-1}
        aria-hidden={indeterminate || undefined}
        onClick={(event) => {
          shelf?.opened(event.currentTarget);
          togglePicker();
        }}
        aria-expanded={picking}
        aria-controls={picking ? shelf?.panelId : undefined}
        className="focusable group/pill min-w-0 rounded-full"
        data-choose-attribute=""
        {...blockActionProps}
      >
        {indeterminate ? (
          <VariablePill
            name={intl.formatMessage(messages.chooseAttribute)}
            {...interfaceLanguage}
            size="sm"
            dashed
            className="group-hover/pill:border-current/60 group-hover/pill:*:text-current"
          />
        ) : (
          <VariablePill
            name={intl.formatMessage(messages.missingAttribute)}
            {...interfaceLanguage}
            size="sm"
            missing
            className="group-hover/pill:outline-2 group-hover/pill:outline-offset-2 group-hover/pill:outline-current/25"
          />
        )}
      </button>
    );
  }
  const drawn = (
    <VariablePill
      {...(variable === undefined
        ? {
            name: intl.formatMessage(messages.missingAttribute),
            ...interfaceLanguage,
          }
        : { name: variable.name })}
      size="sm"
      missing={missing}
      {...(variable === undefined
        ? {}
        : { kind: variablePillKindOf(variable.type) })}
    />
  );
  if (openSettings === undefined) return drawn;
  return (
    <button
      type="button"
      contentEditable={false}
      tabIndex={-1}
      onClick={(event) => {
        shelf?.opened(event.currentTarget);
        openSettings();
      }}
      className="flex min-w-0 rounded-full hover:outline-2 hover:outline-offset-2 hover:outline-current/25"
      data-attribute-pill=""
    >
      {drawn}
    </button>
  );
}

/**
 * As what the field's shelf shows changes while it stays open (from the
 * settings to the input control, say), focus goes to the first control of
 * what it shows now, as it does when the shelf opens.
 */
function useShelfFocusFollows(
  shows: ShelfShows | null,
  element: () => HTMLElement | null,
) {
  const before = useRef(shows);
  useLayoutEffect(() => {
    const was = before.current;
    before.current = shows;
    if (was === null || shows === null || was === shows) return;
    const shelf = element()?.querySelector('[data-block-shelf]');
    if (shelf) firstSettingsControlIn(shelf)?.focus({ preventScroll: true });
  }, [element, shows]);
}

/**
 * The field as the interview draws its control, or undefined while there is
 * none to draw: an attribute with no input control stored is drawn with
 * none, as the control that would stand in for one is not what the form
 * collects.
 */
function useDrawnField(
  attributes: RichTextFieldBlockViewProps['attributes'],
  variable: Readonly<Variable> | undefined,
) {
  const environment = useFormDocumentEnvironment();
  const { fieldId, variable: variableId, showValidationHints } = attributes;
  const label = useMemo(
    (): LocalizedString => ({ [environment.locale]: fieldId }),
    [environment.locale, fieldId],
  );
  return useMemo(
    () =>
      variable === undefined || storedControlOf(variable) === undefined
        ? undefined
        : fieldDefinitionOf(variableId, variable, showValidationHints, label),
    [label, showValidationHints, variable, variableId],
  );
}

/**
 * The validation hints of a field whose question is beside its answer
 * (`inline`), drawn under the question, as the interview draws them. Draws
 * nothing while the field shows none.
 */
function FieldValidationHintsPreview({
  attributes,
  variable,
  labelId,
}: Readonly<{
  attributes: RichTextFieldBlockViewProps['attributes'];
  variable: Readonly<Variable> | undefined;
  labelId: string;
}>) {
  const environment = useFormDocumentEnvironment();
  const definition = useDrawnField(attributes, variable);
  if (definition === undefined || environment.localization === undefined) {
    return null;
  }
  return (
    <div inert contentEditable={false} className="select-none">
      <DrawnFieldControl
        field={definition}
        labelledBy={labelId}
        localization={environment.localization}
        locale={environment.locale}
        interfaceText={environment.interfaceText}
        parts="validationHints"
      />
    </div>
  );
}

/**
 * The control that the attribute is collected with, as a picture: it takes
 * no answer and no focus. Where the field's input control can be chosen
 * (`chooser`), a button covers it that opens the field's shelf on its input
 * control (`FieldControlButton`); a click elsewhere in the block reaches the
 * block. A field without an attribute draws a skeleton, named by its input
 * control once one is chosen; so does a field whose attribute has no input
 * control stored, until one is chosen. The validation hints are drawn above
 * the control, unless the question is beside the answer (`inline`): they
 * are then under the question (`FieldValidationHintsPreview`).
 */
function FieldControlPreview({
  attributes,
  variable,
  labelId,
  chooser,
}: Readonly<{
  attributes: RichTextFieldBlockViewProps['attributes'];
  variable: Readonly<Variable> | undefined;
  labelId: string;
  chooser: Readonly<{
    expanded: boolean;
    toggle: () => void;
  }> | null;
}>) {
  const environment = useFormDocumentEnvironment();
  const { variable: variableId, component, inline } = attributes;
  const definition = useDrawnField(attributes, variable);
  return (
    <div contentEditable={false} className="relative" data-field-control="">
      {/* Before the picture in the page's order, as nothing in it is
          reached, and drawn over it as it is placed. */}
      {chooser !== null && (
        <FieldControlButton
          variable={variable}
          draftControl={component}
          expanded={chooser.expanded}
          onPress={chooser.toggle}
        />
      )}
      <div
        inert
        className={cx('select-none', variableId === '' && 'opacity-60')}
      >
        {definition === undefined || environment.localization === undefined ? (
          <ControlSkeleton />
        ) : (
          <DrawnFieldControl
            field={definition}
            labelledBy={labelId}
            localization={environment.localization}
            locale={environment.locale}
            interfaceText={environment.interfaceText}
            parts={inline ? 'control' : 'all'}
          />
        )}
      </div>
    </div>
  );
}

/**
 * Calls `onClick` for a click in the block's box (`element`, the element that
 * the editor draws round the view) outside its question and hint and outside
 * a control drawn in it. The box's padding belongs to that element and not
 * to the view, so the click is heard on the box itself, and a click on the
 * padding counts as well as a click on the view's own rows. It is heard on
 * the page's elements rather than through React: a click in a dialog opened
 * from the field's shelf is not inside the box, although React passes it
 * through the block, and selecting the field then would take focus from the
 * dialog to the form behind it. A click in the shelf or the tab is not a
 * click on the field.
 *
 * Where the button was pressed and where it was released decide, and not the
 * element that the click is sent to. A browser sends a click whose press and
 * release land on different elements to the element that contains both: a
 * drag that selects the question and ends on the box's padding sends its
 * click to the box, and the text that it selected is kept.
 */
function useBlockBoxClick(
  element: () => HTMLElement | null,
  onClick: () => void,
) {
  const latest = useLatest({ element, onClick });
  useEffect(() => {
    const box = latest().element();
    if (box === null) return undefined;
    let pressedOn: EventTarget | null = null;
    let releasedOn: EventTarget | null = null;
    const press = (event: globalThis.MouseEvent) => {
      pressedOn = event.target;
      releasedOn = null;
    };
    const release = (event: globalThis.MouseEvent) => {
      releasedOn = event.target;
    };
    const listener = (event: globalThis.MouseEvent) => {
      const ends = [pressedOn ?? event.target, releasedOn ?? event.target];
      pressedOn = null;
      releasedOn = null;
      if (
        ends.every(
          (end) =>
            end instanceof Element &&
            end.closest(
              '[data-field-text], [data-block-shelf], [data-block-tab], button, a, input',
            ) === null,
        )
      ) {
        latest().onClick();
      }
    };
    // Heard as they go down to their targets, so a view that stops them
    // there cannot hide them.
    box.addEventListener('mousedown', press, true);
    box.addEventListener('mouseup', release, true);
    box.addEventListener('click', listener);
    return () => {
      box.removeEventListener('mousedown', press, true);
      box.removeEventListener('mouseup', release, true);
      box.removeEventListener('click', listener);
    };
  }, [latest]);
}

/**
 * A field of a form in a stage editor, drawn as the participant meets it:
 * the question and hint, which the researcher types in place, and the
 * control that the attribute is collected with. The control is a picture: it
 * takes no answer. Above the question, the attribute's pill, which opens the
 * field's settings. While the field shows its chrome (the pointer is over
 * it, or it is selected), its tab (`BlockTab`) stands at the end of its line
 * with the settings button and the button that deletes the field.
 *
 * The field's shelf (`BlockShelf`) is the last row of its box, and shows one
 * thing at a time: the field's settings (`FieldSettings`), from the settings
 * button or the pill; or its input control (`FieldControlSettings`), from
 * the drawn control, which a button covers (`FieldControlButton`). The box
 * draws a ring round the selected field, in the invalid colour while the
 * field has a problem (`data-field-invalid`).
 *
 * Indeterminate while it has no attribute: a dashed box, a skeleton
 * control, and a "Choose an attribute" pill, which opens the attribute list
 * in the shelf (as the settings button and a click on the field outside its
 * control do). Its input control can be chosen first, and then decides which
 * attributes it can be given.
 */
export function StageFieldBlockView(props: RichTextFieldBlockViewProps) {
  const {
    attributes,
    content,
    editable,
    update,
    remove,
    select,
    selectKeepingFocus,
    element,
  } = props;
  const intl = useAppIntl();
  const environment = useFormDocumentEnvironment();
  const stage = useFormStageEnvironment();
  const { fieldId } = attributes;
  const labelId = useId();
  const layout = fieldLayoutClasses(protocolFieldLayout(attributes));
  // What the shelf shows, other than the attribute list, which the form
  // keeps open for one field at a time.
  const [shows, setShows] = useState<'settings' | 'control' | null>(null);
  // The refusal of the last input control chosen, shown under its select
  // until the next choice or until the shelf closes.
  const [refusal, setRefusal] = useState<string | undefined>(undefined);
  const block = useFieldBlock(props, (message) => {
    if (environment.picking?.fieldId === fieldId) {
      environment.closePicker({ focus: false });
    }
    setShows('control');
    setRefusal(message);
  });
  const {
    variable,
    indeterminate,
    missing,
    openPicker,
    picking,
    dismissPicker,
    closePicker,
    pickerList,
  } = block;

  // A field without an attribute, or whose attribute the codebook no longer
  // has, has its attribute list in place of its settings.
  const needsAttribute = indeterminate || missing;
  const hasSettings = !needsAttribute && variable !== undefined;
  // The input control can be chosen for an attribute that a control can
  // collect, and for a field that has no attribute yet: not for one whose
  // attribute was deleted, which its pill repairs.
  const choosesControl =
    editable &&
    (indeterminate ||
      (variable !== undefined && controlOf(variable) !== undefined));
  // The settings and the input control are never shown together: both write
  // the attribute's settings, and one left open behind the other would write
  // back what it read as it opened.
  const shown: ShelfShows | null = !editable
    ? null
    : picking
      ? 'attribute'
      : shows === 'settings' && hasSettings
        ? 'settings'
        : shows === 'control' && choosesControl
          ? 'control'
          : null;
  useShelfFocusFollows(shown, element);

  const show = (next: 'settings' | 'control') => {
    selectKeepingFocus();
    if (picking) closePicker();
    setRefusal(undefined);
    setShows(next);
  };
  const close = () => {
    setShows(null);
    setRefusal(undefined);
  };
  const changeShelf = (open: boolean, { takeOut }: BlockShelfChange) => {
    if (open) return;
    if (picking) dismissPicker(takeOut);
    close();
  };
  const toggleSettings = () => {
    if (needsAttribute) {
      if (picking) closePicker();
      else {
        close();
        openPicker();
      }
      return;
    }
    if (shown === 'settings') close();
    else show('settings');
  };
  // A press on the pill while the list is open closes the list, as a press
  // on any button that opens a shelf closes it, and keeps the field, even a
  // new one that is still empty: its question may be written first.
  const togglePicker = () => {
    if (picking) closePicker();
    else {
      close();
      openPicker();
    }
  };

  // The ring of the selected field turns to the invalid colour while the
  // field has a problem: one of the form's problems that are shown
  // (`problemFields`), or an attribute with no input control stored, which
  // the protocol refuses on a form (whether or not a control can collect
  // it), until one is chosen in the field's shelf.
  const invalid =
    stage.problemFields.has(fieldId) ||
    (variable !== undefined && storedControlOf(variable) === undefined);

  // While a problem with the form's fields is shown, the field that has it
  // answers for them (see `FormDocumentStageEnvironment.fieldsIssue`): it
  // carries what names them, and a name of its own for the list of problems.
  const answersForFields = stage.fieldsIssue?.fieldId === fieldId;
  const question = environment.fields.find((field) => field.id === fieldId)
    ?.prompt?.[environment.locale];
  const issueName =
    variable !== undefined
      ? intl.formatMessage(messages.namedField, { name: variable.name })
      : question !== undefined && question !== ''
        ? intl.formatMessage(messages.namedField, { name: question })
        : intl.formatMessage(messages.newField);
  // Sent here by a refused save or the list of problems, which focus the
  // block's frame: the field is selected instead, as Escape from its question
  // selects it, and Enter then opens its settings or its attribute list.
  const takeFocus = (event: FocusEvent<HTMLDivElement>) => {
    if (event.target === event.currentTarget) select();
  };

  // A click anywhere in the block outside its question, its hint, its
  // control and its shelf selects the field, as a click on a file's block
  // does. A field without an attribute opens its attribute list instead. The
  // keyboard reaches the same field by Escape from its question, and Enter
  // on the selected field: this only adds the pointer's way.
  useBlockBoxClick(element, () => {
    if (!editable) return;
    if (needsAttribute) {
      if (!picking) openPicker();
    } else select();
  });

  // A new field that is still empty, whose list is open, goes as a press
  // lands anywhere outside it, as it goes when the selection leaves it.
  const goesOnOutsidePress =
    picking && !missing && props.empty && attributes.component === '';

  let shelfContent: ReactNode = null;
  if (shown === 'attribute') shelfContent = pickerList;
  else if (shown === 'settings' && variable !== undefined) {
    shelfContent = (
      <FieldSettings
        attributes={attributes}
        variable={variable}
        update={update}
      />
    );
  } else if (shown === 'control') {
    shelfContent = (
      <FieldControlSettings
        fieldId={fieldId}
        variableId={attributes.variable}
        variable={variable}
        draftControl={attributes.component}
        setDraftControl={(component) => update({ component })}
        refusal={refusal}
        onRefusal={setRefusal}
      />
    );
  }

  return (
    <BlockShelfRoot
      open={shown !== null}
      onOpenChange={changeShelf}
      closesOnOutsidePress={goesOnOutsidePress}
    >
      <div
        data-field-required={isRequired(variable) || undefined}
        data-field-block={fieldId}
        data-field-invalid={invalid || undefined}
        {...(answersForFields && {
          ...stage.fieldsIssue?.seam,
          onFocus: takeFocus,
        })}
      >
        {answersForFields && (
          // Read by the list of problems for the field's name; the field's
          // own question names it on screen.
          // oxlint-disable-next-line jsx-a11y/label-has-associated-control
          <label hidden>{issueName}</label>
        )}
        {editable && (
          <BlockTab>
            <BlockSettingsButton
              name={needsAttribute ? 'Choose an attribute' : 'Field settings'}
              shows={{
                expanded: shown === (needsAttribute ? 'attribute' : 'settings'),
                press: toggleSettings,
              }}
            />
            <BlockDeleteButton name="Delete field" onClick={() => remove()} />
          </BlockTab>
        )}
        <div
          contentEditable={false}
          className="mb-2 flex min-w-0 items-center gap-1 select-none"
          data-field-attribute=""
        >
          <FieldPill
            variable={variable}
            indeterminate={indeterminate}
            missing={missing}
            needsAttribute={needsAttribute}
            editable={editable}
            picking={picking}
            togglePicker={togglePicker}
            openSettings={
              editable && hasSettings ? () => show('settings') : undefined
            }
          />
        </div>
        {/*
          Laid out by the rule the interview lays out the field by
          (`protocolFieldLayout`, `fieldLayoutClasses`): the question above
          the control or, when the question is beside the answer (`inline`),
          beside it where the field is wide enough. The same elements in
          both, so that the question's text is not drawn again when the
          setting changes.
        */}
        <div className={layout.container}>
          <div className={layout.row}>
            <div
              className={cx(
                'min-w-0',
                layout.label,
                !attributes.inline && 'mb-2',
              )}
            >
              <div id={labelId} className="min-w-0">
                {content}
              </div>
              {attributes.inline && (
                <FieldValidationHintsPreview
                  attributes={attributes}
                  variable={variable}
                  labelId={labelId}
                />
              )}
            </div>
            <div className={layout.control}>
              <FieldControlPreview
                attributes={attributes}
                variable={variable}
                labelId={labelId}
                chooser={
                  choosesControl
                    ? {
                        expanded: shown === 'control',
                        toggle: () => {
                          if (shown === 'control') close();
                          else show('control');
                        },
                      }
                    : null
                }
              />
            </div>
          </div>
        </div>
        <BlockShelf
          name={SHELF_NAMES[shown ?? 'settings']}
          className={FIELD_SHELF_CLASSES}
          margins={FIELD_SHELF_MARGINS}
        >
          {shelfContent}
        </BlockShelf>
      </div>
    </BlockShelfRoot>
  );
}

/**
 * A field of a form in the translation table: its question and hint as the
 * participant reads them in this language (they are translated in rows of
 * their own; the block contains no text), drawn as the cell draws them when
 * it is not being edited (`FieldTextInTable`), with no control: nothing is
 * answered here. The attribute's pill is above the question, as in the stage
 * editor, without settings: a field is moved, put in and taken out here;
 * its attribute and settings are changed in the stage editor. Its tab
 * (`BlockTab`) has only the button that deletes it. A field that has no
 * attribute yet opens the list of the form's fields in its shelf
 * (`BlockShelf`), from its pill or a click on it.
 */
export function TranslationFieldBlockView(props: RichTextFieldBlockViewProps) {
  const { attributes, editable, remove, select, element } = props;
  const environment = useFormDocumentEnvironment();
  const { fieldId } = attributes;
  const {
    variable,
    indeterminate,
    missing,
    openPicker,
    picking,
    dismissPicker,
    closePicker,
    pickerList,
  } = useFieldBlock(props);
  const shows = editable && picking;

  const entry = environment.fields.find((field) => field.id === fieldId);
  // The keyboard selects the field with the arrow keys: this only adds the
  // pointer's way.
  useBlockBoxClick(element, () => {
    if (!editable) return;
    if (indeterminate) {
      if (!picking) openPicker();
    } else select();
  });

  return (
    <BlockShelfRoot
      open={shows}
      onOpenChange={(open, { takeOut }) => {
        if (!open && picking) dismissPicker(takeOut);
      }}
      closesOnOutsidePress={shows && props.empty}
    >
      <div
        data-field-required={isRequired(variable) || undefined}
        data-field-block={fieldId}
      >
        {editable && (
          <BlockTab>
            <BlockDeleteButton name="Delete field" onClick={() => remove()} />
          </BlockTab>
        )}
        <div
          contentEditable={false}
          className="mb-2 flex min-w-0 items-center gap-1 select-none"
          data-field-attribute=""
        >
          <FieldPill
            variable={variable}
            indeterminate={indeterminate}
            missing={missing}
            needsAttribute={indeterminate}
            editable={editable}
            picking={picking}
            // As in the stage editor, a press while the list is open closes
            // it and keeps the field.
            togglePicker={() => {
              if (picking) closePicker();
              else openPicker();
            }}
            openSettings={undefined}
          />
        </div>
        <FieldTextInTable
          question={entry?.prompt}
          hint={entry?.hint}
          locale={environment.locale}
          localization={environment.localization}
          site={environment.site}
        />
        <BlockShelf
          name={SHELF_NAMES.attribute}
          className={FIELD_SHELF_CLASSES}
          margins={FIELD_SHELF_MARGINS}
        >
          {pickerList}
        </BlockShelf>
      </div>
    </BlockShelfRoot>
  );
}
