import { type Locator } from '@playwright/test';

import { expect, gotoProtocol, test } from '../fixtures/architect-test.js';
import { loadAllInterfacesFixture } from '../helpers/load-fixture.js';
import { StageEditor } from '../pageobjects/stage-editor.js';
import { StagesMap } from '../pageobjects/stages-map.js';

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
    await new StagesMap(page).openStage(informationStage.label);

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

test('Preview and the navigation toolbar stay in place between the Stages page and a stage', async ({
  architectPage: page,
  seed,
}) => {
  const { protocol, assets } = loadAllInterfacesFixture();
  const stage = protocol.stages.find(({ type }) => type === 'Information');
  if (!stage) throw new Error('fixture has no Information stage');
  await seed(protocol, { name: 'Toolbar Continuity', assets });
  await gotoProtocol(page);

  const preview = page.getByRole('button', { name: 'Preview', exact: true });
  const navigation = page.getByRole('toolbar', {
    name: 'Navigation',
    exact: true,
  });
  const close = navigation.getByRole('button', { name: 'Close protocol' });
  const leave = navigation.getByRole('button', { name: 'Return to Stages' });
  await expect(close).toBeVisible();
  await expect(preview).toBeVisible();

  // On every frame from here on: the lowest that the navigation toolbar has
  // been, and whether the very elements on screen now are still there. One
  // that left and came back would be a new element, or would have moved.
  const watch = async () => {
    const button = await preview.elementHandle();
    const toolbar = await navigation.elementHandle();
    return page.evaluateHandle(
      ([previewButton, navigationToolbar]) => {
        if (!previewButton || !navigationToolbar) {
          throw new Error('the toolbars are not drawn');
        }
        const top = () => navigationToolbar.getBoundingClientRect().top;
        const start = top();
        const seen = { frames: 0, moved: 0, gone: false };
        const look = () => {
          seen.frames += 1;
          seen.moved = Math.max(seen.moved, Math.abs(top() - start));
          seen.gone ||=
            !previewButton.isConnected || !navigationToolbar.isConnected;
          requestAnimationFrame(look);
        };
        look();
        return seen;
      },
      [button, toolbar] as const,
    );
  };
  const expectInPlace = async (watched: Awaited<ReturnType<typeof watch>>) => {
    const { frames, moved, gone } = await watched.jsonValue();
    expect(frames).toBeGreaterThan(1);
    expect(gone).toBe(false);
    expect(moved).toBeLessThan(1);
  };

  const opening = await watch();
  await new StagesMap(page).openStage(stage.label);
  await expect(leave).toBeVisible();
  await expect(close).toHaveCount(0);
  await expect(preview).not.toHaveAttribute('aria-disabled', 'true');
  await expectInPlace(opening);

  const leaving = await watch();
  await leave.click();
  await expect(close).toBeVisible();
  await expect(leave).toHaveCount(0);
  await expectInPlace(leaving);
});
