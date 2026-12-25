import { expect, test } from '../fixtures/app';
import { createDraft } from '../fixtures/db';
import { protocolWith } from '../fixtures/protocols';
import { EditRequest } from '../pageobjects/EditRequest';
import { ProtocolShell } from '../pageobjects/ProtocolShell';
import { StagesMap } from '../pageobjects/StagesMap';

const SMALL_STUDY = protocolWith('Small study', ['Welcome', 'Consent']);

test('changes can be undone and made again after a reload', async ({
  page,
  db,
}) => {
  const shell = new ProtocolShell(page);
  const map = new StagesMap(page);
  await shell.open(await createDraft(db, SMALL_STUDY));
  await shell.expectEditing();
  await expect(shell.undo).toBeDisabled();

  const editor = await map.openStage('Welcome');
  await editor.rename('Introduction');
  await editor.save();
  await map.expectStages('Introduction', 'Consent', 'Finish Interview');
  await map.deleteStage('Consent');
  await map.expectStages('Introduction', 'Finish Interview');
  await shell.expectSaved();

  await page.reload();
  await map.expectStages('Introduction', 'Finish Interview');
  await shell.undo.click();
  await map.expectStages('Introduction', 'Consent', 'Finish Interview');
  await shell.undo.click();
  await map.expectStages('Welcome', 'Consent', 'Finish Interview');
  await expect(shell.undo).toBeDisabled();
  await shell.redo.click();
  await map.expectStages('Introduction', 'Consent', 'Finish Interview');
});

test('nobody can undo a change that was made before a handover', async ({
  page,
  secondPage,
  db,
}) => {
  const lineageId = await createDraft(db, SMALL_STUDY);
  const ada = new ProtocolShell(page);
  const ben = new ProtocolShell(secondPage);
  const adasMap = new StagesMap(page);
  const bensMap = new StagesMap(secondPage);
  await ada.open(lineageId);
  await ada.expectEditing();
  await adasMap.deleteStage('Consent');
  await expect(ada.undo).toBeEnabled();

  await ben.open(lineageId);
  await ben.askToEdit.click();
  await new EditRequest(page, 'ben').handOver();
  await ben.expectEditing();
  await bensMap.expectStages('Welcome', 'Finish Interview');
  await expect(ben.undo).toBeDisabled();
  await bensMap.choose('Welcome', 'Duplicate');
  await expect(ben.undo).toBeEnabled();

  await ada.askToEdit.click();
  await new EditRequest(secondPage, 'ada').handOver();
  await ada.expectEditing();
  await adasMap.expectStages('Welcome', 'Welcome (copy)', 'Finish Interview');
  await expect(ada.undo).toBeDisabled();
});
