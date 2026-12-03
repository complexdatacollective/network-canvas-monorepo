// Architect inside REDCap, development: author a protocol and check that
// REDCap's fields change at once.
//   node e2e/arch-dev.mjs <state> <screenshots>
import fs from 'node:fs';

import { chromium } from 'playwright';

import * as A from './architect-lib.mjs';
import { BASE, signIn, loadProject, api } from './lib.mjs';

const [state, shots] = process.argv.slice(2);
const project = loadProject(state);
const pid = project.pid;
const out = { pid, steps: [] };
const browser = await chromium.launch({ headless: true });
const page = await (
  await browser.newContext({ viewport: { width: 1440, height: 900 } })
).newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const shot = (n, full = false) =>
  page.screenshot({ path: `${shots}/architect-${n}.png`, fullPage: full });

async function step(label, fn, shotName) {
  const before = await A.archState(frame);
  const t = Date.now();
  await fn();
  const s = await A.waitForSave(frame, before.revision);
  const rec = {
    label,
    wallMs: Date.now() - t,
    roundTripMs: s.lastSaveMs,
    revision: s.revision,
    sync: s.status.sync,
    bar: await A.barText(page),
  };
  out.steps.push(rec);
  console.log(
    label,
    JSON.stringify({
      roundTripMs: rec.roundTripMs,
      outcome: rec.sync?.outcome,
      syncMs: rec.sync?.ms,
      added: rec.sync?.added,
    }),
  );
  if (shotName) await shot(shotName);
  return rec;
}

await signIn(page);
const opened = await A.openArchitect(page, pid);
let frame = opened.frame;
out.openMs = opened.ms;
await shot('01-dev-opened');

await step(
  'name generator',
  async () => {
    await A.createStage(frame, 'NameGeneratorQuickAdd', 0);
    await A.setStageName(frame, 'People you know');
    await A.selectOrCreateNodeType(frame, 'Person');
    await A.quickAddVariable(frame, 'name');
    await A.addPrompt(
      frame,
      'Name the people you talk to about important matters.',
    );
    await shot('02-dev-name-generator-editor');
    await A.finishEditing(frame);
  },
  '03-dev-after-name-generator',
);

await step(
  'ego form',
  async () => {
    await A.createStage(frame, 'EgoForm', 1);
    await A.setStageName(frame, 'About you');
    await A.field(frame, 'introductionPanel.title')
      .getByRole('textbox')
      .fill('About you');
    await A.fillRichText(
      frame,
      'Introduction text',
      'A few questions about you.',
    );
    await A.addFormField(frame, {
      variableName: 'hometown',
      promptText: 'Where did you grow up?',
      inputControl: 'Text Input',
    });
    await A.finishEditing(frame);
  },
  '04-dev-after-ego-form',
);

await step(
  'alter form',
  async () => {
    await A.createStage(frame, 'AlterForm', 2);
    await A.setStageName(frame, 'About each person');
    await A.selectOrCreateNodeType(frame, 'Person');
    await A.addFormField(frame, {
      variableName: 'age',
      promptText: 'How old is this person?',
      inputControl: 'Number Input',
    });
    await A.addFormField(frame, {
      variableName: 'close',
      promptText: 'Do you feel close to this person?',
      inputControl: 'Boolean Choice',
    });
    await shot('05-dev-alter-form-editor');
    await A.finishEditing(frame);
  },
  '06-dev-after-alter-form',
);

// Renaming a variable changes only its REDCap label: the field name was
// fixed when the variable was created.
await step(
  'rename age',
  async () => {
    await A.go(frame, '/protocol/codebook');
    await frame
      .getByRole('button', { name: 'Edit attribute name: age' })
      .click();
    const d = frame.getByRole('dialog');
    await d
      .getByRole('textbox', { name: 'Attribute name' })
      .fill('age_in_years');
    await d.getByRole('button', { name: 'Save Changes' }).click();
    await d.waitFor({ state: 'detached' });
  },
  '07-dev-renamed-variable',
);

// Development publishes automatically once the fields are in place.
const s = await A.waitForState(
  frame,
  (x) => x.status?.upToDate && !x.publishing,
  { what: 'automatic publish' },
);
out.published = s.status.published;
await shot('08-dev-published');
out.metadata = (await api(project, { content: 'metadata' })).map(
  (r) => `${r.form_name}.${r.field_name}:${r.field_type}`,
);
out.repeating = await api(project, { content: 'repeatingFormsEvents' });

await page.goto(`${BASE}/Design/data_dictionary_codebook.php?pid=${pid}`);
await shot('09-dev-redcap-codebook', true);
await page.goto(`${BASE}/Design/online_designer.php?pid=${pid}`);
await shot('10-dev-redcap-online-designer');
out.errors = errors;
console.log(
  JSON.stringify(
    { ...out, steps: out.steps.map(({ bar, ...r }) => r) },
    null,
    1,
  ),
);
fs.writeFileSync(`${state}/arch-dev.json`, JSON.stringify(out, null, 1));
await browser.close();
