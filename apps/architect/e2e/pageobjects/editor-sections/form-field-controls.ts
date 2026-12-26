import { expect, type Locator } from '@playwright/test';

// Form field settings controls shared by the stage-editor specs. Drives
// `@codaco/protocol-builder`'s `FieldSettings`, in the field's popover.

/**
 * The rules that a participant's answer has to satisfy, for the attribute
 * that the given field settings collect: the "Validation" section of the
 * settings (`CodebookVariableValidationSection`).
 *
 * The section is switched on when the attribute has rules, and this switches
 * it on when it has none. It has one checkbox for each rule; a rule that
 * takes a value has its box beside the checkbox. The rules belong to the
 * CODEBOOK attribute, and each change that can be saved is written to the
 * stage's draft of it as the researcher makes it. The section is drawn only
 * for an attribute that exists.
 */
export async function validationSection(dialog: Locator): Promise<Locator> {
  const rules = dialog.getByRole('region', { name: 'Validation', exact: true });
  const toggle = rules.getByRole('switch', { name: 'Validation', exact: true });
  await expect(toggle).toBeVisible();
  if ((await toggle.getAttribute('aria-checked')) !== 'true') {
    await toggle.click();
  }
  await expect(toggle).toBeChecked();
  return rules;
}
