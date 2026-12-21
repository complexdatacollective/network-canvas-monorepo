import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { afterEach, describe, expect, it } from 'vitest';

import { asSchema8Protocol } from '../schemas/9/__tests__/schema-8-protocol.ts';
import {
  assetItem,
  INFORMATION_PAGE_ASSETS,
  textItem,
} from '../testing/informationPages.ts';
import { createBaseProtocol } from '../utils/test-utils.ts';

const cli = fileURLToPath(new URL('../../scripts/cli.js', import.meta.url));

// The command imports the package's build. Node loads its source instead
// (the source has explicit `.ts` extensions), so the test needs no build.
const sourceInsteadOfBuild = `data:text/javascript,${encodeURIComponent(
  `import { registerHooks } from 'node:module';
registerHooks({
  resolve: (specifier, context, next) =>
    next(specifier === '../dist/index.js' ? '../src/index.ts' : specifier, context),
});`,
)}`;

/**
 * A schema 8 protocol.json whose Information stage shows the image `photo`,
 * and whose resources also list a video and an audio recording that no stage
 * uses.
 */
const schema8Protocol = () => {
  const document = asSchema8Protocol(createBaseProtocol());
  return {
    ...document,
    assetManifest: INFORMATION_PAGE_ASSETS,
    stages: [
      ...document.stages,
      {
        id: 'info',
        type: 'Information',
        label: 'Intro',
        title: 'Welcome',
        items: [assetItem('image', 'photo'), textItem('text', 'Hello.')],
      },
    ],
  };
};

const directories: string[] = [];
afterEach(() => {
  for (const directory of directories.splice(0)) {
    rmSync(directory, { recursive: true, force: true });
  }
});

/**
 * Checks a protocol.json written with the files `present` in an `assets`
 * folder beside it, as in an unzipped .netcanvas, with the command.
 */
const check = (present: readonly string[]) => {
  const directory = mkdtempSync(path.join(tmpdir(), 'protocol-cli-'));
  directories.push(directory);
  writeFileSync(
    path.join(directory, 'protocol.json'),
    JSON.stringify(schema8Protocol()),
  );
  mkdirSync(path.join(directory, 'assets'));
  for (const file of present) {
    writeFileSync(path.join(directory, 'assets', file), 'content');
  }
  return spawnSync(
    process.execPath,
    ['--import', sourceInsteadOfBuild, cli, 'protocol.json'],
    { cwd: directory, encoding: 'utf8' },
  );
};

// The command migrates an older protocol.json with the files that are beside
// it, so a protocol whose resources list a file that is not there is not
// valid, as the migration in every other host refuses it.
describe('the validation command, for a schema 8 protocol.json', () => {
  it('accepts a protocol whose files are all beside it', () => {
    const result = check(['photo.png', 'clip.mp4', 'tune.mp3']);
    expect(result.stderr).toBe('');
    expect(result.status).toBe(0);
  });

  it('refuses a protocol without a file that a stage uses, naming the stage and the file', () => {
    const result = check(['clip.mp4', 'tune.mp3']);
    expect(result.stderr).toContain(
      'The file "photo.png", which the stage "Intro" uses, is not included in the protocol.',
    );
    expect(result.status).toBe(1);
  });

  it('refuses a protocol without a file that only its resources list', () => {
    const result = check(['photo.png', 'tune.mp3']);
    expect(result.stderr).toContain(
      `The file "clip.mp4" is listed among the protocol's resources, but it is not included in the protocol.`,
    );
    expect(result.status).toBe(1);
  });
});
