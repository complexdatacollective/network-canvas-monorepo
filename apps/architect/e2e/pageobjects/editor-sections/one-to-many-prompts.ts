import { expect, type Locator } from '@playwright/test';

// The fields that only a One-to-Many Dyad Census prompt has
// (`@codaco/protocol-builder`'s `OneToManyDyadCensusPromptsSection.tsx`),
// inside the prompt's row dialog. "Focal node types" is a group of tick boxes,
// one for each of the stage's node types, and is shown only on a stage with
// several node types. "Edges created on this prompt" is a radio group shown
// only for a directed edge type that lets a focal node type be at either end
// of an edge. As in the subject picker, each tick box and radio is `sr-only`
// inside the `<label>` that the researcher clicks. "Nodes that have already
// been the focal node" is a yes/no field shown only when a later turn could
// ask about an edge that an earlier turn asked about; its two answers are
// cards with the radio role, clicked directly.

export const focalNodeTypes = (dialog: Locator): Locator =>
  dialog.getByRole('group', { name: 'Focal node types', exact: true });

export const edgeDirection = (dialog: Locator): Locator =>
  dialog.getByRole('radiogroup', {
    name: 'Edges created on this prompt',
    exact: true,
  });

const DIRECTION_LABELS = {
  fromFocal: 'From the focal node to the listed nodes',
  toFocal: 'From the listed nodes to the focal node',
} as const;

export const directionChoice = (
  dialog: Locator,
  direction: keyof typeof DIRECTION_LABELS,
): Locator =>
  edgeDirection(dialog).getByRole('radio', {
    name: DIRECTION_LABELS[direction],
    exact: true,
  });

/** Ticks exactly the named node types as the prompt's focal node types. */
export async function setFocalNodeTypes(
  dialog: Locator,
  names: readonly string[],
): Promise<void> {
  const boxes = focalNodeTypes(dialog).getByRole('checkbox');
  for (const box of await boxes.all()) {
    const name = (await box.getAttribute('aria-label')) ?? '';
    const wanted = names.includes(name);
    if ((await box.isChecked()) !== wanted) {
      await box.locator('xpath=ancestor::label[1]').click();
    }
    if (wanted) await expect(box).toBeChecked();
    else await expect(box).not.toBeChecked();
  }
}

export async function chooseEdgeDirection(
  dialog: Locator,
  direction: keyof typeof DIRECTION_LABELS,
): Promise<void> {
  const choice = directionChoice(dialog, direction);
  await choice.locator('xpath=ancestor::label[1]').click();
  await expect(choice).toBeChecked();
}

export const removalSetting = (dialog: Locator): Locator =>
  dialog.getByRole('radiogroup', {
    name: 'Nodes that have already been the focal node',
    exact: true,
  });

const REMOVAL_LABELS = {
  remove: 'Remove them from the list',
  keep: 'Keep them in the list',
} as const;

export const removalChoice = (
  dialog: Locator,
  choice: keyof typeof REMOVAL_LABELS,
): Locator =>
  removalSetting(dialog).getByRole('radio', {
    name: REMOVAL_LABELS[choice],
    exact: true,
  });

export async function chooseRemoval(
  dialog: Locator,
  choice: keyof typeof REMOVAL_LABELS,
): Promise<void> {
  const option = removalChoice(dialog, choice);
  await option.click();
  await expect(option).toHaveAttribute('aria-checked', 'true');
}
