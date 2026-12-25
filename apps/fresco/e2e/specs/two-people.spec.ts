import type { Page } from 'playwright/test';

import { expect, test } from '../fixtures/app';
import { expectAccessible } from '../fixtures/axe';
import {
  createDraft,
  type Database,
  endLease,
  stageNames,
} from '../fixtures/db';
import { downloadArchiveFrom, downloadFrom, textIn } from '../fixtures/files';
import { protocolWith } from '../fixtures/protocols';
import { EditRequest } from '../pageobjects/EditRequest';
import { KeptChanges } from '../pageobjects/KeptChanges';
import { ProtocolShell } from '../pageobjects/ProtocolShell';
import { StageEditor } from '../pageobjects/StageEditor';
import { StagesMap } from '../pageobjects/StagesMap';

const SMALL_STUDY = protocolWith('Small study', ['Welcome', 'Consent']);
const RPC = '/api/protocol-editing/rpc';

const person = (page: Page) => ({
  page,
  shell: new ProtocolShell(page),
  map: new StagesMap(page),
  editor: new StageEditor(page),
  kept: new KeptChanges(page),
});

/** Ada edits the draft, and Ben views it. */
async function open(adasPage: Page, bensPage: Page, db: Database) {
  const lineageId = await createDraft(db, SMALL_STUDY);
  const ada = person(adasPage);
  const ben = person(bensPage);
  await ada.shell.open(lineageId);
  await ada.shell.expectEditing();
  await ben.shell.open(lineageId);
  await ben.shell.expectFollowing('ada');
  return { lineageId, ada, ben };
}

type Person = ReturnType<typeof person>;

/** Ben starts to edit after the lease of Ada ended, and renames her stage. */
async function takeOverAndRename(ben: Person) {
  await ben.shell.startEditing.click();
  await ben.shell.expectEditing();
  await ben.map.openStage('Welcome');
  await ben.editor.rename("Ben's name");
  await ben.editor.save();
  await ben.shell.expectSaved();
}

test('a follower sees each saved change, and an open stage follows too', async ({
  page,
  secondPage,
  db,
}) => {
  const { ada, ben } = await open(page, secondPage, db);
  await ben.map.openStage('Welcome');
  await expect(ben.editor.name).toBeDisabled();

  await ada.map.openStage('Welcome');
  await ada.editor.rename('Introduction');
  await ada.editor.save();
  await ada.shell.expectSaved();

  await expect(ben.editor.name).toHaveValue('Introduction');
  await expect(
    ben.shell.menu
      .getByRole('list', { name: 'Stages in this protocol' })
      .getByRole('link'),
  ).toHaveText(['Introduction', 'Consent', 'Finish Interview']);

  await page.reload();
  await ada.map.expectStages('Introduction', 'Consent', 'Finish Interview');
});

test('a request can be refused, and handing over saves the open stage', async ({
  page,
  secondPage,
  db,
}) => {
  const { lineageId, ada, ben } = await open(page, secondPage, db);
  await ada.map.openStage('Welcome');
  await ada.editor.rename("Ada's name");
  await ben.shell.askToEdit.click();
  await expect(ben.shell.askToEdit).toBeDisabled();
  const request = new EditRequest(page, 'ben');
  await expect(request.question).toBeVisible();
  await expect(ada.editor.name).toBeFocused();
  await request.keepEditing();
  await expect(request.question).toBeHidden();
  await expect(ben.shell.askToEdit).toBeEnabled();
  expect(await stageNames(db, lineageId)).toContain('Welcome');

  await ben.shell.askToEdit.click();
  await request.handOver();
  await ben.shell.expectEditing();
  await ben.map.expectStages("Ada's name", 'Consent', 'Finish Interview');
  await ada.shell.expectFollowing('ben');
  await expect(ada.editor.name).toBeDisabled();
});

test('text that was typed offline is kept when another person takes over', async ({
  page,
  secondPage,
  context,
  db,
}) => {
  const { lineageId, ada, ben } = await open(page, secondPage, db);
  await ada.map.openStage('Welcome');
  await context.setOffline(true);
  await ada.editor.rename("Ada's name");
  await endLease(db, lineageId);
  await takeOverAndRename(ben);

  await context.setOffline(false);
  await ada.kept.expectReason('ben is editing now');
  await ada.kept.expectChange('Stage name', "Ada's name");
  await expect(ada.editor.name).toBeDisabled();
  await expect(ada.kept.restore).toBeDisabled();
  await expectAccessible(page, 'kept changes');
  expect(await stageNames(db, lineageId)).toEqual([
    "Ben's name",
    'Consent',
    'Finish Interview',
  ]);

  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await ada.kept.copy.click();
  await expect
    .poll(() => page.evaluate(() => navigator.clipboard.readText()))
    .toContain("Ada's name");
  const stage = await downloadFrom(ada.kept.downloadStage);
  expect(stage.content.toString()).toContain("Ada's name");
  const copy = await downloadArchiveFrom(ada.kept.downloadProtocol);
  expect(await textIn(copy.archive, 'protocol.json')).toContain("Ada's name");

  await ben.shell.choose('Overview');
  await ben.page
    .getByRole('banner')
    .getByRole('link', { name: 'Participants' })
    .click();
  await ada.shell.startEditing.first().click();
  await ada.kept.restore.click();
  await expect(ada.editor.name).toBeEnabled();
  await expect(ada.editor.name).toHaveValue("Ada's name");
  await ada.editor.save();
  await ada.map.expectStages("Ada's name", 'Consent', 'Finish Interview');
});

test('kept changes can be discarded', async ({
  page,
  secondPage,
  context,
  db,
}) => {
  const { lineageId, ada, ben } = await open(page, secondPage, db);
  await ada.map.openStage('Welcome');
  await context.setOffline(true);
  await ada.editor.rename("Ada's name");
  await endLease(db, lineageId);
  await takeOverAndRename(ben);
  await context.setOffline(false);

  await ada.kept.discardAll();
  await expect(ada.editor.name).toHaveValue("Ben's name");
  await expect(ada.kept.discard).toBeHidden();
});

test('a computer that slept longer than the lease overwrites nothing', async ({
  page,
  secondPage,
  db,
}) => {
  await page.clock.install();
  const { lineageId, ada, ben } = await open(page, secondPage, db);
  await ada.map.openStage('Welcome');
  await ada.editor.rename("Ada's name");
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
  await endLease(db, lineageId);
  await takeOverAndRename(ben);

  await page.clock.fastForward('30:00');
  await page.clock.resume();
  await ada.kept.expectReason('ben is editing now');
  await ada.kept.expectChange('Stage name', "Ada's name");
  await ben.map.expectStages("Ben's name", 'Consent', 'Finish Interview');
  expect(await stageNames(db, lineageId)).toContain("Ben's name");
});

test('a computer that slept can continue when nobody else has edited', async ({
  page,
  secondPage,
  db,
}) => {
  await page.clock.install();
  const { lineageId, ada, ben } = await open(page, secondPage, db);
  await ada.map.openStage('Welcome');
  await ada.editor.rename("Ada's name");
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
  await endLease(db, lineageId);
  await expect(ben.shell.startEditing).toBeVisible();

  await page.clock.fastForward('30:00');
  await page.clock.resume();
  await ada.kept.expectReason('You are no longer editing');
  await ada.shell.startEditing.click();
  await expect(ada.editor.name).toBeEnabled();
  await expect(ada.editor.name).toHaveValue("Ada's name");
  await ada.editor.save();
  await ben.map.expectStages("Ada's name", 'Consent', 'Finish Interview');
});

test('a duplicated tab gets an id of its own, and only one tab can edit', async ({
  page,
  context,
  db,
}) => {
  const lineageId = await createDraft(db, SMALL_STUDY);
  const first = person(page);
  await first.shell.open(lineageId);
  await first.shell.expectEditing();
  await first.map.openStage('Welcome');
  await first.editor.rename('Text of the first tab');

  // As when a tab is duplicated, the new tab starts with a copy of the session
  // storage, which contains the id of the first tab.
  const waiting = context.waitForEvent('page');
  await page.evaluate(() => {
    window.open(location.href);
  });
  const second = person(await waiting);
  await expect(second.shell.editHere).toBeVisible();
  await expect(second.editor.name).toBeDisabled();
  await expect(first.editor.name).toBeEnabled();
  const tabId = () => sessionStorage.getItem('fresco-editor-tab');
  const ids = [await page.evaluate(tabId), await second.page.evaluate(tabId)];
  expect(ids[0]).toBeTruthy();
  expect(ids[1]).toBeTruthy();
  expect(ids[0]).not.toBe(ids[1]);

  await second.shell.editHere.click();
  await expect(second.editor.name).toBeEnabled();
  await first.kept.expectReason('You are editing in another tab now');
  await first.kept.expectChange('Stage name', 'Text of the first tab');
  await expect(first.editor.name).toBeDisabled();
});

test('a protocol that is deleted can still be downloaded with the unsaved text', async ({
  page,
  secondPage,
  db,
}) => {
  const { ada, ben } = await open(page, secondPage, db);
  await ada.map.openStage('Welcome');
  await ada.editor.rename("Ada's name");

  await ben.page
    .getByRole('banner')
    .getByRole('link', { name: 'Protocols' })
    .click();
  await ben.page
    .getByRole('button', { name: 'Actions for Small study' })
    .click();
  await ben.page.getByRole('menuitem', { name: 'Delete protocol' }).click();
  await ben.page
    .getByRole('dialog', { name: 'Delete Small study?' })
    .getByRole('button', { name: 'Delete protocol' })
    .click();

  await expect(
    page.getByRole('heading', { level: 1, name: 'This protocol was deleted' }),
  ).toBeVisible();
  await expectAccessible(page, 'deleted protocol');
  expect(await db.protocolDraft.count()).toBe(0);
  const { fileName, archive } = await downloadArchiveFrom(
    page.getByRole('button', { name: 'Download a copy' }),
  );
  expect(fileName).toBe('Small study.netcanvas');
  expect(await textIn(archive, 'protocol.json')).toContain("Ada's name");
});

test('the text of a stage that was removed is kept, also after an undo', async ({
  page,
  secondPage,
  context,
  db,
}) => {
  const { lineageId, ada, ben } = await open(page, secondPage, db);
  await ada.map.openStage('Welcome');
  await context.setOffline(true);
  await ada.editor.rename("Ada's name");
  await endLease(db, lineageId);
  await ben.shell.startEditing.click();
  await ben.shell.expectEditing();
  await ben.map.deleteStage('Welcome');
  await ben.map.expectStages('Consent', 'Finish Interview');
  await ben.shell.expectSaved();
  await context.setOffline(false);

  await ada.kept.expectReason('This stage was removed');
  await ada.kept.expectChange('Stage name', "Ada's name");
  await expectAccessible(page, 'kept changes of a removed stage');
  const removed = await downloadArchiveFrom(ada.kept.downloadProtocol);
  expect(await textIn(removed.archive, 'protocol.json')).toContain(
    "Ada's name",
  );

  await ben.shell.undo.click();
  await ben.map.expectStages('Welcome', 'Consent', 'Finish Interview');
  await ada.kept.expectReason('This stage was removed and added again');
  await ada.kept.expectChange('Stage name', "Ada's name");
  const restored = await downloadArchiveFrom(ada.kept.downloadProtocol);
  expect(await textIn(restored.archive, 'protocol.json')).toContain(
    "Ada's name",
  );
});

test('a follower asks for changes only while the protocol is open', async ({
  page,
  secondPage,
  db,
}) => {
  await secondPage.clock.install();
  const { ada, ben } = await open(page, secondPage, db);
  let questions = 0;
  secondPage.on('request', (request) => {
    if (request.url().endsWith(RPC)) questions += 1;
  });
  const heading = (name: string) =>
    secondPage.getByRole('heading', { level: 1, name });
  await secondPage.clock.pauseAt(
    await secondPage.evaluate(() => Date.now() + 1000),
  );
  await secondPage.clock.runFor('00:10');
  await expect.poll(() => questions).toBeGreaterThan(0);
  await secondPage.clock.resume();

  await secondPage
    .getByRole('banner')
    .getByRole('link', { name: 'Participants' })
    .click();
  await expect(heading('Participants')).toBeVisible();
  await secondPage.clock.pauseAt(
    await secondPage.evaluate(() => Date.now() + 1000),
  );
  questions = 0;
  await secondPage.clock.runFor('01:00');
  await secondPage.evaluate(() => fetch('/favicon.ico'));
  expect(questions).toBe(0);
  await secondPage.clock.resume();

  await ada.map.deleteStage('Consent');
  await ada.shell.expectSaved();
  await secondPage.goBack();
  await ben.map.expectStages('Welcome', 'Finish Interview');
  await ada.map.deleteStage('Welcome');
  await ben.map.expectStages('Finish Interview');
});

test('a change that was made while the follower was offline arrives later', async ({
  page,
  secondPage,
  db,
}) => {
  const { ada, ben } = await open(page, secondPage, db);
  await secondPage.context().setOffline(true);
  await ada.map.deleteStage('Consent');
  await ada.shell.expectSaved();
  await ben.map.expectStages('Welcome', 'Consent', 'Finish Interview');
  await secondPage.context().setOffline(false);
  await ben.map.expectStages('Welcome', 'Finish Interview');
});
