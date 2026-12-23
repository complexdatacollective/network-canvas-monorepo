import { type Locator } from '@playwright/test';

import { expect, gotoProtocol, test } from '../fixtures/architect-test.js';
import { loadAllInterfacesFixture } from '../helpers/load-fixture.js';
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

/** The names of the toolbar's buttons that are drawn as icons, to save room. */
const collapsed = (toolbar: Locator) =>
  toolbar
    .locator('button[data-toolbar-collapsed]')
    .evaluateAll((buttons) => buttons.map((button) => button.textContent));

/**
 * The two toolbars along the bottom of the window share its width. Every
 * control has to be whole, inside the window and clear of the others, with
 * the widest toolbars that the stage editor draws: unsaved changes and issues.
 */
for (const viewport of [
  { width: 1440, height: 900 },
  { width: 1024, height: 768 },
  { width: 820, height: 1180 },
  { width: 640, height: 900 },
]) {
  test(`every control of the stage editor's toolbars is in full view at ${viewport.width}x${viewport.height}`, async ({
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
    await new Timeline(page).openStage(informationStage.label);

    // Clearing the required page content makes the stage refuse a save,
    // which puts the issues in the toolbar and opens their panel.
    await new StageEditor(page).richText().fill('');
    await page.getByRole('button', { name: 'Finished Editing' }).click();
    const row = page.getByTestId('issue').first();
    await expect(row).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(row).toBeHidden();

    const actions = page.getByRole('toolbar', { name: 'Actions', exact: true });
    const navigation = page.getByRole('toolbar', {
      name: 'Navigation',
      exact: true,
    });
    const issues = actions.getByRole('button', { name: /^\d+ issues?$/ });
    await expect(issues).toBeVisible();
    await expect(
      actions.getByRole('button', { name: 'Feedback' }),
    ).toBeVisible();
    await expect(
      navigation.getByRole('button', { name: 'Finished Editing' }),
    ).toBeVisible();

    const windowBox = { x: 0, y: 0, ...viewport };
    for (const toolbar of [actions, navigation]) {
      // The toolbar element is the lane that scrolls when its controls do not
      // fit, so its box is the part of the toolbar that can be seen.
      const laneBox = await boxOf(toolbar);
      for (const control of await toolbar.getByRole('button').all()) {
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
          await isDrawnOnTop(control),
          `something else is drawn over the middle of "${name}"`,
        ).toBe(true);
      }
    }

    const actionsBox = await boxOf(actions);
    const navigationBox = await boxOf(navigation);
    expect(
      actionsBox.x + actionsBox.width,
      'the two toolbars overlap',
    ).toBeLessThanOrEqual(navigationBox.x);

    // The actions become icons together, and the issues never do.
    const icons = await collapsed(actions);
    expect([0, 2]).toContain(icons.length);
    await expect(issues).not.toHaveAttribute('data-toolbar-collapsed');
    if (icons.length === 0) expect(await collapsed(navigation)).toEqual([]);

    await issues.click();
    await expect(row).toBeVisible();
  });
}
