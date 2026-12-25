import type { Page } from 'playwright/test';

import { expect, test } from '../fixtures/app';
import { createDraft, type Database } from '../fixtures/db';
import { protocolWith } from '../fixtures/protocols';
import { ProtocolShell } from '../pageobjects/ProtocolShell';
import { ProtocolsPage } from '../pageobjects/ProtocolsPage';
import { PublishDialog } from '../pageobjects/PublishDialog';
import { StagesMap } from '../pageobjects/StagesMap';

/**
 * Version 1 has the stages "Welcome" and "Consent", version 2 only "Welcome",
 * and each has an interview.
 */
async function publishTwoVersions(
  page: Page,
  participantPage: Page,
  db: Database,
) {
  const lineageId = await createDraft(
    db,
    protocolWith('Small study', ['Welcome', 'Consent']),
  );
  const shell = new ProtocolShell(page);
  const map = new StagesMap(page);
  const publish = new PublishDialog(page);
  const interview = async (participant: string) => {
    await participantPage.goto(
      `/onboard/${lineageId}?participantIdentifier=${participant}`,
    );
    await expect(
      participantPage.getByRole('main').getByText('Welcome'),
    ).toBeVisible();
  };
  await shell.open(lineageId);
  await shell.expectEditing();
  await publish.publish(1);
  await interview('first');
  await shell.open(lineageId);
  await shell.expectEditing();
  await map.deleteStage('Consent');
  await publish.publish(2);
  await interview('second');
  return { lineageId, shell, map, interview };
}

test('a version can be read but not changed', async ({
  page,
  participantPage,
  db,
}) => {
  const { lineageId, shell, map } = await publishTwoVersions(
    page,
    participantPage,
    db,
  );
  await shell.open(lineageId, 'v1/stages');
  await map.expectStages('Welcome', 'Consent', 'Finish Interview');
  await expect(shell.menu.getByText('Read only')).toBeVisible();
  await expect(shell.publish).toBeHidden();
  await expect(shell.undo).toBeHidden();
  await expect(
    page.getByRole('main').getByRole('button', { name: /^Add a stage/u }),
  ).toHaveCount(0);
  await page
    .getByRole('button', { name: 'More actions for “Welcome”' })
    .click();
  await expect(page.getByRole('menu')).toBeVisible();
  await expect(
    page.getByRole('menuitem', { name: 'Delete stage' }),
  ).toHaveCount(0);
  await page.keyboard.press('Escape');
  const editor = await map.openStage('Welcome');
  await expect(editor.name).toBeDisabled();
  await expect(editor.name).toHaveValue('Welcome');
});

test('two versions can be compared', async ({ page, participantPage, db }) => {
  const { shell } = await publishTwoVersions(page, participantPage, db);
  await shell.choose('Overview');
  await page.getByRole('button', { name: 'Compare versions' }).click();
  await page
    .getByRole('combobox', { name: 'Compare with' })
    .selectOption('Version 1');
  const changes = page.getByRole('main').getByRole('listitem');
  await expect(changes.filter({ hasText: 'Consent' })).toContainText('Removed');
  await expect(changes.filter({ hasText: 'Welcome' })).toHaveCount(0);
});

test('an earlier version can be used for new interviews again', async ({
  page,
  participantPage,
  db,
}) => {
  const { shell, interview } = await publishTwoVersions(
    page,
    participantPage,
    db,
  );
  await shell.choose('Overview');
  await page.getByRole('button', { name: 'Actions: Version 1' }).click();
  await page.getByRole('menuitem', { name: 'Use for new interviews' }).click();
  const question = page.getByRole('dialog', {
    name: 'Use version 1 for new interviews?',
  });
  await question.getByRole('button', { name: 'Use version 1' }).click();
  await expect(question).toBeHidden();

  await interview('third');
  const interviews = await db.interview.findMany({
    orderBy: { startTime: 'asc' },
    select: { protocol: { select: { versionNumber: true } } },
  });
  expect(interviews.map(({ protocol }) => protocol.versionNumber)).toEqual([
    1, 2, 1,
  ]);
});

test('the question before a deletion gives the interviews of each version', async ({
  page,
  participantPage,
  db,
}) => {
  await publishTwoVersions(page, participantPage, db);
  const protocols = new ProtocolsPage(page);
  await protocols.open();
  await protocols.choose('Small study', 'Delete protocol');
  const question = page.getByRole('dialog', { name: 'Delete Small study?' });
  await expect(question.getByText('1 interview', { exact: true })).toHaveCount(
    2,
  );
  await expect(
    question.getByText('2 interviews have not been exported.'),
  ).toBeVisible();
  expect(await db.interview.count()).toBe(2);
  await question
    .getByRole('button', { name: 'Delete protocol and 2 interviews' })
    .click();
  await expect(
    page.getByRole('button', { name: 'Use the sample protocol' }),
  ).toBeVisible();
  expect(await db.interview.count()).toBe(0);
  expect(await db.protocol.count()).toBe(0);
  expect(await db.protocolDraft.count()).toBe(0);
});

test('a protocol opens on its overview, and only a changed draft is shown', async ({
  page,
  db,
}) => {
  const lineageId = await createDraft(
    db,
    protocolWith('Small study', ['Welcome', 'Consent']),
  );
  const shell = new ProtocolShell(page);
  const map = new StagesMap(page);
  const protocols = new ProtocolsPage(page);
  const main = page.getByRole('main');
  const editors = () =>
    db.protocolEditLease.count({ where: { userId: { not: null } } });

  await shell.open(lineageId);
  await shell.expectEditing();
  await new PublishDialog(page).publish(1);
  await expect.poll(editors).toBe(0);

  await protocols.open();
  await expect(main.getByText('Live', { exact: true })).toBeVisible();
  await expect(main.getByText('Draft', { exact: true })).toHaveCount(0);
  await expect(main.getByText(/is editing/u)).toHaveCount(0);
  await protocols.openByName('Small study');
  await page.waitForURL(`**/${lineageId}/v1/overview`);
  await expect(shell.menu).toBeVisible();
  await expect(main.getByText(/^Draft/u)).toHaveCount(0);
  expect(await editors()).toBe(0);

  await shell.open(lineageId);
  await shell.expectEditing();
  await map.deleteStage('Consent');
  await shell.expectSaved();
  await shell.allProtocols.click();
  await expect(main.getByText('Draft', { exact: true })).toBeVisible();
  await expect(main.getByText(/is editing/u)).toHaveCount(0);
  await expect.poll(editors).toBe(0);
  await protocols.openByName('Small study');
  await page.waitForURL(`**/${lineageId}/draft/overview`);
  await expect(shell.startEditing).toBeVisible();
  expect(await editors()).toBe(0);
  await shell.startEditing.click();
  await page.waitForURL(`**/${lineageId}/draft/stages`);
  await shell.expectEditing();
  await map.expectStages('Welcome', 'Finish Interview');
});
