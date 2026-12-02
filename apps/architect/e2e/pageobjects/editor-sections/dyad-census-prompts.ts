import { expect, type Locator } from '@playwright/test';

// The diagram of a Dyad Census prompt (`@codaco/protocol-builder`'s
// `DyadCensusPairs.tsx`), inside the prompt's row dialog. It is a list with
// one item for each pair of the stage's node types. Each item starts with a
// sentence for screen readers that says how many questions the pair gets and
// in which direction, which is what these helpers read.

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
