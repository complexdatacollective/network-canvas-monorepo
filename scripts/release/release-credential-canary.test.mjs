import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

import { test } from 'vitest';

import {
  codeOf,
  getJob,
  getStep,
  liveSteps,
  needsOf,
  raw,
  readWorkflow,
  scriptsOf,
  stepIndex,
} from '../ci/workflow-model.mjs';

test('release credential canary dry-runs every cross-repository push', () => {
  const workflow = readWorkflow('release-credential-canary.yml');
  const job = getJob(workflow, 'cross-repo-write');
  const script = getStep(job, {
    name: 'Verify the release token can push every mirror',
  }).run;

  assert.deepEqual(workflow.on.push.branches, ['main']);
  assert.deepEqual(
    [...script.matchAll(/'complexdatacollective\/([^']+):([^']+)'/g)].map(
      ([, repository, branch]) => `${repository}:${branch}`,
    ),
    ['Fresco:main', 'Architect:master', 'Interviewer:master'],
  );
  assert.match(
    script,
    /repos\/\$\{repository\}\/rules\/branches\/\$\{branch\}/,
  );
  assert.match(script, /jq 'length'/);
  assert.match(
    script,
    /effective branch rules; the canary cannot prove the release push is allowed/,
  );

  const continuedScript = script.replace(/\\\n\s*/g, ' ');
  const pushCommands = continuedScript
    .split('\n')
    .filter((line) => /\bgit\b.*\bpush\b/.test(line));
  assert.equal(pushCommands.length, 1);
  assert.match(pushCommands[0], /\bpush\s+--dry-run\b/);

  const syntaxCheck = spawnSync('bash', ['-n'], {
    input: script,
    encoding: 'utf8',
  });
  assert.equal(syntaxCheck.status, 0, syntaxCheck.stderr);
});

const ci = readWorkflow('ci-and-release.yml');
const mirrorBuild = () => getJob(ci, 'fresco-mirror-build');
const buildImage = codeOf(
  readFileSync(
    new URL('../../apps/fresco/release-test/build-image.sh', import.meta.url),
    'utf8',
  ),
);

// Each `node scripts/release/mirror-app.mjs` command, with its continuation
// lines and the variables set in front of it.
const mirrorCommands = (script) =>
  script
    .replace(/\\\n\s*/g, ' ')
    .split('\n')
    .filter((line) => line.includes('mirror-app.mjs'));

test('the mirror build of a pull request can reach no credential', () => {
  const job = mirrorBuild();
  assert.deepEqual(raw(job.permissions), { contents: 'read' });
  assert.equal(job.environment, undefined);
  assert.equal(job.uses, undefined, 'a called workflow has its own access');
  assert.doesNotMatch(JSON.stringify(raw(job)), /secrets|github\.token/i);
  assert.equal(
    getStep(job, { uses: 'actions/checkout' }).with['persist-credentials'],
    false,
  );
});

test('the mirror build of a pull request only stages the mirror', () => {
  const everything = [scriptsOf(mirrorBuild()), buildImage].join('\n');
  const commands = mirrorCommands(everything);
  assert.equal(commands.length, 2, 'the pending release and a hotfix');
  for (const command of commands) assert.match(command, /--stage-only\b/);
  assert.doesNotMatch(
    everything,
    /--publish-from|\bgit push\b|\b(?:changeset|npm|pnpm) publish\b|docker (?:push|login)/,
  );
});

// An unversioned tree gives pending packages the numbers of published ones, so
// the staged lockfile would mix the two.
test('the mirror build versions the tree, builds the image, then requests its pages', () => {
  const job = mirrorBuild();
  const order = [
    /^node scripts\/release\/version-next-release\.mjs\s*$/,
    /bash apps\/fresco\/release-test\/build-image\.sh/,
    /docker run /,
    /node apps\/fresco\/release-test\/scripts\/check-image-pages\.mjs/,
  ].map((run) => stepIndex(job, { run }));
  assert.ok(!order.includes(-1), order.join(', '));
  assert.deepEqual(
    order,
    order.toSorted((a, b) => a - b),
  );
  for (const step of liveSteps(job)) {
    assert.equal(step['continue-on-error'], undefined);
  }
});

test('quality requires the mirror build unless detect says that it is not needed', () => {
  const quality = getJob(ci, 'quality');
  assert.ok(needsOf(quality).includes('fresco-mirror-build'));
  const gate = getStep(quality, { name: 'Verify all quality checks passed' });
  assert.equal(
    gate.env.FRESCO_MIRROR_REQUIRED,
    '${{ needs.detect.outputs.fresco_mirror }}',
  );
  assert.equal(
    gate.env.FRESCO_MIRROR_RESULT,
    '${{ needs.fresco-mirror-build.result }}',
  );
  const passes = (required, result) =>
    spawnSync('bash', ['-c', gate.run], {
      encoding: 'utf8',
      env: {
        ...Object.fromEntries(
          Object.keys(raw(gate.env))
            .filter((name) => name.endsWith('_RESULT'))
            .map((name) => [name, 'success']),
        ),
        PATH: process.env.PATH,
        EVENT_NAME: 'pull_request',
        FRESCO_MIRROR_REQUIRED: required,
        FRESCO_MIRROR_RESULT: result,
      },
    }).status === 0;
  assert.equal(passes('true', 'success'), true);
  assert.equal(passes('false', 'skipped'), true);
  for (const [required, result] of [
    ['true', 'skipped'],
    ['true', 'failure'],
    ['true', 'cancelled'],
    ['false', 'failure'],
    ['', 'skipped'],
  ]) {
    assert.equal(passes(required, result), false, `${required} ${result}`);
  }
});
