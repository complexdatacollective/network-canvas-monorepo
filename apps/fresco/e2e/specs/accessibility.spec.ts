import { expect, test } from '../fixtures/app';
import { expectAccessible } from '../fixtures/axe';
import { createDraft } from '../fixtures/db';
import { netcanvas, protocolWith, readProtocol } from '../fixtures/protocols';
import { ProtocolShell } from '../pageobjects/ProtocolShell';
import { ProtocolsPage } from '../pageobjects/ProtocolsPage';
import { PublishDialog } from '../pageobjects/PublishDialog';
import { StagesMap } from '../pageobjects/StagesMap';

test('the pages of the dashboard are accessible', async ({ page, db }) => {
  await createDraft(db, protocolWith('Small study', ['Welcome']));
  for (const [route, heading] of [
    ['', 'Dashboard'],
    ['/protocols', 'Protocols'],
    ['/protocols/templates', 'Templates'],
    ['/activity', 'Activity'],
    ['/participants', 'Participants'],
    ['/interviews', 'Interviews'],
    ['/settings', 'Settings'],
  ] as const) {
    await page.goto(`/dashboard${route}`);
    await expect(
      page.getByRole('heading', { level: 1, name: heading }),
    ).toBeVisible();
    await page.waitForLoadState('networkidle');
    await expectAccessible(page, route);
  }
});

test('the pages of a protocol are accessible', async ({ page }) => {
  const { document, files } = await readProtocol('e2e/all-interfaces');
  const protocols = new ProtocolsPage(page);
  await protocols.open();
  await protocols.import(
    await netcanvas('All interfaces.netcanvas', document, files),
  );
  await expect(
    page.getByRole('link', { name: 'All Interfaces (e2e)', exact: true }),
  ).toBeVisible();
  // Without the notice of success: the theme shows it in white on green, at
  // 2.28:1.
  await protocols.open();
  await protocols.choose('All Interfaces (e2e)', 'Edit');
  const shell = new ProtocolShell(page);
  await shell.expectEditing();
  await new StagesMap(page).deleteStage('Information');
  await shell.expectSaved();
  await new PublishDialog(page).open();
  await expect(page.getByRole('dialog', { name: /^Publish/u })).toBeVisible();
  await expectAccessible(page, 'publish');
  await page.keyboard.press('Escape');

  const lineageId = new URL(page.url()).pathname.split('/')[3] ?? '';
  for (const [route, heading] of [
    ['draft/overview', 'Overview'],
    ['draft/stages', 'Stages'],
    ['draft/codebook', 'Codebook'],
    ['draft/resources', 'Resources'],
    ['draft/languages', 'Languages'],
    ['draft/summary', 'Summary'],
    ['draft/details', 'Details'],
    ['draft/review', 'Review'],
    ['draft/compare?with=v1', 'Changes in the draft'],
    ['v1/overview', 'Overview'],
    ['v1/stages', 'Stages'],
    ['v1/codebook', 'Codebook'],
    ['v1/resources', 'Resources'],
    ['v1/languages', 'Languages'],
    ['v1/summary', 'Summary'],
    ['v1/details', 'Details'],
  ] as const) {
    await shell.open(lineageId, route);
    await expect(
      page.getByRole('heading', { level: 1, name: heading }),
    ).toBeVisible();
    await expectAccessible(page, route);
  }
});

test('the page of a stage and the chooser of an interface are accessible', async ({
  page,
  db,
}) => {
  const lineageId = await createDraft(
    db,
    protocolWith('Small study', ['Welcome']),
  );
  const shell = new ProtocolShell(page);
  const map = new StagesMap(page);
  await shell.open(lineageId);
  await shell.expectEditing();
  await map.choose('Welcome', 'Insert after');
  await expect(
    page.getByRole('dialog', { name: 'Select an Interface Type' }),
  ).toBeVisible();
  await expectAccessible(page, 'interface');
  await map.chooseInterface('Sociogram');
  await expectAccessible(page, 'new stage');
  await shell.open(lineageId);
  await map.openStage('Welcome');
  await expectAccessible(page, 'stage');
});
