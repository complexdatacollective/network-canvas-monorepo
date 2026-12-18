// Open Architect inside REDCap for a project and wait until the working copy
// is saved and (in development) published. With no working copy yet, Architect
// starts from the project's interview protocol file (architect-load startFrom).
//   node e2e/arch-open.mjs <state> <screenshots>
import fs from 'node:fs';

import { chromium } from 'playwright';

import * as A from './architect-lib.mjs';
import { signIn, loadProject, api } from './lib.mjs';

const [state, shots] = process.argv.slice(2);
const project = loadProject(state);
const browser = await chromium.launch({ headless: true });
const page = await (
  await browser.newContext({ viewport: { width: 1440, height: 900 } })
).newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await signIn(page);
const { frame, ms } = await A.openArchitect(page, project.pid);
const stages = await frame
  .getByRole('list', { name: 'Protocol stages' })
  .getByRole('listitem')
  .count();
const s = await A.waitForState(
  frame,
  (x) => x.status?.upToDate && !x.publishing && !x.saving && !x.queued,
  { what: 'saved and published', timeout: 240000 },
);
await page.screenshot({ path: `${shots}/silos-architect.png` });
const out = {
  openMs: ms,
  stagesShown: stages,
  revision: s.revision,
  error: s.error,
  publishNote: s.publishNote,
  sync: s.status.sync && {
    outcome: s.status.sync.outcome,
    added: s.status.sync.added?.length,
    changed: s.status.sync.changed?.length,
    removed: s.status.sync.removed?.length,
    repeatingSet: s.status.sync.repeatingSet,
  },
  published: s.status.published,
  fieldProblems: s.status.fieldProblems,
  bar: await A.barText(page),
  fields: (await api(project, { content: 'metadata' })).length,
  errors,
};
console.log(JSON.stringify(out, null, 1));
fs.writeFileSync(`${state}/arch-open.json`, JSON.stringify(out, null, 1));
await browser.close();
