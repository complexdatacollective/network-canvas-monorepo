import { expect, test } from '../fixtures/app';
import { createDraft, stageNames } from '../fixtures/db';
import { protocolWith } from '../fixtures/protocols';
import { ProtocolShell } from '../pageobjects/ProtocolShell';
import { StagesMap } from '../pageobjects/StagesMap';

test('a preview shows a stage that is not saved, and stores no interview', async ({
  page,
  db,
}) => {
  const lineageId = await createDraft(
    db,
    protocolWith('Small study', ['Welcome', 'Consent']),
  );
  const shell = new ProtocolShell(page);
  await shell.open(lineageId);
  await shell.expectEditing();
  const editor = await new StagesMap(page).openStage('Consent');
  await editor.content.click();
  await page.keyboard.type('Not saved yet. ');

  const waiting = page.waitForEvent('popup');
  await shell.preview.click();
  const preview = await waiting;
  const interview = preview.getByRole('main');
  await expect(interview).toContainText('Not saved yet.');
  await expect(
    preview.getByText('Nothing that you enter here is saved.'),
  ).toBeVisible();

  await preview.getByRole('button', { name: 'Next Step' }).click();
  await interview.getByRole('button', { name: 'Finish' }).click();
  await preview
    .getByRole('dialog')
    .getByRole('button', { name: 'Finish' })
    .click();
  await expect(interview).toContainText('Thank you for participating!');
  expect(await db.interview.count()).toBe(0);
  expect(await db.participant.count()).toBe(0);
  expect(await stageNames(db, lineageId)).toHaveLength(3);
  await expect(editor.finish).toBeVisible();
});
