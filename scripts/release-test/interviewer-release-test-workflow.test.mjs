import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { test } from 'vitest';

import { extractObjectLiteral, readCoverage } from './release-line-harness.mjs';

// Offline tests for the verdict logic of the Interviewer release smoke-test
// workflow (.claude/workflows/interviewer-release-test.js). The workflow body
// runs with stubbed agent/parallel/pipeline globals and canned agent results,
// so every fail-closed guard in the synthesis is exercised without spawning
// agents or touching a deployment. WF_UNDER_TEST overrides the script path
// for mutation-testing the guards.
const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
  '..',
);
const workflowPath =
  process.env.WF_UNDER_TEST ??
  path.join(repoRoot, '.claude', 'workflows', 'interviewer-release-test.js');
const source = readFileSync(workflowPath, 'utf8');
// The runtime evaluates the script as a function body with injected globals;
// mirror that by dropping the `export const meta` statement and wrapping the
// rest (the body uses top-level await and top-level return).
const bodyStart = source.indexOf('};\n\nconst DEFAULT_URL');
assert.notEqual(bodyStart, -1, 'meta anchor not found in workflow source');
const AsyncFunction = Object.getPrototypeOf(async () => {}).constructor;
const runBody = new AsyncFunction(
  'agent',
  'parallel',
  'pipeline',
  'phase',
  'log',
  'args',
  'budget',
  'workflow',
  source.slice(bodyStart + 2),
);

const phase = () => {};
const log = () => {};
// Mirrors the real runtime's semantics: a stage that throws drops the item
// to null and skips its remaining stages.
const pipeline = async (items, s1, s2) => {
  const out = [];
  for (const [i, item] of items.entries()) {
    try {
      let r = await s1(item, item, i);
      if (s2) r = await s2(r, item, i);
      out.push(r);
    } catch {
      out.push(null);
    }
  }
  return out;
};
const parallel = async (thunks) =>
  Promise.all(thunks.map((t) => t().catch(() => null)));

const run = (agentImpl, args) =>
  runBody(
    agentImpl,
    parallel,
    pipeline,
    phase,
    log,
    args,
    undefined,
    undefined,
  );

const PREFLIGHT = {
  ok: true,
  fingerprint: 'abcd1234abcd1234',
  workDir: '/tmp/x',
  repoRoot: '/tmp/r',
  version: '9.9.9',
  commit: 'c'.repeat(40),
  failures: [],
  notes: '',
};
const PINS = { expectedVersion: '9.9.9', expectedCommit: 'c'.repeat(40) };
const RELEASE_REF_8 = '@codaco/interviewer@8.5.2';
const HOTFIX_8 = { hotfix: true, releaseRef: RELEASE_REF_8 };
const HOTFIX_PINS_8 = {
  ...HOTFIX_8,
  expectedVersion: '8.5.3',
  expectedCommit: 'c'.repeat(40),
};
const LINE_8_CHECKS = {
  'protocol-management': 9,
  'conduct-offline': 6,
  'session-management': 8,
  'data-export': 7,
  'security-vault': 10,
  'pwa-offline': 10,
  'settings-and-chrome': 9,
};
// What release-line-harness.mjs prints for the 8.5.2 tag.
const HARNESS_8 = {
  ok: true,
  app: 'interviewer',
  ref: RELEASE_REF_8,
  refCommit: 'a'.repeat(40),
  line: 8,
  harnessRoot: '/tmp/x/harness',
  harnessChanges: [],
  coverage: { expectedChecks: LINE_8_CHECKS },
};

const EXPECTED_CHECKS = {
  'protocol-management': 9,
  'conduct-offline': 6,
  'session-management': 8,
  'data-export': 7,
  'security-vault': 10,
  'schema8-interviewer8': 7,
  'pwa-offline': 10,
  'settings-and-chrome': 9,
  'language-negotiation': 5,
  'offline-readiness': 9,
};

const mkChecks = (n, { failAt = [], skipAt = [], skipCodes = {} } = {}) =>
  Array.from({ length: n }, (_, k) => {
    const num = k + 1;
    const status = failAt.includes(num)
      ? 'fail'
      : skipAt.includes(num)
        ? 'skipped'
        : 'pass';
    const c = { name: `${num}. check`, status, detail: 'x' };
    if (status === 'skipped')
      c.skipCode = Object.hasOwn(skipCodes, num)
        ? skipCodes[num]
        : 'environment-limit';
    return c;
  });

// Canned-result agent: journeys get a valid artifactsDir injected unless the
// fixture sets one; the evidence audit confirms every claimed directory
// unless a fixture overrides it.
function makeAgent(journeyResults, verifyResults = {}, evidenceResult) {
  return async (prompt, opts) => {
    if (opts.label === 'preflight')
      return prompt.includes('release-line-harness.mjs')
        ? { ...PREFLIGHT, version: '8.5.3', harness: HARNESS_8 }
        : PREFLIGHT;
    if (opts.label === 'verify:evidence') {
      if (evidenceResult !== undefined) return evidenceResult;
      return {
        fingerprint: PREFLIGHT.fingerprint,
        commit: PREFLIGHT.commit,
        entries: [
          ...Object.keys(journeyResults).map((k) => ({
            journey: k,
            exists: true,
            screenshots: 25,
            checkpointNumbers: Array.from({ length: 25 }, (_, i) => i + 1),
            stageNumbers: Array.from({ length: 25 }, (_, i) => i + 1),
          })),
          ...Object.keys(verifyResults).map((k) => ({
            journey: `verify-${k}`,
            exists: true,
            screenshots: 5,
            checkpointNumbers: [1, 2, 3, 4, 5],
            stageNumbers: [],
          })),
        ],
      };
    }
    if (opts.label.startsWith('journey:')) {
      const key = opts.label.slice(8);
      const r = journeyResults[key];
      return r ? { artifactsDir: `/tmp/x/${key}`, ...r } : r;
    }
    if (opts.label.startsWith('verify:'))
      return verifyResults[opts.label.slice(7)];
    throw new Error(`unexpected agent ${opts.label}`);
  };
}

const journey = (key, overrides = {}) => ({
  journey: key,
  status: 'pass',
  checks: mkChecks(EXPECTED_CHECKS[key]),
  failures: [],
  ...overrides,
});

test('a failing status without failure records is incomplete', async () => {
  const jr = {
    'pwa-offline': journey('pwa-offline', {
      status: 'fail',
      checks: mkChecks(10, { failAt: [1] }),
    }),
  };
  const res = await run(makeAgent(jr), { journeys: ['pwa-offline'] });
  assert.equal(res.verdict, 'INCOMPLETE');
  assert.ok(res.inconsistentJourneys.includes('pwa-offline'));
});

test('a partial verifier response never dismisses unmatched failures', async () => {
  const jr = {
    'pwa-offline': journey('pwa-offline', {
      status: 'fail',
      checks: mkChecks(10, { failAt: [1] }),
      failures: [
        {
          severity: 'major',
          description: 'failure A',
          check: 1,
          reproduction: 'r',
        },
        { severity: 'minor', description: 'failure B', reproduction: 'r' },
      ],
    }),
  };
  const vr = {
    'pwa-offline': {
      verdicts: [
        {
          description: 'failure B',
          failure: 2,
          verdict: 'not-reproduced',
          severity: 'minor',
          explanation: 'nope',
        },
      ],
    },
  };
  const res = await run(makeAgent(jr, vr), { journeys: ['pwa-offline'] });
  assert.ok(res.unverifiedFailures.some((f) => f.description === 'failure A'));
  assert.equal(res.verdict, 'BLOCK');
  assert.ok(res.summaryMarkdown.includes('Unverified failures'));
  assert.equal(
    res.automationIssues.filter((a) => a.includes('failure B')).length,
    1,
  );
});

test('verdicts bind by failure id, never by position', async () => {
  const base = journey('pwa-offline', {
    status: 'fail',
    checks: mkChecks(10, { failAt: [1] }),
    failures: [
      {
        severity: 'minor',
        description: 'failure A',
        check: 1,
        reproduction: 'r',
      },
      {
        severity: 'major',
        description: 'failure B',
        check: 1,
        reproduction: 'r',
      },
    ],
  });
  // Paraphrased verdicts WITH ids bind correctly.
  const withIds = await run(
    makeAgent(
      { 'pwa-offline': base },
      {
        'pwa-offline': {
          verdicts: [
            {
              description: 'A (reworded)',
              failure: 1,
              verdict: 'confirmed',
              severity: 'minor',
              explanation: 'yes',
            },
            {
              description: 'B (reworded)',
              failure: 2,
              verdict: 'automation-issue',
              severity: 'minor',
              explanation: 'harness',
            },
          ],
        },
      },
    ),
    { journeys: ['pwa-offline'] },
  );
  assert.equal(withIds.confirmedFailures.length, 1);
  assert.equal(withIds.confirmedFailures[0].description, 'failure A');
  assert.equal(withIds.verdict, 'PASS_WITH_ISSUES');
  // Paraphrased verdicts WITHOUT ids bind nothing — fail closed on the major.
  const withoutIds = await run(
    makeAgent(
      { 'pwa-offline': base },
      {
        'pwa-offline': {
          verdicts: [
            {
              description: 'first issue (reworded)',
              verdict: 'not-reproduced',
              severity: 'minor',
              explanation: 'n',
            },
            {
              description: 'second issue (reworded)',
              verdict: 'not-reproduced',
              severity: 'minor',
              explanation: 'n',
            },
          ],
        },
      },
    ),
    { journeys: ['pwa-offline'] },
  );
  assert.equal(withoutIds.unverifiedFailures.length, 2);
  assert.equal(withoutIds.verdict, 'BLOCK');
});

test('a confirmed major on a passing journey blocks', async () => {
  const jr = {
    'pwa-offline': journey('pwa-offline', {
      failures: [
        { severity: 'major', description: 'incidental', reproduction: 'r' },
      ],
    }),
  };
  const vr = {
    'pwa-offline': {
      verdicts: [
        {
          description: 'incidental',
          failure: 1,
          verdict: 'confirmed',
          severity: 'major',
          explanation: 'real',
        },
      ],
    },
  };
  const res = await run(makeAgent(jr, vr), { journeys: ['pwa-offline'] });
  assert.equal(res.verdict, 'BLOCK');
});

test('truncated, misnumbered, or misreported reports are incomplete', async () => {
  const truncated = await run(
    makeAgent({ 'pwa-offline': journey('pwa-offline', { checks: [] }) }),
    { journeys: ['pwa-offline'] },
  );
  assert.equal(truncated.verdict, 'INCOMPLETE');
  assert.ok(truncated.summaryMarkdown.includes('❌ pwa-offline'));

  const dupChecks = mkChecks(10);
  dupChecks[4] = { name: '4. check', status: 'pass', detail: 'duplicate' };
  const misnumbered = await run(
    makeAgent({ 'pwa-offline': journey('pwa-offline', { checks: dupChecks }) }),
    { journeys: ['pwa-offline'] },
  );
  assert.equal(misnumbered.verdict, 'INCOMPLETE');
  assert.ok(
    misnumbered.certificationGaps.some((a) => a.includes('position(s) 5')),
  );

  const misreported = await run(
    makeAgent({
      'pwa-offline': journey('pwa-offline', { journey: '', checks: [] }),
    }),
    { journeys: ['pwa-offline'] },
  );
  assert.equal(misreported.verdict, 'INCOMPLETE');
  assert.ok(misreported.certificationGaps.some((a) => a.includes('(empty)')));
  assert.equal(misreported.journeys[0].journey, 'pwa-offline');
});

test('skips outside the whitelist and broken skip pairs are incomplete', async () => {
  const allowed = await run(
    makeAgent({
      'pwa-offline': journey('pwa-offline', {
        checks: mkChecks(10, { skipAt: [10] }),
      }),
    }),
    { journeys: ['pwa-offline'] },
  );
  assert.equal(allowed.verdict, 'PASS');

  const disallowed = await run(
    makeAgent({
      'pwa-offline': journey('pwa-offline', {
        checks: mkChecks(10, { skipAt: [4] }),
      }),
    }),
    { journeys: ['pwa-offline'] },
  );
  assert.equal(disallowed.verdict, 'INCOMPLETE');
  assert.ok(disallowed.certificationGaps.some((a) => a.includes('#4')));

  for (const skipAt of [[7], [6]]) {
    const halfPair = await run(
      makeAgent({
        'protocol-management': journey('protocol-management', {
          checks: mkChecks(9, {
            skipAt,
            skipCodes: { 6: 'asset-unavailable', 7: 'asset-unavailable' },
          }),
        }),
      }),
      { journeys: ['protocol-management'] },
    );
    assert.equal(
      halfPair.verdict,
      'INCOMPLETE',
      `lone skip of ${skipAt.join(', ')}`,
    );
  }
});

test('invalid journeys args throw instead of narrowing coverage', async () => {
  await assert.rejects(
    run(makeAgent({}), { journeys: ['pwa-offline', 'nope'] }),
    /nope/,
  );
  await assert.rejects(
    run(makeAgent({}), { journeys: 'data-export' }),
    /array/,
  );
});

const okButFailures = async (p, o) =>
  o.label === 'preflight'
    ? { ...PREFLIGHT, ok: true, failures: ['manifest invalid'] }
    : null;

const emptyWorkDir = async (p, o) =>
  o.label === 'preflight' ? { ...PREFLIGHT, workDir: '' } : null;

const dead = async (p, o) =>
  o.label === 'preflight'
    ? { ...PREFLIGHT, ok: false, failures: ['down'] }
    : null;

test('preflight invariants are enforced in code, not agent self-report', async () => {
  const inconsistent = await run(okButFailures, undefined);
  assert.equal(inconsistent.verdict, 'BLOCKED');
  assert.ok(inconsistent.summaryMarkdown.includes('manifest invalid'));

  const staleDeploy = await run(makeAgent({}), {
    journeys: ['pwa-offline'],
    expectedVersion: '9.9.8',
  });
  assert.equal(staleDeploy.verdict, 'BLOCKED');
  assert.ok(staleDeploy.summaryMarkdown.includes('stale or wrong'));

  const staleCommit = await run(makeAgent({}), {
    journeys: ['pwa-offline'],
    ...PINS,
    expectedCommit: 'd'.repeat(40),
  });
  assert.equal(staleCommit.verdict, 'BLOCKED');
  assert.ok(
    staleCommit.summaryMarkdown.includes(
      `serves commit ${'c'.repeat(40)}, but this run certifies ${'d'.repeat(40)}`,
    ),
  );

  assert.equal(
    (await run(emptyWorkDir, { journeys: ['pwa-offline'] })).verdict,
    'BLOCKED',
  );

  assert.equal((await run(dead, undefined)).verdict, 'BLOCKED');
});

test('evidence must exist on disk with per-check identity', async () => {
  const clean = journey('pwa-offline');
  const foreignDir = await run(
    makeAgent({
      'pwa-offline': { ...clean, artifactsDir: '/elsewhere/dir' },
    }),
    { journeys: ['pwa-offline'] },
  );
  assert.equal(foreignDir.verdict, 'INCOMPLETE');

  const runRoot = await run(
    makeAgent({ 'pwa-offline': { ...clean, artifactsDir: '/tmp/x' } }),
    { journeys: ['pwa-offline'] },
  );
  assert.equal(runRoot.verdict, 'INCOMPLETE');

  const contradicted = await run(
    makeAgent(
      { 'pwa-offline': clean },
      {},
      {
        entries: [
          {
            journey: 'pwa-offline',
            exists: false,
            screenshots: 0,
            checkpointNumbers: [],
            stageNumbers: Array.from({ length: 25 }, (_, i) => i + 1),
          },
        ],
      },
    ),
    { journeys: ['pwa-offline'] },
  );
  assert.equal(contradicted.verdict, 'INCOMPLETE');

  const deadAudit = await run(makeAgent({ 'pwa-offline': clean }, {}, null), {
    journeys: ['pwa-offline'],
  });
  assert.equal(deadAudit.verdict, 'INCOMPLETE');

  // Right cardinality, wrong identity: an out-of-range prefix cannot stand
  // in for a missing check's capture.
  const identityMismatch = await run(
    makeAgent(
      { 'pwa-offline': clean },
      {},
      {
        entries: [
          {
            journey: 'pwa-offline',
            exists: true,
            screenshots: 30,
            checkpointNumbers: [2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
            stageNumbers: Array.from({ length: 25 }, (_, i) => i + 1),
          },
        ],
      },
    ),
    { journeys: ['pwa-offline'] },
  );
  assert.equal(identityMismatch.verdict, 'INCOMPLETE');
  assert.ok(
    identityMismatch.certificationGaps.some((a) => a.includes('check(s) #1')),
  );

  // The legitimate import pair-skip leaves seven executed checks — seven
  // per-check captures satisfy the audit.
  const pairSkip = await run(
    makeAgent(
      {
        'protocol-management': journey('protocol-management', {
          checks: mkChecks(9, {
            skipAt: [6, 7],
            skipCodes: { 6: 'asset-unavailable', 7: 'asset-unavailable' },
          }),
        }),
      },
      {},
      {
        fingerprint: PREFLIGHT.fingerprint,
        commit: PREFLIGHT.commit,
        entries: [
          {
            journey: 'protocol-management',
            exists: true,
            screenshots: 7,
            checkpointNumbers: [1, 2, 3, 4, 5, 8, 9],
            stageNumbers: Array.from({ length: 25 }, (_, i) => i + 1),
          },
        ],
      },
    ),
    { journeys: ['protocol-management'] },
  );
  assert.equal(pairSkip.verdict, 'PASS');
});

test('failed checks need failure records bound by check number', async () => {
  const jr = {
    'pwa-offline': journey('pwa-offline', {
      status: 'fail',
      checks: mkChecks(10, { failAt: [1, 2] }),
      failures: [
        {
          severity: 'minor',
          description: 'covers 1 only',
          check: 1,
          reproduction: 'r',
        },
      ],
    }),
  };
  const vr = {
    'pwa-offline': {
      verdicts: [
        {
          description: 'covers 1 only',
          failure: 1,
          verdict: 'not-reproduced',
          severity: 'minor',
          explanation: 'n',
        },
      ],
    },
  };
  const res = await run(makeAgent(jr, vr), { journeys: ['pwa-offline'] });
  assert.equal(res.verdict, 'INCOMPLETE');
  assert.ok(res.certificationGaps.some((a) => a.includes('#2')));
});

test('unadjudicated failures cap the run at INCOMPLETE', async () => {
  const jr = {
    'pwa-offline': journey('pwa-offline', {
      status: 'fail',
      checks: mkChecks(10, { failAt: [1] }),
      failures: [
        {
          severity: 'minor',
          description: 'small',
          check: 1,
          reproduction: 'r',
        },
      ],
    }),
  };
  const emptyVerdicts = await run(
    makeAgent(jr, { 'pwa-offline': { verdicts: [] } }),
    { journeys: ['pwa-offline'] },
  );
  assert.equal(emptyVerdicts.verdict, 'INCOMPLETE');
  assert.equal(emptyVerdicts.unverifiedFailures.length, 1);

  const deadVerifier = await run(makeAgent(jr, {}), {
    journeys: ['pwa-offline'],
  });
  assert.equal(deadVerifier.verdict, 'INCOMPLETE');
});

test('verifier-discovered defects surface; attribution cannot be hijacked', async () => {
  const jr = {
    'pwa-offline': journey('pwa-offline', {
      status: 'fail',
      checks: mkChecks(10, { failAt: [1] }),
      failures: [
        {
          severity: 'minor',
          description: 'attributed',
          check: 1,
          journey: 'data-export',
          reproduction: 'r',
        },
      ],
    }),
  };
  const vr = {
    'pwa-offline': {
      verdicts: [
        {
          description: 'attributed',
          failure: 1,
          verdict: 'confirmed',
          severity: 'minor',
          explanation: 'real',
        },
        {
          description: 'NEW: sort wipes all rows',
          verdict: 'confirmed',
          severity: 'minor',
          explanation: 'found while reproducing',
        },
      ],
    },
  };
  const res = await run(makeAgent(jr, vr), { journeys: ['pwa-offline'] });
  assert.equal(res.confirmedFailures[0].journey, 'pwa-offline');
  assert.ok(
    res.confirmedFailures.some((f) => f.description.startsWith('NEW:')),
  );
});

test('only full runs pinned to version and commit certify', async () => {
  const jr = Object.fromEntries(
    Object.keys(EXPECTED_CHECKS).map((k) => [k, journey(k)]),
  );
  const unpinned = await run(makeAgent(jr), undefined);
  assert.equal(unpinned.verdict, 'PASS');
  assert.equal(unpinned.certifying, false);
  assert.ok(
    unpinned.summaryMarkdown.includes('unpinned run — not release-certifying'),
  );

  const versionOnly = await run(makeAgent(jr), { expectedVersion: '9.9.9' });
  assert.equal(versionOnly.verdict, 'PASS');
  assert.equal(versionOnly.certifying, false);
  assert.ok(
    versionOnly.summaryMarkdown.includes(
      'unpinned run — not release-certifying',
    ),
  );
  const commitOnly = await run(makeAgent(jr), {
    expectedCommit: PINS.expectedCommit,
  });
  assert.equal(commitOnly.certifying, false);

  // The developer site is the certifying target, by default or named.
  const pinnedDefaultTarget = await run(makeAgent(jr), PINS);
  assert.equal(pinnedDefaultTarget.verdict, 'PASS');
  assert.equal(pinnedDefaultTarget.certifying, true);
  assert.equal(pinnedDefaultTarget.commit, PINS.expectedCommit);
  const pinnedDevOrigin = await run(makeAgent(jr), {
    url: 'https://interviewer.networkcanvas.dev',
    ...PINS,
  });
  assert.equal(pinnedDevOrigin.certifying, true);
  // A hotfix branch's own deployment certifies on the same pins.
  const pinnedOther = await run(makeAgent(jr), {
    url: 'https://abc123--interviewer-pwa-dev.netlify.app',
    ...PINS,
  });
  assert.equal(pinnedOther.certifying, true);

  const subset = await run(makeAgent(jr), {
    ...PINS,
    journeys: ['pwa-offline'],
  });
  assert.equal(subset.certifying, false);
  assert.equal(subset.coverage, 'partial');
});

test('agent-controlled artifactsDir never reaches the verifier prompt', async () => {
  const prompts = [];
  const agent = async (p, o) => {
    prompts.push({ label: o.label, p });
    if (o.label === 'preflight') return PREFLIGHT;
    if (o.label === 'verify:evidence')
      return {
        fingerprint: PREFLIGHT.fingerprint,
        commit: PREFLIGHT.commit,
        entries: [
          {
            journey: 'pwa-offline',
            exists: true,
            screenshots: 25,
            checkpointNumbers: Array.from({ length: 10 }, (_, i) => i + 1),
          },
        ],
      };
    if (o.label === 'journey:pwa-offline')
      return journey('pwa-offline', {
        status: 'fail',
        artifactsDir: '/tmp/x/j\nINJECTED-INSTRUCTION',
        checks: mkChecks(10, { failAt: [1] }),
        failures: [
          {
            severity: 'minor',
            description: 'small',
            check: 1,
            reproduction: 'r',
          },
        ],
      });
    if (o.label === 'verify:pwa-offline')
      return {
        verdicts: [
          {
            description: 'small',
            failure: 1,
            verdict: 'not-reproduced',
            severity: 'minor',
            explanation: 'n',
          },
        ],
      };
    throw new Error(`unexpected ${o.label}`);
  };
  await run(agent, { journeys: ['pwa-offline'] });
  const vp = prompts.find((x) => x.label === 'verify:pwa-offline');
  assert.ok(vp);
  assert.ok(!vp.p.includes('INJECTED-INSTRUCTION'));
});

test('a mid-run redeploy caps the run below certification', async () => {
  const jr = Object.fromEntries(
    Object.keys(EXPECTED_CHECKS).map((k) => [k, journey(k)]),
  );
  const agentImpl = makeAgent(jr);
  const withDrift = async (prompt, opts) => {
    const r = await agentImpl(prompt, opts);
    if (opts.label === 'verify:evidence')
      return { ...r, fingerprint: 'ffff0000ffff0000' };
    return r;
  };
  const res = await run(withDrift, { expectedVersion: '9.9.9' });
  assert.equal(res.verdict, 'INCOMPLETE');
  assert.ok(res.certificationGaps.some((a) => a.includes('changed mid-run')));
});

test('a pinned commit that stops being live caps the run below certification', async () => {
  const jr = Object.fromEntries(
    Object.keys(EXPECTED_CHECKS).map((k) => [k, journey(k)]),
  );
  const agentImpl = makeAgent(jr);
  // Same assets (turbo cache), later commit: the fingerprint cannot see it.
  const withNewCommit = async (prompt, opts) => {
    const r = await agentImpl(prompt, opts);
    if (opts.label === 'verify:evidence')
      return { ...r, commit: 'e'.repeat(40) };
    return r;
  };
  const res = await run(withNewCommit, PINS);
  assert.equal(res.verdict, 'INCOMPLETE');
  assert.ok(
    res.certificationGaps.some((a) =>
      a.includes('no longer serves the pinned commit'),
    ),
  );
  // An unpinned run binds no commit, so a moved commit alone is no gap.
  const unpinned = await run(withNewCommit, undefined);
  assert.equal(unpinned.verdict, 'PASS');
});

const badFingerprintAgent = async (p, o) =>
  o.label === 'preflight' ? { ...PREFLIGHT, fingerprint: 'not-hex!' } : null;

test('preflight without a valid fingerprint is blocked', async () => {
  const res = await run(badFingerprintAgent, { journeys: ['pwa-offline'] });
  assert.equal(res.verdict, 'BLOCKED');
});

test('evidence schema matches what the audit prompt produces', () => {
  assert.ok(
    !source.includes('stageCaptures'),
    'stageCaptures must not resurface',
  );
  assert.ok(
    !source.includes('stageNumbers'),
    'stage-numbered evidence went with the sample-protocol walk',
  );
  assert.ok(
    source.includes('least one <node element'),
    'GraphML node-content oracle must stay in the export prompt',
  );
  assert.ok(
    source.includes('.png FILENAMES ONLY'),
    'checkpoint extraction must be png-scoped',
  );
  assert.ok(
    source.includes(
      'scripts/release-test/interviewer-release-smoke-walker.mjs',
    ),
    'conduct-offline must invoke the committed walker',
  );
  assert.ok(
    source.includes(
      'scripts/release-test/interviewer-security-vault-walker.mjs',
    ),
    'security-vault must invoke the committed walker',
  );
  assert.ok(
    source.includes('scripts/release-test/interviewer-schema8-walker.mjs'),
    'schema8-interviewer8 must invoke the committed walker',
  );
});

test('preflight and audit embed the identical fingerprint command', () => {
  const commands = [
    ...source.matchAll(
      /\{ curl -s \$\{url\}\/[^\n]*shasum -a 256 \| cut -c1-16/g,
    ),
  ].map((m) => m[0]);
  assert.equal(
    commands.length,
    2,
    'expected the command in exactly two prompts',
  );
  assert.equal(commands[0], commands[1]);
});

test('hostile url and version args are rejected before interpolation', async () => {
  await assert.rejects(
    run(makeAgent({}), {
      url: 'https://x.dev/; rm -rf ~',
      journeys: ['pwa-offline'],
    }),
    /plain https origin/,
  );
  await assert.rejects(
    run(makeAgent({}), { url: 'http://plain.dev', journeys: ['pwa-offline'] }),
    /plain https origin/,
  );
  await assert.rejects(
    run(makeAgent({}), {
      expectedVersion: '1.0 `whoami`',
      journeys: ['pwa-offline'],
    }),
    /semver version/,
  );
  await assert.rejects(
    run(makeAgent({}), {
      expectedVersion: 'unknown',
      journeys: ['pwa-offline'],
    }),
    /semver version/,
  );
  for (const expectedCommit of ['unknown', 'C'.repeat(40), 'abc1234']) {
    await assert.rejects(
      run(makeAgent({}), { expectedCommit, journeys: ['pwa-offline'] }),
      /40-character lowercase commit SHA/,
      expectedCommit,
    );
  }
  const ok = await run(makeAgent({ 'pwa-offline': journey('pwa-offline') }), {
    url: 'https://deploy-preview-9--interviewer-pwa-dev.netlify.app',
    journeys: ['pwa-offline'],
  });
  assert.equal(ok.verdict, 'PASS');
});

test('a permitted skip still needs a nonempty reason', async () => {
  const checks = mkChecks(10, { skipAt: [10] });
  checks[9] = { name: '10. check', status: 'skipped' };
  const res = await run(
    makeAgent({ 'pwa-offline': journey('pwa-offline', { checks }) }),
    { journeys: ['pwa-offline'] },
  );
  assert.equal(res.verdict, 'INCOMPLETE');
  assert.ok(res.certificationGaps.some((a) => a.includes('#10')));
});

test('verifier-discovered defects keep their reproduction steps', async () => {
  const jr = {
    'pwa-offline': journey('pwa-offline', {
      status: 'fail',
      checks: mkChecks(10, { failAt: [1] }),
      failures: [
        {
          severity: 'minor',
          description: 'small',
          check: 1,
          reproduction: 'r',
        },
      ],
    }),
  };
  const vr = {
    'pwa-offline': {
      verdicts: [
        {
          description: 'small',
          failure: 1,
          verdict: 'not-reproduced',
          severity: 'minor',
          explanation: 'n',
        },
        {
          description: 'NEW: found it',
          verdict: 'confirmed',
          severity: 'major',
          explanation: 'e',
          reproduction: '1. do X 2. see Y',
        },
      ],
    },
  };
  const res = await run(makeAgent(jr, vr), { journeys: ['pwa-offline'] });
  const discovered = res.confirmedFailures.find((f) =>
    f.description.startsWith('NEW:'),
  );
  assert.equal(discovered.reproduction, '1. do X 2. see Y');
  // Omitting the steps still blocks, and the report names its own gap.
  const vrNoSteps = {
    'pwa-offline': {
      verdicts: [
        {
          description: 'small',
          failure: 1,
          verdict: 'not-reproduced',
          severity: 'minor',
          explanation: 'n',
        },
        {
          description: 'NEW: found it',
          verdict: 'confirmed',
          severity: 'major',
          explanation: 'e',
        },
      ],
    },
  };
  const res2 = await run(makeAgent(jr, vrNoSteps), {
    journeys: ['pwa-offline'],
  });
  assert.equal(res2.verdict, 'BLOCK');
  assert.ok(
    res2.certificationGaps.some((a) => a.includes('no reproduction steps')),
  );
});

test('an evidence-free verifier cannot dismiss failures', async () => {
  const jr = {
    'pwa-offline': journey('pwa-offline', {
      status: 'fail',
      checks: mkChecks(10, { failAt: [1] }),
      failures: [
        {
          severity: 'major',
          description: 'real one',
          check: 1,
          reproduction: 'r',
        },
      ],
    }),
  };
  const vr = {
    'pwa-offline': {
      verdicts: [
        {
          description: 'real one',
          failure: 1,
          verdict: 'not-reproduced',
          severity: 'minor',
          explanation: 'trust me',
        },
      ],
    },
  };
  // Default stub provides verifier evidence: the dismissal is accepted.
  const evidenced = await run(makeAgent(jr, vr), { journeys: ['pwa-offline'] });
  assert.equal(evidenced.unverifiedFailures.length, 0);
  // Same verdicts with NO on-disk verifier evidence: dismissal rejected,
  // the major stays unverified and blocks.
  const bare = await run(
    makeAgent(jr, vr, {
      fingerprint: PREFLIGHT.fingerprint,
      commit: PREFLIGHT.commit,
      entries: [
        {
          journey: 'pwa-offline',
          exists: true,
          screenshots: 25,
          checkpointNumbers: Array.from({ length: 25 }, (_, i) => i + 1),
        },
      ],
    }),
    { journeys: ['pwa-offline'] },
  );
  assert.equal(bare.verdict, 'BLOCK');
  assert.ok(bare.unverifiedFailures.some((f) => f.description === 'real one'));
  assert.ok(
    bare.certificationGaps.some((a) =>
      a.includes('dismissals are not accepted'),
    ),
  );
});

test('every certification gap caps the verdict', async () => {
  const jr = {
    'pwa-offline': journey('pwa-offline', {
      status: 'fail',
      checks: mkChecks(10, { failAt: [1] }),
      failures: [
        {
          severity: 'minor',
          description: 'small',
          check: 1,
          reproduction: 'r',
        },
      ],
    }),
  };
  const vr = {
    'pwa-offline': {
      verdicts: [
        {
          description: 'small',
          failure: 1,
          verdict: 'confirmed',
          severity: 'minor',
          explanation: 'real',
        },
        {
          description: 'NEW: minor found',
          verdict: 'confirmed',
          severity: 'minor',
          explanation: 'e',
        },
      ],
    },
  };
  const res = await run(makeAgent(jr, vr), { journeys: ['pwa-offline'] });
  assert.equal(res.verdict, 'INCOMPLETE');
  assert.ok(
    res.certificationGaps.some((a) => a.includes('no reproduction steps')),
  );
});

const conductOfflineEvidence = (checkpointNumbers) => ({
  fingerprint: PREFLIGHT.fingerprint,
  commit: PREFLIGHT.commit,
  entries: [
    {
      journey: 'conduct-offline',
      exists: true,
      screenshots: 13,
      checkpointNumbers,
    },
  ],
});

test('conduct-offline validates like any journey via check captures', async () => {
  const jr = { 'conduct-offline': journey('conduct-offline') };
  const ok = await run(
    makeAgent(jr, {}, conductOfflineEvidence([1, 2, 3, 4, 5, 6])),
    {
      journeys: ['conduct-offline'],
    },
  );
  assert.equal(ok.verdict, 'PASS');
  // A walker run whose evidence lacks a check capture stays incomplete.
  const partial = await run(
    makeAgent(jr, {}, conductOfflineEvidence([1, 2, 3, 4, 5])),
    {
      journeys: ['conduct-offline'],
    },
  );
  assert.equal(partial.verdict, 'INCOMPLETE');
  assert.ok(partial.certificationGaps.some((a) => a.includes('check(s) #6')));
});

test('a doubled-slash preflight workDir still matches normalized claims', async () => {
  // macOS $TMPDIR ends in "/": preflight reports /tmp//x while an honest
  // journey claims the normalized /tmp/x/<journey> — the SAME directory. A
  // validation run proved the raw string comparison INCOMPLETEd four honest
  // journeys over exactly this.
  const base = makeAgent({ 'pwa-offline': journey('pwa-offline') });
  const impl = async (prompt, opts) =>
    opts.label === 'preflight'
      ? { ...PREFLIGHT, workDir: '/tmp//x' }
      : base(prompt, opts);
  const res = await run(impl, { journeys: ['pwa-offline'] });
  assert.equal(res.verdict, 'PASS');
  // And the mirrored direction: a journey echoing a doubled-slash workDir
  // verbatim claims the same directory as the normalized expectation.
  const echoed = await run(
    makeAgent({
      'pwa-offline': journey('pwa-offline', {
        artifactsDir: '/tmp//x/pwa-offline',
      }),
    }),
    { journeys: ['pwa-offline'] },
  );
  assert.equal(echoed.verdict, 'PASS');
});

test('dismissals bind to per-failure verifier captures', async () => {
  const jr = {
    'pwa-offline': journey('pwa-offline', {
      status: 'fail',
      checks: mkChecks(10, { failAt: [1] }),
      failures: [
        {
          severity: 'major',
          description: 'first',
          check: 1,
          reproduction: 'r',
        },
        {
          severity: 'minor',
          description: 'second',
          check: 1,
          reproduction: 'r',
        },
      ],
    }),
  };
  const vr = {
    'pwa-offline': {
      verdicts: [
        {
          description: 'first',
          failure: 1,
          verdict: 'not-reproduced',
          severity: 'minor',
          explanation: 'n',
        },
        {
          description: 'second',
          failure: 2,
          verdict: 'not-reproduced',
          severity: 'minor',
          explanation: 'n',
        },
      ],
    },
  };
  const res = await run(
    makeAgent(jr, vr, {
      fingerprint: PREFLIGHT.fingerprint,
      commit: PREFLIGHT.commit,
      entries: [
        {
          journey: 'pwa-offline',
          exists: true,
          screenshots: 25,
          checkpointNumbers: Array.from({ length: 10 }, (_, i) => i + 1),
          stageNumbers: [],
        },
        {
          journey: 'verify-pwa-offline',
          exists: true,
          screenshots: 1,
          checkpointNumbers: [2],
          stageNumbers: [],
        },
      ],
    }),
    { journeys: ['pwa-offline'] },
  );
  assert.equal(res.verdict, 'BLOCK');
  assert.ok(res.unverifiedFailures.some((f) => f.description === 'first'));
  assert.ok(!res.unverifiedFailures.some((f) => f.description === 'second'));
});

test('unbindable numbered verdicts are never promoted as discoveries', async () => {
  const jr = {
    'pwa-offline': journey('pwa-offline', {
      status: 'fail',
      checks: mkChecks(10, { failAt: [1] }),
      failures: [
        {
          severity: 'minor',
          description: 'only one',
          check: 1,
          reproduction: 'r',
        },
      ],
    }),
  };
  const vr = {
    'pwa-offline': {
      verdicts: [
        {
          description: 'only one',
          failure: 1,
          verdict: 'confirmed',
          severity: 'minor',
          explanation: 'real',
        },
        {
          description: 'phantom duplicate',
          failure: 1,
          verdict: 'confirmed',
          severity: 'blocker',
          explanation: 'malformed',
        },
      ],
    },
  };
  const res = await run(makeAgent(jr, vr), { journeys: ['pwa-offline'] });
  assert.ok(
    !res.confirmedFailures.some((f) => f.description === 'phantom duplicate'),
  );
  assert.notEqual(res.verdict, 'BLOCK');
  assert.equal(res.verdict, 'INCOMPLETE');
  assert.ok(res.certificationGaps.some((a) => a.includes('unbindable')));
});

const badWorkDir = async (p, o) =>
  o.label === 'preflight'
    ? { ...PREFLIGHT, workDir: '/tmp/x\n### INJECT' }
    : null;

const badRepoRoot = async (p, o) =>
  o.label === 'preflight' ? { ...PREFLIGHT, repoRoot: 'not-a-path' } : null;

test('malformed preflight paths are blocked', async () => {
  assert.equal(
    (await run(badWorkDir, { journeys: ['pwa-offline'] })).verdict,
    'BLOCKED',
  );
  assert.equal(
    (await run(badRepoRoot, { journeys: ['pwa-offline'] })).verdict,
    'BLOCKED',
  );
});

test('an unnumbered verbatim verdict never dismisses a reported failure', async () => {
  const jr = {
    'pwa-offline': journey('pwa-offline', {
      status: 'fail',
      checks: mkChecks(10, { failAt: [1] }),
      failures: [
        {
          severity: 'major',
          description: 'the real one',
          check: 1,
          reproduction: 'r',
        },
      ],
    }),
  };
  const vr = {
    'pwa-offline': {
      verdicts: [
        {
          description: 'the real one',
          verdict: 'not-reproduced',
          severity: 'minor',
          explanation: 'verbatim but unnumbered',
        },
      ],
    },
  };
  const res = await run(makeAgent(jr, vr), { journeys: ['pwa-offline'] });
  assert.equal(res.verdict, 'BLOCK');
  assert.ok(
    res.unverifiedFailures.some((f) => f.description === 'the real one'),
  );
});

test('a zero failure id is unbindable, never a discovery', async () => {
  const jr = {
    'pwa-offline': journey('pwa-offline', {
      status: 'fail',
      checks: mkChecks(10, { failAt: [1] }),
      failures: [
        {
          severity: 'minor',
          description: 'small',
          check: 1,
          reproduction: 'r',
        },
      ],
    }),
  };
  const vr = {
    'pwa-offline': {
      verdicts: [
        {
          description: 'small',
          failure: 1,
          verdict: 'confirmed',
          severity: 'minor',
          explanation: 'real',
        },
        {
          description: 'phantom',
          failure: 0,
          verdict: 'confirmed',
          severity: 'blocker',
          explanation: 'malformed',
        },
      ],
    },
  };
  const res = await run(makeAgent(jr, vr), { journeys: ['pwa-offline'] });
  assert.ok(!res.confirmedFailures.some((f) => f.description === 'phantom'));
  assert.notEqual(res.verdict, 'BLOCK');
  assert.ok(res.certificationGaps.some((a) => a.includes('unbindable')));
});

test('unevidenced severity downgrades keep the reported severity', async () => {
  const jr = {
    'pwa-offline': journey('pwa-offline', {
      status: 'fail',
      checks: mkChecks(10, { failAt: [1] }),
      failures: [
        {
          severity: 'major',
          description: 'big one',
          check: 1,
          reproduction: 'r',
        },
      ],
    }),
  };
  const vr = {
    'pwa-offline': {
      verdicts: [
        {
          description: 'big one',
          failure: 1,
          verdict: 'confirmed',
          severity: 'minor',
          explanation: 'softened',
        },
      ],
    },
  };
  // No verifier evidence entry: the downgrade is rejected, major blocks.
  const bare = await run(
    makeAgent(jr, vr, {
      fingerprint: PREFLIGHT.fingerprint,
      commit: PREFLIGHT.commit,
      entries: [
        {
          journey: 'pwa-offline',
          exists: true,
          screenshots: 25,
          checkpointNumbers: Array.from({ length: 10 }, (_, i) => i + 1),
          stageNumbers: [],
        },
      ],
    }),
    { journeys: ['pwa-offline'] },
  );
  assert.equal(bare.verdict, 'BLOCK');
  assert.ok(bare.certificationGaps.some((a) => a.includes('downgraded')));
  // With per-failure verifier evidence the downgrade is accepted.
  const evidenced = await run(makeAgent(jr, vr), { journeys: ['pwa-offline'] });
  assert.notEqual(evidenced.verdict, 'BLOCK');
});

test('an internally inconsistent audit entry cannot evidence a dismissal', async () => {
  const jr = {
    'pwa-offline': journey('pwa-offline', {
      status: 'fail',
      checks: mkChecks(10, { failAt: [1] }),
      failures: [
        {
          severity: 'major',
          description: 'real one',
          check: 1,
          reproduction: 'r',
        },
      ],
    }),
  };
  const vr = {
    'pwa-offline': {
      verdicts: [
        {
          description: 'real one',
          failure: 1,
          verdict: 'not-reproduced',
          severity: 'minor',
          explanation: 'n',
        },
      ],
    },
  };
  const res = await run(
    makeAgent(jr, vr, {
      fingerprint: PREFLIGHT.fingerprint,
      commit: PREFLIGHT.commit,
      entries: [
        {
          journey: 'pwa-offline',
          exists: true,
          screenshots: 25,
          checkpointNumbers: Array.from({ length: 10 }, (_, i) => i + 1),
          stageNumbers: [],
        },
        {
          journey: 'verify-pwa-offline',
          exists: true,
          screenshots: 0,
          checkpointNumbers: [1],
          stageNumbers: [],
        },
      ],
    }),
    { journeys: ['pwa-offline'] },
  );
  assert.equal(res.verdict, 'BLOCK');
  assert.ok(res.unverifiedFailures.some((f) => f.description === 'real one'));
  // Cardinality variant: one purported PNG cannot evidence two distinct
  // failure captures — the id list is impossible and must clear nothing.
  const jr2 = {
    'pwa-offline': journey('pwa-offline', {
      status: 'fail',
      checks: mkChecks(10, { failAt: [1] }),
      failures: [
        {
          severity: 'major',
          description: 'f-one',
          check: 1,
          reproduction: 'r',
        },
        {
          severity: 'major',
          description: 'f-two',
          check: 1,
          reproduction: 'r',
        },
      ],
    }),
  };
  const vr2 = {
    'pwa-offline': {
      verdicts: [1, 2].map((n) => ({
        description: `f-${n === 1 ? 'one' : 'two'}`,
        failure: n,
        verdict: 'not-reproduced',
        severity: 'minor',
        explanation: 'n',
      })),
    },
  };
  const impossible = await run(
    makeAgent(jr2, vr2, {
      fingerprint: PREFLIGHT.fingerprint,
      commit: PREFLIGHT.commit,
      entries: [
        {
          journey: 'pwa-offline',
          exists: true,
          screenshots: 25,
          checkpointNumbers: Array.from({ length: 10 }, (_, i) => i + 1),
        },
        {
          journey: 'verify-pwa-offline',
          exists: true,
          screenshots: 1,
          checkpointNumbers: [1, 2],
        },
      ],
    }),
    { journeys: ['pwa-offline'] },
  );
  assert.equal(impossible.verdict, 'BLOCK');
  assert.equal(impossible.unverifiedFailures.length, 2);
});

const pm = (opts) => ({
  'protocol-management': journey('protocol-management', {
    checks: mkChecks(9, { skipAt: [6, 7], ...opts }),
  }),
});

test('structured skip codes gate schema-skew to hotfix runs', async () => {
  const evidence = {
    fingerprint: PREFLIGHT.fingerprint,
    commit: PREFLIGHT.commit,
    entries: [
      {
        journey: 'protocol-management',
        exists: true,
        screenshots: 7,
        checkpointNumbers: [1, 2, 3, 4, 5, 8, 9],
        stageNumbers: [],
      },
    ],
  };
  const skew = pm({ skipCodes: { 6: 'schema-skew', 7: 'schema-skew' } });
  // The declared class is what gates — even a paraphrase the old keyword
  // matcher missed ("format version 9 exceeds this build's supported
  // version 8") cannot certify a mainline run.
  skew['protocol-management'].checks[5].detail =
    'protocol format version 9 exceeds this build’s supported version 8';
  const mainline = await run(makeAgent(skew, {}, evidence), {
    journeys: ['protocol-management'],
  });
  assert.equal(mainline.verdict, 'INCOMPLETE');
  const hotfix = await run(makeAgent(skew, {}, evidence), {
    journeys: ['protocol-management'],
    ...HOTFIX_8,
  });
  assert.equal(hotfix.verdict, 'PASS');
  // Asset-unobtainable skips stay permitted in both modes.
  const assetSkip = await run(
    makeAgent(
      pm({ skipCodes: { 6: 'asset-unavailable', 7: 'asset-unavailable' } }),
      {},
      evidence,
    ),
    { journeys: ['protocol-management'] },
  );
  assert.equal(assetSkip.verdict, 'PASS');
  // A skip with no declared code fails closed even at a permitted position.
  const uncoded = pm({});
  delete uncoded['protocol-management'].checks[5].skipCode;
  delete uncoded['protocol-management'].checks[6].skipCode;
  const noCode = await run(makeAgent(uncoded, {}, evidence), {
    journeys: ['protocol-management'],
  });
  assert.equal(noCode.verdict, 'INCOMPLETE');
  // A code outside the position's permitted classes fails closed too.
  const wrongClass = await run(
    makeAgent(
      pm({ skipCodes: { 6: 'environment-limit', 7: 'environment-limit' } }),
      {},
      evidence,
    ),
    { journeys: ['protocol-management'] },
  );
  assert.equal(wrongClass.verdict, 'INCOMPLETE');
  // No free-text second-guessing of a permitted class: a genuine download
  // failure may legitimately contain words like "rejected" (an HTTP 403) —
  // the declared code classifies, the detail is evidence for humans.
  const httpReject = pm({
    skipCodes: { 6: 'asset-unavailable', 7: 'asset-unavailable' },
  });
  httpReject['protocol-management'].checks[5].detail =
    'the release request was rejected with HTTP 403';
  const legitReject = await run(makeAgent(httpReject, {}, evidence), {
    journeys: ['protocol-management'],
  });
  assert.equal(legitReject.verdict, 'PASS');
  // A pair-skip is ONE condition: mismatched classes across 6/7 describe an
  // impossible run and must not certify even where each class is allowed.
  const mixed = await run(
    makeAgent(
      pm({ skipCodes: { 6: 'schema-skew', 7: 'asset-unavailable' } }),
      {},
      evidence,
    ),
    { journeys: ['protocol-management'], ...HOTFIX_8 },
  );
  assert.equal(mixed.verdict, 'INCOMPLETE');
  // args.hotfix is strictly boolean — a truthy non-boolean must fail the
  // invocation rather than enable the hotfix skip class.
  await assert.rejects(
    run(makeAgent(skew, {}, evidence), {
      journeys: ['protocol-management'],
      hotfix: 'false',
      releaseRef: RELEASE_REF_8,
    }),
    /boolean/,
  );
});

test('prompt-mandated environment-limit reasons never trip the skew trap', async () => {
  // pwa-offline check 10's own instruction produces a detail containing
  // "newer build" — the skew-consistency trap is scoped to positions where
  // schema-skew is a permitted class, so this phrasing must certify.
  const checks = mkChecks(10, { skipAt: [10] });
  checks[9].detail =
    'app update flow: no way to stage a newer build against a deployed site';
  const res = await run(
    makeAgent({ 'pwa-offline': journey('pwa-offline', { checks }) }),
    { journeys: ['pwa-offline'] },
  );
  assert.equal(res.verdict, 'PASS');
});

test('prompts instruct the exact skip codes the validator demands', () => {
  // Drift guard: every class in allowedSkips must be named by the journey
  // prompt that is permitted to use it, or agents cannot comply.
  for (const quoted of [
    'skipCode "asset-unavailable"',
    'skipCode "schema-skew"',
    'skipCode "environment-limit"',
  ])
    assert.ok(source.includes(quoted), `prompt names ${quoted}`);
});

test('a dead journey is incomplete', async () => {
  const res = await run(makeAgent({ 'pwa-offline': null }), {
    journeys: ['pwa-offline'],
  });
  assert.equal(res.verdict, 'INCOMPLETE');
});

test('a journey whose agent throws cannot vanish from coverage', async () => {
  // A terminal agent error can surface as a THROW inside the pipeline stage:
  // the runtime drops the item to null with no agentDied marker, so only a
  // scheduled-vs-reported sweep catches it (proven live by an OAuth-expiry
  // run where a dead security-vault left deadJourneys empty).
  const base = makeAgent({
    'pwa-offline': journey('pwa-offline'),
    'security-vault': journey('security-vault'),
  });
  const impl = async (prompt, opts) => {
    if (opts.label === 'journey:security-vault')
      throw new Error('API Error: 401 OAuth access token has expired');
    return base(prompt, opts);
  };
  const res = await run(impl, {
    journeys: ['pwa-offline', 'security-vault'],
  });
  assert.equal(res.verdict, 'INCOMPLETE');
  assert.ok(res.deadJourneys.includes('security-vault'));
  assert.ok(res.certificationGaps.some((a) => a.includes('vanished')));
});

test('every journey prompt numbers its checks 1..N to match expectedChecks', async () => {
  // The synthesis rejects a report whose check count or numbering differs from
  // expectedChecks, so a prompt that lists an extra or sub-lettered item (a
  // "4d." between 4 and 5) makes a faithful journey report INCOMPLETE on every
  // run — security-vault returned 11 checks for 10 expected on 2026-09-15.
  // Only execution validates prompt text, so pin the one property the guard
  // depends on: the numbered items each journey prompt lists are exactly 1..N.
  const prompts = {};
  const canned = makeAgent(
    Object.fromEntries(
      Object.keys(EXPECTED_CHECKS).map((k) => [k, journey(k)]),
    ),
  );
  await run(async (prompt, opts) => {
    if (opts.label.startsWith('journey:'))
      prompts[opts.label.slice(8)] = prompt;
    return canned(prompt, opts);
  }, {});
  for (const [key, expected] of Object.entries(EXPECTED_CHECKS)) {
    assert.ok(prompts[key], `${key} prompt was not rendered`);
    const numbering = [...prompts[key].matchAll(/^(\d+[a-z]?)\. /gm)].map(
      (m) => m[1],
    );
    assert.deepEqual(
      numbering,
      Array.from({ length: expected }, (_, i) => String(i + 1)),
      `${key} prompt lists checks ${numbering.join(', ')}`,
    );
  }
});

test('conduct-offline maps every step the walker records onto a check', () => {
  // The prompt binds the walker's result.json steps to checks by name; a
  // step the walker records but the prompt never names is a result the
  // journey cannot report against any check.
  const walker = readFileSync(
    path.join(
      repoRoot,
      'scripts',
      'release-test',
      'interviewer-release-smoke-walker.mjs',
    ),
    'utf8',
  );
  const recorded = new Set(
    [...walker.matchAll(/record\(\s*'([a-z0-9-]+)'/g)].map((m) => m[1]),
  );
  // Harness outcomes, not checks: the prompt handles them generically.
  for (const harness of ['setup', 'watchdog', 'walk'])
    assert.ok(recorded.delete(harness), `walker no longer records ${harness}`);
  assert.ok(recorded.size >= 20, `found only ${recorded.size} walker steps`);
  const start = source.indexOf("key: 'conduct-offline'");
  const end = source.indexOf("key: 'session-management'");
  assert.ok(start !== -1 && end > start, 'conduct-offline prompt not found');
  const prompt = source.slice(start, end);
  const unmapped = [...recorded].filter(
    (step) => !prompt.includes(`"${step}"`),
  );
  assert.deepEqual(unmapped, []);
});

test('schema8-interviewer8 maps every step the walker records onto a check', () => {
  // As for conduct-offline: a step the walker records but the prompt never
  // names is a result the journey cannot report against any check. The
  // walker records its stage steps through one helper under a prefix, so
  // those names are composed here the way the walk composes them.
  const walker = readFileSync(
    path.join(
      repoRoot,
      'scripts',
      'release-test',
      'interviewer-schema8-walker.mjs',
    ),
    'utf8',
  );
  const recorded = new Set(
    [...walker.matchAll(/record\(\s*'([a-z0-9-]+)'/g)].map((m) => m[1]),
  );
  const prefixed = [...walker.matchAll(/record\(`\$\{prefix\}([a-z0-9-]+)`/g)];
  assert.equal(prefixed.length, 3, 'the stage helper records three steps');
  const prefixes = [...walker.matchAll(/conductStages\('([a-z0-9-]+)'/g)];
  assert.equal(prefixes.length, 2, 'the walk conducts the stages twice');
  for (const [, stage] of prefixed)
    for (const [, prefix] of prefixes) recorded.add(`${prefix}${stage}`);
  for (const harness of ['setup', 'watchdog', 'walk'])
    assert.ok(recorded.delete(harness), `walker no longer records ${harness}`);
  assert.ok(recorded.size >= 20, `found only ${recorded.size} walker steps`);
  const start = source.indexOf("key: 'schema8-interviewer8'");
  const end = source.indexOf("key: 'pwa-offline'");
  assert.ok(
    start !== -1 && end > start,
    'schema8-interviewer8 prompt not found',
  );
  const prompt = source.slice(start, end);
  const unmapped = [...recorded].filter(
    (step) => !prompt.includes(`"${step}"`),
  );
  assert.deepEqual(unmapped, []);
});

const expected = (key) => EXPECTED_CHECKS[key];
for (const [key, walkerName, nextKey] of [
  [
    'language-negotiation',
    'interviewer-language-walker.mjs',
    'offline-readiness',
  ],
  ['offline-readiness', 'interviewer-offline-readiness-walker.mjs', null],
]) {
  test(`${key} maps every step the walker records onto a check`, () => {
    // As for conduct-offline: a step the walker records but the prompt never
    // names is a result the journey cannot report against any check.
    const walker = readFileSync(
      path.join(repoRoot, 'scripts', 'release-test', walkerName),
      'utf8',
    );
    const recorded = new Set(
      [...walker.matchAll(/record\(\s*'([a-z0-9-]+)'/g)].map((m) => m[1]),
    );
    // interviewCase records its steps through a parameter.
    for (const m of walker.matchAll(/interviewCase\(\s*'([a-z0-9-]+)'/g))
      recorded.add(m[1]);
    for (const harness of ['setup', 'watchdog', 'walk'])
      assert.ok(
        recorded.delete(harness),
        `walker no longer records ${harness}`,
      );
    assert.ok(recorded.size >= 12, `found only ${recorded.size} walker steps`);
    const start = source.indexOf(`key: '${key}'`);
    const end = nextKey
      ? source.indexOf(`key: '${nextKey}'`)
      : source.indexOf('\n];\n', start);
    assert.ok(start !== -1 && end > start, `${key} prompt not found`);
    const prompt = source.slice(start, end);
    const unmapped = [...recorded].filter(
      (step) => !prompt.includes(`"${step}"`),
    );
    assert.deepEqual(unmapped, []);
    // Every evidence copy names a capture the walker takes: a literal name,
    // a templated one by its literal head, or an interviewCase step (which
    // captures under its step name).
    const shots = [...walker.matchAll(/shot\(\s*([`'])([a-z0-9-]+)(\$\{)?/g)];
    const exact = new Set([
      ...shots.filter((m) => !m[3]).map((m) => m[2]),
      ...[...walker.matchAll(/interviewCase\(\s*'([a-z0-9-]+)'/g)].map(
        (m) => m[1],
      ),
    ]);
    const heads = shots.filter((m) => m[3]).map((m) => m[2]);
    const copies = [...prompt.matchAll(/cp \?\?-([a-z0-9-]+)\.png/g)];
    assert.ok(copies.length >= expected(key), `${key} copies too few captures`);
    for (const [, name] of copies)
      assert.ok(
        exact.has(name) || heads.some((head) => name.startsWith(head)),
        `${key} copies ${name}.png, which the walker never captures`,
      );
  });
}

test("the walkers read the app's own database and never create one", async () => {
  // Interviewer keeps its data, and Interviewer 8's at /v8/, in one IndexedDB
  // database. A walker that reads a literal name drifts onto the wrong
  // database if the app's ever changes, and a bare open of a name that does not exist creates an
  // empty one, so the read throws on missing stores and the stray database
  // misleads the app's own existence checks.
  const { DB_NAME } = await import(
    path.join(repoRoot, 'apps/interviewer/src/lib/db/storageNames.ts')
  );
  for (const name of [
    'interviewer-release-smoke-walker.mjs',
    'interviewer-security-vault-walker.mjs',
    'interviewer-schema8-walker.mjs',
    'interviewer-language-walker.mjs',
    'interviewer-offline-readiness-walker.mjs',
  ]) {
    const walker = readFileSync(
      path.join(repoRoot, 'scripts', 'release-test', name),
      'utf8',
    );
    assert.match(
      walker,
      /import \{[^}]*\bDB_NAME\b[^}]*\} from '\.\.\/\.\.\/apps\/interviewer\/src\/lib\/db\/storageNames\.ts';/,
      `${name} must take the database name from storageNames`,
    );
    const opens = [...walker.matchAll(/indexedDB\.open\(([^)]*)\)/g)];
    assert.ok(opens.length > 0, `${name} no longer reads IndexedDB`);
    for (const open of opens) {
      assert.equal(
        open[1],
        'dbName',
        `${name} opens ${open[1]}; open only the name passed in from DB_NAME`,
      );
      // The listing must come before the open inside the same evaluate.
      const before = walker.slice(0, open.index);
      const evaluateAt = before.lastIndexOf('page.evaluate(');
      assert.ok(
        evaluateAt !== -1 &&
          before.slice(evaluateAt).includes('indexedDB.databases()'),
        `${name} opens a database without listing it first`,
      );
      assert.match(
        before.slice(evaluateAt),
        /^page\.evaluate\(\s*async \(\{? ?dbName\b/,
        `${name} must take the database name as the evaluate's argument`,
      );
    }
    // Each of those evaluates is handed DB_NAME.
    const passed =
      walker.match(/\},\s*(?:DB_NAME|\{ dbName: DB_NAME\b)/g) ?? [];
    assert.equal(passed.length, opens.length, `${name} must pass DB_NAME`);
  }
  assert.equal(DB_NAME, 'interviewer');
  assert.ok(source.includes(`database "${DB_NAME}"`));
  assert.ok(
    !source.includes('database "interviewer-v9"'),
    'the release-test prompts must name the one shared database',
  );
});

const LINE_8_KEYS = Object.keys(LINE_8_CHECKS);
const lineJourneyResults = (keys) =>
  Object.fromEntries(keys.map((k) => [k, journey(k)]));

const capturing = (agentImpl) => {
  const prompts = {};
  const labels = [];
  return {
    prompts,
    labels,
    agent: async (prompt, opts) => {
      labels.push(opts.label);
      prompts[opts.label] = prompt;
      return agentImpl(prompt, opts);
    },
  };
};

test('a hotfix run names the release tag it was cut from', async () => {
  const agentImpl = makeAgent(lineJourneyResults(LINE_8_KEYS));
  await assert.rejects(run(agentImpl, { hotfix: true }), /go together/);
  await assert.rejects(
    run(agentImpl, { releaseRef: RELEASE_REF_8 }),
    /go together/,
  );
  for (const releaseRef of [
    'fresco@4.3.3',
    '@codaco/interviewer@8.5',
    "@codaco/interviewer@8.5.2'; rm -rf /",
    'v8.5.2',
  ])
    await assert.rejects(
      run(agentImpl, { hotfix: true, releaseRef }),
      /Interviewer release tag/,
      releaseRef,
    );
  await assert.rejects(
    run(agentImpl, { ...HOTFIX_PINS_8, expectedVersion: '9.0.1' }),
    /not on the release line/,
  );
});

test('a line 8 hotfix runs that line’s journeys and names the rest not applicable', async () => {
  const { agent, labels } = capturing(
    makeAgent(lineJourneyResults(LINE_8_KEYS)),
  );
  const res = await run(agent, HOTFIX_PINS_8);
  assert.deepEqual(
    labels
      .filter((l) => l.startsWith('journey:'))
      .map((l) => l.slice(8))
      .toSorted((a, b) => a.localeCompare(b)),
    [...LINE_8_KEYS].toSorted((a, b) => a.localeCompare(b)),
  );
  assert.equal(res.verdict, 'PASS');
  assert.equal(res.coverage, 'full');
  assert.equal(res.certifying, true);
  assert.deepEqual(res.releaseLine.notApplicable, [
    'schema8-interviewer8',
    'language-negotiation',
    'offline-readiness',
  ]);
  assert.equal(res.releaseLine.ref, RELEASE_REF_8);
  assert.equal(res.releaseLine.refCommit, HARNESS_8.refCommit);
  assert.match(res.summaryMarkdown, /Not applicable on this line/);
  // A journey the line never ran cannot be asked for on that line.
  await assert.rejects(
    run(makeAgent(lineJourneyResults(LINE_8_KEYS)), {
      ...HOTFIX_PINS_8,
      journeys: ['offline-readiness'],
    }),
    /not part of the Interviewer 8 release line/,
  );
  // A line subset is partial against the line, never certifying.
  const subset = await run(makeAgent(lineJourneyResults(['pwa-offline'])), {
    ...HOTFIX_PINS_8,
    journeys: ['pwa-offline'],
  });
  assert.equal(subset.coverage, 'partial');
  assert.equal(subset.certifying, false);
  // A main-line run still runs every journey and names no release line.
  const mainline = await run(
    makeAgent(lineJourneyResults(Object.keys(EXPECTED_CHECKS))),
    PINS,
  );
  assert.equal(mainline.verdict, 'PASS');
  assert.equal(mainline.journeys.length, Object.keys(EXPECTED_CHECKS).length);
  assert.equal(mainline.releaseLine, null);
});

test('a hotfix run is blocked unless its harness is exactly the line’s', async () => {
  const blockedWith = async (harness, pattern, args = HOTFIX_PINS_8) => {
    const base = makeAgent(lineJourneyResults(LINE_8_KEYS));
    const res = await run(
      (prompt, opts) =>
        opts.label === 'preflight'
          ? {
              ...PREFLIGHT,
              version: args.expectedVersion,
              ...(harness === undefined ? {} : { harness }),
            }
          : base(prompt, opts),
      args,
    );
    assert.equal(res.verdict, 'BLOCKED', String(pattern));
    assert.ok(
      res.preflightFailures.some((f) => pattern.test(f)),
      `${pattern} not in ${JSON.stringify(res.preflightFailures)}`,
    );
  };
  const without = (key) =>
    Object.fromEntries(
      Object.entries(LINE_8_CHECKS).filter(([k]) => k !== key),
    );
  await blockedWith(undefined, /did not report the release-line harness/);
  await blockedWith(
    { ok: false, error: 'tag missing' },
    /could not be staged: tag missing/,
  );
  await blockedWith(
    { ...HARNESS_8, ref: '@codaco/interviewer@8.5.1' },
    /but this run names/,
  );
  await blockedWith({ ...HARNESS_8, refCommit: 'unknown' }, /no commit/);
  await blockedWith({ ...HARNESS_8, line: 9 }, /release line 9/);
  await blockedWith(
    { ...HARNESS_8, harnessRoot: '/tmp/r' },
    /not in this run's work directory/,
  );
  await blockedWith(
    {
      ...HARNESS_8,
      harnessChanges: [['scripts', 'release-test', 'x.mjs'].join('/')],
    },
    /differs from .*x\.mjs/,
  );
  await blockedWith(
    {
      ...HARNESS_8,
      coverage: {
        expectedChecks: { ...LINE_8_CHECKS, 'schema8-interviewer8': 7 },
      },
    },
    /ran schema8-interviewer8, which this run would not/,
  );
  await blockedWith(
    { ...HARNESS_8, coverage: { expectedChecks: without('pwa-offline') } },
    /pwa-offline, which that line's own release test never ran/,
  );
  await blockedWith(
    {
      ...HARNESS_8,
      coverage: {
        expectedChecks: { ...LINE_8_CHECKS, 'conduct-offline': 5 },
      },
    },
    /conduct-offline: .* numbers 5 checks/,
  );
  await blockedWith({ ...HARNESS_8, coverage: {} }, /no expectedChecks table/);
  await blockedWith(
    { ...HARNESS_8, coverage: { expectedChecks: 'protocol-management' } },
    /no expectedChecks table/,
  );
  // A line with no profile is main's own line: its tag must have run every
  // journey main runs.
  const line9 = {
    hotfix: true,
    releaseRef: '@codaco/interviewer@9.0.0',
    expectedVersion: '9.0.1',
    expectedCommit: 'c'.repeat(40),
  };
  await blockedWith(
    { ...HARNESS_8, ref: line9.releaseRef, line: 9 },
    /schema8-interviewer8, language-negotiation, offline-readiness, which that line's own release test never ran/,
    line9,
  );
  // A hotfix tree without the build-info stamp says what it is missing.
  const base = makeAgent(lineJourneyResults(LINE_8_KEYS));
  const unstamped = await run(
    (prompt, opts) =>
      opts.label === 'preflight'
        ? {
            ...PREFLIGHT,
            version: '8.5.3',
            commit: 'unknown',
            harness: HARNESS_8,
          }
        : base(prompt, opts),
    HOTFIX_PINS_8,
  );
  assert.equal(unstamped.verdict, 'BLOCKED');
  assert.ok(
    unstamped.preflightFailures.some((f) =>
      f.includes('scripts/release/write-build-info.mjs'),
    ),
  );
});

test('walker journeys run from the staged harness on a hotfix run', async () => {
  const hotfix = capturing(makeAgent(lineJourneyResults(LINE_8_KEYS)));
  await run(hotfix.agent, HOTFIX_PINS_8);
  assert.match(
    hotfix.prompts.preflight,
    /release-line-harness\.mjs --app interviewer --ref '@codaco\/interviewer@8\.5\.2' --stage <workDir>\/harness/,
  );
  for (const key of ['conduct-offline', 'security-vault']) {
    const prompt = hotfix.prompts[`journey:${key}`];
    assert.match(
      prompt,
      /cd \/tmp\/x\/harness && node scripts\/release-test\//,
    );
    assert.doesNotMatch(prompt, /cd \/tmp\/r && node scripts\/release-test\//);
  }
  const mainline = capturing(
    makeAgent(lineJourneyResults(Object.keys(EXPECTED_CHECKS))),
  );
  await run(mainline.agent, PINS);
  assert.doesNotMatch(mainline.prompts.preflight, /release-line-harness/);
  for (const key of [
    'conduct-offline',
    'security-vault',
    'schema8-interviewer8',
    'language-negotiation',
    'offline-readiness',
  ])
    assert.match(
      mainline.prompts[`journey:${key}`],
      /cd \/tmp\/r && node scripts\/release-test\//,
    );
});

const gitShow = (spec) => {
  try {
    return execFileSync('git', ['show', spec], {
      cwd: repoRoot,
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
  } catch {
    throw new Error(
      `${spec} is not in this clone — these tests read the released line's own harness; run git fetch origin --tags`,
    );
  }
};

test('the Interviewer 8 profile is exactly the 8.5.2 release test’s journeys', () => {
  const profile = readCoverage(
    'interviewer',
    `const expectedChecks = ${extractObjectLiteral(source, 'releaseLineJourneys')};`,
  ).expectedChecks;
  const own = readCoverage(
    'interviewer',
    gitShow(`${RELEASE_REF_8}:.claude/workflows/interviewer-release-test.js`),
  ).expectedChecks;
  assert.deepEqual(
    [...profile['8']].toSorted((a, b) => a.localeCompare(b)),
    Object.keys(own).toSorted((a, b) => a.localeCompare(b)),
  );
  for (const key of profile['8'])
    assert.equal(own[key], EXPECTED_CHECKS[key], key);
  assert.deepEqual(own, LINE_8_CHECKS);
});

const stepsOf = (walker) =>
  new Set(
    [...walker.matchAll(/record\(\s*'([a-z0-9-]+)'/g)]
      .map((m) => m[1])
      .filter((step) => !['setup', 'watchdog', 'walk'].includes(step)),
  );

test('the line 8 prompts name the steps the 8.5.2 walkers record', async () => {
  const hotfix = capturing(makeAgent(lineJourneyResults(LINE_8_KEYS)));
  await run(hotfix.agent, HOTFIX_PINS_8);
  const prompt = hotfix.prompts['journey:conduct-offline'];
  const lineSteps = stepsOf(
    gitShow(
      `${RELEASE_REF_8}:scripts/release-test/interviewer-release-smoke-walker.mjs`,
    ),
  );
  assert.ok(lineSteps.size >= 12, `found only ${lineSteps.size} steps`);
  for (const step of lineSteps)
    assert.ok(prompt.includes(`"${step}"`), `line 8 prompt omits ${step}`);
  const mainSteps = stepsOf(
    readFileSync(
      path.join(
        repoRoot,
        'scripts/release-test/interviewer-release-smoke-walker.mjs',
      ),
      'utf8',
    ),
  );
  const mainOnly = [...mainSteps].filter((step) => !lineSteps.has(step));
  assert.ok(mainOnly.length > 0);
  for (const step of mainOnly)
    assert.ok(
      !prompt.includes(`"${step}"`),
      `line 8 prompt demands ${step}, which the 8.5.2 walker never records`,
    );
  assert.match(
    hotfix.prompts['journey:session-management'],
    /confirm "Exit this interview\?"/,
  );
  const mainline = capturing(
    makeAgent(lineJourneyResults(Object.keys(EXPECTED_CHECKS))),
  );
  await run(mainline.agent, PINS);
  assert.match(
    mainline.prompts['journey:session-management'],
    /confirm dialog "Exit interview"/,
  );
});
