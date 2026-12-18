import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { test } from 'vitest';

import {
  MAX_GITHUB_ERROR_ANNOTATIONS,
  formatGitHubAnnotation,
  formatGitHubSummary,
  formatTextReport,
  parseArguments,
  retryDelayMilliseconds,
  run,
} from './dead-link-checker.mjs';

const checkerPath = fileURLToPath(
  new URL('./dead-link-checker.mjs', import.meta.url),
);

// Every check is a real Chrome navigation, so these tests need a browser.
// They run it headless: nothing served by the local fixtures below challenges
// a client, and the production path's headed launch — which is what defeats
// the challenge providers — is asserted against the workflow in
// ci-workflow.test.mjs instead.
function runChecker(args, { env = {} } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(
      process.execPath,
      [checkerPath, '--headless', ...args],
      {
        env: { ...process.env, ...env },
        stdio: ['ignore', 'pipe', 'pipe'],
      },
    );
    let stdout = '';
    let stderr = '';

    child.stdout.setEncoding('utf8');
    child.stdout.on('data', (chunk) => {
      stdout += chunk;
    });
    child.stderr.setEncoding('utf8');
    child.stderr.on('data', (chunk) => {
      stderr += chunk;
    });
    child.once('error', reject);
    child.once('close', (code) => resolve({ code, stderr, stdout }));
  });
}

async function startServer(handler) {
  const server = createServer(handler);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  assert.notEqual(typeof address, 'string');
  assert.ok(address);
  return {
    origin: `http://127.0.0.1:${address.port}`,
    async stop() {
      server.close();
      await once(server, 'close');
    },
  };
}

function html(response, body, status = 200) {
  response.statusCode = status;
  response.setHeader('content-type', 'text/html');
  response.end(body);
}

// A stand-in for process.stdout/stderr when `run` is called in-process.
function textSink() {
  const stream = {
    text: '',
    write(chunk) {
      stream.text += chunk;
      return true;
    },
  };
  return stream;
}

function jsonResult(result) {
  assert.equal(result.stderr, '');
  return JSON.parse(result.stdout);
}

test('every request carries Chrome own identity, never a checker signature', async () => {
  const requests = [];
  const server = await startServer((request, response) => {
    requests.push({
      url: request.url,
      userAgent: request.headers['user-agent'],
    });
    if (request.url === '/') {
      html(
        response,
        `
          <a href="/linked">linked page</a>
          <a href="data:text/plain,inline">inline data</a>
          <a href="vbscript:msgbox('unsafe')">VBScript</a>
          <a href="mailto:test@example.com">email</a>
          <a href="javascript:void(0)">JavaScript</a>
        `,
      );
      return;
    }
    response.end('ok');
  });

  try {
    const result = await runChecker([server.origin, '--yes', '--delay=0']);

    assert.equal(result.code, 0, result.stderr);
    const agents = [...new Set(requests.map((request) => request.userAgent))];
    assert.equal(agents.length, 1, 'one identity for the whole crawl');
    // Real Chrome, unmodified. There is deliberately no override: a
    // browser-shaped string sent by something that is not that browser is
    // precisely what publishers fingerprint against, and sending one is what
    // made the Zenodo citations report dead.
    assert.match(agents[0], /Chrome\/\d+/);
    assert.doesNotMatch(agents[0], /NetworkCanvasLinkChecker|LinkChecker|bot/i);
    // The option is gone, not merely unused by CI.
    const rejected = await runChecker([
      server.origin,
      '--user-agent=Mozilla/5.0 NetworkCanvasLinkChecker/1.0',
    ]);
    assert.equal(rejected.code, 2);
    assert.match(rejected.stderr, /Unknown option: --user-agent/);

    for (const path of ['/', '/linked']) {
      assert.ok(
        requests.some((request) => request.url === path),
        `${path} was visited`,
      );
    }
    assert.doesNotMatch(result.stdout, /data:|vbscript:|mailto:|javascript:/);
  } finally {
    await server.stop();
  }
});

test('a WAF refusal is reported unverified, never dead and never live', async () => {
  // Cloudflare serves its attestation script on a PERMANENT "you have been
  // blocked" 403 and on ordinary 200 pages alike, and announces only some
  // interstitials with a header — so no content marker identifies a solvable
  // challenge, and an earlier attempt here accepted block pages as live
  // because of it. The status line is what carries the meaning instead: 401
  // and 403 say the client was refused, 404 and 410 say the resource is gone.
  // Every fixture below is a refusal and none may be reported either way.
  const CHALLENGE_SCRIPT =
    '<script src="/cdn-cgi/challenge-platform/h/b/orchestrate/chl_page/v1"></script>';
  const external = await startServer((request, response) => {
    if (request.url === '/rate-limited') {
      // Cambridge University Press answers the checker's Chrome with 429 on
      // every attempt; the retry is waived here with --retries=0.
      response.statusCode = 429;
      response.setHeader('retry-after', '0');
      response.setHeader('content-type', 'text/html; charset=UTF-8');
      response.end('<title>Too Many Requests</title>');
      return;
    }
    if (request.url === '/not-acceptable') {
      // Springer Nature turns the checker's Chrome away with 406.
      response.statusCode = 406;
      response.setHeader('content-type', 'text/html; charset=UTF-8');
      response.end('<title>Not Acceptable</title>');
      return;
    }
    if (request.url === '/captcha') {
      // AWS WAF answers a CAPTCHA with 405, not 403.
      response.statusCode = 405;
      response.setHeader('server', 'CloudFront');
      response.setHeader('x-amzn-waf-action', 'captcha');
      response.setHeader('content-type', 'text/html; charset=UTF-8');
      response.end('<title>Human Verification</title>');
      return;
    }
    response.statusCode = 403;
    response.setHeader('server', 'cloudflare');
    response.setHeader('content-type', 'text/html; charset=UTF-8');
    if (request.url === '/interstitial') {
      response.setHeader('cf-mitigated', 'challenge');
      response.end(`<title>Just a moment...</title>${CHALLENGE_SCRIPT}`);
      return;
    }
    // The 1020 block page: same script, no header, permanent.
    response.end(
      `<title>Attention Required!</title><h1>Sorry, you have been blocked</h1>${CHALLENGE_SCRIPT}`,
    );
  });
  const root = await startServer((request, response) => {
    if (request.url === '/') {
      html(
        response,
        `<a href="/to-interstitial">interstitial behind a redirect</a>
         <a href="/to-block">permanent block behind a redirect</a>
         <a href="/to-captcha">AWS WAF CAPTCHA behind a redirect</a>
         <a href="/to-not-acceptable">406 behind a redirect</a>
         <a href="/to-rate-limited">429 behind a redirect</a>`,
      );
      return;
    }
    const targets = {
      '/to-captcha': '/captcha',
      '/to-interstitial': '/interstitial',
      '/to-not-acceptable': '/not-acceptable',
      '/to-rate-limited': '/rate-limited',
    };
    response.writeHead(302, {
      location: `${external.origin}${targets[request.url] ?? '/blocked'}`,
    });
    response.end();
  });

  const directory = await mkdtemp(join(tmpdir(), 'dead-link-refusable-'));
  const allowAll = join(directory, 'allow-all.json');
  await writeFile(
    allowAll,
    JSON.stringify({
      refusable: [
        { url: `${root.origin}/to-interstitial` },
        { url: `${root.origin}/to-block` },
        { url: `${root.origin}/to-captcha` },
        { url: `${root.origin}/to-not-acceptable` },
        { url: `${root.origin}/to-rate-limited` },
      ],
    }),
  );
  // An unlisted refusal is a FAILURE, not a refusal: this is why the rule
  // is a list of URLs and not a count. With only the interstitial listed,
  // the block URL must still fail even though the total is unchanged.
  const listPath = join(directory, 'refusable.json');
  await writeFile(
    listPath,
    JSON.stringify({
      refusable: [{ url: `${root.origin}/to-interstitial` }],
    }),
  );

  // A genuine 403 is only known to be one once the checker has waited out
  // the verification timeout for a follow-up navigation that never comes, so
  // each refusal costs the whole `--timeout`. Five seconds keeps that short
  // while leaving room for Chrome's launch, which the first link's deadline
  // also pays; the two crawls are independent and run side by side.
  const crawlWith = (allowList) =>
    runChecker([
      root.origin,
      '--format=json',
      '--delay=0',
      '--retries=0',
      '--timeout=5000',
      `--allow-refused=${allowList}`,
    ]);

  try {
    const [result, partial] = await Promise.all([
      crawlWith(allowAll),
      crawlWith(listPath),
    ]);
    // Both are refusals, not dead links: a 403 from someone else's host says
    // the client was turned away, and the run cannot tell a bot wall from a
    // permanent one. Neither is counted dead, neither is reported as verified.
    assert.equal(result.code, 0, result.stderr);
    const report = jsonResult(result);
    assert.equal(report.summary.failed, 0, 'neither is counted dead');
    assert.equal(report.summary.refused, 5);
    assert.equal(report.refusals.count, 5);
    assert.deepEqual(report.failures, []);

    for (const [path, status] of [
      ['/to-interstitial', 403],
      ['/to-block', 403],
      ['/to-captcha', 405],
      ['/to-not-acceptable', 406],
      ['/to-rate-limited', 429],
    ]) {
      const refusal = report.refusals.links.find(({ url }) =>
        url.endsWith(path),
      );
      assert.ok(refusal, `${path} is reported as refused`);
      assert.equal(refusal.ok, false, 'refused is never "verified"');
      assert.equal(refusal.kind, 'refused');
      assert.equal(refusal.status, status);
      // The redirect must not be reported as the destination reached.
      assert.match(
        refusal.finalUrl,
        /\/(interstitial|blocked|captcha|not-acceptable|rate-limited)$/,
      );
    }

    assert.equal(partial.code, 1, 'the unlisted refusal fails the run');
    const partialReport = JSON.parse(partial.stdout);
    assert.equal(partialReport.summary.refused, 1);
    assert.equal(partialReport.summary.failed, 4);
    assert.deepEqual(
      partialReport.failures.map(({ url }) => new URL(url).pathname).toSorted(),
      ['/to-block', '/to-captcha', '/to-not-acceptable', '/to-rate-limited'],
      'the unlisted ones are the failures, a 405, a 406 and a 429 included',
    );
  } finally {
    await rm(directory, { force: true, recursive: true });
    await root.stop();
    await external.stop();
  }
});

test('mixed-case HTML media types are crawled recursively', async () => {
  const server = await startServer((request, response) => {
    if (request.url === '/') {
      response.setHeader('content-type', 'Text/HTML; charset=utf-8');
      response.end('<a href="/missing">missing</a>');
      return;
    }
    response.statusCode = 404;
    response.end('missing');
  });

  try {
    const result = await runChecker([
      server.origin,
      '--format=json',
      '--delay=0',
      '--retries=0',
    ]);
    assert.equal(result.code, 1, result.stderr);
    const report = jsonResult(result);
    assert.equal(report.summary.checked, 2);
    assert.equal(report.failures[0].url, `${server.origin}/missing`);
  } finally {
    await server.stop();
  }
});

test('text output ends with one deterministic failure block and every referrer', async () => {
  const server = await startServer((request, response) => {
    if (request.url === '/') {
      html(response, '<a href="/source-b">B</a><a href="/source-a">A</a>');
      return;
    }
    if (request.url === '/source-a' || request.url === '/source-b') {
      html(response, '<a href="/missing">missing</a>');
      return;
    }
    response.statusCode = 404;
    response.end('missing');
  });

  try {
    const result = await runChecker([
      server.origin,
      '--concurrent=3',
      '--delay=0',
    ]);
    assert.equal(result.code, 1, result.stderr);
    assert.equal(result.stderr, '');
    assert.equal(
      result.stdout.includes('\u001B['),
      false,
      'pipes never receive ANSI',
    );
    assert.match(
      result.stdout,
      /Discovered: 4 \| Checked: 4 \| Passed: 3 \| Failed: 1/,
    );
    assert.equal(result.stdout.match(/❌ Failed URLs/g)?.length, 1);
    assert.ok(
      result.stdout.endsWith(
        `❌ Failed URLs (1):\n- ${server.origin}/missing\n  Status: HTTP 404\n  Found on:\n    - ${server.origin}/source-a\n    - ${server.origin}/source-b\n`,
      ),
      result.stdout,
    );
  } finally {
    await server.stop();
  }
});

test('JSON, report files, annotations, and job summaries share one report', async () => {
  const server = await startServer((request, response) => {
    if (request.url === '/') {
      html(response, '<a href="/bad%25value">bad</a>');
      return;
    }
    response.statusCode = 503;
    response.setHeader('retry-after', '0');
    response.end('unavailable');
  });
  const directory = await mkdtemp(join(tmpdir(), 'dead-link-checker-'));
  const reportPath = join(directory, 'report.json');
  const summaryPath = join(directory, 'summary.md');

  try {
    const result = await runChecker(
      [
        server.origin,
        '--format=json',
        '--delay=0',
        '--retries=0',
        `--report=${reportPath}`,
        '--github-actions',
      ],
      { env: { GITHUB_STEP_SUMMARY: summaryPath } },
    );
    assert.equal(result.code, 1);
    const report = JSON.parse(result.stdout);
    assert.deepEqual(JSON.parse(await readFile(reportPath, 'utf8')), report);
    assert.equal(report.schemaVersion, 2);
    assert.equal(report.target, `${server.origin}/`);
    assert.match(report.startedAt, /^\d{4}-\d{2}-\d{2}T/);
    assert.ok(Number.isInteger(report.durationMs) && report.durationMs >= 0);
    assert.deepEqual(report.summary, {
      checked: 2,
      discovered: 2,
      failed: 1,
      passed: 1,
      refused: 0,
    });
    assert.deepEqual(report.failures, [report.results[1]]);
    assert.equal(report.results[0].kind, null);
    assert.equal(report.failures[0].kind, 'http-error');
    assert.match(result.stderr, /^::error title=Dead link returned HTTP 503::/);
    assert.match(result.stderr, /bad%2525value/);
    assert.equal(result.stderr.trim().split('\n').length, 1);

    const summary = await readFile(summaryPath, 'utf8');
    assert.match(summary, /^### Dead-link check/m);
    assert.match(summary, /\*\*1 failed\*\*/);
    assert.match(summary, /bad%25value/);
  } finally {
    await server.stop();
    await rm(directory, { force: true, recursive: true });
  }
});

test('a body timeout after headers becomes a reportable request failure', async () => {
  const server = await startServer((_request, response) => {
    response.writeHead(200, { 'content-type': 'text/html' });
    response.flushHeaders();
    setTimeout(() => response.end('<p>late body</p>'), 100);
  });

  try {
    const result = await runChecker([
      server.origin,
      '--format=json',
      '--timeout=20',
      '--retries=0',
      '--delay=0',
    ]);
    assert.equal(result.code, 1, result.stderr);
    const report = jsonResult(result);
    assert.deepEqual(report.summary, {
      checked: 1,
      discovered: 1,
      failed: 1,
      passed: 0,
      refused: 0,
    });
    assert.equal(report.failures[0].kind, 'request-error');
    assert.equal(report.failures[0].status, null);
    assert.match(report.failures[0].error, /timed out/i);
  } finally {
    await server.stop();
  }
});

test('GitHub annotations are capped without truncating summaries or JSON reports', async () => {
  assert.equal(MAX_GITHUB_ERROR_ANNOTATIONS, 50);
  const failureCount = 53;
  const origin = 'https://links.example.test';
  const failurePaths = Array.from(
    { length: failureCount },
    (_, index) => `/failure-${String(index).padStart(3, '0')}`,
  );
  // Everything asserted here is about how a report of many failures is
  // published, so the links are answered by a stub verifier in the shape
  // BrowserVerifier returns, rather than by Chrome: 53 real navigations made
  // this the slowest test in the file without exercising anything new.
  const verifier = {
    async verify(url, _timeout, { captureHTML = false } = {}) {
      const isRoot = url === `${origin}/`;
      return {
        contentType: 'text/html',
        finalUrl: url,
        html:
          isRoot && captureHTML
            ? failurePaths.map((path) => `<a href="${path}">bad</a>`).join('')
            : null,
        redirects: [],
        retryAfter: null,
        status: isRoot ? 200 : 404,
      };
    },
    async close() {},
  };
  const stderr = textSink();
  const directory = await mkdtemp(join(tmpdir(), 'dead-link-checker-cap-'));
  const reportPath = join(directory, 'report.json');
  const summaryPath = join(directory, 'summary.md');

  try {
    const code = await run(
      [
        origin,
        '--format=json',
        '--delay=0',
        '--retries=0',
        `--report=${reportPath}`,
        '--github-actions',
      ],
      {
        environment: { GITHUB_STEP_SUMMARY: summaryPath },
        stderr,
        stdout: textSink(),
        verifier,
      },
    );
    assert.equal(code, 1);
    const annotations = stderr.text
      .trim()
      .split('\n')
      .filter((line) => line.startsWith('::error'));
    assert.equal(annotations.length, 50);
    assert.match(
      stderr.text,
      /::warning title=Additional dead links omitted from annotations::3 additional failures/,
    );

    const report = JSON.parse(await readFile(reportPath, 'utf8'));
    assert.equal(report.failures.length, failureCount);
    assert.equal(report.summary.failed, failureCount);
    const lastFailureURL = `${origin}${failurePaths.at(-1)}`;
    assert.equal(report.failures.at(-1).url, lastFailureURL);
    assert.match(
      await readFile(summaryPath, 'utf8'),
      new RegExp(lastFailureURL),
    );
  } finally {
    await rm(directory, { force: true, recursive: true });
  }
});
test('renderers escape workflow commands and obey explicit color selection', () => {
  const failure = {
    error: 'bad%value\nsecond line',
    finalUrl: 'https://example.test/failure',
    foundOn: ['https://example.test/a,b:c|d'],
    kind: 'request-error',
    ok: false,
    redirects: [],
    status: null,
    url: 'https://example.test/failure',
  };
  const report = {
    cache: {
      hits: 0,
      internalHosts: ['example.test'],
      stored: 0,
      ttlSeconds: 604_800,
    },
    durationMs: 1,
    failures: [failure],
    refusals: { count: 0, links: [], stale: [] },
    results: [failure],
    schemaVersion: 2,
    startedAt: '2026-01-01T00:00:00.000Z',
    summary: { checked: 1, discovered: 1, failed: 1, passed: 0 },
    target: 'https://example.test/',
  };

  assert.equal(
    formatGitHubAnnotation(failure),
    '::error title=Dead link request failed::https://example.test/failure%0Abad%25value%0Asecond line%0AFound on:%0A- https://example.test/a,b:c|d',
  );
  assert.match(formatGitHubSummary(report), /a,b:c\\\|d/);
  assert.equal(
    formatTextReport(report, { color: true }).includes('\u001B[31m'),
    true,
  );
  assert.equal(
    formatTextReport(report, { color: false }).includes('\u001B['),
    false,
  );
});

test('strict argument validation rejects values that previously produced false success', async () => {
  for (const args of [
    ['https://example.test', '--concurrent=0'],
    ['https://example.test', '--concurrent=2x'],
    ['https://example.test', '--delay=-1'],
    ['https://example.test', '--timeout=0'],
    ['https://example.test', '--format=yaml'],
    ['https://example.test', '--unknown=value'],
    ['https://example.test', 'https://extra.test'],
  ]) {
    assert.throws(
      () => parseArguments(args),
      { name: 'Error' },
      args.join(' '),
    );
  }

  let stderr = '';
  const code = await run(['https://example.test', '--concurrent=NaN'], {
    stderr: { write: (value) => (stderr += value) },
    stdout: { isTTY: false, write() {} },
  });
  assert.equal(code, 2);
  assert.match(stderr, /--concurrent must be an integer/);
  assert.match(stderr, /Usage:/);
});

test('--concurrent keeps workers alive for links discovered after startup', async () => {
  let active = 0;
  let maxActive = 0;
  const server = await startServer((request, response) => {
    if (request.url === '/') {
      html(
        response,
        Array.from(
          { length: 6 },
          (_, index) => `<a href="/work-${index}">work</a>`,
        ).join(''),
      );
      return;
    }
    active++;
    maxActive = Math.max(maxActive, active);
    setTimeout(() => {
      active--;
      response.end('ok');
    }, 80);
  });

  try {
    const result = await runChecker([
      server.origin,
      '--concurrent=3',
      '--delay=0',
    ]);
    assert.equal(result.code, 0, result.stderr);
    assert.equal(maxActive, 3);
  } finally {
    await server.stop();
  }
});

test('redirects use their final URL, recurse internally, and detect loops', async () => {
  const server = await startServer((request, response) => {
    if (request.url === '/') {
      html(
        response,
        '<a href="/go">go</a><a href="/loop">loop</a><a href="/too-many">too many</a>',
      );
      return;
    }
    if (request.url === '/go') {
      response.writeHead(302, { location: '/page' });
      response.end();
      return;
    }
    if (request.url === '/page') {
      html(response, '<a href="/missing">missing</a>');
      return;
    }
    if (request.url === '/loop') {
      response.writeHead(302, { location: '/loop' });
      response.end();
      return;
    }
    if (request.url === '/too-many') {
      response.writeHead(302, { location: '/hop' });
      response.end();
      return;
    }
    if (request.url === '/hop') {
      response.writeHead(302, { location: '/page' });
      response.end();
      return;
    }
    response.statusCode = 404;
    response.end('missing');
  });

  try {
    // The loop's failure is reported only once the verification timeout
    // runs out, and a verification failure is retried once by default, so
    // both are kept small: the assertions are about how a loop is reported,
    // not about how long the checker waits for one.
    const result = await runChecker([
      server.origin,
      '--format=json',
      '--delay=0',
      '--max-redirects=1',
      '--retries=0',
      '--timeout=5000',
    ]);
    assert.equal(result.code, 1, result.stderr);
    const report = jsonResult(result);
    const redirected = report.results.find(({ url }) => url.endsWith('/go'));
    assert.equal(redirected.finalUrl, `${server.origin}/page`);
    assert.equal(redirected.redirects.length, 1);
    const missing = report.failures.find(({ url }) => url.endsWith('/missing'));
    assert.deepEqual(missing.foundOn, [`${server.origin}/page`]);
    // Chrome follows redirects itself and refuses an endless chain before the
    // crawl ever sees an outcome, so a loop surfaces as the browser's own
    // navigation failure rather than a hop count we computed. It is still a
    // failure, and still names the cause.
    const loop = report.failures.find(({ url }) => url.endsWith('/loop'));
    assert.equal(loop.ok, false);
    assert.equal(loop.kind, 'request-error');
    assert.match(loop.error, /ERR_TOO_MANY_REDIRECTS/);
    const tooMany = report.failures.find(({ url }) =>
      url.endsWith('/too-many'),
    );
    assert.match(tooMany.error, /Exceeded 1 redirect hops/);
  } finally {
    await server.stop();
  }
});

test('an unconditional 304 is an aborted navigation, never a redirect', async () => {
  // Every link is checked in a fresh browser context, so the crawl never sends
  // a conditional request and a 304 can only come from a server answering one
  // that was not asked. Chrome has no stored representation to pair it with and
  // abandons the navigation. The point worth guarding is that the checker
  // reports that for what it is rather than mistaking a 3xx for a redirect and
  // chasing a Location that does not exist.
  const server = await startServer((_request, response) => {
    response.statusCode = 304;
    response.end();
  });

  try {
    const result = await runChecker([
      server.origin,
      '--format=json',
      '--delay=0',
      '--retries=0',
    ]);
    assert.equal(result.code, 1, result.stderr);
    const report = jsonResult(result);
    const [only] = report.results;
    assert.equal(only.ok, false);
    assert.equal(only.kind, 'request-error');
    assert.match(only.error, /ERR_ABORTED/);
    assert.deepEqual(only.redirects, []);
  } finally {
    await server.stop();
  }
});

test('external redirects and transient responses are followed and retried', async () => {
  let transientRequests = 0;
  const external = await startServer((request, response) => {
    if (request.url === '/redirect') {
      response.writeHead(301, { location: '/transient' });
      response.end();
      return;
    }
    // Count only the link under test: a browser also asks for a favicon, and
    // the assertion below is about how many times the transient response was
    // retried, not how many requests Chrome made.
    if (request.url === '/transient') {
      transientRequests++;
      if (transientRequests === 1) {
        response.writeHead(503, { 'retry-after': '0' });
        response.end('retry');
        return;
      }
      response.statusCode = 404;
      response.end('missing');
      return;
    }
    response.statusCode = 404;
    response.end('missing');
  });
  const root = await startServer((_request, response) => {
    html(response, `<a href="${external.origin}/redirect">external</a>`);
  });

  try {
    const result = await runChecker([
      root.origin,
      '--format=json',
      '--delay=0',
    ]);
    assert.equal(result.code, 1, result.stderr);
    const report = jsonResult(result);
    const failure = report.failures[0];
    assert.equal(failure.url, `${external.origin}/redirect`);
    assert.equal(failure.finalUrl, `${external.origin}/transient`);
    assert.equal(failure.status, 404);
    assert.equal(failure.kind, 'http-error');
    assert.equal(failure.redirects.length, 1);
    assert.equal(transientRequests, 2);
  } finally {
    await root.stop();
    await external.stop();
  }
});

test('timeouts are reported as link failures and retry delays are capped and deterministic', async () => {
  const server = await startServer((_request, response) => {
    setTimeout(() => response.end('late'), 100);
  });

  try {
    const result = await runChecker([
      server.origin,
      '--format=json',
      '--timeout=20',
      '--retries=0',
      '--delay=0',
    ]);
    assert.equal(result.code, 1, result.stderr);
    const report = jsonResult(result);
    assert.equal(report.failures[0].status, null);
    assert.equal(report.failures[0].kind, 'request-error');
    assert.equal(
      report.failures[0].error,
      'Browser verification failed: Verification timed out after 20ms',
    );
  } finally {
    await server.stop();
  }

  assert.equal(
    retryDelayMilliseconds({
      attempt: 1,
      retryAfter: '120',
      url: 'https://example.test',
    }),
    30_000,
  );
  const delay = retryDelayMilliseconds({
    attempt: 2,
    retryAfter: null,
    url: 'https://example.test',
  });
  assert.equal(
    delay,
    retryDelayMilliseconds({
      attempt: 2,
      retryAfter: null,
      url: 'https://example.test',
    }),
  );
  assert.ok(delay >= 1_000 && delay <= 1_200, delay);
});
