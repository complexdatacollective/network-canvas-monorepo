import type { Page } from 'playwright/test';

import { expect, test } from '../fixtures/app';
import { createDraft, type Database, stageNames } from '../fixtures/db';
import { protocolWith } from '../fixtures/protocols';
import { ProtocolShell } from '../pageobjects/ProtocolShell';
import { StagesMap } from '../pageobjects/StagesMap';

/** Opens a stage from the map, and types a name that is not saved. */
async function typeInStage(page: Page, db: Database) {
  const lineageId = await createDraft(
    db,
    protocolWith('Small study', ['Welcome', 'Consent']),
  );
  const shell = new ProtocolShell(page);
  await shell.open(lineageId);
  await shell.expectEditing();
  const stages = page.url();
  const map = new StagesMap(page);
  const editor = await map.openStage('Welcome');
  await editor.rename('Unsaved name');
  return { lineageId, shell, map, editor, stages, stage: page.url() };
}

test('Back asks once, and "Keep editing" keeps the text', async ({
  page,
  db,
}) => {
  const { editor, stage } = await typeInStage(page, db);
  for (const _attempt of ['first', 'second']) {
    await page.goBack();
    await editor.keepEditing();
    await editor.expectNoQuestion();
    expect(page.url()).toBe(stage);
    await expect(editor.name).toHaveValue('Unsaved name');
  }
});

test('Back and "Discard changes and leave" arrive at the page before', async ({
  page,
  db,
}) => {
  const { lineageId, editor, map, stages } = await typeInStage(page, db);
  await page.goBack();
  await editor.discardAndLeave();
  await map.expectStages('Welcome', 'Consent', 'Finish Interview');
  await expect(page).toHaveURL(stages);
  await editor.expectNoQuestion();
  expect(await stageNames(db, lineageId)).not.toContain('Unsaved name');

  await map.openStage('Welcome');
  await expect(editor.name).toHaveValue('Welcome');
});

test('a second Back while the question is open changes nothing', async ({
  page,
  db,
}) => {
  const { editor, map, stage, stages } = await typeInStage(page, db);
  await page.goBack();
  await expect(editor.question).toBeVisible();
  await page.goBack();
  await expect(editor.question).toHaveCount(1);
  expect(page.url()).toBe(stage);
  await editor.keepEditing();
  await expect(editor.name).toHaveValue('Unsaved name');

  await page.goBack();
  await editor.discardAndLeave();
  await map.expectStages('Welcome', 'Consent', 'Finish Interview');
  await expect(page).toHaveURL(stages);
});

test('after saving, one Back leaves without a question', async ({
  page,
  db,
}) => {
  const { editor, map, shell, stage } = await typeInStage(page, db);
  await editor.save();
  await map.expectStages('Unsaved name', 'Consent', 'Finish Interview');
  await shell.choose('Codebook');
  await page.goBack();
  await map.expectStages('Unsaved name', 'Consent', 'Finish Interview');
  await editor.expectNoQuestion();
  expect(page.url()).not.toBe(stage);
});

test('a link asks, and then goes where it leads', async ({ page, db }) => {
  const { editor, shell, stage } = await typeInStage(page, db);
  const codebook = shell.menu.getByRole('link', { name: 'Codebook' });
  await codebook.click();
  await editor.keepEditing();
  expect(page.url()).toBe(stage);
  await expect(editor.name).toHaveValue('Unsaved name');

  await page
    .getByRole('banner')
    .getByRole('link', { name: 'Participants' })
    .click();
  await editor.discardAndLeave();
  await expect(
    page.getByRole('heading', { level: 1, name: 'Participants' }),
  ).toBeVisible();
});

test('the way out of the protocol asks, and then shows all protocols', async ({
  page,
  db,
}) => {
  const { editor, shell, stage } = await typeInStage(page, db);
  await shell.allProtocols.click();
  await editor.keepEditing();
  expect(page.url()).toBe(stage);
  await expect(editor.name).toHaveValue('Unsaved name');

  await shell.allProtocols.click();
  await editor.discardAndLeave();
  await expect(
    page.getByRole('heading', { level: 1, name: 'Protocols' }),
  ).toBeVisible();
});

test('on a phone the way out is shown while the menu is closed', async ({
  page,
  db,
}) => {
  const lineageId = await createDraft(db, protocolWith('Small study', []));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/dashboard/protocols/${lineageId}/draft/stages`);
  await page.getByRole('link', { name: 'All protocols' }).click();
  await expect(
    page.getByRole('heading', { level: 1, name: 'Protocols' }),
  ).toBeVisible();
});

test('a reload asks only while the stage is not saved', async ({
  page,
  db,
}) => {
  const { editor, map } = await typeInStage(page, db);
  const questions: string[] = [];
  page.on('dialog', async (dialog) => {
    questions.push(dialog.type());
    await dialog.accept();
  });
  await page.reload();
  await expect(editor.name).toHaveValue('Welcome');
  expect(questions).toEqual(['beforeunload']);

  await editor.rename('Saved name');
  await editor.save();
  await map.openStage('Saved name');
  await page.reload();
  await expect(editor.name).toHaveValue('Saved name');
  expect(questions).toEqual(['beforeunload']);
});

test('signing out asks first', async ({ page, db }) => {
  const { editor, stage } = await typeInStage(page, db);
  const signOut = page.getByRole('button', { name: 'Sign out' });
  await signOut.click();
  await editor.keepEditing();
  expect(page.url()).toBe(stage);
  await expect(editor.name).toHaveValue('Unsaved name');
  expect(await db.session.count()).toBe(1);

  await signOut.click();
  await editor.discardAndLeave();
  await expect(
    page.getByRole('button', { name: 'Sign in' }).first(),
  ).toBeVisible();
  expect(await db.session.count()).toBe(0);
});
