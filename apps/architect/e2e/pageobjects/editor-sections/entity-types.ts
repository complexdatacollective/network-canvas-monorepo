import { expect, type Page } from '@playwright/test';

import { chooseAttribute } from './variables.js';

// The subject picker (`@codaco/protocol-builder`'s `SubjectSection`, through
// `EntityTypePickerField`) backs every stage's `subject` field. On a stage
// with one type, each existing type renders as a radio whose accessible name
// is the type's own label — the picker's own story locates one that way
// (`EntityTypePickerField.stories.tsx`:
// `getByRole('radio', { name: 'family member' })`) — inside a radiogroup named
// "Select a node type" or "Edge type", which is what tells the two apart on a stage
// that has both. A stage that can show several node types, such as the
// Sociogram, renders a tick box per type instead, inside a group named
// "Node types"; choosing a type there ticks it and leaves the others ticked.
//
// "Create new" (or "Create new edge type") opens the package's `CodebookEntityEditor`,
// whose name field is labelled "{Node|Edge} type name", whose icon is a
// searchable combobox named "Icon" inside its "Node appearance" group, and
// whose submit reads "Save entity" from the dialog's footer.
async function selectOrCreateEntityType(
  page: Page,
  entityType: 'node' | 'edge',
  name: string,
  opts: { icon?: string } = {},
): Promise<void> {
  const entityLabel = entityType === 'node' ? 'Node' : 'Edge';
  const picker = page.getByRole('radiogroup', {
    name: entityType === 'node' ? 'Select a node type' : 'Edge type',
    exact: true,
  });
  // `exact: true`: without it the default substring match means selecting a
  // type named "Person" would also match an existing "Personnel" pill and
  // `.first()` would silently click the wrong one instead of falling through
  // to creation.
  const existing = picker.getByRole('radio', { name, exact: true });
  if (await existing.count()) {
    const choice = existing.first();
    // The radio itself is `sr-only` inside its own `<label>`, which is the
    // chip the researcher sees and clicks; the checked state is still read
    // from the control.
    const chip = choice.locator('xpath=ancestor::label[1]');
    await chip.click();
    await confirmSubjectChange(page, entityType);
    try {
      await expect(choice).toBeChecked({ timeout: 2_000 });
    } catch {
      // A stage transition can remount the controlled radio group while the
      // click is in flight. Retry the same semantic choice once, then require
      // the form-controlled checked state before driving dependent fields.
      await chip.click();
      await confirmSubjectChange(page, entityType);
      await expect(choice).toBeChecked();
    }
    return;
  }
  if (entityType === 'node') {
    const ticked = page
      .getByRole('group', { name: 'Node types', exact: true })
      .getByRole('checkbox', { name, exact: true });
    if (await ticked.count()) {
      const box = ticked.first();
      if (!(await box.isChecked())) {
        // As with the radio, the tick box is `sr-only` inside the label that
        // the researcher clicks.
        await box.locator('xpath=ancestor::label[1]').click();
        await confirmSubjectChange(page, entityType);
      }
      await expect(box).toBeChecked();
      return;
    }
  }
  await page
    .getByRole('button', {
      name: entityType === 'node' ? 'Create new' : 'Create new edge type',
      exact: true,
    })
    .click();
  const dialog = page.getByRole('dialog', {
    name: `Create new ${entityType} type`,
    exact: true,
  });
  await dialog
    .getByRole('textbox', { name: `${entityLabel} type name` })
    .fill(name);
  if (opts.icon) {
    // The icon is picked from the icons themselves, so the name is typed into
    // the picker's SEARCH and the match is clicked. The popup portals out of
    // the dialog, so its options are looked up on the page.
    await dialog.getByRole('combobox', { name: 'Icon' }).click();
    await page.getByPlaceholder('Search icons…').fill(opts.icon);
    await page
      .getByRole('option', { name: opts.icon, exact: true })
      .first()
      .click();
    await expect(dialog.getByRole('combobox', { name: 'Icon' })).toHaveText(
      new RegExp(opts.icon),
    );
  }
  await dialog.getByRole('button', { name: 'Save entity' }).click();
  // Answered BEFORE the dialog is waited out: a type created here is chosen
  // for the stage as it is created, so the stage's own question about what
  // that choice removes opens over this dialog and holds it open.
  await confirmSubjectChange(page, entityType);
  // Waited out on the DIALOG rather than on the submit control: the editor
  // renames that control while the codebook write is in flight, so a wait on
  // its name would come back before the type existed.
  await dialog.waitFor({ state: 'detached' });
}

/**
 * The stage asks before it takes a subject away from everything configured
 * under it, and a stage with nothing configured yet asks nothing at all — so
 * this answers the question when it is put and does nothing when it is not.
 */
async function confirmSubjectChange(
  page: Page,
  entityType: 'node' | 'edge',
): Promise<void> {
  for (const label of [
    `Choose the ${entityType} type`,
    `Change the ${entityType} type`,
  ]) {
    const confirm = page.getByRole('button', { name: label, exact: true });
    if (await confirm.count()) {
      await confirm.click();
      await confirm.waitFor({ state: 'detached' });
      return;
    }
  }
}

export async function selectOrCreateNodeType(
  page: Page,
  name: string,
  opts: { icon?: string } = {},
): Promise<void> {
  await selectOrCreateEntityType(page, 'node', name, opts);
}

export async function selectOrCreateEdgeType(
  page: Page,
  name: string,
): Promise<void> {
  await selectOrCreateEntityType(page, 'edge', name);
}

/**
 * Makes the held node type draw itself as a different shape depending on one
 * of its attributes.
 *
 * The mapping lives in the same dialog the type's name and colour do
 * (`@codaco/protocol-builder`'s `CodebookEntityEditor`, "Node appearance"), is
 * switched on by the "Map attribute to shape" toggle, and follows one
 * attribute chosen through the shared attribute picker (`chooseAttribute`,
 * which finds the picker's popup on the page rather than inside this dialog,
 * and takes only an attribute the popup lists as one that can be chosen).
 * Saving writes the codebook section immediately; it is not part of the
 * stage's own save.
 */
export async function mapNodeShapeToAttribute(
  page: Page,
  options: {
    attribute: string;
    /** One value label of that attribute, and the shape it is drawn as. */
    shapes: { value: string; shape: string }[];
  },
): Promise<void> {
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  const dialog = page.getByRole('dialog', {
    name: 'Edit this node type',
    exact: true,
  });
  await dialog.getByRole('switch', { name: 'Map attribute to shape' }).click();
  await chooseAttribute(
    dialog.locator('[data-field-name="shape-mapping-attribute"]'),
    options.attribute,
  );
  for (const { value, shape } of options.shapes) {
    // A radio group of node swatches, as Architect had it — not a select. The
    // group is named for the answer it maps; each swatch is named for the
    // shape it offers.
    await dialog
      .getByRole('radiogroup', { name: value, exact: true })
      .getByRole('radio', { name: `Select shape ${shape}`, exact: true })
      .click();
  }
  await dialog.getByRole('button', { name: 'Save entity' }).click();
  await dialog.waitFor({ state: 'detached' });
}
