import { expect, type Locator } from '@playwright/test';

// The fields that only a One-to-Many Dyad Census prompt has
// (`@codaco/protocol-builder`'s `OneToManyDyadCensusPromptsSection.tsx`),
// inside the prompt's row dialog. "Which end of each edge is the focal node?"
// is a radio group shown only for a directed edge type. "Focal node types"
// and "Listed node types" are groups of tick boxes, one for each of the
// stage's node types, shown only on a stage with several node types; a type
// that cannot be used at that end is disabled. As in the subject picker, each
// tick box and radio is `sr-only` inside the `<label>` that the researcher
// clicks. "Repeated pairs" is a yes/no field shown only when a pair of nodes
// can come up twice; its two answers are cards with the radio role, clicked
// directly.

type End = 'focal' | 'listed';

const END_LABELS: Record<End, string> = {
  focal: 'Focal node types',
  listed: 'Listed node types',
};

export const nodeTypesAt = (dialog: Locator, end: End): Locator =>
  dialog.getByRole('group', { name: END_LABELS[end], exact: true });

export const focalRoleSetting = (dialog: Locator): Locator =>
  dialog.getByRole('radiogroup', {
    name: 'Which end of each edge is the focal node?',
    exact: true,
  });

const ROLE_LABELS = {
  source: 'The source',
  target: 'The target',
} as const;

export const focalRoleChoice = (
  dialog: Locator,
  role: keyof typeof ROLE_LABELS,
): Locator =>
  focalRoleSetting(dialog).getByRole('radio', {
    name: ROLE_LABELS[role],
    exact: true,
  });

/**
 * Ticks exactly the named node types at one end of the prompt's edges. A
 * disabled tick box is left alone; naming one fails the check below.
 */
export async function setNodeTypesAt(
  dialog: Locator,
  end: End,
  names: readonly string[],
): Promise<void> {
  const boxes = nodeTypesAt(dialog, end).getByRole('checkbox');
  for (const box of await boxes.all()) {
    const name = (await box.getAttribute('aria-label')) ?? '';
    const wanted = names.includes(name);
    if ((await box.isChecked()) !== wanted && (await box.isEnabled())) {
      await box.locator('xpath=ancestor::label[1]').click();
    }
    if (wanted) await expect(box).toBeChecked();
    else await expect(box).not.toBeChecked();
  }
}

export async function chooseFocalRole(
  dialog: Locator,
  role: keyof typeof ROLE_LABELS,
): Promise<void> {
  const choice = focalRoleChoice(dialog, role);
  await choice.locator('xpath=ancestor::label[1]').click();
  await expect(choice).toBeChecked();
}

export const repeatedPairsSetting = (dialog: Locator): Locator =>
  dialog.getByRole('radiogroup', { name: 'Repeated pairs', exact: true });

const REPEATED_PAIRS_LABELS = {
  once: 'Ask about each pair once. A node that has been shown is no longer listed.',
  twice:
    'Ask about each pair twice. The answers that the participant gave earlier are already selected.',
} as const;

export const repeatedPairsChoice = (
  dialog: Locator,
  choice: keyof typeof REPEATED_PAIRS_LABELS,
): Locator =>
  repeatedPairsSetting(dialog).getByRole('radio', {
    name: REPEATED_PAIRS_LABELS[choice],
    exact: true,
  });

export async function chooseRepeatedPairs(
  dialog: Locator,
  choice: keyof typeof REPEATED_PAIRS_LABELS,
): Promise<void> {
  const option = repeatedPairsChoice(dialog, choice);
  await option.click();
  await expect(option).toHaveAttribute('aria-checked', 'true');
}
