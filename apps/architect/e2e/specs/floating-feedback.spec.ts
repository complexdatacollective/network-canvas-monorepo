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

// Whether what a pointer meets at the middle of the control is the control.
const isDrawnOnTop = async (control: Locator): Promise<boolean> => {
  const box = await boxOf(control);
  return control.evaluate(
    (element, { x, y }) => element.contains(document.elementFromPoint(x, y)),
    { x: box.x + box.width / 2, y: box.y + box.height / 2 },
  );
};

const contains = (outer: Box, inner: Box): boolean =>
  inner.x >= outer.x - 0.5 &&
  inner.x + inner.width <= outer.x + outer.width + 0.5;

/**
 * The floating Feedback button and the stage editor's action toolbar share the
 * bottom of the window. At 768x1024 the toolbar's controls did not all fit:
 * its lane, which rests at its end, cut "Issues" off at its start edge, and
 * before that "Issues" ran under the Feedback button, so a click on it opened
 * Feedback. Measured at both tablet orientations, with the widest toolbar the
 * stage editor draws (unsaved changes, problems listed and a walkthrough).
 */
for (const viewport of [
  { width: 768, height: 1024 },
  { width: 1024, height: 768 },
]) {
  test(`every control of the stage editor toolbar is in full view, clear of the Feedback button, at ${viewport.width}x${viewport.height}`, async ({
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

    // The toolbar element is the lane that scrolls when its controls do not
    // fit, so its box is the part of the toolbar that can be seen.
    const feedbackBox = await boxOf(feedback);
    const laneBox = await boxOf(toolbar);
    const windowBox = { x: 0, y: 0, ...viewport };
    const controls = await toolbar.getByRole('button').all();
    expect(controls.length).toBeGreaterThan(0);
    for (const control of controls) {
      const name =
        (await control.getAttribute('aria-label')) ??
        (await control.textContent())?.trim();
      const controlBox = await boxOf(control);
      expect(
        contains(laneBox, controlBox),
        `"${name}" is cut off by the edge of the toolbar`,
      ).toBe(true);
      expect(
        contains(windowBox, controlBox),
        `"${name}" runs past the edge of the window`,
      ).toBe(true);
      expect(
        intersects(feedbackBox, controlBox),
        `the Feedback button overlaps "${name}"`,
      ).toBe(false);
      expect(
        await isDrawnOnTop(control),
        `something else is drawn over the middle of "${name}"`,
      ).toBe(true);
    }
    expect(
      await isDrawnOnTop(feedback),
      'something else is drawn over the middle of the Feedback button',
    ).toBe(true);

    // Pressing the middle of "Issues" opens the list, not the Feedback form.
    const issuesBox = await boxOf(issues);
    const middle = {
      x: issuesBox.x + issuesBox.width / 2,
      y: issuesBox.y + issuesBox.height / 2,
    };
    await page.mouse.click(middle.x, middle.y);
    await expect(row).toBeVisible();
    await expect(page.getByRole('dialog', { name: /feedback/i })).toHaveCount(
      0,
    );
  });
}
