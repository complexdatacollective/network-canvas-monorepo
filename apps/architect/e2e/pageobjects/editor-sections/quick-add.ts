import { expect } from '@playwright/test';

import { type StageEditor } from '../stage-editor.js';
import { chooseOrCreateAttribute } from './variables.js';

// The quick-add section (`@codaco/protocol-builder`'s
// `editors/name-generator-quick-add/sections/QuickAddSection.tsx`, `Quick add`)
// holds one field, `quickAdd`, labelled "Select an attribute" and rendered by
// `VariablePickerField`. Facts read from that source:
// - The picker is a trigger opening the attribute popup over the node type's
//   attributes, of which only the TEXT ones can be chosen (the rest are
//   listed under "Not available here"); because this section passes
//   `onCreateOption`, the popup also offers to create one under whatever is
//   typed into its search box.
// - So this selects when the type already has the attribute and creates only
//   when it does not — a second quick-add stage on the same node type points
//   at the attribute the first one made, and asking the codebook for a name it
//   already holds is refused as a duplicate.
// - Creating writes `{ name, type: 'text', validation: { required: true } }`
//   into the codebook and selects the new attribute
//   (`createQuickAddAttribute`). The requirement is deliberate — quick add's
//   attribute is the only thing the participant gave.
// - Once an attribute is chosen, the section shows a nested "Validation"
//   section with that attribute's own rules
//   (`codebook/validation/CodebookVariableValidationSection.tsx`),
//   switched on when the attribute has rules, as a created one does, with
//   one checkbox for each rule. A change is part of the stage's
//   draft, saved with the stage and dropped if the stage is discarded. That
//   is what `clearRequiredValidation` uses.
export async function selectOrCreateQuickAddVariable(
  editor: StageEditor,
  variableName: string,
  options: { clearRequiredValidation?: boolean } = {},
): Promise<void> {
  // Scoped to the field: a prompt dialog's attribute stamps render a picker of
  // their own, and so does the codebook surface.
  const picker = editor.field('quickAdd');
  // Which also asserts that the FIELD holds it, not merely the codebook: a
  // create that landed while the section had moved on answers
  // `{ status: 'unassigned' }`, which leaves the trigger on its placeholder.
  await chooseOrCreateAttribute(picker, variableName);

  if (options.clearRequiredValidation !== true) return;
  const required = editor
    .section('Quick add configuration')
    .getByRole('region', { name: 'Validation', exact: true })
    .getByRole('checkbox', { name: 'Required answer', exact: true });
  // The attribute that this stage has just created requires an answer, so the
  // rule starts checked; one click clears it. Asserted rather than assumed,
  // because a click on an unchecked rule would add the rule instead.
  await expect(required).toBeChecked();
  await required.click();
  await expect(required).not.toBeChecked();
}
