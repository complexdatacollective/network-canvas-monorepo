import { expect, test } from '../fixtures/app';
import { createDraft } from '../fixtures/db';
import { branchingProtocol, protocolWith } from '../fixtures/protocols';
import { expectPicture } from '../fixtures/visual';
import { ProtocolShell } from '../pageobjects/ProtocolShell';
import { ProtocolsPage } from '../pageobjects/ProtocolsPage';
import { PublishDialog } from '../pageobjects/PublishDialog';
import { StagesMap } from '../pageobjects/StagesMap';

const SMALL_STUDY = protocolWith('Small study', ['Welcome', 'Consent']);
const BRANCHING_STUDY = branchingProtocol('Small study');

test('the form of a stage uses the width of a wide window', async ({
  page,
  db,
}) => {
  await new ProtocolShell(page).open(await createDraft(db, SMALL_STUDY));
  await new StagesMap(page).openStage('Welcome');
  const form = page.getByRole('main').locator('form');
  await expect
    .poll(async () => (await form.boundingBox())?.width)
    .toBeGreaterThanOrEqual(800);
});

for (const [width, height] of [
  [1440, 900],
  [1024, 768],
  [390, 844],
] as const) {
  test.describe(`${width} pixels wide`, { tag: '@visual' }, () => {
    test.use({ viewport: { width, height } });

    test('the list of protocols', async ({ page, db }) => {
      await createDraft(db, SMALL_STUDY);
      await new ProtocolsPage(page).open();
      await expect(
        page.getByRole('link', { name: 'Small study', exact: true }),
      ).toBeVisible();
      await expectPicture(page, `protocols-${width}`);
    });

    test('the map, a stage and the publish dialog', async ({ page, db }) => {
      const lineageId = await createDraft(db, BRANCHING_STUDY);
      const map = new StagesMap(page);
      const open = async () => {
        await page.goto(`/dashboard/protocols/${lineageId}/draft/stages`);
        await map.expectStages(
          'Welcome',
          'Your network',
          'Thank you',
          'Finish Interview',
        );
        await expect(new ProtocolShell(page).undo).toBeVisible();
        const decision = map.decision('Your network');
        await expect(decision).toBeInViewport({ ratio: 1 });
        await expect(decision).toHaveAccessibleDescription(
          /Skips to “Thank you” when .+ Otherwise, continues to “Your network”/u,
        );
      };
      await open();
      await expectPicture(page, `stages-${width}`);
      await map.openStage('Welcome');
      await expectPicture(page, `stage-${width}`);
      await open();
      if (width < 1024) {
        await page
          .getByRole('button', { name: 'Open the menu of Small study' })
          .click();
      }
      await new PublishDialog(page).open();
      await expect(
        page.getByRole('dialog', { name: /^Publish/u }),
      ).toBeVisible();
      await expectPicture(page, `publish-${width}`);
    });
  });
}
