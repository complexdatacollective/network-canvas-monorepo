import { type Locator, type Page } from '@playwright/test';

import {
  readAnnouncements,
  recordAnnouncements,
} from '@codaco/e2e-helpers/announcements';
import { withSuppliedWording } from '@codaco/interview/supplied-wording';
import {
  createProtocolObjectId,
  type CurrentProtocol,
} from '@codaco/protocol-validation';

import { expect, gotoProtocol, test } from '../fixtures/architect-test.js';
import { emptyProtocol } from '../fixtures/seed.js';
import { loadAllInterfacesFixture } from '../helpers/load-fixture.js';
import { readProtocolJson, settleAfterRefusal } from '../helpers/read-store.js';
import { acknowledgeRefusal } from '../helpers/refusal.js';
import { anyNodeOfFirstType } from '../helpers/skip-logic.js';
import { StageEditor } from '../pageobjects/stage-editor.js';
import { StagesMap } from '../pageobjects/stages-map.js';
import { Toolbar } from '../pageobjects/toolbar.js';

type Stage = CurrentProtocol['stages'][number];

const labelsOf = (stages: readonly Stage[]) => stages.map(({ label }) => label);

const readLabels = async (page: Page) =>
  labelsOf((await readProtocolJson(page)).stages);

const firstThree = ([first, second, third]: readonly Stage[]) => {
  if (!first || !second || !third) {
    throw new Error('fixture needs at least three stages');
  }
  return [first, second, third] as const;
};

/** The finish stage of the fixture, and the stage before it. */
const lastTwo = (stages: readonly Stage[]) => {
  const [beforeFinish, finish] = stages.slice(-2);
  if (!beforeFinish || finish?.type !== 'FinishSession') {
    throw new Error('fixture does not end at a FinishSession stage');
  }
  return { beforeFinish, finish };
};

/** The first stage skips to the second one when its rule applies. */
const withSkipToSecondStage = () => {
  const { protocol, assets } = loadAllInterfacesFixture();
  const [source, destination, other] = firstThree(protocol.stages);
  source.skipLogic = {
    action: 'SKIP',
    filter: anyNodeOfFirstType(protocol),
    destination: { type: 'stage', stageId: destination.id },
  };
  return { protocol, assets, source, destination, other };
};

// The edit that `settleAfterRefusal` waits for. The description is above the
// map and is saved on blur, and no test here reads it.
const editDescription = (page: Page) => async (token: string) => {
  const description = page.getByRole('textbox', {
    name: 'Protocol description',
  });
  await description.fill(token);
  await description.blur();
};

/**
 * Presses Tab until `target` has the focus. `locator.focus()` would also reach
 * an element that is not in the tab order.
 */
async function tabUntilFocused(
  page: Page,
  target: Locator,
  limit = 40,
): Promise<void> {
  for (let index = 0; index < limit; index += 1) {
    await page.keyboard.press('Tab');
    if (
      await target.evaluate((element) => element === document.activeElement)
    ) {
      return;
    }
  }
  throw new Error(
    `Tab never reached the expected control within ${limit} stops`,
  );
}

test('shows the stages in the order of the protocol', async ({
  architectPage,
  seed,
}) => {
  const { protocol, assets } = loadAllInterfacesFixture();
  expect(protocol.stages.length).toBeGreaterThan(0);
  await seed(protocol, { name: 'All Interfaces', assets });
  await gotoProtocol(architectPage);

  const map = new StagesMap(architectPage);
  await map.expectStages(labelsOf(protocol.stages));
});

test('shows skip logic as a decision point that leads to it', async ({
  architectPage,
  seed,
}) => {
  const { protocol, assets, source, destination } = withSkipToSecondStage();
  await seed(protocol, { name: 'All Interfaces', assets });
  await gotoProtocol(architectPage);

  const map = new StagesMap(architectPage);
  await map.waitUntilRevealed();
  const decision = map.decision(source.label);
  await expect(decision).toHaveAccessibleDescription(
    new RegExp(
      `^Skips to “${destination.label}” when .+ Otherwise, continues to “${source.label}”\\.$`,
      'u',
    ),
  );
  await expect(map.card(source.label)).toHaveAccessibleDescription(
    /^Skipped when /u,
  );
  // Only the stage with skip logic has one.
  await expect(
    map.region.getByRole('button', { name: /^Skip logic of “/u }),
  ).toHaveCount(1);

  const decisionBox = await decision.boundingBox();
  const cardBox = await map.card(source.label).boundingBox();
  if (!decisionBox || !cardBox) throw new Error('the map has no boxes');
  expect(decisionBox.y + decisionBox.height).toBeLessThan(cardBox.y);

  await decision.click();
  await architectPage.waitForURL(
    new RegExp(`/protocol/stage/${source.id}#skip-logic$`),
  );
});

test('has one tab stop, and the arrow keys follow the path', async ({
  architectPage,
  seed,
}) => {
  const { protocol, assets } = loadAllInterfacesFixture();
  const [first, second] = firstThree(protocol.stages);
  await seed(protocol, { name: 'All Interfaces', assets });
  await gotoProtocol(architectPage);

  const map = new StagesMap(architectPage);
  await map.waitUntilRevealed();
  await tabUntilFocused(architectPage, map.card(first.label));

  await architectPage.keyboard.press('ArrowDown');
  await expect(map.addAfter(first.label)).toBeFocused();
  await architectPage.keyboard.press('ArrowDown');
  await expect(map.card(second.label)).toBeFocused();
  await architectPage.keyboard.press('ArrowUp');
  await expect(map.addAfter(first.label)).toBeFocused();

  await architectPage.keyboard.press('End');
  await expect(map.card(lastTwo(protocol.stages).finish.label)).toBeFocused();
  await architectPage.keyboard.press('Home');
  await expect(map.card(first.label)).toBeFocused();

  // Only the menu button of the same card comes after it.
  await architectPage.keyboard.press('Tab');
  await expect(map.menuButton(first.label)).toBeFocused();
  await architectPage.keyboard.press('Tab');
  expect(
    await map.region.evaluate((region) =>
      region.contains(document.activeElement),
    ),
  ).toBe(false);
});

test('moves a stage by dragging it', async ({ architectPage, seed }) => {
  const { protocol, assets } = loadAllInterfacesFixture();
  const [first, second, third] = firstThree(protocol.stages);
  await seed(protocol, { name: 'All Interfaces', assets });
  await gotoProtocol(architectPage);

  const map = new StagesMap(architectPage);
  await map.drag(first.label, `Between “${second.label}” and “${third.label}”`);

  const expected = [
    second.label,
    first.label,
    ...labelsOf(protocol.stages.slice(2)),
  ];
  await expect.poll(() => readLabels(architectPage)).toEqual(expected);
  await map.expectStages(expected);

  // The end of the drag must not open the stage, and must not keep the
  // keyboard from opening it afterwards.
  await expect(architectPage).toHaveURL(/\/protocol$/);
  await map.card(first.label).press('Enter');
  await architectPage.waitForURL(new RegExp(`/protocol/stage/${first.id}$`));
});

test('refuses to drop a stage after the stage that ends the interview', async ({
  architectPage,
  seed,
}) => {
  const { protocol, assets } = loadAllInterfacesFixture();
  const { beforeFinish, finish } = lastTwo(protocol.stages);
  await seed(protocol, { name: 'All Interfaces', assets });
  await gotoProtocol(architectPage);

  const map = new StagesMap(architectPage);
  await map.dropAfterLast(beforeFinish.label, finish.label);
  await expect(
    architectPage.getByRole('dialog', {
      name: `“${beforeFinish.label}” cannot go there`,
    }),
  ).toContainText(
    'The stages that end the interview have to stay together after all other stages.',
  );

  await settleAfterRefusal(architectPage, editDescription(architectPage));
  expect(await readLabels(architectPage)).toEqual(labelsOf(protocol.stages));
  await map.expectStages(labelsOf(protocol.stages));
});

test('refuses to drop the destination of skip logic before the stage that skips to it', async ({
  architectPage,
  seed,
}) => {
  const { protocol, assets, source, destination } = withSkipToSecondStage();
  await seed(protocol, { name: 'All Interfaces', assets });
  await gotoProtocol(architectPage);

  const map = new StagesMap(architectPage);
  await map.dropBeforeDecision(destination.label, source.label);
  await expect(
    architectPage.getByRole('dialog', {
      name: `“${destination.label}” cannot go there`,
    }),
  ).toContainText(
    `“${destination.label}” has to stay after “${source.label}”, because “${source.label}” skips to it.`,
  );

  await settleAfterRefusal(architectPage, editDescription(architectPage));
  expect(await readLabels(architectPage)).toEqual(labelsOf(protocol.stages));
  await map.expectStages(labelsOf(protocol.stages));
});

test('inserts a new Information stage at the chosen place', async ({
  architectPage,
  seed,
}) => {
  const { protocol, assets } = loadAllInterfacesFixture();
  const [first, ...rest] = protocol.stages;
  if (!first) throw new Error('fixture has no stages');
  await seed(protocol, { name: 'All Interfaces', assets });
  await gotoProtocol(architectPage);

  const map = new StagesMap(architectPage);
  await map.addAfter(first.label).press('Enter');
  await map.chooseInterface('Information');
  await architectPage.waitForURL(
    /\/protocol\/stage\/new\?type=Information&insertAtIndex=1$/,
  );

  // The heading says which stage this is, so it gets the focus and not the
  // field with the name, which is already filled in.
  await expect(architectPage.getByRole('heading', { level: 1 })).toBeFocused();
  const editor = new StageEditor(architectPage);
  await editor.setStageName('Inserted Info Stage');
  // Real keystrokes: `fill` bypasses the input handling of the text editor.
  await editor.richText().click();
  await editor.richText().pressSequentially('Minimal content.');
  await editor.save();

  const expected = [first.label, 'Inserted Info Stage', ...labelsOf(rest)];
  await expect.poll(() => readLabels(architectPage)).toEqual(expected);
  await map.expectStages(expected);
});

test('adds a stage before the stage that ends the interview, and none after it', async ({
  architectPage,
  seed,
}) => {
  const { protocol, assets } = loadAllInterfacesFixture();
  const { beforeFinish, finish } = lastTwo(protocol.stages);
  await seed(protocol, { name: 'All Interfaces', assets });
  await gotoProtocol(architectPage);

  const map = new StagesMap(architectPage);
  // One at the start, and one after each stage except the finish stage.
  await expect(map.addButtons()).toHaveCount(protocol.stages.length);
  await expect(map.addAfter(finish.label)).toHaveCount(0);

  await map.addAfter(beforeFinish.label).press('Enter');
  await map.chooseInterface('Information');
  await architectPage.waitForURL(
    new RegExp(
      `/protocol/stage/new\\?type=Information&insertAtIndex=${protocol.stages.length - 1}$`,
    ),
  );
});

test('refuses to delete a family pedigree that a narrative pedigree shows', async ({
  architectPage,
  seed,
}) => {
  const { protocol, assets } = loadAllInterfacesFixture();
  const labelOfType = (type: Stage['type']) => {
    const stage = protocol.stages.find((one) => one.type === type);
    if (!stage) throw new Error(`fixture is missing a ${type} stage`);
    return stage.label;
  };
  const pedigree = labelOfType('FamilyPedigree');
  await seed(protocol, { name: 'All Interfaces', assets });
  await gotoProtocol(architectPage);

  const map = new StagesMap(architectPage);
  await map.deleteStage(pedigree);
  const refusal = architectPage.getByRole('dialog', {
    name: `“${pedigree}” cannot be deleted`,
  });
  await expect(refusal).toContainText(
    `The pedigree that is created on this stage is shown by “${labelOfType('NarrativePedigree')}”.`,
  );
  await acknowledgeRefusal(refusal);
  await expect(map.card(pedigree)).toBeFocused();

  await settleAfterRefusal(architectPage, editDescription(architectPage));
  expect(await readLabels(architectPage)).toEqual(labelsOf(protocol.stages));
});

test('refuses to delete or move the only stage that ends the interview', async ({
  architectPage,
  seed,
}) => {
  const { protocol, assets } = loadAllInterfacesFixture();
  const { finish } = lastTwo(protocol.stages);
  await seed(protocol, { name: 'All Interfaces', assets });
  await gotoProtocol(architectPage);

  const map = new StagesMap(architectPage);
  await map.deleteStage(finish.label);
  const refusal = architectPage.getByRole('dialog', {
    name: `“${finish.label}” cannot be deleted`,
  });
  await expect(refusal).toContainText(
    'It is the only stage that ends the interview. Add another finish stage first.',
  );
  await acknowledgeRefusal(refusal);

  await map.choose(finish.label, 'Move…');
  await expect(
    architectPage.getByRole('dialog', {
      name: `There is no other place for “${finish.label}”`,
    }),
  ).toBeVisible();

  await settleAfterRefusal(architectPage, editDescription(architectPage));
  expect(await readLabels(architectPage)).toEqual(labelsOf(protocol.stages));
});

// An interview that ends early can end at either of them.
test('swaps two stages that end the interview from the keyboard', async ({
  architectPage,
  seed,
}) => {
  const { protocol, assets } = loadAllInterfacesFixture();
  const { beforeFinish, finish } = lastTwo(protocol.stages);
  const screenedOut = {
    ...finish,
    id: createProtocolObjectId(),
    label: 'Screened out',
    outcome: 'ineligible' as const,
  };
  await seed(
    { ...protocol, stages: [...protocol.stages, screenedOut] },
    { name: 'Two finish stages', assets },
  );
  await gotoProtocol(architectPage);

  const map = new StagesMap(architectPage);
  await map.card(screenedOut.label).press('Control+d');
  // No place among the other stages is offered.
  await expect(
    map.region.getByRole('button', { name: /^(Before|Between|After) “/u }),
  ).toHaveCount(1);
  await expect(
    map.place(`Between “${beforeFinish.label}” and “${finish.label}”`),
  ).toBeVisible();
  await architectPage.keyboard.press('Enter');

  await expect
    .poll(() => readLabels(architectPage))
    .toEqual([
      ...labelsOf(protocol.stages.slice(0, -1)),
      screenedOut.label,
      finish.label,
    ]);
});

test('deletes a stage after asking, and restores it through Undo', async ({
  architectPage,
  seed,
}) => {
  const { protocol, assets } = loadAllInterfacesFixture();
  const target = 'Information';
  const labels = labelsOf(protocol.stages);
  expect(labels).toContain(target);
  await seed(protocol, { name: 'All Interfaces', assets });
  await gotoProtocol(architectPage);
  const before = await readProtocolJson(architectPage);

  const map = new StagesMap(architectPage);
  await map.deleteStage(target);
  // The sentence and what it promises are checked together, so that neither
  // can become false without the other.
  await expect(map.deleteDialog(target)).toContainText(
    'You can restore it with Undo until you stop editing this protocol.',
  );
  await map.confirmDelete(target);

  const remaining = labels.filter((label) => label !== target);
  await expect.poll(() => readLabels(architectPage)).toEqual(remaining);
  await map.expectStages(remaining);

  await new Toolbar(architectPage).undo();
  // A change stores only the wording that the researcher has changed, so the
  // wording that Network Canvas supplies is written out on both sides.
  await expect
    .poll(
      async () =>
        withSuppliedWording(await readProtocolJson(architectPage)).stages,
    )
    .toEqual(withSuppliedWording(before).stages);
  await map.expectStages(labels);
});

test('an empty protocol can gain its first stage from the keyboard', async ({
  architectPage,
  seed,
}) => {
  const { protocol, assets } = loadAllInterfacesFixture();
  await seed({ ...protocol, stages: [] }, { name: 'Empty', assets });
  await gotoProtocol(architectPage);

  await expect(
    architectPage.getByRole('heading', { name: 'Add the first stage' }),
  ).toBeVisible();
  const map = new StagesMap(architectPage);
  await expect(map.region).toHaveCount(0);
  await tabUntilFocused(
    architectPage,
    architectPage.getByRole('button', { name: 'Add stage', exact: true }),
  );
  await architectPage.keyboard.press('Enter');
  await map.chooseInterface('Information');
  await architectPage.waitForURL(
    /\/protocol\/stage\/new\?type=Information&insertAtIndex=0$/,
  );
});

test('a protocol with only a finish stage gains a stage before it', async ({
  architectPage,
  seed,
}) => {
  const protocol = emptyProtocol();
  expect(protocol.stages).toHaveLength(1);
  await seed(protocol);
  await gotoProtocol(architectPage);

  const map = new StagesMap(architectPage);
  await map.expectStages(labelsOf(protocol.stages));
  await expect(map.addButtons()).toHaveCount(1);
  await map.addAtStart().press('Enter');
  await map.chooseInterface('Information');
  await architectPage.waitForURL(
    /\/protocol\/stage\/new\?type=Information&insertAtIndex=0$/,
  );
});

test('opens a stage with Enter and with Space', async ({
  architectPage,
  seed,
}) => {
  const { protocol, assets } = loadAllInterfacesFixture();
  const [first] = firstThree(protocol.stages);
  await seed(protocol, { name: 'All Interfaces', assets });

  const map = new StagesMap(architectPage);
  for (const key of ['Enter', 'Space']) {
    await gotoProtocol(architectPage);
    await map.card(first.label).press(key);
    await architectPage.waitForURL(new RegExp(`/protocol/stage/${first.id}$`));
  }
});

test('moves a stage with the keyboard, and announces where it goes', async ({
  architectPage,
  seed,
}) => {
  const { protocol, assets } = loadAllInterfacesFixture();
  const [first, second, third] = firstThree(protocol.stages);
  const fourth = protocol.stages[3];
  if (!fourth) throw new Error('fixture needs at least four stages');
  await seed(protocol, { name: 'All Interfaces', assets });
  await gotoProtocol(architectPage);
  await recordAnnouncements(architectPage);

  const map = new StagesMap(architectPage);
  const card = map.card(first.label);
  const nearest = `Between “${second.label}” and “${third.label}”`;
  const next = `Between “${third.label}” and “${fourth.label}”`;
  const announced = () => readAnnouncements(architectPage);

  await card.press('Control+d');
  await expect
    .poll(announced)
    .toContain(
      `Moving “${first.label}”. ${nearest}. Use the arrow keys to choose another place, Enter to move the stage there, or Escape to cancel.`,
    );
  await architectPage.keyboard.press('Escape');
  await expect.poll(announced).toContain(`“${first.label}” was not moved.`);
  await expect(card).toBeFocused();

  await card.press('Control+d');
  await expect(map.place(nearest)).toBeVisible();
  await architectPage.keyboard.press('ArrowDown');
  await expect.poll(announced).toContain(next);
  await architectPage.keyboard.press('Enter');

  const expected = [
    second.label,
    third.label,
    first.label,
    ...labelsOf(protocol.stages.slice(3)),
  ];
  await expect.poll(() => readLabels(architectPage)).toEqual(expected);
  await expect
    .poll(announced)
    .toContain(`“${first.label}” is now after “${third.label}”.`);
  await expect(card).toBeFocused();
  await map.expectStages(expected);
});

test('does not offer the keyboard a place that would break skip logic', async ({
  architectPage,
  seed,
}) => {
  const { protocol, assets, source, destination, other } =
    withSkipToSecondStage();
  await seed(protocol, { name: 'All Interfaces', assets });
  await gotoProtocol(architectPage);

  const map = new StagesMap(architectPage);
  const start = map.place(`Before “${source.label}”`);

  // Another stage can go to the start, so the place does exist.
  await map.card(other.label).press('Control+d');
  await expect(start).toHaveCount(1);
  await architectPage.keyboard.press('Escape');
  await expect(start).toHaveCount(0);

  await map.card(destination.label).press('Control+d');
  await expect(
    map.region.getByRole('button', { name: /^Between “/u }).first(),
  ).toBeVisible();
  await expect(start).toHaveCount(0);
  await architectPage.keyboard.press('ArrowUp');
  await architectPage.keyboard.press('Enter');

  // The arrow key had no place to go to, so the stage goes to the place where
  // the move began.
  await expect
    .poll(() => readLabels(architectPage))
    .toEqual([
      source.label,
      other.label,
      destination.label,
      ...labelsOf(protocol.stages.slice(3)),
    ]);
});

test('reveals a button that adds a stage when it has the focus', async ({
  architectPage,
  seed,
}) => {
  const { protocol, assets } = loadAllInterfacesFixture();
  await seed(protocol, { name: 'All Interfaces', assets });
  await gotoProtocol(architectPage);

  // `toBeVisible` ignores the opacity, which is all that hides the button. It
  // is set on the element around it.
  const add = new StagesMap(architectPage).addAtStart();
  await expect(add.locator('..')).toHaveCSS('opacity', '0');
  await add.focus();
  await expect(add.locator('..')).toHaveCSS('opacity', '1');
});

test('returns the focus to the button that opened the interface chooser', async ({
  architectPage,
  seed,
}) => {
  const { protocol, assets } = loadAllInterfacesFixture();
  const [first] = firstThree(protocol.stages);
  await seed(protocol, { name: 'All Interfaces', assets });
  await gotoProtocol(architectPage);

  const map = new StagesMap(architectPage);
  const add = map.addAfter(first.label);
  await add.press('Enter');
  await expect(map.chooser()).toBeVisible();
  await architectPage.keyboard.press('Escape');
  await expect(map.chooser()).toBeHidden();
  await expect(add).toBeFocused();
});

test('keeps the focus on the map after a deletion is cancelled or confirmed', async ({
  architectPage,
  seed,
}) => {
  const { protocol, assets } = loadAllInterfacesFixture();
  const [, target, successor] = firstThree(protocol.stages);
  await seed(protocol, { name: 'All Interfaces', assets });
  await gotoProtocol(architectPage);

  const map = new StagesMap(architectPage);
  const dialog = map.deleteDialog(target.label);
  await map.card(target.label).press('Delete');
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(dialog).toBeHidden();
  await expect(map.card(target.label)).toBeFocused();

  await map.card(target.label).press('Delete');
  await map.confirmDelete(target.label);
  await expect(dialog).toBeHidden();
  await expect(map.card(target.label)).toHaveCount(0);
  await expect(map.card(successor.label)).toBeFocused();
});

test('moves the focus to the finish stage when the only other stage is deleted', async ({
  architectPage,
  seed,
}) => {
  const { protocol, assets } = loadAllInterfacesFixture();
  const [only] = firstThree(protocol.stages);
  const { finish } = lastTwo(protocol.stages);
  await seed(
    { ...protocol, stages: [only, finish] },
    { name: 'Single stage', assets },
  );
  await gotoProtocol(architectPage);

  const map = new StagesMap(architectPage);
  await map.card(only.label).press('Delete');
  await map.confirmDelete(only.label);
  await map.expectStages([finish.label]);
  await expect(map.card(finish.label)).toBeFocused();
});
