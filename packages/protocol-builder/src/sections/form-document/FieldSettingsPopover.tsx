import { Pencil } from 'lucide-react';
import { type ReactNode, type RefObject, useMemo, useState } from 'react';

import { useAppIntl } from '@codaco/app-i18n/react';
import { Alert, AlertDescription } from '@codaco/fresco-ui/Alert';
import { Button } from '@codaco/fresco-ui/Button';
import UnconnectedField from '@codaco/fresco-ui/form/Field/UnconnectedField';
import ToggleField from '@codaco/fresco-ui/form/fields/ToggleField';
import { formFieldPlacement, type Variable } from '@codaco/protocol-validation';

import CodebookVariableValidationSection from '../../codebook/validation/CodebookVariableValidationSection.tsx';
import {
  buildVariableUsageIndex,
  variableRoleKey,
} from '../../codebook/variableRoles.ts';
import type { Box } from '../../fields/assetBlocks/settingsPlacement.ts';
import { BlockSettingsPopover } from '../../fields/BlockSettingsPopover.tsx';
import VariablePickerField, {
  type CreateOptionOutcome,
} from '../../fields/VariablePickerField.tsx';
import {
  VariablePill,
  variablePillKindOf,
} from '../../fields/VariablePill.tsx';
import { useLanguageNaming } from '../../localization/LanguageNaming.tsx';
import { resolveTranslation } from '../../localization/localizedText.ts';
import { useSubjectVariableScope } from '../canvas/codebookChoices.ts';
import { controlOf } from './fieldDefinition.ts';
import {
  FieldOptionsDialog,
  fieldOptionsDialogContents,
} from './FieldOptionsDialog.tsx';
import {
  FIELD_PICKER_UNAVAILABLE_DISPLAY,
  fieldAttributeGroup,
  roleMapFor,
  useFormDocumentEnvironment,
  useFormStageEnvironment,
} from './formDocumentEnvironment.ts';
import { formDocumentMessages as messages } from './formDocumentMessages.ts';
import { fieldCollecting, variablesPlacedBy } from './formDocumentValue.ts';
import {
  NewAttributeTypeStep,
  useNewFieldAttribute,
} from './NewAttributeTypeStep.tsx';

type FieldSettingsPopoverProps = Readonly<{
  attributes: Readonly<{
    fieldId: string;
    variable: string;
    showValidationHints: boolean;
  }>;
  variable: Readonly<Variable>;
  update: (
    changes: Partial<
      Readonly<{
        fieldId: string;
        variable: string;
        showValidationHints: boolean;
      }>
    >,
  ) => void;
  /** Selects the field, with the keyboard in the text. */
  select: () => void;
  /** Selects the field and leaves focus where it is, as the settings open. */
  selectKeepingFocus: () => void;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Given the panel of the settings while they are drawn, for the block. */
  panelRef?: RefObject<HTMLElement | null>;
}>;

/** The names of the other stages that collect or read `variableId`. */
function useOtherStagesUsing(variableId: string): readonly string[] {
  const { localization, locale } = useFormDocumentEnvironment();
  const { protocolContext, subject, stageId } = useFormStageEnvironment();
  return useMemo(() => {
    if (subject === undefined) return [];
    const hits =
      buildVariableUsageIndex(protocolContext)[
        variableRoleKey(subject, variableId)
      ] ?? [];
    const labels = new Set<string>();
    for (const hit of hits) {
      const [root, index] = hit.path;
      if (root !== 'stages' || typeof index !== 'number') continue;
      const stage = protocolContext.orderedStages[index];
      if (stage === undefined || stage.id === stageId) continue;
      labels.add(resolveTranslation(stage.label, localization, locale).text);
    }
    return [...labels];
  }, [localization, locale, protocolContext, stageId, subject, variableId]);
}

/** The field whose settings button is `button`: its question, hint and control. */
const fieldBlockOf = (button: HTMLElement): readonly Box[] => {
  const field = button.closest('[data-field-block]');
  return field === null ? [] : [field.getBoundingClientRect()];
};

/**
 * The settings button of a field (in its block's tab) and the field's
 * settings, attached to the button: the attribute that it collects, on a row
 * of its own, the attribute's options or control settings and validation,
 * and whether the field shows its validation hints. The options, settings
 * and validation are the attribute's, so a change here applies wherever the
 * attribute is collected: where another stage or the form of another
 * language also uses it, the note at the end says so and names them. The
 * input control is chosen on the field's own control (`FieldControlPicker`),
 * which also shows the field as the participant meets it, and the field is
 * deleted from its tab, not from here. Placed as an asset block's settings
 * are (`BlockSettingsPopover`).
 */
export function FieldSettingsPopover({
  attributes,
  variable,
  update,
  select,
  selectKeepingFocus,
  open,
  onOpenChange,
  panelRef,
}: FieldSettingsPopoverProps) {
  const intl = useAppIntl();
  const environment = useFormDocumentEnvironment();
  const stage = useFormStageEnvironment();
  const { name: languageName } = useLanguageNaming();
  const { fieldId, variable: variableId, showValidationHints } = attributes;
  const [optionsOpen, setOptionsOpen] = useState(false);
  const otherStages = useOtherStagesUsing(variableId);
  const nameScope = useSubjectVariableScope(stage.subject);
  // The name of the attribute being created, while its type is chosen.
  const [creating, setCreating] = useState<string | undefined>(undefined);
  const newAttribute = useNewFieldAttribute(
    stage.writes.createAttribute,
    (created) => {
      setCreating(undefined);
      update({ variable: created });
    },
  );

  /**
   * The picker's create row, as the list of a new field takes it: the name
   * is kept, and the settings ask for the type of the new attribute in place
   * of everything else (`NewAttributeTypeStep`).
   */
  const startCreate = (name: string): Promise<CreateOptionOutcome> => {
    setCreating(name);
    return Promise.resolve({ status: 'created' });
  };

  const roleMap = useMemo(
    () => roleMapFor(stage.protocolContext, stage.rules.answeredFor),
    [stage.protocolContext, stage.rules.answeredFor],
  );
  const message = environment.content[environment.locale];
  const attributeGroup = useMemo(
    () =>
      fieldAttributeGroup({
        intl,
        subject: stage.subject,
        codebook: stage.protocolContext.codebook,
        variables: environment.variables,
        roleMap,
        rules: stage.rules,
        taken: variablesPlacedBy(environment.fields, message).filter(
          (placed) => placed !== variableId,
        ),
        held: variableId,
      }),
    [
      environment.fields,
      stage.protocolContext.codebook,
      stage.rules,
      stage.subject,
      environment.variables,
      intl,
      message,
      roleMap,
      variableId,
    ],
  );

  const component = controlOf(variable);
  // The options or the control settings that the field's dialog edits,
  // named as the dialog names them. The block above draws the options.
  const dialogContents = fieldOptionsDialogContents(variable, component);

  // The other languages whose forms contain this field, with a document of
  // their own or the one that they fall back to: its settings are shared
  // with them.
  const otherLanguages = [
    ...formFieldPlacement(environment.content, environment.localization),
  ]
    .filter(
      ([language, placed]) =>
        language !== environment.locale && placed.has(fieldId),
    )
    .map(([language]) => languageName(language));

  const pill = (
    <VariablePill
      name={variable.name}
      kind={variablePillKindOf(variable.type)}
      size="inline"
    />
  );
  // Said only where a change here reaches another stage or language: where
  // the field is the attribute's one use, there is nothing it would change
  // unseen.
  const note: ReactNode[] = [
    intl.formatMessage(messages.sharedNote, { attribute: pill }),
  ];
  const sharedElsewhere = otherStages.length > 0 || otherLanguages.length > 0;
  if (otherStages.length > 0) {
    note.push(
      ' ',
      intl.formatMessage(messages.usedOnStages, {
        count: otherStages.length,
        stages: intl.formatList(
          otherStages.map((label) => `“${label}”`),
          { type: 'conjunction' },
        ),
      }),
    );
  }
  if (otherLanguages.length > 0) {
    note.push(
      ' ',
      intl.formatMessage(messages.otherLanguages, {
        languages: intl.formatList(otherLanguages, { type: 'conjunction' }),
      }),
    );
  }

  return (
    <>
      <BlockSettingsPopover
        name="Field settings"
        open={open}
        onOpenChange={onOpenChange}
        select={selectKeepingFocus}
        // The field itself stays in sight (its question, hint and control),
        // so that each change shows on it: the settings stand under it.
        keepOut={fieldBlockOf}
        hidden={optionsOpen || newAttribute.editor !== null}
        {...(panelRef !== undefined && { panelRef })}
        popupProps={{ 'data-field-settings': fieldId }}
      >
        {creating !== undefined ? (
          <div className="w-[36rem] max-w-full">
            <NewAttributeTypeStep
              name={creating}
              refusal={newAttribute.refusal}
              onBack={() => setCreating(undefined)}
              onChoose={(type) => void newAttribute.createAs(creating, type)}
            />
          </div>
        ) : (
          // The fields are spaced by their own margins, as every list of
          // fields is, in a block whose margins collapse into each other;
          // what is not a field keeps the same space below it.
          <div className="w-[36rem] max-w-full">
            {/* Full width: an attribute's name can be long. */}
            <UnconnectedField
              name={`${fieldId}-attribute`}
              component={VariablePickerField}
              label={intl.formatMessage(messages.attributeLabel)}
              groups={[attributeGroup]}
              unavailableDisplay={FIELD_PICKER_UNAVAILABLE_DISPLAY}
              onCreateOption={startCreate}
              {...(nameScope !== undefined && { nameScope })}
              value={variableId}
              onChange={(next) => {
                if (typeof next !== 'string' || next === variableId) {
                  return;
                }
                // The form's field for that attribute in another language
                // is this field from now on.
                const existing = fieldCollecting(environment.fields, next);
                update(
                  existing === undefined || existing.id === fieldId
                    ? { variable: next }
                    : { variable: next, fieldId: existing.id },
                );
              }}
            />
            {component === undefined && (
              <p className="text-destructive mb-8 text-sm">
                {intl.formatMessage(messages.noInputControl)}
              </p>
            )}
            {dialogContents !== undefined && (
              <div className="mb-8 flex items-center justify-between gap-4">
                <h3 className="font-heading text-base font-bold">
                  {intl.formatMessage(
                    dialogContents === 'options'
                      ? messages.optionsLabel
                      : messages.controlSettingsLabel,
                  )}
                </h3>
                <Button
                  size="sm"
                  variant="text"
                  icon={<Pencil aria-hidden />}
                  onClick={() => setOptionsOpen(true)}
                >
                  {intl.formatMessage(
                    dialogContents === 'options'
                      ? messages.editOptions
                      : messages.editControlSettings,
                  )}
                </Button>
              </div>
            )}
            <CodebookVariableValidationSection
              subject={stage.subject}
              variableId={variableId}
              density="compact"
            />
            <UnconnectedField
              name={`${fieldId}-validation-hints`}
              component={ToggleField}
              label={intl.formatMessage(messages.validationHintsLabel)}
              inline
              value={showValidationHints}
              onChange={(next) =>
                update({ showValidationHints: next === true })
              }
            />
            {sharedElsewhere && (
              <Alert variant="info" density="compact">
                <AlertDescription>{note}</AlertDescription>
              </Alert>
            )}
          </div>
        )}
      </BlockSettingsPopover>
      {newAttribute.editor}
      {optionsOpen && component !== undefined && (
        <FieldOptionsDialog
          variableId={variableId}
          variable={variable}
          component={component}
          onClose={() => {
            setOptionsOpen(false);
            select();
          }}
        />
      )}
    </>
  );
}
