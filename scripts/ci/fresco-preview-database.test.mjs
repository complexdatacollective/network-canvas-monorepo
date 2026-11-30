import assert from 'node:assert/strict';

import { test } from 'vitest';

import {
  createGitHub,
  createNeon,
  createNetlify,
  planProvision,
  planTeardown,
  provision,
  syncPullRequest,
  teardown,
} from './fresco-preview-database.mjs';

const production = { id: 'br-main', name: 'production', default: true };
const schema9 = { id: 'br-s9', name: 'preview/schema-9', parent_id: 'br-main' };

test('a pull request into main copies the default branch', () => {
  const plan = planProvision({
    branches: [production],
    head: 'feature',
    base: 'main',
  });
  assert.equal(plan.action, 'create');
  assert.equal(plan.name, 'preview/feature');
  assert.equal(plan.parent, production);
});

test("a pull request into another branch copies that branch's preview", () => {
  const plan = planProvision({
    branches: [production, schema9],
    head: 'feature',
    base: 'schema-9',
  });
  assert.equal(plan.action, 'create');
  assert.equal(plan.parent, schema9);
});

test('a base with no preview database leaves the pull request without one', () => {
  const plan = planProvision({
    branches: [production],
    head: 'feature',
    base: 'hotfix/fresco-4.2.1',
  });
  assert.equal(plan.action, 'unavailable');
  assert.match(plan.reason, /hotfix\/fresco-4\.2\.1 has no preview database/);
});

test('an existing preview copied from the same base is kept', () => {
  const existing = { id: 'br-f', name: 'preview/feature', parent_id: 'br-s9' };
  const plan = planProvision({
    branches: [production, schema9, existing],
    head: 'feature',
    base: 'schema-9',
  });
  assert.equal(plan.action, 'keep');
  assert.equal(plan.existing, existing);
});

test('a retargeted pull request replaces its preview', () => {
  const existing = {
    id: 'br-f',
    name: 'preview/feature',
    parent_id: 'br-main',
  };
  const plan = planProvision({
    branches: [production, schema9, existing],
    head: 'feature',
    base: 'schema-9',
  });
  assert.equal(plan.action, 'recreate');
});

test('a preview other previews copy cannot be replaced', () => {
  const existing = {
    id: 'br-f',
    name: 'preview/feature',
    parent_id: 'br-main',
  };
  const child = { id: 'br-c', name: 'preview/child', parent_id: 'br-f' };
  assert.throws(
    () =>
      planProvision({
        branches: [production, schema9, existing, child],
        head: 'feature',
        base: 'schema-9',
      }),
    /preview\/child is copied from it/,
  );
});

test('main never gets a preview database', () => {
  assert.throws(
    () => planProvision({ branches: [production], head: 'main', base: 'x' }),
    /never gets a preview database/,
  );
});

test('teardown reports previews still copied from the one being removed', () => {
  const child = { id: 'br-c', name: 'preview/child', parent_id: 'br-s9' };
  const plan = planTeardown({
    branches: [production, schema9, child],
    head: 'schema-9',
  });
  assert.equal(plan.branch, schema9);
  assert.deepEqual(plan.children, [child]);
});

const respond = (status, body) =>
  new Response(body === undefined ? null : JSON.stringify(body), { status });

/**
 * A fake of the slice of the Neon and Netlify APIs the script uses, recording
 * every request so a test can assert what was sent and in what order.
 */
function fakeApis({ branches, env = {}, pulls = [] }) {
  const calls = [];
  const state = { branches: [...branches], env: structuredClone(env) };
  let nextId = 0;

  async function fetchImpl(url, { method = 'GET', body } = {}) {
    const { pathname, searchParams } = new URL(url);
    const payload = body ? JSON.parse(body) : undefined;
    calls.push({ method, pathname, payload, query: searchParams });

    if (pathname === '/api/v2/projects/p/branches' && method === 'GET') {
      return respond(200, { branches: state.branches });
    }
    if (pathname === '/api/v2/projects/p/branches' && method === 'POST') {
      const branch = {
        id: `br-new-${(nextId += 1)}`,
        name: payload.branch.name,
        parent_id: payload.branch.parent_id,
      };
      state.branches.push(branch);
      return respond(201, { branch, operations: [{ id: 'op-create' }] });
    }
    const branchMatch = pathname.match(
      /^\/api\/v2\/projects\/p\/branches\/([^/]+)$/,
    );
    if (branchMatch && method === 'DELETE') {
      state.branches = state.branches.filter((b) => b.id !== branchMatch[1]);
      return respond(200, { operations: [{ id: 'op-delete' }] });
    }
    if (pathname.startsWith('/api/v2/projects/p/operations/')) {
      return respond(200, { operation: { action: 'x', status: 'finished' } });
    }
    if (pathname.endsWith('/databases')) {
      return respond(200, {
        databases: [{ name: 'neondb', owner_name: 'neondb_owner' }],
      });
    }
    if (pathname === '/api/v2/projects/p/connection_uri') {
      const pooled = searchParams.get('pooled') === 'true';
      return respond(200, {
        uri: `postgres://${searchParams.get('branch_id')}${pooled ? '-pooler' : ''}`,
      });
    }
    if (pathname === '/api/v1/sites/site') {
      return respond(200, { account_id: 'acct' });
    }
    const envMatch = pathname.match(
      /^\/api\/v1\/accounts\/acct\/env(?:\/([^/]+))?(?:\/value\/([^/]+))?$/,
    );
    if (envMatch) {
      const [, key, valueId] = envMatch;
      if (method === 'GET') {
        return state.env[key] ? respond(200, state.env[key]) : respond(404);
      }
      if (method === 'POST') {
        for (const variable of payload) {
          state.env[variable.key] = {
            key: variable.key,
            is_secret: variable.is_secret,
            values: variable.values.map((v, i) => ({ id: `v${i}`, ...v })),
          };
        }
        return respond(201, payload);
      }
      if (method === 'PATCH') {
        const variable = state.env[key];
        variable.values = variable.values.filter(
          (v) =>
            !(
              v.context === payload.context &&
              v.context_parameter === payload.context_parameter
            ),
        );
        variable.values.push({ id: `v${(nextId += 1)}`, ...payload });
        return respond(200, payload);
      }
      if (method === 'DELETE') {
        state.env[key].values = state.env[key].values.filter(
          (v) => v.id !== valueId,
        );
        return respond(204);
      }
    }
    if (pathname === '/api/v1/sites/site/builds' && method === 'POST') {
      return respond(200, { deploy_id: 'd1' });
    }
    throw new Error(`unexpected ${method} ${pathname}`);
  }

  return {
    calls,
    state,
    neon: createNeon({
      apiKey: 'k',
      projectId: 'p',
      fetchImpl,
      sleep: async () => {},
    }),
    netlify: createNetlify({ token: 't', siteId: 'site', fetchImpl }),
    github: fakeGitHub(pulls),
  };
}

const productionOnlyEnv = {
  DATABASE_URL: {
    key: 'DATABASE_URL',
    is_secret: true,
    values: [{ id: 'prod', context: 'production', value: 'postgres://prod' }],
  },
  DATABASE_URL_UNPOOLED: {
    key: 'DATABASE_URL_UNPOOLED',
    is_secret: true,
    values: [{ id: 'produ', context: 'production', value: 'postgres://prod' }],
  },
};

const branchValue = (state, key, gitBranch) =>
  state.env[key]?.values.find(
    (v) => v.context === 'branch' && v.context_parameter === gitBranch,
  )?.value;

test('provisioning a new preview copies the base, scopes its values to the branch, and builds', async () => {
  const apis = fakeApis({
    branches: [production, schema9],
    env: productionOnlyEnv,
  });
  const masked = [];

  const result = await provision({
    ...apis,
    head: 'feature',
    base: 'schema-9',
    log: () => {},
    mask: (secret) => masked.push(secret),
  });

  assert.deepEqual(result, {
    action: 'create',
    name: 'preview/feature',
    parent: 'preview/schema-9',
    build: true,
  });
  const created = apis.calls.find(
    (call) => call.method === 'POST' && call.pathname.endsWith('/branches'),
  );
  assert.deepEqual(created.payload.branch, {
    name: 'preview/feature',
    parent_id: 'br-s9',
  });

  const branchId = apis.state.branches.at(-1).id;
  assert.equal(
    branchValue(apis.state, 'DATABASE_URL', 'feature'),
    `postgres://${branchId}-pooler`,
  );
  assert.equal(
    branchValue(apis.state, 'DATABASE_URL_UNPOOLED', 'feature'),
    `postgres://${branchId}`,
  );
  assert.equal(
    branchValue(apis.state, 'PREVIEW_DATABASE_BRANCH', 'feature'),
    'preview/feature',
  );
  // Production's own values are untouched.
  assert.deepEqual(
    apis.state.env.DATABASE_URL.values.find((v) => v.id === 'prod'),
    productionOnlyEnv.DATABASE_URL.values[0],
  );
  assert.deepEqual(masked, [
    `postgres://${branchId}-pooler`,
    `postgres://${branchId}`,
  ]);
  assert.ok(
    apis.calls.some(
      (call) =>
        call.pathname === '/api/v1/sites/site/builds' &&
        // createSiteBuild reads the branch from the query; without it,
        // Netlify builds production.
        call.query.get('branch') === 'feature' &&
        call.payload === undefined,
    ),
  );
});

test('a push to a provisioned preview leaves its database alone and lets Netlify build', async () => {
  const existing = {
    id: 'br-f',
    name: 'preview/feature',
    parent_id: 'br-main',
  };
  const apis = fakeApis({
    branches: [production, existing],
    env: productionOnlyEnv,
  });
  await provision({
    ...apis,
    head: 'feature',
    base: 'main',
    log: () => {},
    mask: () => {},
  });
  apis.calls.length = 0;

  const result = await provision({
    ...apis,
    head: 'feature',
    base: 'main',
    log: () => {},
    mask: () => {},
  });

  assert.equal(result.action, 'keep');
  assert.equal(result.build, false);
  assert.ok(
    !apis.calls.some(
      (call) =>
        (call.method === 'POST' || call.method === 'DELETE') &&
        call.pathname.startsWith('/api/v2/'),
    ),
    'no Neon branch is created or deleted',
  );
  assert.ok(
    !apis.calls.some((call) => call.pathname.endsWith('/builds')),
    'no extra build is triggered',
  );
});

test('a pull request into a base with no preview provisions nothing', async () => {
  const apis = fakeApis({ branches: [production], env: productionOnlyEnv });
  const lines = [];
  const result = await provision({
    ...apis,
    head: 'feature',
    base: 'hotfix/x',
    log: (line) => lines.push(line),
    mask: () => {},
  });
  assert.equal(result.action, 'unavailable');
  assert.match(lines.join('\n'), /^::warning::/m);
  assert.ok(
    apis.calls.every((call) => call.method === 'GET'),
    'nothing is written',
  );
});

test('teardown removes the branch values before the database', async () => {
  const apis = fakeApis({
    branches: [production, schema9],
    env: productionOnlyEnv,
  });
  await provision({
    ...apis,
    head: 'feature',
    base: 'main',
    log: () => {},
    mask: () => {},
  });
  apis.calls.length = 0;

  const result = await teardown({
    ...apis,
    head: 'feature',
    log: () => {},
  });

  assert.equal(result.deleted, true);
  for (const key of [
    'DATABASE_URL',
    'DATABASE_URL_UNPOOLED',
    'PREVIEW_DATABASE_BRANCH',
  ]) {
    assert.equal(branchValue(apis.state, key, 'feature'), undefined, key);
  }
  assert.equal(apis.state.env.DATABASE_URL.values.length, 1, 'production kept');
  assert.ok(!apis.state.branches.some((b) => b.name === 'preview/feature'));

  const lastValueDelete = apis.calls.findLastIndex((call) =>
    call.pathname.includes('/value/'),
  );
  const branchDelete = apis.calls.findIndex(
    (call) => call.method === 'DELETE' && call.pathname.includes('/branches/'),
  );
  assert.ok(lastValueDelete < branchDelete);
});

test('teardown keeps a preview that other previews copy', async () => {
  const child = { id: 'br-c', name: 'preview/child', parent_id: 'br-s9' };
  const apis = fakeApis({
    branches: [production, schema9, child],
    env: productionOnlyEnv,
  });
  const lines = [];
  const result = await teardown({
    ...apis,
    head: 'schema-9',
    log: (line) => lines.push(line),
  });
  assert.equal(result.deleted, false);
  assert.ok(apis.state.branches.includes(schema9));
  assert.match(lines.join('\n'), /::warning::Keeping preview\/schema-9/);
});

test('a pull request retargeted onto a base with no preview loses its old one', async () => {
  const apis = fakeApis({ branches: [production], env: productionOnlyEnv });
  await provision({
    ...apis,
    head: 'feature',
    base: 'main',
    log: () => {},
    mask: () => {},
  });

  const result = await provision({
    ...apis,
    head: 'feature',
    base: 'hotfix/x',
    log: () => {},
    mask: () => {},
  });

  assert.equal(result.action, 'unavailable');
  assert.ok(!apis.state.branches.some((b) => b.name === 'preview/feature'));
  assert.equal(
    branchValue(apis.state, 'PREVIEW_DATABASE_BRANCH', 'feature'),
    undefined,
    'the marker that would let the preview migrate the old copy is gone',
  );
});

test('a head branch shared with another open pull request keeps its database', async () => {
  const existing = {
    id: 'br-f',
    name: 'preview/feature',
    parent_id: 'br-main',
  };
  const others = [{ number: 7, base: 'main' }];

  for (const base of ['schema-9', 'hotfix/x']) {
    const apis = fakeApis({
      branches: [production, schema9, existing],
      env: productionOnlyEnv,
    });
    const lines = [];
    const result = await provision({
      ...apis,
      head: 'feature',
      base,
      otherPullRequests: others,
      log: (line) => lines.push(line),
      mask: () => {},
    });
    assert.equal(result.action, 'shared', base);
    assert.ok(apis.state.branches.includes(existing), base);
    assert.ok(
      apis.calls.every((call) => call.method === 'GET'),
      `nothing is written for a pull request into ${base}`,
    );
    assert.match(lines.join('\n'), /#7 \(into main\)/);
  }

  const apis = fakeApis({
    branches: [production, existing],
    env: productionOnlyEnv,
  });
  const result = await teardown({
    ...apis,
    head: 'feature',
    otherPullRequests: others,
    log: () => {},
  });
  assert.equal(result.deleted, false);
  assert.ok(apis.state.branches.includes(existing));
  assert.ok(apis.calls.every((call) => call.method === 'GET'));
});

test('other open pull requests are looked up by head branch, leaving out this one', async () => {
  const requests = [];
  const github = createGitHub({
    token: 't',
    repository: 'complexdatacollective/network-canvas-monorepo',
    fetchImpl: async (url) => {
      requests.push(new URL(url));
      return new Response(
        JSON.stringify([
          { number: 12, base: { ref: 'schema-9' } },
          { number: 7, base: { ref: 'main' } },
        ]),
      );
    },
  });

  assert.deepEqual(await github.otherOpenPullRequests('feature', 12), [
    { number: 7, base: 'main' },
  ]);
  assert.equal(
    requests[0].searchParams.get('head'),
    'complexdatacollective:feature',
  );
  assert.equal(requests[0].searchParams.get('state'), 'open');
});

/** A fake GitHub holding open pull requests as { number, head, base }. */
function fakeGitHub(pulls) {
  const withShas = pulls.map((pull) => ({
    ...pull,
    headSha: `${pull.head}-sha`,
    baseSha: `${pull.base}-sha`,
  }));
  return {
    pulls: withShas,
    async otherOpenPullRequests(head, exclude) {
      return withShas
        .filter((pull) => pull.head === head && pull.number !== exclude)
        .map(({ number, base }) => ({ number, base }));
    },
    async openPullRequestsInto(base) {
      return withShas.filter((pull) => pull.base === base);
    },
  };
}

const quiet = { log: () => {}, mask: () => {} };

test('a pull request that stops changing Fresco loses its database', async () => {
  const apis = fakeApis({ branches: [production], env: productionOnlyEnv });
  const github = fakeGitHub([{ number: 1, head: 'feature', base: 'main' }]);
  const [pr] = github.pulls;
  await syncPullRequest({
    pr,
    ...apis,
    github,
    isAffected: async () => true,
    ...quiet,
  });
  assert.ok(apis.state.branches.some((b) => b.name === 'preview/feature'));

  const result = await syncPullRequest({
    pr,
    ...apis,
    github,
    isAffected: async () => false,
    ...quiet,
  });

  assert.equal(result.action, 'unaffected');
  assert.ok(!apis.state.branches.some((b) => b.name === 'preview/feature'));
  assert.equal(
    branchValue(apis.state, 'PREVIEW_DATABASE_BRANCH', 'feature'),
    undefined,
  );
});

test("creating a base's database brings the pull requests waiting on it in line", async () => {
  const apis = fakeApis({ branches: [production], env: productionOnlyEnv });
  const github = fakeGitHub([
    { number: 1, head: 'schema-9', base: 'main' },
    { number: 2, head: 'feature', base: 'schema-9' },
    { number: 3, head: 'docs-only', base: 'schema-9' },
    { number: 4, head: 'deeper', base: 'feature' },
  ]);
  const [base, child] = github.pulls;
  const affected = new Set(['schema-9-sha', 'feature-sha', 'deeper-sha']);
  const isAffected = async (_baseSha, headSha) => affected.has(headSha);

  // The child was opened first and found nothing to copy.
  const early = await syncPullRequest({
    pr: child,
    ...apis,
    github,
    isAffected,
    ...quiet,
  });
  assert.equal(early.action, 'unavailable');

  await syncPullRequest({ pr: base, ...apis, github, isAffected, ...quiet });

  const byName = (name) => apis.state.branches.find((b) => b.name === name);
  assert.equal(
    byName('preview/feature')?.parent_id,
    byName('preview/schema-9').id,
  );
  assert.equal(
    byName('preview/deeper')?.parent_id,
    byName('preview/feature').id,
  );
  assert.equal(
    byName('preview/docs-only'),
    undefined,
    'a pull request that does not change Fresco gets nothing',
  );
  for (const head of ['feature', 'deeper']) {
    assert.ok(
      apis.calls.some(
        (call) =>
          call.pathname.endsWith('/builds') &&
          call.query.get('branch') === head,
      ),
      `${head} is built`,
    );
  }
});

test("deleting the last copy of a closed pull request's preview deletes that preview too", async () => {
  // feature-b was stacked on feature-a, which was stacked on schema-9. The
  // pull requests from schema-9 and feature-a have closed; teardown kept
  // their previews because feature-b was still copied from them.
  const featureA = {
    id: 'br-a',
    name: 'preview/feature-a',
    parent_id: 'br-s9',
  };
  const featureB = {
    id: 'br-b',
    name: 'preview/feature-b',
    parent_id: 'br-a',
  };
  const apis = fakeApis({
    branches: [production, schema9, featureA, featureB],
    env: productionOnlyEnv,
  });
  const lines = [];

  const result = await teardown({
    ...apis,
    head: 'feature-b',
    log: (line) => lines.push(line),
  });

  assert.equal(result.deleted, true);
  assert.deepEqual(
    apis.state.branches.map((b) => b.name),
    ['production'],
  );
  assert.match(lines.join('\n'), /Deleted preview\/feature-a: no open pull/);
  assert.match(lines.join('\n'), /Deleted preview\/schema-9: no open pull/);
});

test('a kept preview stays while its git branch has an open pull request or another copy', async () => {
  const featureA = {
    id: 'br-a',
    name: 'preview/feature-a',
    parent_id: 'br-s9',
  };
  const sibling = {
    id: 'br-sib',
    name: 'preview/sibling',
    parent_id: 'br-s9',
  };
  const featureB = {
    id: 'br-b',
    name: 'preview/feature-b',
    parent_id: 'br-a',
  };
  // feature-a's pull request is still open; schema-9's has closed, but
  // sibling is still copied from it.
  const apis = fakeApis({
    branches: [production, schema9, featureA, sibling, featureB],
    env: productionOnlyEnv,
    pulls: [{ number: 5, head: 'feature-a', base: 'schema-9' }],
  });

  await teardown({ ...apis, head: 'feature-b', log: () => {} });
  assert.deepEqual(
    apis.state.branches.map((b) => b.name),
    ['production', 'preview/schema-9', 'preview/feature-a', 'preview/sibling'],
  );

  // With feature-a's pull request closed too, tearing down sibling leaves
  // schema-9 still copied from by feature-a, so only sibling goes.
  apis.github.pulls.length = 0;
  await teardown({ ...apis, head: 'sibling', log: () => {} });
  assert.deepEqual(
    apis.state.branches.map((b) => b.name),
    ['production', 'preview/schema-9', 'preview/feature-a'],
  );
});

test('a branch that is not a preview is never deleted as an ancestor', async () => {
  const backup = { id: 'br-bk', name: 'backup/old', parent_id: 'br-main' };
  const copy = { id: 'br-f', name: 'preview/feature', parent_id: 'br-bk' };
  const apis = fakeApis({
    branches: [production, backup, copy],
    env: productionOnlyEnv,
  });
  await teardown({ ...apis, head: 'feature', log: () => {} });
  assert.deepEqual(
    apis.state.branches.map((b) => b.name),
    ['production', 'backup/old'],
  );
});

test('a retargeted pull request deletes the preview of its old base once nothing needs it', async () => {
  // schema-9 merged into main, and GitHub moved the pull request stacked on
  // it to main; teardown had kept preview/schema-9 for this copy.
  const stacked = {
    id: 'br-f',
    name: 'preview/feature',
    parent_id: 'br-s9',
  };
  const apis = fakeApis({
    branches: [production, schema9, stacked],
    env: productionOnlyEnv,
  });

  const result = await provision({
    ...apis,
    head: 'feature',
    base: 'main',
    log: () => {},
    mask: () => {},
  });

  assert.equal(result.action, 'recreate');
  assert.deepEqual(
    apis.state.branches.map((b) => [b.name, b.parent_id]),
    [
      ['production', undefined],
      ['preview/feature', 'br-main'],
    ],
  );
});

/** Netlify values for `gitBranches`, as provisioning would have set them. */
function previewEnv(gitBranches) {
  const env = structuredClone(productionOnlyEnv);
  env.PREVIEW_DATABASE_BRANCH = {
    key: 'PREVIEW_DATABASE_BRANCH',
    is_secret: false,
    values: [],
  };
  for (const key of Object.keys(env)) {
    for (const gitBranch of gitBranches) {
      env[key].values.push({
        id: `${key}-${gitBranch}`,
        context: 'branch',
        context_parameter: gitBranch,
        value: `postgres://${gitBranch}`,
      });
    }
  }
  return env;
}

const PREVIEW_KEYS = [
  'DATABASE_URL',
  'DATABASE_URL_UNPOOLED',
  'PREVIEW_DATABASE_BRANCH',
];

test('a deleted ancestor loses its Netlify values, and a kept one keeps them', async () => {
  const featureA = {
    id: 'br-a',
    name: 'preview/feature-a',
    parent_id: 'br-s9',
  };
  const sibling = { id: 'br-sib', name: 'preview/sibling', parent_id: 'br-a' };
  const featureB = { id: 'br-b', name: 'preview/feature-b', parent_id: 'br-a' };
  // feature-a's pull request has closed; schema-9's is still open.
  const apis = fakeApis({
    branches: [production, schema9, featureA, sibling, featureB],
    env: previewEnv(['schema-9', 'feature-a', 'sibling', 'feature-b']),
    pulls: [{ number: 1, head: 'schema-9', base: 'main' }],
  });

  await teardown({ ...apis, head: 'feature-b', log: () => {} });
  for (const key of PREVIEW_KEYS) {
    assert.ok(branchValue(apis.state, key, 'feature-a'), `${key} kept for a`);
  }

  await teardown({ ...apis, head: 'sibling', log: () => {} });
  assert.deepEqual(
    apis.state.branches.map((b) => b.name),
    ['production', 'preview/schema-9'],
  );
  for (const key of PREVIEW_KEYS) {
    assert.equal(branchValue(apis.state, key, 'feature-a'), undefined, key);
    assert.equal(branchValue(apis.state, key, 'sibling'), undefined, key);
    assert.ok(branchValue(apis.state, key, 'schema-9'), `${key} kept for s9`);
  }
  assert.equal(apis.state.env.DATABASE_URL.values[0].id, 'prod');
});

test('retargeting a preview onto an ancestor in its own stack keeps that ancestor', async () => {
  // a <- b <- c, with the pull requests from a and b closed; c moves from b
  // to a.
  const a = { id: 'br-a', name: 'preview/a', parent_id: 'br-main' };
  const b = { id: 'br-b', name: 'preview/b', parent_id: 'br-a' };
  const c = { id: 'br-c', name: 'preview/c', parent_id: 'br-b' };
  const apis = fakeApis({
    branches: [production, a, b, c],
    env: previewEnv(['a', 'b', 'c']),
  });

  const result = await provision({
    ...apis,
    head: 'c',
    base: 'a',
    log: () => {},
    mask: () => {},
  });

  assert.equal(result.action, 'recreate');
  assert.deepEqual(
    apis.state.branches.map((branch) => [branch.name, branch.parent_id]),
    [
      ['production', undefined],
      ['preview/a', 'br-main'],
      ['preview/c', 'br-a'],
    ],
  );
  assert.equal(branchValue(apis.state, 'DATABASE_URL', 'b'), undefined);
  assert.ok(branchValue(apis.state, 'DATABASE_URL', 'a'));
});
