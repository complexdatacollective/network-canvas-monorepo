/*
 * Test protocol for the interview and storage fixes:
 * - ego: free text, a date of birth (full) and a birth year (year);
 * - Person: name, layout, a location, `met` (codebook DatePicker, full) and
 *   `met_year` (codebook DatePicker, year);
 * - a NetworkComposer stage that renders `met` as a MONTH picker and
 *   `met_year` as a FULL date picker, so the stage records other resolutions
 *   than the codebook's own controls;
 * - a Knows edge type drawn on the composer (density).
 *
 *   tsx scripts/fixes-protocol.ts <out.netcanvas>
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { SyntheticInterview } from '@codaco/protocol-utilities';

const out = path.resolve(process.argv[2] ?? 'fixes.netcanvas');
const synth = new SyntheticInterview(4242);

const ego = // An Ego Form's document is the heading "About you" above its fields.
  synth.addStage('EgoForm');
const egoName = synth.addEgoVariable({
  type: 'text',
  component: 'Text',
  name: 'nickname',
});
const dob = synth.addEgoVariable({
  type: 'datetime',
  component: 'DatePicker',
  name: 'date_of_birth',
});
const birthYear = synth.addEgoVariable({
  type: 'datetime',
  component: 'DatePicker',
  name: 'birth_year',
  parameters: { type: 'year', min: '1900' },
});
ego.addFormField({
  variable: egoName.id,
  component: 'Text',
  prompt: 'What should we call you?',
});
ego.addFormField({
  variable: dob.id,
  component: 'DatePicker',
  prompt: 'Date of birth',
});
ego.addFormField({
  variable: birthYear.id,
  component: 'DatePicker',
  prompt: 'Year of birth',
  parameters: { type: 'year', min: '1900' },
});

const person = synth.addNodeType({ name: 'Person' });
const name = person.addVariable({ type: 'text', name: 'name' });
const layout = person.addVariable({ type: 'layout', name: 'composer_layout' });
person.addVariable({ type: 'location', name: 'home_tract' });
const met = person.addVariable({
  type: 'datetime',
  component: 'DatePicker',
  name: 'met',
});
const metYear = person.addVariable({
  type: 'datetime',
  component: 'DatePicker',
  name: 'met_year',
  parameters: { type: 'year', min: '1900' },
});
const knows = synth.addEdgeType({ name: 'Knows' });

const stage = synth.addStage('NetworkComposer', {
  subject: { entity: 'node', type: person.id },
  quickAdd: name.id,
  layoutVariable: layout.id,
  nodeForm: {
    fields: [
      {
        variable: met.id,
        component: 'DatePicker',
        label: 'Month you met',
        parameters: { type: 'month', min: '1950-01' },
      },
      {
        variable: metYear.id,
        component: 'DatePicker',
        label: 'Date you met',
        parameters: { type: 'full' },
      },
    ],
  },
});
stage.addEdgeType({ type: knows.id });

// The file format has no `id` or `assets` list (those are the runtime payload's).
const { id: _id, assets: _assets, ...rest } = synth.getProtocol();
const protocol = { ...rest, name: 'NC fixes test' };
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nc-fixes-'));
fs.writeFileSync(
  path.join(dir, 'protocol.json'),
  JSON.stringify(protocol, null, 2),
);
fs.rmSync(out, { force: true });
execFileSync('zip', ['-j', '-q', out, path.join(dir, 'protocol.json')]);
console.log(
  JSON.stringify({
    out,
    ids: {
      met: met.id,
      metYear: metYear.id,
      dob: dob.id,
      birthYear: birthYear.id,
      egoName: egoName.id,
    },
  }),
);
