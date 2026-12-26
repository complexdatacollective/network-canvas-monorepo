import { expect, test } from '../fixtures/app';
import { createDraft } from '../fixtures/db';
import { moveInToolbar, tabTo } from '../fixtures/keyboard';
import { protocolWith } from '../fixtures/protocols';
import { ProtocolShell } from '../pageobjects/ProtocolShell';
import { PublishDialog } from '../pageobjects/PublishDialog';
import { StageEditor } from '../pageobjects/StageEditor';
import { StagesMap } from '../pageobjects/StagesMap';

const SMALL_STUDY = protocolWith('Small study', ['Welcome', 'Consent']);

test('edits stages with the pointer', async ({ page, db }) => {
  const lineageId = await createDraft(db, SMALL_STUDY);
  const shell = new ProtocolShell(page);
  const map = new StagesMap(page);
  await shell.open(lineageId);
  await shell.expectEditing();

  await map.choose('Welcome', 'Insert after');
  const editor = await map.chooseInterface('Information');
  await editor.rename('Instructions');
  await editor.content.click();
  await page.keyboard.type('Please read this.');
  await editor.save();
  await map.expectStages(
    'Welcome',
    'Instructions',
    'Consent',
    'Finish Interview',
  );

  await map.choose('Welcome', 'Move…');
  await map.place('Between “Consent” and “Finish Interview”').click();
  await map.expectStages(
    'Instructions',
    'Consent',
    'Welcome',
    'Finish Interview',
  );

  await map.choose('Consent', 'Duplicate');
  await map.expectStages(
    'Instructions',
    'Consent',
    'Consent (copy)',
    'Welcome',
    'Finish Interview',
  );

  await map.deleteStage('Consent');
  const names = [
    'Instructions',
    'Consent (copy)',
    'Welcome',
    'Finish Interview',
  ];
  await map.expectStages(...names);
  await shell.expectSaved();
  await page.reload();
  await map.expectStages(...names);
});

test('edits and publishes with the keyboard only', async ({ page, db }) => {
  const lineageId = await createDraft(db, SMALL_STUDY);
  const shell = new ProtocolShell(page);
  const map = new StagesMap(page);
  const editor = new StageEditor(page);
  const publish = new PublishDialog(page);
  await shell.open(lineageId);
  await shell.expectEditing();

  await tabTo(map.card('Welcome'));
  await map.chooseWithKeyboard('Insert after');
  await tabTo(
    page
      .getByRole('dialog', { name: 'Select an Interface Type' })
      .getByRole('button', { name: 'Information' }),
  );
  await page.keyboard.press('Enter');
  await tabTo(editor.name);
  await page.keyboard.press('ControlOrMeta+A');
  await page.keyboard.type('Instructions');
  await tabTo(editor.content);
  await page.keyboard.type('Please read this.');
  await moveInToolbar(shell.editing, editor.cancel);
  await page.keyboard.press('ArrowRight');
  await expect(editor.finish).toBeFocused();
  await page.keyboard.press('Enter');
  await map.expectStages(
    'Welcome',
    'Instructions',
    'Consent',
    'Finish Interview',
  );

  await expect(
    page.getByRole('heading', { level: 1, name: 'Stages' }),
  ).toBeFocused();
  await tabTo(map.card('Welcome'));
  await page.keyboard.press('ArrowDown');
  await expect(map.addAfter('Welcome')).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(map.card('Instructions')).toBeFocused();
  await map.chooseWithKeyboard('Move…');
  await expect(
    map.place('Between “Consent” and “Finish Interview”'),
  ).toBeVisible();
  await page.keyboard.press('Enter');
  await map.expectStages(
    'Welcome',
    'Consent',
    'Instructions',
    'Finish Interview',
  );
  await expect(map.card('Instructions')).toBeFocused();

  await map.chooseWithKeyboard('Duplicate');
  await map.expectStages(
    'Welcome',
    'Consent',
    'Instructions',
    'Instructions (copy)',
    'Finish Interview',
  );
  await expect(map.card('Instructions (copy)')).toBeFocused();

  await map.chooseWithKeyboard('Delete stage');
  await tabTo(
    page.getByRole('dialog').getByRole('button', { name: 'Delete stage' }),
  );
  await page.keyboard.press('Enter');
  await map.expectStages(
    'Welcome',
    'Consent',
    'Instructions',
    'Finish Interview',
  );

  await moveInToolbar(shell.actions, shell.publish);
  await page.keyboard.press('Enter');
  await tabTo(publish.note);
  await page.keyboard.type('Ready');
  await tabTo(
    page.getByRole('dialog').getByRole('button', { name: 'Publish version 1' }),
  );
  await page.keyboard.press('Enter');
  await publish.expectLive(1);
  expect(await db.protocol.findMany({ select: { versionNote: true } })).toEqual(
    [{ versionNote: 'Ready' }],
  );
});

test('new interviews use version 2, and an interview in progress stays on version 1', async ({
  page,
  participantPage,
  db,
}) => {
  const lineageId = await createDraft(db, SMALL_STUDY);
  const shell = new ProtocolShell(page);
  const map = new StagesMap(page);
  const publish = new PublishDialog(page);
  await shell.open(lineageId);
  await shell.expectEditing();
  await publish.publish(1);

  const interview = participantPage.getByRole('main');
  const next = participantPage.getByRole('button', { name: 'Next Step' });
  const link = (participant: string) =>
    `/onboard/${lineageId}?participantIdentifier=${participant}`;
  await participantPage.goto(link('first'));
  await expect(interview.getByText('Welcome')).toBeVisible();
  const inProgress = participantPage.url();

  await shell.open(lineageId);
  await shell.expectEditing();
  await map.deleteStage('Welcome');
  await map.choose('Consent', 'Duplicate');
  await map.expectStages('Consent', 'Consent (copy)', 'Finish Interview');
  await publish.publish(2);

  await participantPage.goto(link('second'));
  await expect(interview.getByText('Consent')).toBeVisible();

  await participantPage.goto(inProgress);
  await expect(interview.getByText('Welcome')).toBeVisible();
  await next.click();
  await expect(interview.getByText('Consent')).toBeVisible();

  const interviews = await db.interview.findMany({
    orderBy: { startTime: 'asc' },
    select: { protocol: { select: { versionNumber: true } } },
  });
  expect(interviews.map(({ protocol }) => protocol.versionNumber)).toEqual([
    1, 2,
  ]);
});

test('publishing again after a lost answer creates one version', async ({
  page,
  db,
}) => {
  const lineageId = await createDraft(db, SMALL_STUDY);
  const shell = new ProtocolShell(page);
  const publish = new PublishDialog(page);
  await shell.open(lineageId);
  await shell.expectEditing();
  await publish.open();
  await publish.expectReady(1);

  await page.route(
    '**/draft/stages*',
    async (route) => {
      await route.fetch();
      await route.abort('connectionreset');
    },
    { times: 1 },
  );
  await publish.confirm(1);
  await expect(
    page.getByText('Fresco cannot confirm that the version is published'),
  ).toBeVisible();
  expect(await db.protocol.count()).toBe(1);

  await publish.confirm(1);
  await publish.expectLive(1);
  expect(await db.protocol.count()).toBe(1);
});
