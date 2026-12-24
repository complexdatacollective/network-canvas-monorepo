import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { afterEach, beforeEach, test } from 'vitest';

const script = fileURLToPath(new URL('./move-messages.mjs', import.meta.url));

let root;
let from;
let to;

const localeFile = (packageDir, name) =>
  path.join(packageDir, 'src/locales', name);
const write = (packageDir, name, value) =>
  writeFileSync(
    localeFile(packageDir, name),
    `${JSON.stringify(value, null, 2)}\n`,
  );
const read = (packageDir, name) =>
  JSON.parse(readFileSync(localeFile(packageDir, name), 'utf8'));

const english = (messages) =>
  Object.fromEntries(
    Object.entries(messages).map(([id, defaultMessage]) => [
      id,
      { defaultMessage, description: 'What the message is for.' },
    ]),
  );

const declare = (messages) =>
  writeFileSync(
    path.join(to, 'src/messages.ts'),
    [
      "import { defineMessages } from '@codaco/app-i18n/messages';",
      'export const messages = defineMessages({',
      ...Object.entries(messages).map(
        ([id, defaultMessage], index) =>
          `  m${index}: { id: ${JSON.stringify(id)}, defaultMessage: ${JSON.stringify(defaultMessage)}, description: 'What the message is for.' },`,
      ),
      '});',
      '',
    ].join('\n'),
  );

const move = (map) => {
  const mapFile = path.join(root, 'map.json');
  writeFileSync(mapFile, JSON.stringify(map));
  return spawnSync(
    process.execPath,
    [script, '--from', from, '--to', to, '--map', mapFile],
    { encoding: 'utf8' },
  );
};

/** Every file of both packages, by path, as it is on the disk. */
const contents = () =>
  Object.fromEntries(
    [from, to].flatMap((packageDir) =>
      readdirSync(path.join(packageDir, 'src/locales')).map((name) => [
        localeFile(packageDir, name),
        readFileSync(localeFile(packageDir, name), 'utf8'),
      ]),
    ),
  );

/** Every string of the catalogs `names` of both packages, sorted. */
const valuesOf = (...names) =>
  [from, to]
    .flatMap((packageDir) =>
      names.flatMap((name) => Object.values(read(packageDir, name))),
    )
    .toSorted((a, b) => a.localeCompare(b));

beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), 'move-messages-'));
  from = path.join(root, 'from');
  to = path.join(root, 'to');
  for (const packageDir of [from, to]) {
    mkdirSync(path.join(packageDir, 'src/locales'), { recursive: true });
  }

  write(
    from,
    'en.json',
    english({
      'app.color': 'Color',
      'app.kept': 'Kept',
      'app.reworded': 'Open Architect',
      'app.save': 'Save',
      'app.stale': 'Delete the stage',
      'app.untranslated': 'Resources',
    }),
  );
  write(from, 'es.json', {
    'app.color': 'Color (es)',
    'app.kept': 'Conservado',
    'app.reworded': 'Abrir Architect',
    'app.save': 'Guardar',
    'app.stale': 'Eliminar',
  });
  write(from, 'es.source.json', {
    'app.color': 'Color',
    'app.kept': 'Kept',
    'app.reworded': 'Open Architect',
    'app.save': 'Save',
    'app.stale': 'Delete',
  });
  write(from, 'en-GB.json', { 'app.color': 'Colour' });
  write(from, 'en-GB.source.json', { 'app.color': 'Color' });

  write(to, 'en.json', english({ 'shared.other': 'Other' }));
  write(to, 'es.json', { 'shared.other': 'Otro' });
  write(to, 'es.source.json', { 'shared.other': 'Other' });
  write(to, 'en-GB.json', {});
  write(to, 'en-GB.source.json', {});
  declare({
    'shared.color': 'Color',
    'shared.other': 'Other',
    'shared.reworded': 'Open {appName}',
    'shared.save': 'Save',
    'shared.stale': 'Delete the stage',
    'shared.untranslated': 'Resources',
  });
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

test('moves a translation of an identical string with its English record', () => {
  const result = move({ 'app.save': 'shared.save' });

  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(read(to, 'es.json'), {
    'shared.other': 'Otro',
    'shared.save': 'Guardar',
  });
  assert.deepEqual(read(to, 'es.source.json'), {
    'shared.other': 'Other',
    'shared.save': 'Save',
  });
  assert.equal(read(from, 'es.json')['app.save'], undefined);
  assert.equal(read(from, 'es.source.json')['app.save'], undefined);
  assert.equal(read(from, 'es.json')['app.kept'], 'Conservado');
  assert.match(result.stdout, /^es: 1 moved, 0 not moved$/m);
});

test('moves an en-GB override', () => {
  const result = move({
    'app.color': 'shared.color',
    'app.save': 'shared.save',
  });

  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(read(to, 'en-GB.json'), { 'shared.color': 'Colour' });
  assert.deepEqual(read(to, 'en-GB.source.json'), { 'shared.color': 'Color' });
  assert.deepEqual(read(from, 'en-GB.json'), {});
  assert.deepEqual(read(from, 'en-GB.source.json'), {});
  // Most messages need no override, so one without is not a missing one.
  assert.match(result.stdout, /^en-GB: 1 moved, 0 not moved$/m);
});

test('refuses a stale, a reworded and a missing translation, and names each', () => {
  const result = move({
    'app.reworded': 'shared.reworded',
    'app.stale': 'shared.stale',
    'app.untranslated': 'shared.untranslated',
  });

  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(read(to, 'es.json'), { 'shared.other': 'Otro' });
  assert.deepEqual(read(to, 'es.source.json'), { 'shared.other': 'Other' });
  assert.deepEqual(Object.keys(read(from, 'es.json')), [
    'app.color',
    'app.kept',
    'app.save',
  ]);
  assert.match(result.stdout, /^es: 0 moved, 3 not moved$/m);
  assert.match(result.stdout, /app\.stale -> shared\.stale: .*older English/);
  assert.match(
    result.stdout,
    /app\.reworded -> shared\.reworded: .*English changed/,
  );
  assert.match(
    result.stdout,
    /app\.untranslated -> shared\.untranslated: .*no translation/,
  );
});

test('changes no value', () => {
  const catalogs = ['es.json', 'en-GB.json'];
  const records = ['es.source.json', 'en-GB.source.json'];
  const before = [valuesOf(...catalogs), valuesOf(...records)];

  const result = move({
    'app.color': 'shared.color',
    'app.save': 'shared.save',
  });

  assert.equal(result.status, 0, result.stderr);
  assert.equal(Object.keys(read(to, 'es.json')).length, 3);
  assert.deepEqual([valuesOf(...catalogs), valuesOf(...records)], before);
});

test('leaves both English catalogs for the extraction to write', () => {
  const before = [read(from, 'en.json'), read(to, 'en.json')];
  assert.equal(move({ 'app.save': 'shared.save' }).status, 0);
  assert.deepEqual([read(from, 'en.json'), read(to, 'en.json')], before);
});

test.each([
  ['an unknown old id', { 'app.nowhere': 'shared.save' }, /app\.nowhere/],
  [
    'a new id that the target package does not declare',
    { 'app.save': 'shared.nowhere' },
    /shared\.nowhere/,
  ],
  [
    'a new id that is in use for different English',
    { 'app.save': 'shared.other' },
    /shared\.other/,
  ],
  [
    'one new id for two old ids',
    { 'app.save': 'shared.save', 'app.kept': 'shared.save' },
    /shared\.save/,
  ],
])('stops on %s and writes nothing', (_name, map, named) => {
  const before = contents();
  // A valid entry first, which must not be moved either.
  const result = move({ 'app.color': 'shared.color', ...map });

  assert.notEqual(result.status, 0);
  assert.match(result.stderr, named);
  assert.deepEqual(contents(), before);
});

test('does not replace a translation that the target package already has', () => {
  write(to, 'es.json', { 'shared.other': 'Otro', 'shared.save': 'Salvar' });
  const before = contents();

  const result = move({ 'app.save': 'shared.save' });

  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /shared\.save/);
  assert.deepEqual(contents(), before);
});
