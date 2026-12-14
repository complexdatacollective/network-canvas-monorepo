// Helpers for driving the protocol editor inside REDCap (pages/architect.php).
// Every locator is in the editor's frame.
import { BASE, sql } from './lib.mjs';

export const editorUrl = (pid) =>
  `${BASE}/ExternalModules/?prefix=network_canvas&page=pages%2Farchitect&pid=${pid}`;

/** Opens the editor and waits until it has loaded the project's protocol. */
export async function openEditor(page, pid) {
  const started = Date.now();
  await page.goto(editorUrl(pid));
  const frame = await (
    await page.waitForSelector('#nc-arch-frame')
  ).contentFrame();
  await frame
    .getByRole('heading', { name: 'Network Canvas protocol editor' })
    .waitFor({ timeout: 60000 });
  await frame
    .locator('[data-nc="saved"]')
    .filter({ hasText: 'Saved to REDCap' })
    .waitFor({ timeout: 120000 });
  return { frame, ms: Date.now() - started };
}

/** A value of the module's project settings, as stored. */
export const setting = (pid, key) =>
  sql(
    `select value from redcap_external_module_settings where project_id = ${pid} and \`key\` = '${key}'`,
  ).replace(/\\\\/g, '\\');

export const revision = (pid) => Number(setting(pid, 'architect-revision'));

/** Waits until REDCap has a revision after `before`, and returns it. */
export async function waitForRevision(pid, before, timeout = 120000) {
  const end = Date.now() + timeout;
  for (;;) {
    const now = revision(pid);
    if (now > before) return now;
    if (Date.now() > end) throw new Error(`no save after revision ${before}`);
    await new Promise((r) => setTimeout(r, 200));
  }
}

export const savedLabel = (frame) =>
  frame.locator('[data-nc="saved"]').getAttribute('data-label');

export const chip = (frame) =>
  frame.locator('[data-nc="redcap-status"]').getAttribute('data-state-label');

export const publishLabel = async (frame) =>
  (await frame.locator('[data-nc-action="publish"]').innerText()).trim();

/** Opens the status details (if they are not open) once they have compared. */
export async function details(frame) {
  const d = frame.locator('[data-nc="redcap-details"]');
  if (!(await d.count()))
    await frame.locator('[data-nc="redcap-status"]').click();
  await d.waitFor();
  await d.getByText('Comparing…').waitFor({ state: 'detached' });
  await frame.waitForTimeout(400);
  return d;
}

export async function closeDetails(frame) {
  if (!(await frame.locator('[data-nc="redcap-details"]').count())) return;
  await frame.locator('body').press('Escape');
  await frame
    .locator('[data-nc="redcap-details"]')
    .waitFor({ state: 'detached' });
}

/** The details' text, with white space collapsed; the details are closed again. */
export async function detailsText(frame) {
  const text = (await (await details(frame)).innerText()).replace(/\s+/g, ' ');
  await closeDetails(frame);
  return text;
}

export async function enterDraftMode(frame) {
  const d = await details(frame);
  await d.locator('[data-nc-action="enter-draft"]').click();
  await frame
    .locator('[data-nc="redcap-status"][data-state-label="Draft Mode"]')
    .waitFor({ timeout: 60000 });
  await d.getByText('Comparing…').waitFor({ state: 'detached' });
  await closeDetails(frame);
}

/** Publishes from the bar and waits until interviews use the saved version. */
export async function publish(frame) {
  const button = frame.locator('[data-nc-action="publish"]');
  await button.filter({ hasText: 'Publish for interviews' }).waitFor();
  await frame.waitForFunction(
    () =>
      !document
        .querySelector('[data-nc-action="publish"]')
        ?.hasAttribute('disabled'),
  );
  await button.click();
  await button
    .filter({ hasText: /^Published: version/ })
    .waitFor({ timeout: 120000 });
}

export const outline = (frame) =>
  frame.getByRole('navigation', { name: 'Protocol sections' });

export async function openSection(frame, name) {
  await outline(frame).getByRole('button', { name, exact: true }).click();
  await frame.getByRole('heading', { name, level: 2 }).waitFor();
}

/** Opens a stage from the outline, whose rows are named "<stage> <type>". */
export async function openStage(frame, name) {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  await outline(frame)
    .getByRole('button', { name: new RegExp(`^${escaped} [A-Z]`) })
    .click();
  await frame
    .getByRole('textbox', { name: 'Stage name' })
    .waitFor({ timeout: 30000 });
}

/** Adds a stage of a type from the outline's stage picker. */
export async function addStage(frame, type, name) {
  await frame.locator('[data-nc="add-stage"]').click();
  await frame.locator(`[data-stage-type="${type}"]`).click();
  await frame
    .getByRole('textbox', { name: 'Stage name' })
    .waitFor({ timeout: 30000 });
  await setStageName(frame, name);
}

export async function setStageName(frame, name) {
  const input = frame.getByRole('textbox', { name: 'Stage name' });
  await input.fill(`${name} (naming)`);
  await input.fill(name);
}

/** Saves the open stage and waits until REDCap has the save. */
export async function saveStage(frame) {
  await frame.getByRole('button', { name: 'Save stage' }).click();
  await frame
    .locator('[data-nc="saved"]')
    .filter({ hasText: 'Saved to REDCap at' })
    .waitFor({ timeout: 120000 });
  await frame.waitForTimeout(500);
}

export const section = (frame, title) =>
  frame.getByRole('region', { name: title, exact: true });
export const field = (frame, name) =>
  frame.locator(`[data-field-name="${name}"]`);

/** Adds a form question that collects a new attribute, as a researcher does. */
export async function addQuestion(frame, { attribute, control, question }) {
  await section(frame, 'Form configuration')
    .getByRole('button', { name: 'Create new form field', exact: true })
    .click();
  const dialog = frame.getByRole('dialog', { name: 'Create form field' });
  await dialog.getByRole('combobox', { name: /^Attribute/ }).click();
  // The picker's search box takes focus once its popup has opened.
  await frame.waitForFunction(
    () => document.activeElement?.tagName === 'INPUT',
  );
  await frame.locator(':focus').fill(attribute);
  await frame
    .getByRole('option', { name: new RegExp(`Create “${attribute}”`) })
    .click();
  await dialog
    .getByRole('combobox', { name: /^Input control/ })
    .selectOption({ label: control });
  const text = dialog.locator('[contenteditable="true"]').first();
  await text.click();
  await frame.page().keyboard.type(question);
  await dialog.getByRole('button', { name: 'Add', exact: true }).click();
  await dialog.waitFor({ state: 'detached' });
}

async function confirmSubjectChange(frame) {
  for (const label of ['Choose the node type', 'Change the node type']) {
    const confirm = frame.getByRole('button', { name: label, exact: true });
    if (await confirm.count()) {
      await confirm.click();
      await confirm.waitFor({ state: 'detached' });
      return;
    }
  }
}

export async function selectOrCreateNodeType(frame, name) {
  const picker = frame.getByRole('radiogroup', {
    name: 'Node type',
    exact: true,
  });
  await picker.waitFor();
  const existing = picker.getByRole('radio', { name, exact: true });
  if (await existing.count()) {
    await existing.first().locator('xpath=ancestor::label[1]').click();
    await confirmSubjectChange(frame);
    return;
  }
  const create = 'Create new node type';
  await frame.getByRole('button', { name: create }).click();
  const dialog = frame.getByRole('dialog', { name: create });
  await dialog.getByRole('textbox', { name: 'Node type name' }).fill(name);
  await dialog.getByRole('button', { name: 'Save entity' }).click();
  await confirmSubjectChange(frame);
  await dialog.waitFor({ state: 'detached' });
}

export async function fillRichText(frame, name, text) {
  const editor = frame.getByRole('textbox', { name });
  await editor.waitFor();
  await editor.click();
  await editor.fill(text);
}

export async function addPrompt(frame, text) {
  await field(frame, 'prompts')
    .getByRole('button', { name: 'Create new prompt', exact: true })
    .click();
  await fillRichText(frame, 'Prompt text', text);
  const submit = frame.getByRole('button', { name: 'Add', exact: true });
  await submit.click();
  await submit.waitFor({ state: 'detached' });
}

/**
 * Replaces the protocol with a .netcanvas file through "Protocol file >
 * Import a protocol file". The editor reloads from REDCap's copy; resolves
 * once that copy is open and saved.
 */
export async function importProtocol(page, frame, pid, path) {
  const before = revision(pid);
  await frame.locator('[data-nc-action="file-menu"]').click();
  const [chooser] = await Promise.all([
    page.waitForEvent('filechooser'),
    frame.locator('[data-nc-action="import-netcanvas"]').click(),
  ]);
  await chooser.setFiles(path);
  await frame.getByRole('button', { name: 'Replace the protocol' }).click();
  const end = Date.now() + 120000;
  while (revision(pid) <= before) {
    if (Date.now() > end) throw new Error(`${path} was not saved`);
    await page.waitForTimeout(200);
  }
  return (await openEditor(page, pid)).frame;
}

/** Moves the project to production through Project Setup's own button. */
export async function moveToProduction(page, pid) {
  await page.goto(`${BASE}/ProjectSetup/index.php?pid=${pid}`);
  await page
    .getByRole('button', { name: 'Move project to production' })
    .click();
  await page.locator('#status_dialog').waitFor({ state: 'visible' });
  await page.check('#keep_data').catch(() => undefined);
  await Promise.all([
    page.waitForURL(/msg=movetoprod/, { timeout: 60000 }),
    page
      .getByRole('button', { name: /YES, Move to Production Status/ })
      .click(),
  ]);
}

/** Submits the draft on the Online Designer; says what REDCap did with it. */
export async function submitDraft(page, pid) {
  await page.goto(`${BASE}/Design/online_designer.php?pid=${pid}`);
  await page.locator('input[value="Submit Changes for Review"]').click();
  const confirm = page.locator('#confirm-review');
  await confirm.waitFor({ state: 'visible' });
  await Promise.all([
    page.waitForNavigation({ timeout: 60000 }),
    page
      .locator('.ui-dialog')
      .filter({ has: confirm })
      .getByRole('button', { name: 'Submit', exact: true })
      .click(),
  ]);
  await page.waitForLoadState('load');
  const text = (await page.locator('body').innerText()).replace(/\s+/g, ' ');
  return {
    automatic: /changes you just submitted were made AUTOMATICALLY/i.test(text),
    awaitingReview: /Awaiting review of project changes/i.test(text),
  };
}

/** An administrator approves the submitted draft on REDCap's own page. */
export async function approveDraft(page, pid) {
  await page.goto(`${BASE}/Design/project_modifications.php?pid=${pid}`);
  await page.locator('#commitBtns button.btn-primaryrc').first().click();
  const dialog = page.locator('.ui-dialog:visible');
  await dialog.waitFor();
  await Promise.all([
    page.waitForNavigation({ timeout: 60000 }),
    dialog.getByRole('button').last().click(),
  ]);
  await page.waitForLoadState('load');
}
