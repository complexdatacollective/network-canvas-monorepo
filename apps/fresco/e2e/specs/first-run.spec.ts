import { expect, test } from '../fixtures/app';
import { netcanvas, readProtocol } from '../fixtures/protocols';
import { expectStoredFiles } from '../fixtures/storage';
import { ProtocolShell } from '../pageobjects/ProtocolShell';
import { ProtocolsPage } from '../pageobjects/ProtocolsPage';
import { StagesMap } from '../pageobjects/StagesMap';

test.describe('a new installation', () => {
  test.use({ configured: false });

  test('leads from the setup, with an imported protocol, to the dashboard', async ({
    page,
    db,
  }) => {
    const password = 'Administrator1!';
    await page.goto('/');
    await page.getByRole('option', { name: /^Password/u }).click();
    await page.getByRole('textbox', { name: 'Username' }).fill('grace');
    await page
      .getByRole('textbox', { name: 'Password', exact: true })
      .fill(password);
    await page
      .getByRole('textbox', { name: 'Confirm password' })
      .fill(password);
    await page
      .getByRole('main')
      .getByRole('button', { name: 'Create account' })
      .last()
      .click();
    await expect(
      page.getByRole('heading', { name: 'Configure Storage' }),
    ).toBeVisible();
    const next = page.getByRole('button', { name: 'Continue', exact: true });
    await next.click();
    await expect(
      page.getByRole('heading', { name: 'Import Protocols', exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole('button', { name: /new protocol|template|sample/iu }),
    ).toHaveCount(0);
    const protocols = new ProtocolsPage(page);
    const { document, files } = await readProtocol('e2e/release-offline');
    const choosing = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Browse files' }).click();
    await (
      await choosing
    ).setFiles(await netcanvas('Release Offline.netcanvas', document, files));
    await expect(
      protocols.notice('Protocol imported successfully'),
    ).toBeVisible();
    expect(await db.protocol.count()).toBe(1);
    await next.click();
    await page.getByRole('button', { name: 'Go to the dashboard!' }).click();
    await expect(
      page.getByRole('heading', { level: 1, name: 'Dashboard' }),
    ).toBeVisible();

    await protocols.open();
    await expect(
      page.getByRole('link', { name: 'Release Offline' }),
    ).toBeVisible();
  });
});

test('the sample protocol, a template, a copy and a file each become a draft with its files', async ({
  page,
  db,
}) => {
  const protocols = new ProtocolsPage(page);
  const create = async () => {
    const dialog = page.getByRole('dialog', { name: /^New protocol/u });
    await dialog.getByRole('button', { name: 'Create Protocol' }).click();
    await new ProtocolShell(page).expectEditing();
  };

  await protocols.open();
  await page.getByRole('button', { name: 'Use the sample protocol' }).click();
  await create();

  await protocols.open();
  await page.getByRole('link', { name: 'Templates' }).click();
  await page.getByRole('button', { name: /^Transnational Networks/u }).click();
  await page.getByRole('button', { name: 'Use this template' }).click();
  await create();

  await protocols.open();
  await protocols.openDraft('Sample Protocol');
  await protocols.open();
  await protocols.openDraft('Transnational Networks');
  await expectStoredFiles(page, db, {
    ...(await readProtocol('sample')).files,
    ...(await readProtocol('templates/transnational-networks')).files,
  });

  await protocols.open();
  await protocols.choose(
    'Transnational Networks',
    'Duplicate as a new protocol',
  );
  await expect
    .poll(() => db.protocolDraft.count(), { message: 'the copy exists' })
    .toBe(3);
  await protocols.open();
  await protocols.openDraft('Transnational Networks (copy)');

  const { document, files } = await readProtocol('e2e/release-offline');
  await protocols.open();
  await protocols.import(
    await netcanvas('Release Offline.netcanvas', document, files),
  );
  await expect(
    protocols.notice('Protocol imported successfully'),
  ).toBeVisible();
  await protocols.choose('Release Offline', 'Edit');
  await new ProtocolShell(page).expectEditing();
  await new StagesMap(page).expectStages(
    'Welcome',
    'Choose from a list',
    'Finish Interview',
  );
  // Nothing was changed, so the list has no draft to go on with.
  await protocols.open();
  await protocols.choose('Release Offline', 'Edit');
  await new ProtocolShell(page).expectEditing();
  await expectStoredFiles(page, db, files);
});
