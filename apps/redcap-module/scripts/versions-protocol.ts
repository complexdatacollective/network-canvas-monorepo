/*
 * Test protocol for exports of interviews made with an earlier version of
 * the protocol (e2e/export-versions.mjs): an ego form with a categorical
 * question, "Where do you spend your time?" (Family, Work, School), then a finish
 * stage. With --without-family, the Family option is removed: the second
 * version of the same protocol (the same seed gives the same IDs).
 *
 *   tsx scripts/versions-protocol.ts <out.netcanvas> [--without-family]
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { SyntheticInterview } from '@codaco/protocol-utilities';

const out = path.resolve(process.argv[2] ?? 'versions.netcanvas');
const withoutFamily = process.argv.includes('--without-family');
const synth = new SyntheticInterview(4245);
const ego = // An Ego Form's document is the heading "About you" above its fields.
  synth.addStage('EgoForm');
const places = synth.addEgoVariable({
  type: 'categorical',
  component: 'CheckboxGroup',
  name: 'places',
  options: [
    ...(withoutFamily ? [] : [{ label: 'Family', value: 'family' }]),
    { label: 'Work', value: 'work' },
    { label: 'School', value: 'school' },
  ],
});
ego.addFormField({
  variable: places.id,
  component: 'CheckboxGroup',
  prompt: 'Where do you spend your time?',
});
synth.addFinishSessionStage();

// The file format has no `id` or `assets` list (those are the runtime payload's).
const { id: _id, assets: _assets, ...rest } = synth.getProtocol();
const protocol = { ...rest, name: 'NC versions test' };
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nc-versions-'));
fs.writeFileSync(
  path.join(dir, 'protocol.json'),
  JSON.stringify(protocol, null, 2),
);
fs.rmSync(out, { force: true });
execFileSync('zip', ['-j', '-q', out, path.join(dir, 'protocol.json')]);
console.log(JSON.stringify({ out }));
