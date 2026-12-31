import { execFileSync } from 'node:child_process';
import {
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

/**
 * `suppresses` repeats how oxlint matches disable comments to reports. This
 * runs both over the same generated files, so a change in oxlint fails here.
 */
const REPO_ROOT = fileURLToPath(new URL('../../', import.meta.url));
const OXLINT = join(REPO_ROOT, 'node_modules/.bin/oxlint');
const DIRECTIVES = join(
  REPO_ROOT,
  'tooling/oxlint/plugins/codaco/directives.mjs',
);
const GENERATED_FILES = 1500;

const workDirectory = realpathSync(
  mkdtempSync(join(tmpdir(), 'codaco-directives-')),
);
afterAll(() => rmSync(workDirectory, { recursive: true, force: true }));

const predictionsPath = join(workDirectory, 'predictions.ndjson');
const pluginPath = join(workDirectory, 'plugin.mjs');
const configPath = join(workDirectory, 'oxlintrc.json');

// Reports a point, a span over several lines, and the comments themselves.
const PLUGIN = `
import { appendFileSync } from 'node:fs';
import { suppresses } from ${JSON.stringify(DIRECTIVES)};

const probe = {
  create(context) {
    const reports = [];
    const report = (descriptor, start) => {
      context.report({ ...descriptor, message: 'probe' });
      reports.push([descriptor, start.line + ':' + (start.column + 1)]);
    };
    const reportNode = (node) => report({ node }, node.loc.start);
    return {
      Program() {
        for (const { loc } of context.sourceCode.getAllComments()) {
          report({ loc }, loc.start);
        }
      },
      DebuggerStatement: reportNode,
      WhileStatement: reportNode,
      'Program:exit'() {
        const isSuppressed = suppresses(context.sourceCode, 'codaco/probe');
        appendFileSync(${JSON.stringify(predictionsPath)}, JSON.stringify({
          filename: context.filename,
          total: reports.length,
          kept: reports.filter(([d]) => !isSuppressed(d)).map(([, at]) => at),
        }) + '\\n');
      },
    };
  },
};
export default { meta: { name: 'codaco' }, rules: { probe } };
`;

// A fixed seed, so that a failure names a file that can be generated again.
const random = (() => {
  let state = 20_261;
  return () => {
    state = (state * 1_103_515_245 + 12_345) % 2_147_483_648;
    return state / 2_147_483_648;
  };
})();
const pick = (items) => items[Math.floor(random() * items.length)];

const directive = () => {
  const type = pick([
    'disable',
    'disable',
    'enable',
    'disable-line',
    'disable-next-line',
    'disable-next-line',
  ]);
  const rules = pick([
    '',
    ' codaco/probe',
    ' codaco/probe',
    ' no-console',
    ' probe',
    ' no-console, codaco/probe',
    ' codaco/probe-two',
    ' codaco/probe because',
    ' ,',
  ]);
  const reason = pick(['', '', ' -- why', ' - why', ' -- codaco/probe']);
  const text = `${pick(['oxlint', 'eslint'])}-${type}${rules}${reason}`;
  const space = pick([' ', ' ', '']);
  return pick([
    `//${space}${text}\n`,
    `/*${space}${text} */`,
    `/*${space}${text}\n more */`,
    `/** ${text} */`,
  ]);
};

const statements = (depth) =>
  Array.from({ length: 1 + Math.floor(random() * 6) }, () => {
    const roll = random();
    const end = pick(['', ' ', '\n', '\n', '\n\n']);
    if (roll < 0.45) return directive() + end;
    if (roll < 0.85 || depth === 0) return `debugger;${end}`;
    return `while (a) {${end}${statements(depth - 1)}}${end}`;
  }).join('');

const sources = new Map();
let predicted;
let actual;
let reported = 0;

beforeAll(() => {
  writeFileSync(pluginPath, PLUGIN);
  writeFileSync(
    configPath,
    JSON.stringify({
      jsPlugins: [pluginPath],
      plugins: [],
      categories: { correctness: 'off' },
      rules: { 'codaco/probe': 'error' },
    }),
  );
  for (let index = 0; index < GENERATED_FILES; index += 1) {
    const source = statements(2);
    const name = `file-${index}.js`;
    sources.set(
      name,
      index % 5 === 0 ? source.replaceAll('\n', '\r\n') : source,
    );
    writeFileSync(join(workDirectory, name), sources.get(name));
  }

  let output;
  try {
    output = execFileSync(
      OXLINT,
      [
        '-c',
        configPath,
        '--disable-nested-config',
        '-f',
        'json',
        workDirectory,
      ],
      { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 },
    );
  } catch (error) {
    // oxlint exits 1 when it reports an error; the report is still on stdout.
    output = error.stdout;
  }

  actual = new Map([...sources.keys()].map((name) => [name, []]));
  for (const { filename, labels } of JSON.parse(output).diagnostics) {
    const { line, column } = labels[0].span;
    actual.get(basename(filename))?.push(`${line}:${column}`);
  }
  predicted = new Map(
    readFileSync(predictionsPath, 'utf8')
      .trim()
      .split('\n')
      .map((line) => JSON.parse(line))
      .map(({ filename, total, kept }) => {
        reported += total;
        return [basename(filename), kept];
      }),
  );
});

describe('suppresses', () => {
  it('agrees with oxlint on every generated file', () => {
    const disagreements = [...sources]
      .map(([name, source]) => ({
        source,
        oxlint: actual.get(name).toSorted(),
        predicted: predicted.get(name)?.toSorted(),
      }))
      .filter(
        (entry) =>
          JSON.stringify(entry.oxlint) !== JSON.stringify(entry.predicted),
      )
      .toSorted((a, b) => a.source.length - b.source.length);
    expect(disagreements.slice(0, 5)).toEqual([]);
  });

  it('is tried on both kept and removed reports', () => {
    const kept = [...actual.values()].flat().length;
    expect(kept).toBeGreaterThan(1000);
    expect(reported - kept).toBeGreaterThan(1000);
  });
});
