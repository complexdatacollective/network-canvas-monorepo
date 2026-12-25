import type { Page } from 'playwright/test';

import { expect, test } from '../fixtures/app';
import { createDraft } from '../fixtures/db';
import { protocolWith } from '../fixtures/protocols';
import { ProtocolShell } from '../pageobjects/ProtocolShell';
import type { StageEditor } from '../pageobjects/StageEditor';
import { StagesMap } from '../pageobjects/StagesMap';

const SMALL_STUDY = protocolWith('Small study', ['Welcome', 'Consent']);

const openStage = async (page: Page, lineageId: string, stage: string) => {
  await new ProtocolShell(page).open(lineageId);
  return new StagesMap(page).openStage(stage);
};

/** Each step of the guide to an Information stage, and what it marks. */
const stepsOf = (editor: StageEditor, shell: ProtocolShell) =>
  [
    ['What an information stage is', null],
    ['Write the page heading', editor.field('content')],
    ['Build the page', editor.field('content')],
    ['Decide when this stage appears', editor.section('Skip logic')],
    ['Leave notes for the interviewer', editor.section('Interviewer guidance')],
    ['Try it in Preview', shell.preview],
  ] as const;

test('the guide to a stage leads through all of its steps', async ({
  page,
  db,
}) => {
  const lineageId = await createDraft(db, SMALL_STUDY);
  const editor = await openStage(page, lineageId, 'Welcome');
  const steps = stepsOf(editor, new ProtocolShell(page));
  await editor.walkthrough.click();
  for (const [index, [title, target]] of steps.entries()) {
    if (index > 0) await editor.guideNext();
    await editor.expectGuideAt(title, target);
  }
  for (const [title, target] of steps.toReversed().slice(1)) {
    await editor.guideBack();
    await editor.expectGuideAt(title, target);
  }
  for (const _ of steps.slice(1)) await editor.guideNext();
  await editor.guide.getByRole('button', { name: 'Finish' }).click();
  await expect(editor.guide).toBeHidden();
  await expect(editor.walkthrough).toBeFocused();
});

test('the guide can be put aside, opened at a section, and closed', async ({
  page,
  db,
}) => {
  const lineageId = await createDraft(db, SMALL_STUDY);
  const editor = await openStage(page, lineageId, 'Welcome');
  await page
    .getByRole('button', { name: 'Walk me through Skip logic' })
    .click();
  const atSkipLogic = () =>
    editor.expectGuideAt(
      'Decide when this stage appears',
      editor.section('Skip logic'),
    );
  await atSkipLogic();
  await page
    .getByRole('button', { name: 'Hide the walkthrough for now' })
    .click();
  await expect(editor.guide).toBeHidden();
  await page.getByRole('button', { name: /^Resume walkthrough/u }).click();
  await atSkipLogic();
  await page.keyboard.press('Escape');
  await expect(editor.guide).toBeHidden();
});

test('the guide follows the stage that is open, not one that was left', async ({
  page,
  db,
}) => {
  const lineageId = await createDraft(db, SMALL_STUDY);
  const editor = await openStage(page, lineageId, 'Welcome');
  await new ProtocolShell(page).menu
    .getByRole('link', { name: 'Consent' })
    .click();
  await expect(editor.name).toHaveValue('Consent');
  await editor.walkthrough.click();
  await editor.guideNext();
  await editor.expectGuideAt('Write the page heading', editor.field('content'));
});

test('the guide fits on a phone', async ({ page, db }) => {
  const lineageId = await createDraft(db, SMALL_STUDY);
  const editor = await openStage(page, lineageId, 'Welcome');
  await page.setViewportSize({ width: 390, height: 800 });
  await editor.walkthrough.click();
  // The Preview button is in the menu, which is closed.
  const steps = stepsOf(editor, new ProtocolShell(page)).slice(0, -1);
  for (const [index, [title, target]] of steps.entries()) {
    if (index > 0) await editor.guideNext();
    await editor.expectGuideAt(title, target);
  }
});
