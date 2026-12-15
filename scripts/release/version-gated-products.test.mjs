import assert from 'node:assert/strict';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { test } from 'vitest';

import {
  applyProductReleases,
  planProductReleases,
  renderPrBody,
  validateTargetPackages,
} from './version-gated-products.mjs';

function workspace() {
  const cwd = mkdtempSync(join(tmpdir(), 'vgp-'));
  mkdirSync(join(cwd, '.changeset'));
  mkdirSync(join(cwd, 'apps/documentation'), { recursive: true });
  mkdirSync(join(cwd, 'apps/networkcanvas.com'), { recursive: true });
  mkdirSync(join(cwd, 'workers/protocol-review'), { recursive: true });
  writeFileSync(
    join(cwd, 'workers/protocol-review/package.json'),
    JSON.stringify(
      {
        name: '@codaco/protocol-review-worker',
        version: '0.0.0',
        private: true,
      },
      null,
      2,
    ),
  );
  writeFileSync(
    join(cwd, 'apps/documentation/package.json'),
    JSON.stringify(
      {
        name: '@codaco/documentation',
        version: '0.1.0',
        private: true,
      },
      null,
      2,
    ),
  );
  writeFileSync(
    join(cwd, 'apps/networkcanvas.com/package.json'),
    JSON.stringify(
      {
        name: 'networkcanvas.com',
        version: '0.1.1',
        private: true,
      },
      null,
      2,
    ),
  );
  return cwd;
}

test('bumps only the targeted product and preserves normal-lane changesets', () => {
  const cwd = workspace();
  writeFileSync(
    join(cwd, '.changeset/one.md'),
    `---\n"@codaco/documentation": minor\n---\n\nReorganise the guides`,
  );
  writeFileSync(
    join(cwd, '.changeset/keep.md'),
    `---\n"@codaco/architect": patch\n"@codaco/interview": patch\n---\n\nnormal lane`,
  );

  const { plans, consumed } = planProductReleases(cwd, [
    '@codaco/documentation',
  ]);
  applyProductReleases(cwd, plans, consumed);

  const documentation = JSON.parse(
    readFileSync(join(cwd, 'apps/documentation/package.json'), 'utf8'),
  );
  assert.equal(documentation.version, '0.2.0');
  assert.match(
    readFileSync(join(cwd, 'apps/documentation/CHANGELOG.md'), 'utf8'),
    /## 0\.2\.0[\s\S]*Reorganise the guides/,
  );
  assert.equal(existsSync(join(cwd, '.changeset/one.md')), false);
  assert.equal(existsSync(join(cwd, '.changeset/keep.md')), true);
});

test('a targeted release preserves another product changeset', () => {
  const cwd = workspace();
  writeFileSync(
    join(cwd, '.changeset/docs.md'),
    `---\n"@codaco/documentation": patch\n---\n\nFix documentation`,
  );
  writeFileSync(
    join(cwd, '.changeset/website.md'),
    `---\n"networkcanvas.com": patch\n---\n\nFix website`,
  );

  const { plans, consumed } = planProductReleases(cwd, [
    '@codaco/documentation',
  ]);
  applyProductReleases(cwd, plans, consumed);

  assert.deepEqual(consumed, ['docs']);
  assert.equal(existsSync(join(cwd, '.changeset/docs.md')), false);
  assert.equal(existsSync(join(cwd, '.changeset/website.md')), true);
  assert.equal(
    JSON.parse(
      readFileSync(join(cwd, 'apps/networkcanvas.com/package.json'), 'utf8'),
    ).version,
    '0.1.1',
  );
});

test('renderPrBody summarises a separately gated site', () => {
  const body = renderPrBody([
    {
      pkg: '@codaco/documentation',
      dir: 'apps/documentation',
      from: '0.1.0',
      to: '0.2.0',
      entries: [{ type: 'minor', summary: 'Add guides' }],
    },
  ]);
  assert.match(body, /\| `@codaco\/documentation` \| 0\.1\.0 \| 0\.2\.0 \|/);
  assert.match(body, /Add guides/);
  assert.match(body, /releases `@codaco\/documentation`/);
});

test('renderPrBody rejects plans from independent product lanes', () => {
  assert.throws(
    () =>
      renderPrBody([
        {
          pkg: '@codaco/documentation',
          from: '0.1.0',
          to: '0.1.1',
          entries: [],
        },
        {
          pkg: 'networkcanvas.com',
          from: '0.1.0',
          to: '0.1.1',
          entries: [],
        },
      ]),
    /exactly one product lane/,
  );
});

test('validateTargetPackages requires one complete lane', () => {
  assert.deepEqual(validateTargetPackages(['@codaco/documentation']), [
    '@codaco/documentation',
  ]);
  assert.deepEqual(validateTargetPackages(['networkcanvas.com']), [
    'networkcanvas.com',
  ]);
  assert.equal(validateTargetPackages(['@codaco/architect']), null);
  assert.equal(
    validateTargetPackages(['@codaco/documentation', 'networkcanvas.com']),
    null,
  );
  assert.equal(
    validateTargetPackages(['@codaco/documentation', '@codaco/documentation']),
    null,
  );
});

test('creates a normal semver documentation release and changelog', () => {
  const cwd = workspace();
  writeFileSync(
    join(cwd, '.changeset/docs.md'),
    `---\n"@codaco/documentation": minor\n---\n\nPublish the reorganised documentation.`,
  );

  const { plans, consumed } = planProductReleases(cwd, [
    '@codaco/documentation',
  ]);
  applyProductReleases(cwd, plans, consumed);

  const documentation = JSON.parse(
    readFileSync(join(cwd, 'apps/documentation/package.json'), 'utf8'),
  );
  assert.equal(documentation.version, '0.2.0');
  assert.match(
    readFileSync(join(cwd, 'apps/documentation/CHANGELOG.md'), 'utf8'),
    /## 0\.2\.0[\s\S]*Publish the reorganised documentation\./,
  );
  assert.equal(existsSync(join(cwd, '.changeset/docs.md')), false);
});

test('creates a normal semver website release without a GitHub prerelease', () => {
  const cwd = workspace();
  writeFileSync(
    join(cwd, '.changeset/website.md'),
    `---\n"networkcanvas.com": patch\n---\n\nPublish the updated website.`,
  );

  const { plans, consumed } = planProductReleases(cwd, ['networkcanvas.com']);
  applyProductReleases(cwd, plans, consumed);

  const website = JSON.parse(
    readFileSync(join(cwd, 'apps/networkcanvas.com/package.json'), 'utf8'),
  );
  assert.equal(website.version, '0.1.2');
  assert.match(
    readFileSync(join(cwd, 'apps/networkcanvas.com/CHANGELOG.md'), 'utf8'),
    /## 0\.1\.2[\s\S]*Publish the updated website\./,
  );
  assert.doesNotMatch(renderPrBody(plans), /GitHub prerelease/);
  assert.equal(existsSync(join(cwd, '.changeset/website.md')), false);
});

test('no pending product changesets → empty plan, no writes', () => {
  const cwd = workspace();
  const { plans, consumed } = planProductReleases(cwd);
  assert.deepEqual(plans, []);
  assert.deepEqual(consumed, []);
});

test('the protocol review Worker releases alone, and its release PR says it deploys', () => {
  const lane = ['@codaco/protocol-review-worker'];
  assert.deepEqual(validateTargetPackages(lane), lane);
  assert.equal(
    validateTargetPackages([...lane, '@codaco/documentation']),
    null,
  );

  const cwd = workspace();
  writeFileSync(
    join(cwd, '.changeset/worker.md'),
    `---\n"@codaco/protocol-review-worker": minor\n---\n\nFirst release of the review service.`,
  );
  writeFileSync(
    join(cwd, '.changeset/docs.md'),
    `---\n"@codaco/documentation": patch\n---\n\nFix a guide`,
  );
  const { plans, consumed } = planProductReleases(cwd, lane);
  assert.deepEqual(consumed, ['worker']);
  applyProductReleases(cwd, plans, consumed);

  // The first release moves the version off the 0.0.0 the Worker was written
  // at, which is what the diff-driven deploy job waits for.
  assert.equal(
    JSON.parse(
      readFileSync(join(cwd, 'workers/protocol-review/package.json'), 'utf8'),
    ).version,
    '0.1.0',
  );
  assert.match(
    readFileSync(join(cwd, 'workers/protocol-review/CHANGELOG.md'), 'utf8'),
    /^# @codaco\/protocol-review-worker\n\n## 0\.1\.0\n[\s\S]*First release of the review service\./,
  );
  assert.equal(existsSync(join(cwd, '.changeset/worker.md')), false);
  assert.equal(existsSync(join(cwd, '.changeset/docs.md')), true);

  assert.match(
    renderPrBody(plans),
    /^Merging this PR deploys `@codaco\/protocol-review-worker` to Cloudflare \*\*production\*\* at `protocol-review\.networkcanvas\.com`\./,
  );
});
