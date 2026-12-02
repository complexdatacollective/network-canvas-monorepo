import {
  type FocusEvent,
  type MouseEvent,
  useEffect,
  useId,
  useMemo,
  useState,
} from 'react';

import { useAppIntl } from '@codaco/app-i18n/react';
import {
  blockActionProps,
  BlockDeleteButton,
  BlockTab,
  type RichTextFieldBlockViewProps,
} from '@codaco/fresco-ui/form/fields/RichTextEditor';
import { isEventFromOwnSubtree } from '@codaco/fresco-ui/PortalContainer';
import { Skeleton } from '@codaco/fresco-ui/Skeleton';
import { cx } from '@codaco/fresco-ui/utils/cva';
import { InterviewI18nProvider, ProtocolFieldControl } from '@codaco/interview';
import type { LocalizedString, Variable } from '@codaco/protocol-validation';

import {
  VariablePill,
  variablePillKindOf,
} from '../../fields/VariablePill.tsx';
import { useLatest } from '../../state/useLatest.ts';
import { FieldControlLanguage } from './FieldControlLanguage.tsx';
import {
  CONTROL_MENU_CLOSED,
  type ControlMenuState,
  FieldControlPicker,
  type FieldControlPickerProps,
} from './FieldControlPicker.tsx';
import { controlOf, fieldDefinitionOf, isRecord } from './fieldDefinition.ts';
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

/** A block that shows no list of input controls ignores a refusal. */
const ignoreRefusal = () => undefined;

/**
 * What both views of a field block share: the field's attribute, the block
 * registered for the attribute picker, and the picker, opened from the block.
 * `showControlRefusal` opens the block's list of input controls with a
 * refused write, where the view draws one.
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

  // The picker finishes the block it was opened for through these.
  const latest = useLatest({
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
        remove: () => latest().remove(),
        select: () => latest().select(),
        // A field whose input control was chosen has something to keep.
        isEmpty: () => latest().empty && latest().component === '',
        hasText: () => !latest().empty,
        control: () => latest().component,
        showControlRefusal: (message) => latest().showControlRefusal(message),
        element: () => latest().element(),
      }),
    [fieldId, latest, registerBlock],
  );

  const openPicker = () => {
    const anchor = element();
    if (anchor === null || !editable) return;
    environment.openPicker({
      fieldId,
      anchor,
      origin: 'block',
      ...(missing && { repair: true }),
    });
  };

  return { variable, indeterminate, missing, openPicker };
}

/**
 * The attribute's pill in the block's tab, or, for a field that needs an
 * attribute (`needsAttribute`), a button that opens the attribute list,
 * which Enter on the selected field presses.
 */
function FieldPill({
  variable,
  indeterminate,
  missing,
  needsAttribute,
  editable,
  openPicker,
}: Readonly<{
  variable: Readonly<Variable> | undefined;
  indeterminate: boolean;
  missing: boolean;
  needsAttribute: boolean;
  editable: boolean;
  openPicker: () => void;
}>) {
  const intl = useAppIntl();
  if (needsAttribute) {
    return (
      <button
        type="button"
        contentEditable={false}
        disabled={!editable}
        onClick={openPicker}
        className="focusable rounded-full"
        data-choose-attribute=""
        {...blockActionProps}
      >
        {indeterminate ? (
          <VariablePill
            name={intl.formatMessage(messages.chooseAttribute)}
            size="sm"
            dashed
          />
        ) : (
          <VariablePill
            name={intl.formatMessage(messages.missingAttribute)}
            size="sm"
            missing
          />
        )}
      </button>
    );
  }
  return (
    <VariablePill
      name={variable?.name ?? intl.formatMessage(messages.missingAttribute)}
      size="sm"
      missing={missing}
      {...(variable === undefined
        ? {}
        : { kind: variablePillKindOf(variable.type) })}
    />
  );
}

/**
 * The control that the attribute is collected with, as a picture: it takes
 * no answer and no focus. Where the field's input control can be chosen
 * (`picker`), a button covers it that opens the list of input controls; a
 * click elsewhere in the block reaches the block. A field without an
 * attribute draws a skeleton, named by its input control once one is chosen.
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
  const {
    fieldId,
    variable: variableId,
    showValidationHints,
    component,
  } = attributes;
  const label = useMemo(
    (): LocalizedString => ({ [environment.locale]: fieldId }),
    [environment.locale, fieldId],
  );
  const definition = useMemo(
    () => fieldDefinitionOf(variableId, variable, showValidationHints, label),
    [label, showValidationHints, variable, variableId],
  );
  const drawn = (
    <div inert className={cx('select-none', variableId === '' && 'opacity-60')}>
      {definition === undefined || environment.localization === undefined ? (
        <ControlSkeleton />
      ) : (
        <InterviewI18nProvider>
          <FieldControlLanguage
            localization={environment.localization}
            locale={environment.locale}
            interfaceText={environment.interfaceText}
          >
            <ProtocolFieldControl
              key={`${definition.variable}:${definition.component}`}
              field={definition}
              labelledBy={labelId}
            />
          </FieldControlLanguage>
        </InterviewI18nProvider>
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
 * Whether a click reached the block as its own: made inside the block, and
 * outside its question and hint and outside a control drawn in it. A click
 * in the field's settings, or in a dialog opened from them, is not inside the
 * block, although React passes it through the block: selecting the field
 * then would take focus from the dialog to the form behind it.
 */
const isBlockClick = (event: MouseEvent<HTMLDivElement>): boolean => {
  const { target } = event;
  return (
    isEventFromOwnSubtree(event) &&
    !(
      target instanceof Element &&
      target.closest('[data-field-text], button, a, input') !== null
    )
  );
};

/**
 * A field of a form in a stage editor, drawn as the participant meets it:
 * the question and hint, which the researcher types in place, and the
 * control that the attribute is collected with. The control is a picture: it
 * takes no answer. While the pointer is over the field, or the field is
 * selected, its tab shows the attribute's pill, the settings button, which
 * the field's settings open from, and the button that deletes the field.
 * Clicking the control opens the list of input controls
 * (`FieldControlPicker`) and selects the field.
 *
 * Indeterminate while it has no attribute: a dashed outline, a skeleton
 * control, and a "Choose an attribute" button in its tab, which opens the
 * attribute list (as a click on the field outside its control does). Its
 * input control can be chosen first, and then decides which attributes it
 * can be given.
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
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [controlMenu, setControlMenu] =
    useState<ControlMenuState>(CONTROL_MENU_CLOSED);
  const { variable, indeterminate, missing, openPicker } = useFieldBlock(
    props,
    (refusal) => setControlMenu({ open: true, refusal }),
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
  const showsTab =
    editable &&
    (hovered || (selected && active) || showsSettings || controlMenuOpen);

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
  // without an attribute opens its attribute list instead.
  const selectFromClick = (event: MouseEvent<HTMLDivElement>) => {
    if (!editable || !isBlockClick(event)) return;
    if (needsAttribute) openPicker();
    else select();
  };

  return (
    // The keyboard reaches the same field by Escape from its question, and
    // Enter on the selected field: this only adds the pointer's way.
    // oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions
    <div
      data-field-required={isRequired(variable) || undefined}
      data-field-block={fieldId}
      onClick={selectFromClick}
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
      {showsTab && (
        <BlockTab selected={selected && active}>
          <FieldPill
            variable={variable}
            indeterminate={indeterminate}
            missing={missing}
            needsAttribute={needsAttribute}
            editable={editable}
            openPicker={openPicker}
          />
          {!needsAttribute && variable !== undefined && (
            <FieldSettingsPopover
              attributes={attributes}
              variable={variable}
              update={update}
              select={select}
              selectKeepingFocus={selectKeepingFocus}
              open={showsSettings}
              onOpenChange={setSettingsOpen}
            />
          )}
          <BlockDeleteButton name="Delete field" onClick={remove} />
        </BlockTab>
      )}
      {/* Spaced from the control as the interview spaces a field's label. */}
      <div id={labelId} className="mb-2 min-w-0">
        {content}
      </div>
      <FieldControlPreview
        attributes={attributes}
        variable={variable}
        labelId={labelId}
        picker={
          choosesControl
            ? {
                setDraftControl: (component) => update({ component }),
                selectKeepingFocus,
                showsTab,
                menu: controlMenu,
                onMenuChange: setControlMenu,
              }
            : null
        }
      />
    </div>
  );
}

/**
 * A field of a form in the translation table: its question and hint as the
 * participant reads them in this language (they are translated in rows of
 * their own; the block contains no text), drawn as the cell draws them when
 * it is not being edited (`FieldTextInTable`), with no control: nothing is
 * answered here. While the pointer is over it, or it is selected, its tab
 * shows the attribute's pill. A field is moved, put in and taken out here;
 * its attribute and settings are changed in the stage editor. A field that
 * has no attribute yet opens the list of the form's fields.
 */
export function TranslationFieldBlockView(props: RichTextFieldBlockViewProps) {
  const { attributes, selected, hovered, editable, active, select } = props;
  const environment = useFormDocumentEnvironment();
  const { fieldId } = attributes;
  const { variable, indeterminate, missing, openPicker } = useFieldBlock(props);
  const showsTab = editable && (hovered || (selected && active));

  const entry = environment.fields.find((field) => field.id === fieldId);
  const selectFromClick = (event: MouseEvent<HTMLDivElement>) => {
    if (!editable || !isBlockClick(event)) return;
    if (indeterminate) openPicker();
    else select();
  };

  return (
    // The keyboard selects the field with the arrow keys: this only adds the
    // pointer's way.
    // oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions
    <div
      data-field-required={isRequired(variable) || undefined}
      data-field-block={fieldId}
      onClick={selectFromClick}
    >
      {showsTab && (
        <BlockTab selected={selected && active}>
          <FieldPill
            variable={variable}
            indeterminate={indeterminate}
            missing={missing}
            needsAttribute={indeterminate}
            editable={editable}
            openPicker={openPicker}
          />
        </BlockTab>
      )}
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
