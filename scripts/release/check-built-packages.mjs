#!/usr/bin/env node
// Checks the built `dist` of the published packages for defects that nothing
// inside the monorepo can show, because every consumer here reads `src`.
// verify-publish-exports.mjs checks that each published path exists; this
// checks that what is there works for a consumer.
//
// Requires the packages to be built:
//   pnpm exec turbo run build --filter='./packages/*'
//
// Usage: node scripts/release/check-built-packages.mjs
import { spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const repoRoot = fileURLToPath(new URL('../..', import.meta.url));
const FORM_STORE = join(
  repoRoot,
  'packages/fresco-ui/dist/form/store/formStore.js',
);

const formStoreConsumer = (
  modulePath,
) => `import type { FormStore, FormStoreApi } from '${modulePath}';

type Equal<A, B> =
  (<T>() => T extends A ? 1 : 2) extends (<T>() => T extends B ? 1 : 2)
    ? true
    : false;

export const isNever: Equal<FormStoreApi, never> = false;
export const readsTheStore: Equal<
  ReturnType<FormStoreApi['getState']>,
  FormStore
> = true;
`;

// A declaration that names a type from a module augmentation it does not
// import type-checks here and becomes `never` for a consumer. The compiler
// sees only the built declarations, as a consumer's does.
export function formStoreTypeProblems(modulePath = FORM_STORE) {
  const declaration = modulePath.replace(/\.js$/, '.d.ts');
  if (!existsSync(declaration)) {
    return [`${declaration} is missing; build the packages first`];
  }
  const directory = mkdtempSync(join(tmpdir(), 'built-types-'));
  try {
    writeFileSync(
      join(directory, 'consumer.ts'),
      formStoreConsumer(modulePath),
    );
    writeFileSync(
      join(directory, 'tsconfig.json'),
      JSON.stringify({
        // The dependencies of the declarations still resolve to workspace
        // source, so they need the options that source is written for.
        extends: join(repoRoot, 'tooling/typescript/web.json'),
        compilerOptions: { noEmit: true, types: [] },
        files: ['consumer.ts'],
      }),
    );
    const result = spawnSync(
      join(repoRoot, 'node_modules/.bin/tsc'),
      ['-p', directory, '--pretty', 'false'],
      { cwd: repoRoot, encoding: 'utf8' },
    );
    if (result.error) throw result.error;
    return result.status === 0
      ? []
      : [`the published FormStoreApi is wrong:\n${result.stdout}`];
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

// The published packages that servers import: Fresco's routes and scripts, and
// the Workers.
const SERVER_PACKAGES = [
  'network-query',
  'network-exporters',
  'protocol-validation',
  'protocol-utilities',
  'shared-consts',
];

const readPackage = (directory) =>
  JSON.parse(readFileSync(join(directory, 'package.json'), 'utf8'));

// Every published entry of a package, as { specifier: absolute path }.
function publishedEntries(directory) {
  const { name, publishConfig } = readPackage(directory);
  return Object.fromEntries(
    Object.entries(publishConfig.exports).map(([subpath, conditions]) => [
      `${name}${subpath.slice(1)}`,
      join(directory, conditions.import ?? conditions.default),
    ]),
  );
}

// Imports each published entry in plain Node, in a process of its own. A
// bundle that inlined a dependency's browser build can read `document` while
// it loads, which breaks every server route that imports it.
export function serverEntryProblems(
  directories = SERVER_PACKAGES.map((name) => join(repoRoot, 'packages', name)),
  // Published packages import each other by name, and inside the workspace that
  // name leads to `src`; this sends it to `dist`, as npm would.
  resolvable = ['app-i18n', ...SERVER_PACKAGES].map((name) =>
    join(repoRoot, 'packages', name),
  ),
) {
  const published = Object.fromEntries(
    Object.entries(Object.assign({}, ...resolvable.map(publishedEntries))).map(
      ([specifier, path]) => [specifier, pathToFileURL(path).href],
    ),
  );
  const hooks = `import { registerHooks } from 'node:module';
const published = ${JSON.stringify(published)};
registerHooks({
  resolve: (specifier, context, next) =>
    next(published[specifier] ?? specifier, context),
});`;
  const problems = [];
  for (const directory of directories) {
    for (const [specifier, path] of Object.entries(
      publishedEntries(directory),
    )) {
      const result = spawnSync(
        process.execPath,
        [
          '--import',
          `data:text/javascript,${encodeURIComponent(hooks)}`,
          '--input-type=module',
          '--eval',
          `await import(${JSON.stringify(pathToFileURL(path).href)});`,
        ],
        { cwd: repoRoot, encoding: 'utf8' },
      );
      if (result.error) throw result.error;
      if (result.status !== 0) {
        const reason =
          result.stderr.split('\n').find((line) => /^\w*Error\b/.test(line)) ??
          result.stderr.trim();
        problems.push(`${specifier} does not load in Node: ${reason}`);
      }
    }
  }
  return problems;
}

function main() {
  const problems = [...formStoreTypeProblems(), ...serverEntryProblems()];
  if (problems.length > 0) {
    console.error(problems.join('\n'));
    process.exitCode = 1;
    return;
  }
  console.log('The built packages work for a consumer.');
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  main();
}
