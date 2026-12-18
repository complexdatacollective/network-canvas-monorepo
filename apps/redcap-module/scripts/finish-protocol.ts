/*
 * Test protocol for finishing an interview: one page of text, then a finish
 * stage that ends the interview as soon as it is reached (automatic mode).
 *
 *   tsx scripts/finish-protocol.ts <out.netcanvas>
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { SyntheticInterview } from '@codaco/protocol-utilities';

const out = path.resolve(process.argv[2] ?? 'finish.netcanvas');
const synth = new SyntheticInterview(4243);
synth.addInformationStage({ title: 'Welcome', text: 'Thank you for coming.' });
synth.addFinishSessionStage({ mode: 'automatic' });

// The file format has no `id` or `assets` list (those are the runtime payload's).
const { id: _id, assets: _assets, ...rest } = synth.getProtocol();
const protocol = { ...rest, name: 'NC finish test' };
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nc-finish-'));
fs.writeFileSync(
  path.join(dir, 'protocol.json'),
  JSON.stringify(protocol, null, 2),
);
fs.rmSync(out, { force: true });
execFileSync('zip', ['-j', '-q', out, path.join(dir, 'protocol.json')]);
console.log(JSON.stringify({ out }));
