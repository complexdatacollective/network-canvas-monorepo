import { execFile } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { env } from 'node:process';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

import playwright from 'playwright/package.json' with { type: 'json' };

import { garageComposeEnvironment } from '~/scripts/garage';

const run = promisify(execFile);

export const APP_DIRECTORY = fileURLToPath(new URL('../../', import.meta.url));
export const SERVER_DIRECTORY = path.join(
  APP_DIRECTORY,
  '.next/standalone/apps/fresco',
);

const { resolve } = createRequire(import.meta.url);
const PACKAGE_STORE = realpathSync(
  path.join(APP_DIRECTORY, '../../node_modules/.pnpm'),
);
const PLAYWRIGHT_CLI = path.join(
  path.dirname(realpathSync(resolve('playwright/package.json'))),
  'cli.js',
);

/** Runs Compose on the services of the suite. */
export async function compose(...args: string[]) {
  const files = ['docker-compose.prod.yml', 'e2e/docker-compose.yml'];
  const { stdout } = await run(
    'docker',
    [
      'compose',
      '--project-name',
      'fresco-e2e',
      '--profile',
      'browsers',
      ...files.flatMap((file) => ['--file', path.join(APP_DIRECTORY, file)]),
      ...args,
    ],
    {
      env: {
        ...env,
        ...garageComposeEnvironment,
        E2E_PLAYWRIGHT_IMAGE: `mcr.microsoft.com/playwright:v${playwright.version}-noble`,
        E2E_PACKAGE_STORE: PACKAGE_STORE,
        E2E_PLAYWRIGHT_CLI: path.relative(PACKAGE_STORE, PLAYWRIGHT_CLI),
      },
    },
  );
  return stdout.trim();
}

/** What `global-setup.ts` started, as the tests read it. */
export function services() {
  const { E2E_DATABASE_SERVER, E2E_DATABASE_TEMPLATE, E2E_S3_ENDPOINT } = env;
  if (!E2E_DATABASE_SERVER || !E2E_DATABASE_TEMPLATE || !E2E_S3_ENDPOINT) {
    throw new Error('The services of the end-to-end suite are not running');
  }
  return {
    databaseServer: E2E_DATABASE_SERVER,
    databaseTemplate: E2E_DATABASE_TEMPLATE,
    s3Endpoint: E2E_S3_ENDPOINT,
  };
}
