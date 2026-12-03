import { type Locator } from '@playwright/test';

import { expect, gotoProtocol, test } from '../fixtures/architect-test.js';
import { loadAllInterfacesFixture } from '../helpers/load-fixture.js';
import { defaultLanguageText } from '../helpers/localized-text.js';
import { StageEditor } from '../pageobjects/stage-editor.js';
import { Timeline } from '../pageobjects/timeline.js';

// No `@visual` tag: these are measurements read out of the layout, so they
// belong in the native lane and need no committed PNG baseline.

type Box = { x: number; y: number; width: number; height: number };

const boxOf = async (locator: Locator): Promise<Box> => {
  const box = await locator.boundingBox();
  if (!box) throw new Error('the control is not laid out');
  return box;
};

const intersects = (a: Box, b: Box): boolean =>
  a.x < b.x + b.width &&
  b.x < a.x + a.width &&
  a.y < b.y + b.height &&
  b.y < a.y + a.height;

/**
 * The floating Feedback button and the stage editor's action toolbar share the
 * bottom of the window. At 768x1024 the toolbar's controls do not all fit, so
 * its lane rests at its end and "Issues" ran under the Feedback button: a
 * click on it opened Feedback. Measured at both tablet orientations, with the
 * widest toolbar the stage editor draws (unsaved changes, problems listed and
 * a walkthrough).
 */
for (const viewport of [
  { width: 768, height: 1024 },
  { width: 1024, height: 768 },
]) {
  test(`the Feedback button covers no control of the stage editor toolbar at ${viewport.width}x${viewport.height}`, async ({
    architectPage: page,
    seed,
  }) => {
    const { protocol, assets } = loadAllInterfacesFixture();
    const informationStage = protocol.stages.find(
      (stage) => stage.type === 'Information',
    );
    if (!informationStage) throw new Error('fixture has no Information stage');

    await seed(protocol, { name: 'Toolbar Room', assets });
    await page.setViewportSize(viewport);
    await gotoProtocol(page);
    await new Timeline(page).openStage(
      defaultLanguageText(protocol, informationStage.label),
    );

    // Clearing the required page content makes the stage refuse a save,
    // which puts "Issues (1)" in the toolbar and opens its panel.
    await new StageEditor(page).richText().fill('');
    await page.getByRole('button', { name: 'Finished Editing' }).click();
    const row = page.getByTestId('issue').first();
    await expect(row).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(row).toBeHidden();

    const toolbar = page.getByRole('toolbar', { name: 'Stage editor actions' });
    const issues = toolbar.getByRole('button', { name: /^Issues/ });
    const feedback = page.getByRole('button', {
      name: 'Feedback',
      exact: true,
    });
    await expect(issues).toBeVisible();
    await expect(feedback).toBeVisible();

    const feedbackBox = await boxOf(feedback);
    const controls = await toolbar.getByRole('button').all();
    expect(controls.length).toBeGreaterThan(0);
    for (const control of controls) {
      const name = await control.getAttribute('aria-label');
      const text = (await control.textContent())?.trim();
      expect(
        intersects(feedbackBox, await boxOf(control)),
        `the Feedback button overlaps "${name ?? text}"`,
      ).toBe(false);
    }

    // What a pointer meets at the middle of "Issues" is "Issues" itself, and
    // pressing it there opens the list, not the Feedback form.
    const issuesBox = await boxOf(issues);
    const middle = {
      x: issuesBox.x + issuesBox.width / 2,
      y: issuesBox.y + issuesBox.height / 2,
    };
    const hit = await issues.evaluate(
      (button, { x, y }) => button.contains(document.elementFromPoint(x, y)),
      middle,
    );
    expect(hit, 'something else is drawn over the middle of "Issues"').toBe(
      true,
    );
    await page.mouse.click(middle.x, middle.y);
    await expect(row).toBeVisible();
    await expect(page.getByRole('dialog', { name: /feedback/i })).toHaveCount(
      0,
    );
  });
}
