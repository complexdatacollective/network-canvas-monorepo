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
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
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

function main() {
  const problems = formStoreTypeProblems();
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
