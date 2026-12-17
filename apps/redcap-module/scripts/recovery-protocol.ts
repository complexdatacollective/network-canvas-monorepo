/*
 * Test protocol for the browser's encrypted copy (e2e/recover-recreated.mjs):
 * a Person node type, a quick-add name generator as the first stage, and a
 * finish stage. Its schema is the current one, so an interview resumes.
 *
 *   tsx scripts/recovery-protocol.ts <out.netcanvas>
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { SyntheticInterview } from '@codaco/protocol-utilities';

const out = path.resolve(process.argv[2] ?? 'recovery.netcanvas');
const synth = new SyntheticInterview(4244);
const person = synth.addNodeType({ name: 'Person' });
const stage = synth.addStage('NameGeneratorQuickAdd', {
  subject: { entity: 'node', types: [person.id] },
});
stage.addPrompt({ text: 'Name the people you know.' });
synth.addFinishSessionStage();

// The file format has no `id` or `assets` list (those are the runtime payload's).
const { id: _id, assets: _assets, ...rest } = synth.getProtocol();
const protocol = { ...rest, name: 'NC recovery test' };
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nc-recovery-'));
fs.writeFileSync(
  path.join(dir, 'protocol.json'),
  JSON.stringify(protocol, null, 2),
);
fs.rmSync(out, { force: true });
execFileSync('zip', ['-j', '-q', out, path.join(dir, 'protocol.json')]);
console.log(JSON.stringify({ out }));
