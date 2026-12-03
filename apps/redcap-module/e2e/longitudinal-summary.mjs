// Longitudinal prototype: the summary fields are calculated per event. Deletes
// one Wave 2 person instance through the API, saves the record's Wave 2
// nc_ego form on the data entry page (redcap_save_record), and reads the
// count of people in both waves.
//
//   node e2e/longitudinal-summary.mjs <state-dir> <record> <instance to delete in Wave 2>
import fs from 'node:fs';

import { chromium } from 'playwright';

import { BASE, api, signIn } from './lib.mjs';

const [state, record, instance] = process.argv.slice(2);
const project = JSON.parse(fs.readFileSync(`${state}/project.json`, 'utf8'));
const [, e2] = Object.values(project.events);
const counts = async () =>
  Object.fromEntries(
    (
      await api(project, {
        content: 'record',
        type: 'flat',
        records: record,
        fields: 'record_id,nc_count_person',
      })
    )
      .filter((r) => !r.redcap_repeat_instrument)
      .map((r) => [r.redcap_event_name, r.nc_count_person]),
  );
const out = { before: await counts() };
out.deleted = await api(project, {
  'content': 'record',
  'action': 'delete',
  'records[0]': record,
  'event': 'wave_2_arm_1',
  'instrument': 'nc_node_person',
  'repeat_instance': instance,
});
out.afterDelete = await counts();
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage();
await signIn(page);
await page.goto(
  `${BASE}/DataEntry/index.php?pid=${project.pid}&id=${record}&event_id=${e2}&page=nc_ego`,
);
await Promise.all([
  page.waitForLoadState('load'),
  page.click('#submit-btn-saverecord'),
]);
await browser.close();
out.afterSave = await counts();
console.log(JSON.stringify(out, null, 1));
