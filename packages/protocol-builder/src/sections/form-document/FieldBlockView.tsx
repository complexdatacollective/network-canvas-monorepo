import { type FocusEvent, useEffect, useId, useMemo, useState } from 'react';

import { useAppIntl } from '@codaco/app-i18n/react';
import { fieldLayoutClasses } from '@codaco/fresco-ui/form/Field/fieldLayout';
import { type RichTextFieldBlockViewProps } from '@codaco/fresco-ui/form/fields/RichTextEditor';
import { useInterfaceLanguage } from '@codaco/fresco-ui/interfaceLanguage';
import { Skeleton } from '@codaco/fresco-ui/Skeleton';
import { cx } from '@codaco/fresco-ui/utils/cva';
import { protocolFieldLayout } from '@codaco/interview';
import type { LocalizedString, Variable } from '@codaco/protocol-validation';

import { useLatest } from '../../state/useLatest.ts';
import { DrawnFieldControl } from './DrawnFieldControl.tsx';
import { FieldControlButton } from './FieldControlPicker.tsx';
import {
  controlOf,
  fieldDefinitionOf,
  isRecord,
  storedControlOf,
} from './fieldDefinition.ts';
import {
  FieldSettingsRoot,
  FieldSettingsShelf,
  FieldTab,
} from './FieldTab.tsx';
import { FieldTextInTable } from './FieldTextInTable.tsx';
import {
  type FieldBlockHandle,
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

/** A block that draws no input control ignores a refusal. */
const ignoreRefusal = () => undefined;

/**
 * What both views of a field block share: the field's attribute, the block
 * registered with the form's editor, and the way to open the field's settings
 * (`FieldSettingsRoot`). `showControlRefusal` shows a refused
 * write of the field's input control, where the view draws one.
 */
function useFieldBlock(
  field: RichTextFieldBlockViewProps,
  showControlRefusal: FieldBlockHandle['showControlRefusal'] = ignoreRefusal,
) {
  const environment = useFormDocumentEnvironment();
  const { attributes, editable, empty, update, select, selectKeepingFocus } =
    field;
  const { fieldId, variable: variableId } = attributes;
  const variable =
    variableId === '' ? undefined : environment.variables[variableId];
  const settingsOpen = environment.settings?.fieldId === fieldId;

  // From a click in the block: the field is selected, so that it is drawn as
  // the one being worked on.
  const openSettings = () => {
    if (!editable || settingsOpen) return;
    selectKeepingFocus();
    environment.openSettings(fieldId);
  };

  // The form's editor works on the block through these.
  const latest = useLatest({ update, select, empty, showControlRefusal });
  const { registerBlock } = environment;
  useEffect(
    () =>
      registerBlock(fieldId, {
        update: (changes) => latest().update(changes),
        select: () => latest().select(),
        hasText: () => !latest().empty,
        showControlRefusal: (attribute, message) =>
          latest().showControlRefusal(attribute, message),
      }),
    [fieldId, latest, registerBlock],
  );

  return { variable, openSettings };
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
 * The validation hints of a field, drawn under its question, as the interview
 * draws them, and so outside the button that covers the control
 * (`FieldControlButton`). Draws nothing while the field shows none.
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
 * (`chooser`), a button covers it that opens the list of input controls
 * (`FieldControlButton`), and a refused choice is shown under it; a click
 * elsewhere in the block reaches the block. A field without an attribute
 * draws a skeleton, named by its input control once one is chosen; so does a
 * field whose attribute has no input control stored, until one is chosen. The
 * validation hints are under the question (`FieldValidationHintsPreview`).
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
    setDraftControl: (component: string) => void;
    onOpen: () => void;
    /** The refusal of the last control chosen, shown until the next choice. */
    refusal: string | undefined;
    onRefusal: (refusal: string | undefined) => void;
  }> | null;
}>) {
  const environment = useFormDocumentEnvironment();
  const { variable: variableId, component } = attributes;
  const definition = useDrawnField(attributes, variable);
  const interfaceLanguage = useInterfaceLanguage();
  return (
    <div contentEditable={false} data-field-control="">
      <div className="relative">
        {/* Before the picture in the page's order, as nothing in it is
          reached, and drawn over it as it is placed. */}
        {chooser !== null && (
          <FieldControlButton
            variableId={variableId}
            variable={variable}
            draftControl={component}
            setDraftControl={chooser.setDraftControl}
            onOpen={chooser.onOpen}
            onRefusal={chooser.onRefusal}
          />
        )}
        <div
          inert
          className={cx('select-none', variableId === '' && 'opacity-60')}
        >
          {definition === undefined ||
          environment.localization === undefined ? (
            <ControlSkeleton />
          ) : (
            <DrawnFieldControl
              field={definition}
              labelledBy={labelId}
              localization={environment.localization}
              locale={environment.locale}
              interfaceText={environment.interfaceText}
              parts="control"
            />
          )}
        </div>
      </div>
      {chooser?.refusal !== undefined && (
        <p
          role="alert"
          {...interfaceLanguage}
          className="text-destructive-ink mt-2 text-sm"
        >
          {chooser.refusal}
        </p>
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
 * the page's elements rather than through React: a click in a dialog opened
 * from the field's settings is not inside the box, although React passes it
 * through the block, and selecting the field then would take focus from the
 * dialog to the form behind it. A click in the settings or the tab is not a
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
 * takes no answer, and a button that covers it opens the list of input
 * controls (`FieldControlButton`). While the field shows its chrome (the
 * pointer is over it, or it is selected), its tab (`FieldTab`) stands on the
 * top edge of the field, with the attribute's pill, the button that opens the
 * field's settings and the button that deletes the field. The settings open
 * under the field (`FieldSettingsShelf`).
 *
 * The editor draws a ring round the field while the pointer is over it, and
 * the ring of a form field with focus while the researcher is working in it,
 * which is in the invalid colour while the field has a problem
 * (`data-field-invalid`).
 *
 * Indeterminate while it has no attribute, with a skeleton control. A click on
 * the field outside its question and control then opens its settings, in
 * which its attribute is chosen. Its input control can be
 * chosen first, and then decides which attributes it can be given.
 */
export function StageFieldBlockView(props: RichTextFieldBlockViewProps) {
  const {
    attributes,
    content,
    editable,
    update,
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
  // The refusal of the last input control chosen, shown under the control
  // until the next choice or until the field has another attribute.
  const [refusal, setRefusal] = useState<
    Readonly<{ of: string; message: string }> | undefined
  >(undefined);
  const refuse = (message: string | undefined) =>
    setRefusal(
      message === undefined ? undefined : { of: attributes.variable, message },
    );
  const { variable, openSettings } = useFieldBlock(props, (of, message) =>
    setRefusal({ of, message }),
  );
  // The input control can be chosen for an attribute that a control can
  // collect, and for a field that has no attribute yet: not for one whose
  // attribute was deleted, until another is chosen in its settings.
  const choosesControl =
    editable &&
    (attributes.variable === '' ||
      (variable !== undefined && controlOf(variable) !== undefined));

  // The ring of the focused field turns to the invalid colour while the
  // field has a problem: one of the form's problems that are shown
  // (`problemFields`), or an attribute with no input control stored, which
  // the protocol refuses on a form (whether or not a control can collect
  // it), until one is chosen from the field's drawn control.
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
  // selects it, and Enter then opens its settings.
  const takeFocus = (event: FocusEvent<HTMLDivElement>) => {
    if (event.target === event.currentTarget) select();
  };

  // A click anywhere in the block outside its question, its hint and its
  // control selects the field, as a click on a file's block does. A field
  // without an attribute, or whose attribute was deleted, opens its settings
  // instead. The keyboard reaches the same field by Escape from its
  // question, and Enter on the selected field: this only adds the pointer's
  // way.
  useBlockBoxClick(element, () => {
    if (!editable) return;
    if (variable === undefined) openSettings();
    else select();
  });

  return (
    <FieldSettingsRoot field={props} hasSettings={editable}>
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
        {editable && <FieldTab field={props} variable={variable} hasSettings />}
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
              <FieldValidationHintsPreview
                attributes={attributes}
                variable={variable}
                labelId={labelId}
              />
            </div>
            <div className={layout.control}>
              <FieldControlPreview
                attributes={attributes}
                variable={variable}
                labelId={labelId}
                chooser={
                  choosesControl
                    ? {
                        setDraftControl: (component) => update({ component }),
                        onOpen: selectKeepingFocus,
                        refusal:
                          refusal?.of === attributes.variable
                            ? refusal.message
                            : undefined,
                        onRefusal: refuse,
                      }
                    : null
                }
              />
            </div>
          </div>
        </div>
        {editable && <FieldSettingsShelf field={props} variable={variable} />}
      </div>
    </FieldSettingsRoot>
  );
}

/**
 * A field of a form in the translation table: its question and hint as the
 * participant reads them in this language (they are translated in rows of
 * their own; the block contains no text), drawn as the cell draws them when
 * it is not being edited (`FieldTextInTable`), with no control: nothing is
 * answered here. Its tab (`FieldTab`) has the attribute's pill, as in the
 * stage editor, and the button that deletes the field: a field is moved, put
 * in and taken out here; its attribute and settings are changed in the stage
 * editor. Only a field that has no attribute yet has settings here, in which
 * one of the form's fields is chosen; a click on the field opens them too.
 */
export function TranslationFieldBlockView(props: RichTextFieldBlockViewProps) {
  const { attributes, editable, select, element } = props;
  const environment = useFormDocumentEnvironment();
  const { fieldId } = attributes;
  const { variable, openSettings } = useFieldBlock(props);
  const indeterminate = attributes.variable === '';

  const entry = environment.fields.find((field) => field.id === fieldId);
  // The keyboard selects the field with the arrow keys: this only adds the
  // pointer's way.
  useBlockBoxClick(element, () => {
    if (!editable) return;
    if (indeterminate) openSettings();
    else select();
  });

  return (
    <FieldSettingsRoot field={props} hasSettings={editable && indeterminate}>
      <div
        data-field-required={isRequired(variable) || undefined}
        data-field-block={fieldId}
      >
        {editable && (
          <FieldTab
            field={props}
            variable={variable}
            hasSettings={indeterminate}
          />
        )}
        <FieldTextInTable
          question={entry?.prompt}
          hint={entry?.hint}
          locale={environment.locale}
          localization={environment.localization}
          site={environment.site}
        />
        {editable && <FieldSettingsShelf field={props} variable={variable} />}
      </div>
    </FieldSettingsRoot>
  );
}
