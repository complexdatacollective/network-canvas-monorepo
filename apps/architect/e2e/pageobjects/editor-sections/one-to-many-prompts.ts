import { expect, type Locator } from '@playwright/test';

import { tickExactly } from './dyad-census-prompts.js';

// The fields that only a One-to-Many Dyad Census prompt has
// (`@codaco/protocol-builder`'s `OneToManyDyadCensusPromptsSection.tsx`),
// inside the prompt's row dialog. "Is the focal node the source or the target?"
// is a radio group shown only for a directed edge type. "Focal node types"
// and "Listed node types" are groups of tick boxes, one for each node type in
// the codebook, shown only once the prompt has an edge type; a type that
// cannot be used at that end is marked `aria-disabled` while it is unticked.
// A new prompt starts with the node
// types of the prompt before it. As in the
// subject picker, each tick box and radio is `sr-only` inside the `<label>`
// that the researcher clicks. "Repeated pairs" is a yes/no field shown only when a pair of nodes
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
    name: 'Is the focal node the source or the target?',
    exact: true,
  });

const ROLE_LABELS = {
  source: 'The Source',
  target: 'The Target',
} as const;

export const focalRoleChoice = (
  dialog: Locator,
  role: keyof typeof ROLE_LABELS,
): Locator =>
  focalRoleSetting(dialog).getByRole('radio', {
    name: ROLE_LABELS[role],
    exact: true,
  });

/** Ticks exactly the named node types at one end of the prompt's edges. */
export async function setNodeTypesAt(
  dialog: Locator,
  end: End,
  names: readonly string[],
): Promise<void> {
  await tickExactly(nodeTypesAt(dialog, end), names);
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
