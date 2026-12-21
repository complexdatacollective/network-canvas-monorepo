/*
 * Test protocol for the longitudinal prototype:
 * one protocol for every wave.
 * - ego `wave` (number): set by the host to the wave's number;
 * - Person: name, closeness (ordinal), previous_closeness (text);
 * - wave 2 and later: a roster of the people named in the previous wave
 *   (resource `nc-previous-wave-person.json`, which the host answers for each
 *   record), showing last wave's closeness on each card;
 * - every wave: a quick-add name generator, then closeness on an ordinal bin.
 *
 *   tsx scripts/longitudinal-protocol.ts <out.netcanvas>
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { SyntheticInterview } from '@codaco/protocol-utilities';

const out = path.resolve(process.argv[2] ?? 'longitudinal.netcanvas');
const synth = new SyntheticInterview(5151);

const wave = synth.addEgoVariable({ type: 'number', name: 'wave' });
const person = synth.addNodeType({ name: 'Person' });
const name = person.addVariable({ type: 'text', name: 'name' });
const closeness = person.addVariable({
  type: 'ordinal',
  name: 'closeness',
  options: [
    { label: 'Very close', value: 1 },
    { label: 'Somewhat close', value: 2 },
    { label: 'Not close', value: 3 },
  ],
});
// Last wave's closeness, as the host words it (`previous_closeness`), for the
// roster's cards. It is not `closeness`, so the question is asked again.
const previousCloseness = person.addVariable({
  type: 'text',
  name: 'previous_closeness',
});

const laterWave = {
  action: 'SHOW' as const,
  filter: {
    join: 'AND' as const,
    rules: [
      {
        id: 'later-wave',
        type: 'ego' as const,
        options: {
          attribute: wave.id,
          operator: 'GREATER_THAN' as const,
          value: 1,
        },
      },
    ],
  },
};
const firstWave = {
  action: 'SHOW' as const,
  filter: {
    join: 'AND' as const,
    rules: [
      {
        id: 'first-wave',
        type: 'ego' as const,
        options: { attribute: wave.id, operator: 'EXACTLY' as const, value: 1 },
      },
    ],
  },
};

const roster = synth.addStage('NameGeneratorRoster', {
  label: 'People named last time',
  subject: { entity: 'node', types: [person.id] },
  dataSource: 'previous-wave',
  // The host's rows carry each name under the name variable's ID, and last
  // wave's other answers as `previous_<name>` columns.
  columnMapping: [
    { column: name.id, variable: name.id },
    { column: 'previous_closeness', variable: previousCloseness.id },
  ],
  panelTitle: 'People you named last time',
  skipLogic: laterWave,
  cardOptions: {
    additionalProperties: [
      { label: 'Closeness last time', variable: previousCloseness.id },
    ],
  },
});
roster.addPrompt({
  text: 'Last time, you named these people. Drag each person who is still important to you into the box.',
});

const first = synth.addStage('NameGeneratorQuickAdd', {
  label: 'Name people',
  subject: { entity: 'node', types: [person.id] },
  quickAdd: name.id,
  skipLogic: firstWave,
});
first.addPrompt({ text: 'Who are the people who are important to you?' });

const later = synth.addStage('NameGeneratorQuickAdd', {
  label: 'Name new people',
  subject: { entity: 'node', types: [person.id] },
  quickAdd: name.id,
  skipLogic: laterWave,
});
later.addPrompt({
  text: 'Is there anyone else who is important to you now? Add them here.',
});

const bin = synth.addStage('OrdinalBin', {
  label: 'Closeness',
  subject: { entity: 'node', types: [person.id] },
});
bin.addPrompt({
  text: 'How close do you feel to each person?',
  variable: closeness.id,
});

const { id: _id, assets: _assets, ...rest } = synth.getProtocol();
const protocol = {
  ...rest,
  name: 'NC longitudinal test',
  assetManifest: {
    'previous-wave': {
      id: 'previous-wave',
      type: 'network',
      name: 'People named in the previous wave',
      source: 'nc-previous-wave-person.json',
    },
  },
};
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nc-longitudinal-'));
fs.mkdirSync(path.join(dir, 'assets'));
fs.writeFileSync(
  path.join(dir, 'protocol.json'),
  JSON.stringify(protocol, null, 2),
);
// The placeholder: the host answers requests for it with the previous wave.
fs.writeFileSync(
  path.join(dir, 'assets', 'nc-previous-wave-person.json'),
  JSON.stringify({ nodes: [] }),
);
fs.rmSync(out, { force: true });
execFileSync('zip', ['-q', '-r', out, 'protocol.json', 'assets'], { cwd: dir });
console.log(
  JSON.stringify({
    out,
    ids: {
      wave: wave.id,
      person: person.id,
      name: name.id,
      closeness: closeness.id,
    },
  }),
);
