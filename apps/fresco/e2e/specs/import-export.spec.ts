import { randomUUID } from 'node:crypto';

import { expect, test } from '../fixtures/app';
import { createDraft } from '../fixtures/db';
import { downloadArchiveFrom, textIn } from '../fixtures/files';
import { netcanvas, protocolWith, readProtocol } from '../fixtures/protocols';
import { expectStoredFiles } from '../fixtures/storage';
import { ProtocolShell } from '../pageobjects/ProtocolShell';
import { ProtocolsPage } from '../pageobjects/ProtocolsPage';
import { PublishDialog } from '../pageobjects/PublishDialog';
import { StagesMap } from '../pageobjects/StagesMap';

const NAME = 'Release Offline';

const withDescription = (document: unknown, description: string) => ({
  ...(typeof document === 'object' ? document : {}),
  description,
});

test('imported files are stored, and the same protocol is not stored twice', async ({
  page,
  db,
}) => {
  const { document, files } = await readProtocol('e2e/release-offline');
  const file = await netcanvas('Study.netcanvas', document, files);
  const protocols = new ProtocolsPage(page);
  await protocols.open();
  await protocols.import(file);
  await expect(
    protocols.notice('Protocol imported successfully'),
  ).toBeVisible();
  await expectStoredFiles(page, db, files);

  await protocols.import(file);
  await expect(protocols.notice('Already here')).toContainText(
    `“Study.netcanvas” is the same as version 1 of “${NAME}”`,
  );
  expect(await db.protocol.count()).toBe(1);
  expect(await db.protocolDraft.count()).toBe(0);
});

test('a file that resembles a protocol becomes its next version or a protocol of its own', async ({
  page,
  db,
}) => {
  const { document, files } = await readProtocol('e2e/release-offline');
  const protocols = new ProtocolsPage(page);
  const resembles = page.getByRole('dialog', {
    name: `This file resembles “${NAME}”`,
  });
  await protocols.open();
  await protocols.import(await netcanvas('One.netcanvas', document, files));
  await expect(
    protocols.notice('Protocol imported successfully'),
  ).toBeVisible();

  await protocols.import(
    await netcanvas('Two.netcanvas', withDescription(document, 'Two'), files),
  );
  await resembles
    .getByRole('option', { name: /^As the next version/u })
    .click();
  await resembles.getByRole('button', { name: 'Import' }).click();
  await expect(resembles).toBeHidden();
  await expect.poll(() => db.protocolDraft.count()).toBe(1);
  expect(await db.protocol.count()).toBe(1);

  await protocols.open();
  await protocols.import(
    await netcanvas(
      'Three.netcanvas',
      withDescription(document, 'Three'),
      files,
    ),
  );
  await resembles
    .getByRole('option', { name: /^As a separate protocol/u })
    .click();
  await resembles.getByRole('button', { name: 'Import' }).click();
  await expect(resembles).toBeHidden();
  await expect.poll(() => db.protocol.count()).toBe(2);
  const lineages = await db.protocol.findMany({ select: { lineageId: true } });
  expect(new Set(lineages.map(({ lineageId }) => lineageId)).size).toBe(2);
});

test('a file without its resources is imported as a draft, which names them', async ({
  page,
  db,
}) => {
  const { document } = await readProtocol('e2e/release-offline');
  const protocols = new ProtocolsPage(page);
  await protocols.open();
  await protocols.import(await netcanvas('Study.netcanvas', document));
  const problems = page.getByRole('dialog', {
    name: `“${NAME}” was imported as a draft`,
  });
  await expect(problems).toContainText('marker.png');
  await expect(problems).toContainText('Roster');
  await problems.getByRole('button', { name: 'Open the draft' }).click();
  await new ProtocolShell(page).expectEditing();
  expect(await db.protocol.count()).toBe(0);
});

test('a schema 8 file without its resources is refused', async ({
  page,
  db,
}) => {
  const { document } = await readProtocol('e2e/release-smoke-schema8');
  const protocols = new ProtocolsPage(page);
  await protocols.open();
  await protocols.import(await netcanvas('Old.netcanvas', document));
  await expect(
    page.getByRole('dialog', { name: /was not imported$/u }),
  ).toContainText('marker.png');
  expect(await db.protocol.count()).toBe(0);
  expect(await db.protocolDraft.count()).toBe(0);
});

test('an export contains the file of each version only when it is asked for', async ({
  page,
  participantPage,
  db,
}) => {
  const lineageId = await createDraft(
    db,
    protocolWith('Small study', ['Welcome', 'Consent']),
  );
  const publish = new PublishDialog(page);
  const shell = new ProtocolShell(page);
  await shell.open(lineageId);
  await shell.expectEditing();
  const interviewOf = async (version: number, participant: string) => {
    await publish.publish(version);
    await participantPage.goto(
      `/onboard/${lineageId}?participantIdentifier=${participant}`,
    );
    await expect(
      participantPage.getByRole('button', { name: 'Next Step' }),
    ).toBeVisible();
  };
  await interviewOf(1, randomUUID());
  await shell.open(lineageId);
  await shell.expectEditing();
  await new StagesMap(page).deleteStage('Consent');
  await interviewOf(2, randomUUID());

  const exportAll = async ({ withProtocols }: { withProtocols: boolean }) => {
    await page.goto('/dashboard/interviews');
    await page.getByRole('button', { name: 'Export Interview Data' }).click();
    await page.getByRole('menuitem', { name: 'Export all interviews' }).click();
    const dialog = page.getByRole('dialog', {
      name: 'Confirm File Export Options',
    });
    const include = dialog.getByRole('switch', {
      name: 'Include protocol files',
    });
    await expect(include).not.toBeChecked();
    if (withProtocols) await include.click();
    const { archive } = await downloadArchiveFrom(
      dialog.getByRole('button', { name: 'Start export process' }),
    );
    return archive;
  };
  const protocolFiles = (names: string[]) =>
    names.filter((name) => name.endsWith('.netcanvas'));

  const usual = await exportAll({ withProtocols: false });
  expect(protocolFiles(Object.keys(usual.files))).toEqual([]);
  const rows = (await textIn(usual, 'protocols.csv')).trim().split(/\r?\n/u);
  expect(rows).toHaveLength(3);
  expect(rows.slice(1).map((row) => row.split(',')[2])).toEqual(
    expect.arrayContaining(['1', '2']),
  );

  const complete = await exportAll({ withProtocols: true });
  expect(new Set(protocolFiles(Object.keys(complete.files)))).toEqual(
    new Set(['Small study_v1.netcanvas', 'Small study_v2.netcanvas']),
  );
});
