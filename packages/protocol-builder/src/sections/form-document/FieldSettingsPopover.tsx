import { Pencil } from 'lucide-react';
import {
  type ReactNode,
  type RefObject,
  useId,
  useMemo,
  useState,
} from 'react';

import { useAppIntl } from '@codaco/app-i18n/react';
import { Alert, AlertDescription } from '@codaco/fresco-ui/Alert';
import { Button } from '@codaco/fresco-ui/Button';
import UnconnectedField from '@codaco/fresco-ui/form/Field/UnconnectedField';
import { BlockDeleteButton } from '@codaco/fresco-ui/form/fields/RichTextEditor';
import SelectField from '@codaco/fresco-ui/form/fields/Select/Styled';
import ToggleField from '@codaco/fresco-ui/form/fields/ToggleField';
import Surface from '@codaco/fresco-ui/layout/Surface';
import { NativeLink } from '@codaco/fresco-ui/NativeLink';
import { ThemedRegion } from '@codaco/fresco-ui/ThemedRegion';
import {
  formFieldPlacement,
  isBlankText,
  type LocalizedString,
  type Variable,
} from '@codaco/protocol-validation';

import CodebookVariableValidationSection from '../../codebook/validation/CodebookVariableValidationSection.tsx';
import { parameterShapeFor } from '../../codebook/variableParameters.ts';
import {
  buildVariableUsageIndex,
  variableRoleKey,
} from '../../codebook/variableRoles.ts';
import { variableTypeLabel } from '../../codebook/variableTypeLabels.ts';
import type { Box } from '../../fields/assetBlocks/settingsPlacement.ts';
import { BlockSettingsPopover } from '../../fields/BlockSettingsPopover.tsx';
import VariablePickerField, {
  type CreateOptionOutcome,
} from '../../fields/VariablePickerField.tsx';
import {
  VariablePill,
  variablePillKindOf,
} from '../../fields/VariablePill.tsx';
import { protocolAuthoringLinks } from '../../interfaces/documentation.ts';
import { useLanguageNaming } from '../../localization/LanguageNaming.tsx';
import {
  localizedFromText,
  resolveTranslation,
} from '../../localization/localizedText.ts';
import { useSubjectVariableScope } from '../canvas/codebookChoices.ts';
import { controlsForType, isOptionType } from '../collectableTypes.ts';
import {
  FieldTrial,
  fieldPreviewMessages,
} from '../form-fields/FieldPreviewPane.tsx';
import { controlOf, fieldDefinitionOf, isRecord } from './fieldDefinition.ts';
import { FieldOptionsDialog } from './FieldOptionsDialog.tsx';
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
  remove: () => void;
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

/**
 * The link in the Input control's hint, to the documentation about input
 * controls. At module scope, so that it keeps one identity across renders.
 */
const renderInputControlsLink = (chunks: ReactNode) => (
  <NativeLink
    key="inputControls"
    href={protocolAuthoringLinks.inputControls}
    target="_blank"
    rel="noopener noreferrer"
  >
    {chunks}
  </NativeLink>
);

/** The field whose settings button is `button`: its question, hint and control. */
const fieldBlockOf = (button: HTMLElement): readonly Box[] => {
  const field = button.closest('[data-field-block]');
  return field === null ? [] : [field.getBoundingClientRect()];
};

/**
 * The settings button of a field (in its block's tab) and the field's
 * settings, attached to the button: the attribute that it collects, the
 * attribute's input control, options, control settings and validation,
 * whether the field shows its validation hints, and Delete field. The control, options, settings and validation are
 * the attribute's, so a change here applies wherever the attribute is
 * collected; the note at the end says so, and names the other stages that use
 * it. Placed as an asset block's settings are (`BlockSettingsPopover`).
 */
export function FieldSettingsPopover({
  attributes,
  variable,
  update,
  remove,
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
  const [controlRefusal, setControlRefusal] = useState<string | undefined>();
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
  const controls = controlsForType(variable.type).map(({ value, label }) => ({
    value,
    label: intl.formatMessage(label),
  }));
  const options: unknown = Reflect.get(variable, 'options');
  const optionLabels = Array.isArray(options)
    ? options.flatMap((option) =>
        isRecord(option)
          ? [
              resolveTranslation(
                option.label,
                environment.localization,
                environment.locale,
              ).text,
            ]
          : [],
      )
    : [];
  // An attribute with a list of answers (a categorical or ordinal one, or a
  // Boolean one, whose dialog edits the labels of its two answers) has
  // options; a date or a number has only the settings of its control.
  const hasOptions =
    optionLabels.length > 0 ||
    isOptionType(variable.type) ||
    variable.type === 'boolean';
  const hasSettings =
    component !== undefined &&
    parameterShapeFor(variable.type, component) !== null;
  const typeLabel = variableTypeLabel(variable.type);

  // The field as the participant answers it, to try in the settings: its
  // question and hint in the language being edited, and the attribute's
  // control, options, settings and validation.
  const entry = environment.fields.find((field) => field.id === fieldId);
  const trialQuestion = entry?.prompt;
  const trialLabel: LocalizedString | undefined =
    environment.localization === undefined
      ? undefined
      : trialQuestion !== undefined &&
          !isBlankText(
            resolveTranslation(
              trialQuestion,
              environment.localization,
              environment.locale,
            ).text,
          )
        ? trialQuestion
        : localizedFromText(
            environment.localization,
            intl.formatMessage(fieldPreviewMessages.placeholderQuestion),
          );
  const trialDefinition =
    trialLabel === undefined
      ? undefined
      : fieldDefinitionOf(
          variableId,
          variable,
          showValidationHints,
          trialLabel,
        );
  const trialField =
    trialDefinition === undefined || entry?.hint === undefined
      ? trialDefinition
      : { ...trialDefinition, hint: entry.hint };
  const trialHeadingId = useId();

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
  const note: ReactNode[] = [
    intl.formatMessage(messages.sharedNote, { attribute: pill }),
  ];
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
            <UnconnectedField
              name={`${fieldId}-attribute`}
              component={VariablePickerField}
              label={intl.formatMessage(messages.attributeLabel)}
              hint={intl.formatMessage(messages.attributeHint)}
              groups={[attributeGroup]}
              unavailableDisplay={FIELD_PICKER_UNAVAILABLE_DISPLAY}
              onCreateOption={startCreate}
              {...(nameScope !== undefined && { nameScope })}
              value={variableId}
              onChange={(next) => {
                if (typeof next !== 'string' || next === variableId) {
                  return;
                }
                // The form's field for that attribute in another
                // language is this field from now on.
                const existing = fieldCollecting(environment.fields, next);
                update(
                  existing === undefined || existing.id === fieldId
                    ? { variable: next }
                    : { variable: next, fieldId: existing.id },
                );
              }}
            />
            {component === undefined ? (
              <p className="text-destructive mb-8 text-sm">
                {intl.formatMessage(messages.noInputControl)}
              </p>
            ) : (
              <UnconnectedField
                name={`${fieldId}-control`}
                component={SelectField}
                label={intl.formatMessage(messages.inputControlLabel)}
                hint={intl.formatMessage(messages.inputControlHint, {
                  variableType:
                    typeLabel === undefined
                      ? variable.type
                      : intl.formatMessage(typeLabel),
                  link: renderInputControlsLink,
                })}
                options={controls}
                value={component}
                {...(controlRefusal === undefined
                  ? {}
                  : { errors: [controlRefusal], showErrors: true })}
                onChange={(next) => {
                  if (typeof next !== 'string' || next === component) {
                    return;
                  }
                  setControlRefusal(undefined);
                  void (async () => {
                    const outcome = await stage.writes.setControl(
                      variableId,
                      next,
                    );
                    if (outcome.status === 'refused') {
                      setControlRefusal(outcome.message);
                    }
                  })();
                }}
              />
            )}
            {(hasOptions || hasSettings) && (
              <div className="mb-8 flex flex-col gap-2">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <h3 className="font-heading text-base font-bold">
                      {intl.formatMessage(
                        hasOptions
                          ? messages.optionsLabel
                          : messages.controlSettingsLabel,
                      )}
                    </h3>
                    {optionLabels.length > 0 && (
                      <p className="text-sm text-current/70">
                        {intl.formatMessage(messages.optionsHint)}
                      </p>
                    )}
                  </div>
                  <Button
                    size="sm"
                    variant="text"
                    icon={<Pencil aria-hidden />}
                    onClick={() => setOptionsOpen(true)}
                  >
                    {intl.formatMessage(
                      hasOptions
                        ? messages.editOptions
                        : messages.editControlSettings,
                    )}
                  </Button>
                </div>
                {optionLabels.length > 0 && (
                  <ul className="flex flex-wrap gap-2">
                    {optionLabels.map((label, index) => (
                      <li
                        // Labels can repeat while they are being written.
                        // oxlint-disable-next-line react/no-array-index-key
                        key={`${index}:${label}`}
                        className="bg-surface-1 rounded-full px-3 py-1 text-sm"
                      >
                        {label}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
            <CodebookVariableValidationSection
              subject={stage.subject}
              variableId={variableId}
            />
            <UnconnectedField
              name={`${fieldId}-validation-hints`}
              component={ToggleField}
              label={intl.formatMessage(messages.validationHintsLabel)}
              hint={intl.formatMessage(messages.validationHintsHint)}
              value={showValidationHints}
              onChange={(next) =>
                update({ showValidationHints: next === true })
              }
            />
            {trialField !== undefined &&
              environment.localization !== undefined && (
                <section aria-labelledby={trialHeadingId} className="mb-8">
                  <h3
                    id={trialHeadingId}
                    className="font-heading text-base font-bold"
                  >
                    {intl.formatMessage(fieldPreviewMessages.title)}
                  </h3>
                  <p className="text-sm text-current/70">
                    {intl.formatMessage(fieldPreviewMessages.description)}
                  </p>
                  <ThemedRegion theme="interview" className="mt-3 rounded-lg">
                    <Surface noContainer spacing="sm" shadow="none">
                      <FieldTrial
                        subject={stage.subject}
                        field={trialField}
                        identity={variableId}
                        localization={environment.localization}
                        locale={environment.locale}
                      />
                    </Surface>
                  </ThemedRegion>
                </section>
              )}
            <Alert variant="info" density="compact">
              <AlertDescription>{note}</AlertDescription>
            </Alert>
            <div className="flex justify-end">
              <BlockDeleteButton
                onClick={remove}
                // The last of the settings: Tab goes back to the field rather
                // than on to the page behind them.
                onKeyDown={(event) => {
                  if (event.key !== 'Tab' || event.shiftKey) return;
                  event.preventDefault();
                  select();
                }}
              >
                {intl.formatMessage(messages.deleteField)}
              </BlockDeleteButton>
            </div>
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
