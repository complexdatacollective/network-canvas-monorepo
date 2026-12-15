import { expect, type Locator } from '@playwright/test';

// The fields that a Dyad Census and a Tie-Strength Census prompt share
// (`@codaco/protocol-builder`'s `DyadCensusPromptsSection.tsx` and
// `TieStrengthCensusPromptsSection.tsx`), inside the prompt's row dialog.
//
// "Node types" is a group of tick boxes, one for each node type in the
// codebook. A type that the prompt's edge type cannot connect is faded and
// marked `aria-disabled` while it is unticked, and the reason is the tick
// box's description. A new prompt starts with the
// node types of the prompt before it; the first prompt starts with the
// codebook's only node type, or with none when the codebook has several. As
// in the stage subject picker, each tick box is `sr-only` inside the
// `<label>` that the researcher clicks.
//
// The diagram (`DyadCensusPairs.tsx`) is a list with one item for each pair of
// the prompt's node types. Each item starts with a sentence for screen
// readers that says how many questions the pair gets and in which direction,
// which is what these helpers read.

export const promptNodeTypes = (dialog: Locator): Locator =>
  dialog.getByRole('group', { name: 'Node types', exact: true });

/**
 * Ticks exactly the named node types in a group of node type tick boxes. A
 * tick box marked `aria-disabled` is left alone; naming one fails the check
 * below. The
 * group and each named tick box must be on screen, so that a group that has
 * not appeared yet fails here instead of ticking nothing.
 */
export async function tickExactly(
  group: Locator,
  names: readonly string[],
): Promise<void> {
  await expect(group).toBeVisible();
  for (const name of names) {
    await expect(
      group.getByRole('checkbox', { name, exact: true }),
    ).toHaveCount(1);
  }
  const boxes = group.getByRole('checkbox');
  for (const box of await boxes.all()) {
    const name = (await box.getAttribute('aria-label')) ?? '';
    const wanted = names.includes(name);
    const unavailable = (await box.getAttribute('aria-disabled')) === 'true';
    if ((await box.isChecked()) !== wanted && !unavailable) {
      await box.locator('xpath=ancestor::label[1]').click();
    }
    if (wanted) await expect(box).toBeChecked();
    else await expect(box).not.toBeChecked();
  }
}

/** Ticks exactly the named node types of a Dyad or Tie-Strength prompt. */
export async function setPromptNodeTypes(
  dialog: Locator,
  names: readonly string[],
): Promise<void> {
  await tickExactly(promptNodeTypes(dialog), names);
}

const censusPairs = (dialog: Locator): Locator =>
  dialog.getByRole('list', {
    name: 'Pairs that the participant is asked about',
    exact: true,
  });

/** Checks the diagram's rows, in order, against the sentences for each pair. */
export async function expectCensusPairs(
  dialog: Locator,
  sentences: readonly string[],
): Promise<void> {
  const rows = censusPairs(dialog).getByRole('listitem');
  await expect(rows).toHaveCount(sentences.length);
  for (const [index, sentence] of sentences.entries()) {
    await expect(rows.nth(index)).toContainText(sentence);
  }
}
