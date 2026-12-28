import type { CurrentProtocol } from '@codaco/protocol-validation';

import { expect, gotoProtocol, test } from '../fixtures/architect-test.js';
import { loadAllInterfacesFixture } from '../helpers/load-fixture.js';
import { readProtocolJson } from '../helpers/read-store.js';
import {
  addFormField,
  fieldBlock,
  fieldBlocks,
  fieldSettings,
  focusFormEndForField,
  formEditor,
} from '../pageobjects/editor-sections/forms.js';
import { addSociogramPrompt } from '../pageobjects/editor-sections/sociogram-prompts.js';
import { chooseFromInsertMenu } from '../pageobjects/rich-text.js';
import { StageEditor } from '../pageobjects/stage-editor.js';
import { StagesMap } from '../pageobjects/stages-map.js';
import { Toolbar } from '../pageobjects/toolbar.js';

/**
 * Undo and Redo inside an open stage editor: over the changes that are not
 * saved yet, which are separate from the steps of the protocol's own history.
 */

const NEW_ATTRIBUTE = 'closest_friend';
const NEW_PROMPT = 'Tap the friend you would call first';
const SCRIPT = 'Read this aloud';

const attributeNames = (protocol: CurrentProtocol): string[] =>
  Object.values(protocol.codebook.node ?? {}).flatMap((type) =>
    Object.values(type.variables ?? {}).map(({ name }) => name),
  );

const sociogramOf = (protocol: CurrentProtocol) => {
  const stage = protocol.stages.find(({ type }) => type === 'Sociogram');
  if (stage?.type !== 'Sociogram') throw new Error('no Sociogram stage');
  return stage;
};

test('Undo takes back every change made since the stage was opened, and Redo makes them again', async ({
  architectPage: page,
  seed,
}) => {
  const { protocol, assets } = loadAllInterfacesFixture();
  const opened = sociogramOf(protocol);
  await seed(protocol, { name: 'Stage Undo', assets });
  await gotoProtocol(page);
  await new StagesMap(page).openStage(opened.label);

  const editor = new StageEditor(page);
  const toolbar = new Toolbar(page);
  const undo = toolbar.button('undo');
  const redo = toolbar.button('redo');
  const finished = toolbar.button('finished-editing');
  const name = page.getByRole('textbox', { name: 'Stage name' });
  const skew = page.getByRole('switch', { name: 'Skew circle sizes' });
  const guidance = page.getByRole('switch', { name: 'Interviewer guidance' });
  const script = editor.richText('Interviewer script text');
  const prompt = editor.field('prompts').getByText(NEW_PROMPT);

  // Nothing has been changed, so there is nothing to offer.
  await expect(toolbar.button('return-to-timeline')).toBeVisible();
  await expect(skew).toBeChecked();
  await expect(undo).toHaveCount(0);
  await expect(redo).toHaveCount(0);

  await name.press('ControlOrMeta+a');
  await name.pressSequentially('Sociogram map');
  await skew.click();
  await addSociogramPrompt(editor, {
    text: NEW_PROMPT,
    task: { kind: 'highlight', variableNames: [NEW_ATTRIBUTE] },
  });
  await guidance.click();
  await script.click();
  await script.pressSequentially(SCRIPT);

  // Undo and Redo come first, before the ways out of the editor.
  const controls = page
    .getByRole('toolbar', { name: 'Navigation', exact: true })
    .getByRole('button');
  await expect(controls).toHaveCount(4);
  await expect(controls.nth(0)).toHaveAccessibleName('Undo');
  await expect(controls.nth(1)).toHaveAccessibleName('Redo');
  await expect(controls.nth(2)).toHaveAccessibleName('Cancel');
  await expect(redo).toHaveAttribute('aria-disabled', 'true');

  // The last change first, one step for each thing that was done.
  await undo.click();
  await expect(script).not.toContainText(SCRIPT);
  await expect(guidance).toBeChecked();
  await expect(undo).toBeFocused();
  await undo.click();
  await expect(guidance).not.toBeChecked();
  await expect(prompt).toBeVisible();
  await undo.click();
  await expect(prompt).toHaveCount(0);
  await expect(skew).not.toBeChecked();
  await undo.click();
  await expect(skew).toBeChecked();
  await expect(name).toHaveValue('Sociogram map');
  await undo.click();
  await expect(name).toHaveValue('Sociogram');

  // Back to the stage as it was opened: nothing to save.
  await expect(undo).toHaveAttribute('aria-disabled', 'true');
  await expect(undo).toBeFocused();
  await expect(finished).toHaveCount(0);

  // The keys do the same, wherever the keyboard is outside a text box.
  await page.keyboard.press('ControlOrMeta+Shift+z');
  await expect(name).toHaveValue('Sociogram map');
  await page.keyboard.press('ControlOrMeta+z');
  await expect(name).toHaveValue('Sociogram');

  for (let step = 0; step < 5; step += 1) await redo.click();
  await expect(redo).toHaveAttribute('aria-disabled', 'true');
  await expect(name).toHaveValue('Sociogram map');
  await expect(skew).not.toBeChecked();
  await expect(prompt).toBeVisible();
  await expect(script).toContainText(SCRIPT);

  await editor.expectNoIssues();
  await editor.save();
  await expect
    .poll(async () => sociogramOf(await readProtocolJson(page)).label)
    .toBe('Sociogram map');
  const saved = await readProtocolJson(page);
  const stage = sociogramOf(saved);
  expect(stage.background).toMatchObject({ skewedTowardCenter: false });
  expect(stage.prompts).toHaveLength(opened.prompts.length + 1);
  expect(stage.interviewScript).toBe(SCRIPT);
  expect(attributeNames(saved)).toContain(NEW_ATTRIBUTE);

  // All of it is one step for the protocol.
  await undo.click();
  await expect
    .poll(async () => sociogramOf(await readProtocolJson(page)))
    .toEqual(opened);
  expect(attributeNames(await readProtocolJson(page))).not.toContain(
    NEW_ATTRIBUTE,
  );
  await expect(undo).toHaveAttribute('aria-disabled', 'true');
});

test('a stage taken back to how it was opened is left without a question', async ({
  architectPage: page,
  seed,
}) => {
  const { protocol, assets } = loadAllInterfacesFixture();
  await seed(protocol, { name: 'Stage Undo Leave', assets });
  await gotoProtocol(page);
  const before = await readProtocolJson(page);
  await new StagesMap(page).openStage('Information');

  const editor = new StageEditor(page);
  const toolbar = new Toolbar(page);
  const text = editor.richText();
  const original = await text.innerText();
  await text.press('ControlOrMeta+a');
  await text.pressSequentially('Changed');
  await expect(text).toHaveText('Changed');

  // Inside the text, the keys are the text editor's own; its Undo is one
  // more change to the stage, which the stage's Undo takes back.
  await page.keyboard.press('ControlOrMeta+z');
  await expect(text).not.toHaveText('Changed');
  await toolbar.undo();
  await expect(text).toHaveText('Changed');
  await toolbar.undo();
  await expect.poll(() => text.innerText()).toBe(original);
  await expect(toolbar.button('finished-editing')).toHaveCount(0);

  await toolbar.returnToTimeline();
  await page.waitForURL(/\/protocol$/);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(await readProtocolJson(page)).toEqual(before);
});

test('a form field put in and left with no attribute is no change to undo', async ({
  architectPage: page,
  seed,
}) => {
  const { protocol, assets } = loadAllInterfacesFixture();
  await seed(protocol, { name: 'Stage Undo Field', assets });
  await gotoProtocol(page);
  await new StagesMap(page).openStage('Ego Form');

  const editor = new StageEditor(page);
  const toolbar = new Toolbar(page);
  const form = editor.section('Form Configuration');
  const fields = fieldBlocks(form);
  await expect(fields.first()).toBeVisible();
  const before = await fields.count();

  await focusFormEndForField(form);
  await chooseFromInsertMenu(formEditor(form), /^Form field/);
  const list = page.getByRole('combobox', {
    name: 'Find or create an attribute',
  });
  await expect(list).toBeVisible();
  await expect(fields).toHaveCount(before + 1);
  // One Escape closes the list of attributes, and the next the settings.
  await page.keyboard.press('Escape');
  await expect(
    fieldSettings(form).getByRole('combobox', { name: /^Attribute/ }),
  ).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(fieldSettings(form)).toHaveCount(0);
  await expect(fields).toHaveCount(before);
  await expect(toolbar.button('undo')).toHaveCount(0);
  await expect(toolbar.button('finished-editing')).toHaveCount(0);

  // Undo pressed while its settings are open takes the field out as well.
  await focusFormEndForField(form);
  await chooseFromInsertMenu(formEditor(form), /^Form field/);
  await expect(fields).toHaveCount(before + 1);
  // The list of attributes can cover the toolbar.
  await expect(list).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(list).toBeHidden();
  await expect(fieldSettings(form)).toBeVisible();
  await toolbar.undo();
  await expect(fields).toHaveCount(before);
  await expect(toolbar.button('finished-editing')).toHaveCount(0);

  // With an attribute, the field and the attribute are one step, and its
  // question, which the stage keeps outside the text of the form, another.
  await addFormField(form, {
    variableName: 'undo_attribute',
    promptText: 'Asked and taken back',
  });
  await expect(fields).toHaveCount(before + 1);
  await toolbar.undo();
  await expect(fieldBlock(form, 'Asked and taken back')).toHaveCount(0);
  await expect(fields).toHaveCount(before + 1);
  await toolbar.undo();
  await expect(fields).toHaveCount(before);
  await expect(toolbar.button('undo')).toHaveAttribute('aria-disabled', 'true');
  await expect(toolbar.button('finished-editing')).toHaveCount(0);

  await toolbar.redo();
  await toolbar.redo();
  await expect(toolbar.button('redo')).toHaveAttribute('aria-disabled', 'true');
  await expect(fieldBlock(form, 'Asked and taken back')).toHaveCount(1);
  await editor.save();
  await expect
    .poll(async () =>
      Object.values(
        (await readProtocolJson(page)).codebook.ego?.variables ?? {},
      ).map((variable) => variable.name),
    )
    .toContain('undo_attribute');
});

test('conditional text put into a text and left with nothing chosen is no change to undo', async ({
  architectPage: page,
  seed,
}) => {
  const { protocol, assets } = loadAllInterfacesFixture();
  await seed(protocol, { name: 'Stage Undo Logic', assets });
  await gotoProtocol(page);
  await new StagesMap(page).openStage('Information');

  const editor = new StageEditor(page);
  const toolbar = new Toolbar(page);
  const text = editor.richText();
  const original = await text.innerText();
  await text.locator('p').first().click();
  await chooseFromInsertMenu(editor.field('content'), /^Conditional text/);
  const settings = page.getByRole('group', {
    name: 'Conditional text settings',
    exact: true,
  });
  await expect(settings).toBeVisible();
  await expect(text.locator('[data-versions-pill]')).not.toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(settings).toHaveCount(0);
  await expect.poll(() => text.innerText()).toBe(original);
  await expect(toolbar.button('undo')).toHaveCount(0);
  await expect(toolbar.button('finished-editing')).toHaveCount(0);
});
