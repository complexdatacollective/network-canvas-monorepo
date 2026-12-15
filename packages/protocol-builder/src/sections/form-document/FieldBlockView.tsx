import {
  type FocusEvent,
  type RefObject,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';

import { useAppIntl } from '@codaco/app-i18n/react';
import { fieldLayoutClasses } from '@codaco/fresco-ui/form/Field/fieldLayout';
import {
  blockActionProps,
  blockActionsProps,
  BlockDeleteButton,
  type RichTextFieldBlockViewProps,
} from '@codaco/fresco-ui/form/fields/RichTextEditor';
import { Skeleton } from '@codaco/fresco-ui/Skeleton';
import { cx } from '@codaco/fresco-ui/utils/cva';
import { protocolFieldLayout } from '@codaco/interview';
import type { LocalizedString, Variable } from '@codaco/protocol-validation';

import {
  VariablePill,
  variablePillKindOf,
} from '../../fields/VariablePill.tsx';
import { useLatest } from '../../state/useLatest.ts';
import { DrawnFieldControl } from './DrawnFieldControl.tsx';
import {
  CONTROL_MENU_CLOSED,
  type ControlMenuState,
  FieldControlPicker,
  type FieldControlPickerProps,
} from './FieldControlPicker.tsx';
import {
  controlOf,
  fieldDefinitionOf,
  isRecord,
  storedControlOf,
} from './fieldDefinition.ts';
import { FieldSettingsPopover } from './FieldSettingsPopover.tsx';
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

/** A block that has no input control popup ignores a refusal. */
const ignoreRefusal = () => undefined;

/**
 * What both views of a field block share: the field's attribute, the block
 * registered for the attribute picker, and the picker, opened under the
 * block's "Choose an attribute" pill (`pill`). `showControlRefusal` opens the
 * block's input control popup with a refused write, where the view draws
 * one.
 */
function useFieldBlock(
  {
    attributes,
    editable,
    empty,
    update,
    remove,
    select,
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
  // What the attribute list opens under: the "Choose an attribute" pill.
  const pill = useRef<HTMLButtonElement>(null);

  const pickAttribute = (revealing: boolean) => {
    const anchor = pill.current ?? element();
    if (anchor === null || !editable) return;
    environment.openPicker({
      fieldId,
      anchor,
      ...(missing && { repair: true }),
      ...(revealing && { revealing: true }),
    });
  };
  // From the pill, or a click in the block: wherever the field stands now.
  const openPicker = () => pickAttribute(false);

  // The picker finishes the block it was opened for through these.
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
        openPicker: () => latest().pickAttribute(true),
      }),
    [fieldId, latest, registerBlock],
  );

  return {
    variable,
    indeterminate,
    missing,
    openPicker,
    pill,
    picking: environment.pickingFor === fieldId,
  };
}

/**
 * The attribute's pill, at the start of the block's actions row. For a field
 * that needs an attribute (`needsAttribute`), a "Choose an attribute" (or
 * deleted attribute) button that opens the attribute list under it, which
 * Enter on the selected field presses. It is a Tab stop only while the
 * field's actions are shown (`reachable`), as its settings and delete buttons
 * are: the row is drawn on every field, and Tab from text anywhere in the
 * form would otherwise stop at it. For a field with an attribute, a button
 * that opens the field's settings (`openSettings`), kept out of the Tab
 * order: the settings button beside it is the keyboard's way there. Both
 * show at once that they can be clicked, as the pointer reaches them.
 */
function FieldPill({
  variable,
  indeterminate,
  missing,
  needsAttribute,
  editable,
  openPicker,
  picking,
  pill,
  reachable,
  openSettings,
}: Readonly<{
  variable: Readonly<Variable> | undefined;
  indeterminate: boolean;
  missing: boolean;
  needsAttribute: boolean;
  editable: boolean;
  openPicker: () => void;
  /** The attribute list is open for this field. */
  picking: boolean;
  pill: RefObject<HTMLButtonElement | null>;
  /** The field's actions are shown: the pill is then a Tab stop. */
  reachable: boolean;
  /** Opens the field's settings; absent where the field has none. */
  openSettings: (() => void) | undefined;
}>) {
  const intl = useAppIntl();
  if (needsAttribute) {
    return (
      <button
        ref={pill}
        type="button"
        contentEditable={false}
        disabled={!editable}
        tabIndex={reachable ? 0 : -1}
        onClick={openPicker}
        aria-haspopup="dialog"
        aria-expanded={picking}
        className="focusable group/pill min-w-0 rounded-full"
        data-choose-attribute=""
        {...blockActionProps}
      >
        {indeterminate ? (
          <VariablePill
            name={intl.formatMessage(messages.chooseAttribute)}
            size="sm"
            dashed
            className="group-hover/pill:border-current/60 group-hover/pill:*:text-current"
          />
        ) : (
          <VariablePill
            name={intl.formatMessage(messages.missingAttribute)}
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
      name={variable?.name ?? intl.formatMessage(messages.missingAttribute)}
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
      onClick={openSettings}
      className="flex min-w-0 rounded-full hover:outline-2 hover:outline-offset-2 hover:outline-current/25"
      data-attribute-pill=""
    >
      {drawn}
    </button>
  );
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
 * (`picker`), a button covers it that opens its input control popup; a
 * click elsewhere in the block reaches the block. A field without an
 * attribute draws a skeleton, named by its input control once one is chosen;
 * so does a field whose attribute has no input control stored, until one is
 * chosen. The validation hints are drawn above the control, unless the
 * question is beside the answer (`inline`): they are then under the
 * question (`FieldValidationHintsPreview`).
 */
function FieldControlPreview({
  attributes,
  variable,
  labelId,
  picker,
}: Readonly<{
  attributes: RichTextFieldBlockViewProps['attributes'];
  variable: Readonly<Variable> | undefined;
  labelId: string;
  picker: Omit<
    FieldControlPickerProps,
    'children' | 'fieldId' | 'variableId' | 'variable' | 'draftControl'
  > | null;
}>) {
  const environment = useFormDocumentEnvironment();
  const { fieldId, variable: variableId, component, inline } = attributes;
  const definition = useDrawnField(attributes, variable);
  const drawn = (
    <div inert className={cx('select-none', variableId === '' && 'opacity-60')}>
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
  );
  return (
    <div contentEditable={false} className="relative" data-field-control="">
      {picker === null ? (
        drawn
      ) : (
        <FieldControlPicker
          {...picker}
          fieldId={fieldId}
          variableId={variableId}
          variable={variable}
          draftControl={component}
        >
          {drawn}
        </FieldControlPicker>
      )}
    </div>
  );
}

/**
 * Calls `onClick` for a click in the block's box (`element`, the element that
 * the editor draws round the view) outside its question and hint and outside
 * a control drawn in it. The box's padding belongs to that element and not
 * to the view, so the click is heard on the box itself, and a click on the
 * padding counts as well as a click on the view's own rows. It is heard on
 * the page's elements rather than through React: a click in the field's
 * settings, or in a dialog opened from them, is not inside the box, although
 * React passes it through the block, and selecting the field then would take
 * focus from the dialog to the form behind it.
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
            end.closest('[data-field-text], button, a, input') === null,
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
 * takes no answer. Above the question, a row of the field's own controls:
 * the attribute's pill, which opens the field's settings, then the settings
 * button and the button that deletes the field, which show while the
 * pointer is over the field, while it is selected, or while one of its
 * popups is open. Clicking the control opens its input control popup
 * (`FieldControlPicker`) and selects the field. The block's box draws a ring
 * round the selected field, in the invalid colour while the field has a
 * problem (`data-field-invalid`).
 *
 * Indeterminate while it has no attribute: a dashed box, a skeleton
 * control, and a "Choose an attribute" pill, which opens the attribute list
 * under it (as a click on the field outside its control does). Its input
 * control can be chosen first, and then decides which attributes it can be
 * given.
 */
export function StageFieldBlockView(props: RichTextFieldBlockViewProps) {
  const {
    attributes,
    content,
    selected,
    hovered,
    editable,
    active,
    update,
    remove,
    select,
    selectKeepingFocus,
  } = props;
  const intl = useAppIntl();
  const environment = useFormDocumentEnvironment();
  const stage = useFormStageEnvironment();
  const { fieldId } = attributes;
  const labelId = useId();
  const layout = fieldLayoutClasses(protocolFieldLayout(attributes));
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [controlMenu, setControlMenu] =
    useState<ControlMenuState>(CONTROL_MENU_CLOSED);
  // The settings and the input control popup are never open together: both
  // write the attribute's settings, and one left open behind the other
  // would write back what it read as it opened. Opening one closes the other.
  const changeSettingsOpen = (open: boolean) => {
    if (open) setControlMenu(CONTROL_MENU_CLOSED);
    setSettingsOpen(open);
  };
  const changeControlMenu = (menu: ControlMenuState) => {
    if (menu.open) setSettingsOpen(false);
    setControlMenu(menu);
  };
  const { variable, indeterminate, missing, openPicker, pill, picking } =
    useFieldBlock(props, (refusal) =>
      changeControlMenu({ open: true, refusal }),
    );

  // A field without an attribute, or whose attribute the codebook no longer
  // has, has its attribute list in place of its settings.
  const needsAttribute = indeterminate || missing;
  const showsSettings = settingsOpen && editable && !needsAttribute;
  // The input control can be chosen for an attribute that a control can
  // collect, and for a field that has no attribute yet: not for one whose
  // attribute was deleted, which its pill repairs.
  const choosesControl =
    editable &&
    (indeterminate ||
      (variable !== undefined && controlOf(variable) !== undefined));
  const controlMenuOpen = choosesControl && controlMenu.open;
  // The settings and delete buttons are shown while the pointer is over the
  // field, while it is selected, and while one of its popups is open; they
  // stay in place, unseen, otherwise, so the row never moves.
  const showsActions =
    editable &&
    (hovered || (selected && active) || showsSettings || controlMenuOpen);
  // The ring of the selected field turns to the invalid colour while the
  // field has a problem: one of the form's problems that are shown
  // (`problemFields`), or an attribute with no input control stored, which
  // the protocol refuses on a form (whether or not a control can collect
  // it), until one is chosen in the field's input control popup.
  const invalid =
    stage.problemFields.has(fieldId) ||
    (variable !== undefined && storedControlOf(variable) === undefined);
  const hasSettings = !needsAttribute && variable !== undefined;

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

  // A click anywhere in the block outside its question, its hint and its
  // control selects the field, as a click on a file's block does. A field
  // without an attribute opens its attribute list instead. The keyboard
  // reaches the same field by Escape from its question, and Enter on the
  // selected field: this only adds the pointer's way.
  useBlockBoxClick(props.element, () => {
    if (!editable) return;
    if (needsAttribute) openPicker();
    else select();
  });

  return (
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
        // Read by the list of problems for the field's name; the field's own
        // question names it on screen.
        // oxlint-disable-next-line jsx-a11y/label-has-associated-control
        <label hidden>{issueName}</label>
      )}
      <div
        contentEditable={false}
        {...blockActionsProps}
        className="mb-2 flex min-w-0 items-center gap-1 select-none"
      >
        <FieldPill
          variable={variable}
          indeterminate={indeterminate}
          missing={missing}
          needsAttribute={needsAttribute}
          editable={editable}
          openPicker={openPicker}
          picking={picking}
          pill={pill}
          reachable={showsActions}
          openSettings={
            editable && hasSettings
              ? () => {
                  selectKeepingFocus();
                  changeSettingsOpen(true);
                }
              : undefined
          }
        />
        {editable && (
          // Unseen, and out of reach, until they are shown: a refused save
          // that focuses the field reaches the field itself, which selects
          // it, and not a button that cannot be seen.
          <div
            inert={!showsActions}
            className={cx(
              'flex shrink-0 items-center gap-1',
              !showsActions && 'invisible',
            )}
          >
            {hasSettings && (
              <FieldSettingsPopover
                attributes={attributes}
                variable={variable}
                update={update}
                selectKeepingFocus={selectKeepingFocus}
                open={showsSettings}
                onOpenChange={changeSettingsOpen}
              />
            )}
            <BlockDeleteButton name="Delete field" onClick={() => remove()} />
          </div>
        )}
      </div>
      {/*
        Laid out by the rule the interview lays out the field by
        (`protocolFieldLayout`, `fieldLayoutClasses`): the question above the
        control or, when the question is beside the answer (`inline`), beside
        it where the field is wide enough. The same elements in both, so that
        the question's text is not drawn again when the setting changes.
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
              picker={
                choosesControl
                  ? {
                      setDraftControl: (component) => update({ component }),
                      selectKeepingFocus,
                      showsTab: showsActions,
                      menu: controlMenu,
                      onMenuChange: changeControlMenu,
                    }
                  : null
              }
            />
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * A field of a form in the translation table: its question and hint as the
 * participant reads them in this language (they are translated in rows of
 * their own; the block contains no text), drawn as the cell draws them when
 * it is not being edited (`FieldTextInTable`), with no control: nothing is
 * answered here. The attribute's pill is above the question, as in the stage
 * editor, without settings: a field is moved, put in and taken out here;
 * its attribute and settings are changed in the stage editor. A field that
 * has no attribute yet opens the list of the form's fields.
 */
export function TranslationFieldBlockView(props: RichTextFieldBlockViewProps) {
  const { attributes, selected, hovered, editable, active, select } = props;
  const environment = useFormDocumentEnvironment();
  const { fieldId } = attributes;
  const { variable, indeterminate, missing, openPicker, pill, picking } =
    useFieldBlock(props);
  // The pill is a Tab stop while the pointer is over the field, or while it
  // is selected and being worked on, as in the stage editor.
  const showsActions = editable && (hovered || (selected && active));

  const entry = environment.fields.find((field) => field.id === fieldId);
  // The keyboard selects the field with the arrow keys: this only adds the
  // pointer's way.
  useBlockBoxClick(props.element, () => {
    if (!editable) return;
    if (indeterminate) openPicker();
    else select();
  });

  return (
    <div
      data-field-required={isRequired(variable) || undefined}
      data-field-block={fieldId}
    >
      <div
        contentEditable={false}
        {...blockActionsProps}
        className="mb-2 flex min-w-0 items-center gap-1 select-none"
      >
        <FieldPill
          variable={variable}
          indeterminate={indeterminate}
          missing={missing}
          needsAttribute={indeterminate}
          editable={editable}
          openPicker={openPicker}
          picking={picking}
          pill={pill}
          reachable={showsActions}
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
    </div>
  );
}
