import { type ReactNode, useMemo } from 'react';

import { useAppIntl } from '@codaco/app-i18n/react';
import Field from '@codaco/fresco-ui/form/Field/Field';
import UnconnectedField from '@codaco/fresco-ui/form/Field/UnconnectedField';
import Section from '@codaco/fresco-ui/Section';

import { variableValuesMessages } from '../codebook/codebookMessages.ts';
import type { LockedOptionList } from '../codebook/variableRoles.ts';
import type { OptionExportColumns } from '../form/arrayFields/cellRules.ts';
import type {
  OptionsRowChoice,
  OptionValue,
} from '../form/arrayFields/Option.tsx';
import Options, { optionsValidationFor } from '../form/arrayFields/Options.tsx';
import { useProtocolLocalization } from '../localization/ProtocolLocalization.tsx';
import LockedOptions from './LockedOptions.tsx';

/**
 * The options of a categorical or an ordinal attribute: the one section in
 * which they are listed and edited, whichever editor it is mounted in. Without a
 * `description`, it says that they are what a participant can choose.
 */
function OptionsSectionFrame({
  description,
  children,
}: Readonly<{ description?: string; children: ReactNode }>) {
  const intl = useAppIntl();
  return (
    <Section
      title={intl.formatMessage(variableValuesMessages.optionsLabel)}
      description={
        description ?? intl.formatMessage(variableValuesMessages.optionsHint)
      }
    >
      {children}
    </Section>
  );
}

/** What the list is called and says, whichever form keeps its value. */
function useOptionsFieldProps() {
  const intl = useAppIntl();
  return {
    component: Options,
    // The section carries the visible title, so the list's own name is said
    // only to a screen reader.
    label: intl.formatMessage(variableValuesMessages.optionsLabel),
    labelHidden: true,
    addButtonLabel: intl.formatMessage(variableValuesMessages.addOption),
  };
}

/** The options as a field of the form around the section. */
export function OptionsFieldSection({
  name,
  initialValue,
  readOnly,
  exportColumns,
  description,
}: Readonly<{
  name: string;
  initialValue?: OptionValue[];
  readOnly: boolean;
  /** Where each option would be exported (see `OptionExportColumns`). */
  exportColumns?: OptionExportColumns;
  /** What the options are for, where no participant chooses one of them. */
  description?: string;
}>) {
  const localization = useProtocolLocalization();
  const rules = useMemo(
    () => optionsValidationFor(exportColumns, localization),
    [exportColumns, localization],
  );
  return (
    <OptionsSectionFrame description={description}>
      <Field<typeof Options>
        {...useOptionsFieldProps()}
        name={name}
        initialValue={initialValue}
        readOnly={readOnly}
        exportColumns={exportColumns}
        {...rules}
      />
    </OptionsSectionFrame>
  );
}

/**
 * The options of a draft that the editor around the section keeps itself, and
 * judges when it is saved: `errors` is what the last save refused.
 */
export function OptionsDraftSection({
  name,
  value,
  onChange,
  errors,
  readOnly,
  rowChoice,
}: Readonly<{
  name: string;
  value: OptionValue[];
  onChange: (options: OptionValue[]) => void;
  errors: string[];
  readOnly: boolean;
  rowChoice?: OptionsRowChoice;
}>) {
  const refused = errors.length > 0;
  return (
    <OptionsSectionFrame>
      <UnconnectedField
        {...useOptionsFieldProps()}
        name={name}
        value={value}
        onChange={(options: OptionValue[] | undefined) =>
          onChange(options ?? [])
        }
        readOnly={readOnly}
        rowChoice={rowChoice}
        saveRefused={refused}
        aria-invalid={refused}
        errors={errors}
        showErrors={refused}
      />
    </OptionsSectionFrame>
  );
}

/** Options that are shown and cannot be changed here, with the reason. */
export function LockedOptionsSection({
  options,
  caption,
}: Readonly<{ options: LockedOptionList; caption?: string }>) {
  return (
    <OptionsSectionFrame>
      <LockedOptions options={options} caption={caption} />
    </OptionsSectionFrame>
  );
}
