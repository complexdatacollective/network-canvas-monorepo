// The check that the built image serves every page. The image has its own copy
// of what each page needs, so a module that the build left out is found only
// when the page is requested.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';

import { onTestFinished, test } from 'vitest';

import {
  checkPages,
  missingModules,
  pagePaths,
} from '../../apps/fresco/release-test/scripts/check-image-pages.mjs';

const MANIFEST = {
  '/(blobs)/(setup)/signin/page': 'app/signin/page.js',
  '/(interview)/interview/[interviewId]/page': 'app/interview/page.js',
  '/_global-error/page': 'app/_global-error/page.js',
  '/_not-found/page': 'app/_not-found/page.js',
  '/dashboard/protocols/[lineageId]/[source]/[[...path]]/page':
    'app/editor/page.js',
  '/page': 'app/page.js',
  '/reset/route': 'app/reset/route.js',
};
const PATHS = [
  '/',
  '/_not-found',
  '/dashboard/protocols/ci-check/ci-check/ci-check',
  '/interview/ci-check',
  '/signin',
];

// A server that answers as the image would, and records what it was asked for.
async function serve(statuses) {
  const requested = [];
  const server = createServer((request, response) => {
    requested.push(request.url);
    response.writeHead(statuses[request.url] ?? 200, { location: '/loop' });
    response.end('page');
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  onTestFinished(() => server.close());
  return { origin: `http://127.0.0.1:${server.address().port}`, requested };
}

const check = async (statuses, log = '✓ Ready in 90ms\n') => {
  const { origin, requested } = await serve(statuses);
  const run = checkPages({
    origin,
    manifest: MANIFEST,
    readLog: () => log,
    startTimeoutMs: 300,
    pollMs: 20,
  });
  return { run, requested };
};

test('every page route is requested, and no route handler', () => {
  assert.deepEqual(pagePaths(MANIFEST), PATHS);
  assert.throws(() => pagePaths({ '/api/health/route': 'x' }), /no page/);
});

test('an image that serves every page passes, without following a redirect', async () => {
  const { run, requested } = await check({ '/': 308, '/_not-found': 404 });
  assert.deepEqual(await run, PATHS);
  assert.deepEqual(requested, ['/api/health', ...PATHS]);
});

test('a page that answers with a server error fails, and names every one', async () => {
  const { run } = await check({ '/': 500, '/signin': 503 });
  await assert.rejects(run, (error) => {
    assert.match(error.message, /^\s+\/: HTTP 500$/m);
    assert.match(error.message, /^\s+\/signin: HTTP 503$/m);
    assert.doesNotMatch(error.message, /interview/);
    return true;
  });
});

// A page whose static part is sent first has answered 200 before its server
// code runs, so only the log reports the module.
test('a module that the server could not load fails although every page answered', async () => {
  for (const line of [
    "Error: Cannot find module '@codaco/protocol-builder-core/x'",
    "Error [ERR_MODULE_NOT_FOUND]: Cannot find package 'effect' imported from /app/x.js",
    'Error: Failed to load external module sharp-1234: Error: not there',
  ]) {
    assert.deepEqual(missingModules(`✓ Ready\n ⨯ ${line}\n`), [`⨯ ${line}`]);
    const { run } = await check({}, `✓ Ready\n ⨯ ${line}\n`);
    await assert.rejects(run, (error) => error.message.includes(line));
  }
  assert.deepEqual(missingModules('✓ Ready in 90ms\n'), []);
});

test('an image that never becomes healthy fails with the end of its log', async () => {
  const { run, requested } = await check(
    { '/api/health': 503 },
    'P1001: no database\n',
  );
  await assert.rejects(run, /did not become healthy[\s\S]*P1001: no database/);
  assert.deepEqual([...new Set(requested)], ['/api/health']);
});
