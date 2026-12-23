// Helpers for driving Architect inside REDCap (pages/architect.php). Ported
// from apps/architect/e2e/pageobjects, but every locator is in the Architect
// frame, and navigation inside Architect uses history.pushState (wouter
// listens for it), because reloading the frame at /protocol would leave
// REDCap.
import { BASE } from './lib.mjs';

export const architectUrl = (pid) =>
  `${BASE}/ExternalModules/?prefix=network_canvas&page=pages%2Farchitect&pid=${pid}`;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function openArchitect(page, pid) {
  const t = Date.now();
  await page.goto(architectUrl(pid));
  const el = await page.waitForSelector('#nc-arch-frame');
  const frame = await el.contentFrame();
  await frame
    .getByRole('list', { name: 'Protocol stages' })
    .waitFor({ timeout: 60000 });
  await frame.waitForFunction(
    () => !document.getElementById('boot-loader'),
    null,
    { timeout: 30000 },
  );
  const ms = Date.now() - t;
  await sleep(1500); // let the timeline's entrance animation finish before screenshots
  return { frame, ms };
}

export const archState = (frame) =>
  frame.evaluate(() => {
    const s = window.NC_ARCHITECT_STATE;
    return {
      revision: s.revision,
      saving: s.saving,
      queued: Boolean(s.queued),
      conflict: s.conflict,
      error: s.error,
      lastSaveMs: s.lastSaveMs,
      publishing: s.publishing,
      publishNote: s.publishNote,
      status: s.status,
      bootMs: s.bootMs,
    };
  });

/** Wait until a save after `revision` has come back from REDCap. */
export async function waitForSave(frame, revision, timeout = 60000) {
  const end = Date.now() + timeout;
  for (;;) {
    const s = await archState(frame);
    if (s.revision > revision && !s.saving && !s.queued) return s;
    if (s.error || s.conflict)
      throw new Error(`save failed: ${s.error || 'conflict'}`);
    if (Date.now() > end) throw new Error(`no save after revision ${revision}`);
    await sleep(100);
  }
}

export async function waitForState(
  frame,
  pred,
  { timeout = 60000, what = 'state' } = {},
) {
  const end = Date.now() + timeout;
  for (;;) {
    const s = await archState(frame);
    if (pred(s)) return s;
    if (Date.now() > end)
      throw new Error(
        `timed out waiting for ${what}: ${JSON.stringify(s.status).slice(0, 400)}`,
      );
    await sleep(200);
  }
}

const archFrame = async (page) =>
  (await page.waitForSelector('#nc-arch-frame')).contentFrame();

/**
 * REDCap's status as Architect's toolbar shows it: the status chip, the save
 * state and the Publish button (the separate status bar is gone).
 */
export async function barText(page) {
  const frame = await archFrame(page);
  const chip = await frame
    .locator('[data-nc="redcap-status"]')
    .getAttribute('data-state-label');
  const saved = await frame
    .locator('[data-nc="saved"]')
    .getAttribute('data-label');
  const publish = (
    await frame.locator('[data-nc-action="publish"]').innerText()
  ).trim();
  return `REDCap: ${chip}; ${saved}; ${publish}`;
}

/** Opens the REDCap status popover (if it is not open) and returns it. */
export async function openStatus(frame) {
  const details = frame.locator('[data-nc="redcap-details"]');
  if (!(await details.count()))
    await frame.locator('[data-nc="redcap-status"]').click();
  await details.waitFor();
  return details;
}

export async function closeStatus(frame) {
  if (await frame.locator('[data-nc="redcap-details"]').count()) {
    await frame.locator('body').press('Escape');
    await frame
      .locator('[data-nc="redcap-details"]')
      .waitFor({ state: 'detached' });
  }
}

/** The actions that the status bar had: Publish (toolbar) and Enter Draft Mode (status popover). */
export async function clickAction(page, action) {
  const frame = await archFrame(page);
  if (action === 'publish') {
    await frame.locator('[data-nc-action="publish"]').click();
    return;
  }
  const details = await openStatus(frame);
  await details.locator(`[data-nc-action="${action}"]`).click();
}

export async function go(frame, path) {
  await frame.evaluate((p) => history.pushState(null, '', p), path);
}

/* ------------------------------------------------------------ editor */

export async function createStage(frame, type, insertAtIndex) {
  await go(
    frame,
    `/protocol/stage/new?type=${type}&insertAtIndex=${insertAtIndex}`,
  );
  await frame
    .getByRole('textbox', { name: 'Stage name' })
    .waitFor({ timeout: 30000 });
}

export async function openStage(frame, label) {
  await go(frame, '/protocol');
  const row = frame
    .getByRole('list', { name: 'Protocol stages' })
    .getByRole('listitem')
    .filter({ has: frame.getByRole('heading', { level: 4, name: label }) });
  await row.getByRole('heading', { level: 4, name: label }).click();
  await frame
    .getByRole('textbox', { name: 'Stage name' })
    .waitFor({ timeout: 30000 });
}

export async function setStageName(frame, name) {
  const input = frame.getByRole('textbox', { name: 'Stage name' });
  await input.fill(`${name} (naming)`);
  await input.fill(name);
}

export const section = (frame, title) =>
  frame.getByRole('region', { name: title, exact: true });
export const field = (frame, name) =>
  frame.locator(`[data-field-name="${name}"]`);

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

async function chooseOrCreateAttribute(frame, fieldLocator, attributeName) {
  // The attribute control is a combobox ("Select an attribute"); its list
  // has a search box and offers "Create “name”" for a name it does not have.
  await fieldLocator.locator('[data-field-focus-target]').first().click();
  const search = frame.getByRole('combobox', {
    name: /^Find (?:or create )?an attribute$/,
  });
  await search.waitFor();
  await search.fill(attributeName);
  const existing = frame
    .locator('[role="option"]:not([data-create-name])')
    .filter({ hasText: new RegExp(`^\\s*${attributeName}\\b`) });
  const create = frame.locator(
    `[role="option"][data-create-name="${attributeName}"][data-create-state="offered"]`,
  );
  await existing.or(create).first().waitFor();
  if (await existing.count()) await existing.first().click();
  else await create.click();
  await search.waitFor({ state: 'detached', timeout: 30000 });
}

export async function quickAddVariable(frame, name) {
  await chooseOrCreateAttribute(frame, field(frame, 'quickAdd'), name);
  const toggle = section(frame, 'Validation').getByRole('switch', {
    name: 'Validation',
    exact: true,
  });
  if (
    (await toggle.count()) &&
    (await toggle.getAttribute('aria-checked')) === 'true'
  )
    await toggle.click();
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

export async function addFormField(
  frame,
  { variableName, promptText, inputControl = 'Text Input', inRow },
) {
  await section(frame, 'Form configuration')
    .getByRole('button', { name: 'Create new form field', exact: true })
    .click();
  const dialog = frame.getByRole('dialog', { name: 'Create form field' });
  await dialog.waitFor();
  await chooseOrCreateAttribute(
    frame,
    dialog.locator('[data-field-name="variable"]'),
    variableName,
  );
  await dialog
    .getByRole('combobox', { name: 'Input control', exact: true })
    .selectOption({ label: inputControl });
  await inRow?.(dialog);
  const prompt = dialog.getByRole('textbox', { name: 'Question text' });
  await prompt.click();
  await prompt.fill(promptText);
  await dialog.getByRole('button', { name: 'Add', exact: true }).click();
  await dialog.waitFor({ state: 'detached' });
}

export async function finishEditing(frame) {
  // The button sits in a toolbar that can be scrolled out of REDCap's
  // viewport; it submits the stage form, so press it in place.
  await frame
    .getByRole('button', { name: 'Finished Editing' })
    .evaluate((b) => b.click());
  await frame.waitForFunction(() => location.pathname === '/protocol', null, {
    timeout: 30000,
  });
}
