#!/usr/bin/env node
// Protocol editing in the pending image: the parts that only a real container,
// Postgres and Garage can show.
//
//   --phase upgrade   on the upgraded lane, after the export capture and before
//                     migration-lane.mjs resumes its interview: the schema 8
//                     protocol that was carried across is upgraded, edited and
//                     published as version 2. The version before it and its
//                     unfinished interview stay exactly as they were, and a new
//                     interview uses version 2.
//   --phase fresh     on a new installation: a protocol is made from nothing,
//                     edited, given a file and published twice, with an
//                     interview on each version; another is made from a
//                     template, whose files are copied to storage.
//   --phase sweep     on the same installation: the container is restarted, and
//                     the start-up clean-up deletes a file that nothing uses
//                     and keeps every other file.
//
// What the readings have to say is in editing-contract.mjs.
//
// Usage: node editing-lane.mjs --lane <lane> --phase upgrade|fresh|sweep
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';

import { GetObjectCommand, PutObjectCommand } from '@aws-sdk/client-s3';

import {
  interviewVersionProblems,
  liveVersion,
  missingFileProblems,
  publishedVersionProblems,
  sweepProblems,
} from './editing-contract.mjs';
import {
  attempt,
  check,
  launch,
  newPage,
  recordDiagnosticsTo,
  repoRoot,
  report,
  signIn,
} from './fresco-driver.mjs';
import {
  openInterview,
  psqlFor,
  sqlText,
  startInterview,
} from './interview-walk.mjs';
import { frescoContainer, lane, STORAGE } from './lanes.mjs';
import { storageClient, storedKeys } from './storage-client.mjs';

const argv = process.argv.slice(2);
const argument = (name, fallback) => {
  const index = argv.indexOf(`--${name}`);
  return index === -1 ? fallback : argv[index + 1];
};
const laneName = argument('lane', 'fresh');
const config = lane(laneName);
const phase = argument('phase', '');
const PHASES = { upgrade: upgradePhase, fresh: freshPhase, sweep: sweepPhase };
const outDir = argument(
  'out',
  join(import.meta.dirname, '..', 'artifacts', 'editing'),
);
mkdirSync(outDir, { recursive: true });

const psql = psqlFor(laneName);
const storage = storageClient(laneName);
const protocolsUrl = `${config.baseUrl}/dashboard/protocols`;

/** The protocol that migration-lane.mjs seeded on the released image. */
const CARRIED = 'fresco-release-test-migration';

/** What this lane makes, and the words that tell its versions apart. */
const MADE = {
  empty: 'Release test editing',
  template: 'Release test template',
  stage: 'Read this first',
  first: 'This is the first published version.',
  second: 'This is the second published version.',
  upgraded: 'This version was published after the upgrade.',
};
const PICTURE = join(repoRoot, 'apps/fresco/public/favicon.png');

const jsonOf = (sql) => JSON.parse(psql(sql));

/** The deployment as editing-contract.mjs reads it. */
async function read() {
  return {
    versions: jsonOf(
      `select coalesce(json_agg(json_build_object('id', id, 'lineageId', coalesce("lineageId", id), 'versionNumber', coalesce("versionNumber", 1), 'name', name, 'hash', hash, 'schemaVersion', "schemaVersion", 'liveSince', to_char(coalesce("liveSince", "importedAt"), 'YYYY-MM-DD HH24:MI:SS.MS'), 'stages', stages, 'codebook', codebook) order by id), '[]') from "Protocol";`,
    ),
    interviews: jsonOf(
      `select coalesce(json_agg(json_build_object('id', id, 'protocolId', "protocolId", 'currentStep', "currentStep", 'network', network::jsonb, 'stageMetadata', "stageMetadata"::jsonb) order by id), '[]') from "Interview";`,
    ),
    usedKeys: jsonOf(
      `select coalesce(json_agg(key), '[]') from (select key from "Asset" where type <> 'apikey' union select "originalFileKey" from "Protocol" where "originalFileKey" is not null) used;`,
    ),
    dueKeys: jsonOf(
      `select coalesce(json_agg(key), '[]') from "UnreferencedFile" where "deleteAfter" <= now();`,
    ),
    storedKeys: await storedKeys(storage),
  };
}

const outcome = (problems, success) => ({
  pass: problems.length === 0,
  detail: problems.length ? problems.join('; ') : success,
});

const checks = [];
const result = { ok: false, phase, checks };
const browsers = [];

// --- driving ----------------------------------------------------------------

async function researcher() {
  const { browser, context } = await launch({ lane: laneName });
  browsers.push(browser);
  const page = await newPage(context);
  recordDiagnosticsTo(page, outDir);
  await signIn(page, { lane: laneName });
  await page.waitForURL(/\/dashboard/, { timeout: 90_000 });
  return page;
}

/** A participant has a browser of their own, with no session. */
async function participant() {
  const { browser, context } = await launch({ lane: laneName });
  browsers.push(browser);
  return newPage(context);
}

const menuOf = (page) => page.getByRole('complementary');

/** The toolbars at the start and at the end of the bar below the page. */
const actionsOf = (page) =>
  page.getByRole('toolbar', { name: 'Protocol actions', exact: true });
const editingOf = (page) =>
  page.getByRole('toolbar', { name: 'Editing', exact: true });

/** The lineage whose draft the browser is on, once it can be edited. */
async function draftOnScreen(page) {
  await page.waitForURL(/\/dashboard\/protocols\/[^/]+\/draft\//, {
    timeout: 60_000,
  });
  await actionsOf(page).getByRole('button', { name: 'Publish' }).waitFor();
  return /\/protocols\/([^/]+)\/draft/.exec(page.url())[1];
}

const saved = (page) =>
  page.getByRole('status').getByText('Saved', { exact: true }).waitFor();

async function writeContent(page, words) {
  await page.getByRole('textbox', { name: 'Create or edit content' }).click();
  await page.keyboard.press('ControlOrMeta+A');
  await page.keyboard.type(words);
}

async function finishStage(page) {
  await editingOf(page)
    .getByRole('button', { name: 'Finished Editing' })
    .click();
  await page
    .getByRole('region', { name: 'Map of the stages' })
    .getByRole('button', { name: `${MADE.stage}, Information` })
    .waitFor();
  await saved(page);
}

/** Adds an Information stage before every other stage. */
async function addFirstStage(page, words) {
  const map = page.getByRole('region', { name: 'Map of the stages' });
  await map.waitFor();
  const lineageId = await draftOnScreen(page);
  await page.goto(
    `${protocolsUrl}/${lineageId}/draft/stages/new?type=Information&at=0`,
    { waitUntil: 'networkidle' },
  );
  await page.getByRole('textbox', { name: 'Stage name' }).fill(MADE.stage);
  await writeContent(page, words);
  await finishStage(page);
}

async function publish(page, version) {
  // Only the Stages page has the button.
  await menuOf(page)
    .getByRole('link', { name: /^Stages/ })
    .click();
  await actionsOf(page).getByRole('button', { name: 'Publish' }).click();
  const dialog = page.getByRole('dialog', {
    name: `Publish version ${version}`,
  });
  await dialog
    .getByRole('button', { name: `Publish version ${version}` })
    .click();
  await page.getByText(`Version ${version} is live`).first().waitFor();
}

/** Publishes the draft and holds the readings around it to the contract. */
const publishedAs = (id, page, lineageId, version) =>
  attempt(id, async () => {
    const before = await read();
    await publish(page, version);
    const after = await read();
    return outcome(
      publishedVersionProblems(before, after, { lineageId, version }),
      `version ${version} of ${lineageId} is live; the ${before.versions.length} version(s) and ${before.interviews.length} interview(s) stored before it are unchanged`,
    );
  });

/** Starts an interview, and reads which version it uses and what it shows. */
async function startOn(page, lineageId, version, identifier, words) {
  const { interviewId, attempts } = await startInterview(
    page,
    config.baseUrl,
    lineageId,
    identifier,
  );
  const problems = interviewVersionProblems(await read(), {
    interviewId,
    lineageId,
    version,
  });
  if (!(await shows(page, words)))
    problems.push(`interview ${interviewId} does not show "${words}"`);
  return {
    interviewId,
    ...outcome(
      problems,
      `interview ${interviewId} started on version ${version} and shows its first stage (opened in ${attempts} attempt(s))`,
    ),
  };
}

const shows = (page, words) =>
  page
    .getByRole('main')
    .getByText(words)
    .first()
    .waitFor({ timeout: 30_000 })
    .then(() => true)
    .catch(() => false);

// --- phases -----------------------------------------------------------------

async function upgradePhase() {
  const page = await researcher();
  const start = await read();
  const carried = start.versions.find(({ name }) => name.startsWith(CARRIED));
  if (!carried) throw new Error(`${CARRIED} is not stored`);
  const { lineageId } = carried;
  // The released image stored the file's name; the list leaves its ending out.
  const name = carried.name.replace(/\.netcanvas$/, '');
  const unfinished = start.interviews.find((i) => i.protocolId === carried.id);
  if (!unfinished) throw new Error(`${CARRIED} has no interview`);

  await page.goto(protocolsUrl, { waitUntil: 'networkidle' });
  const row = page.getByRole('listitem').filter({
    has: page.getByRole('link', { name, exact: true }),
  });
  checks.push(
    await attempt('editing-carried-protocol-marked-schema-8', async () => {
      await row.waitFor();
      const badges = await row.getByText(/^Schema \d+$/).allTextContents();
      return {
        pass:
          (await row.count()) === 1 &&
          badges.join() === 'Schema 8' &&
          (await row.getByRole('img', { name: 'Version 1' }).count()) === 1,
        detail: `"${name}" is listed ${await row.count()} time(s), with the badges ${JSON.stringify(badges)}`,
      };
    }),
  );

  checks.push(
    await attempt('editing-upgrade-makes-a-draft', async () => {
      await row.getByRole('link', { name: `Edit ${name}` }).click();
      const dialog = page.getByRole('dialog', { name: `Upgrade “${name}”` });
      // A schema 8 protocol does not say what its language is.
      await dialog
        .getByRole('combobox', { name: 'Language of the protocol' })
        .click();
      await page.getByRole('option', { name: /^English \(en\)/ }).click();
      await dialog.getByRole('button', { name: 'Create the draft' }).click();
      const opened = await draftOnScreen(page);
      await addFirstStage(page, MADE.upgraded);
      const now = await read();
      const problems = [];
      if (opened !== lineageId)
        problems.push(`the draft belongs to ${opened}, not ${lineageId}`);
      if (JSON.stringify(now.versions) !== JSON.stringify(start.versions))
        problems.push('a stored version changed while its draft was edited');
      return outcome(
        problems,
        `the schema 8 version has a schema 9 draft with a stage of its own; every stored version is unchanged`,
      );
    }),
  );

  checks.push(
    await publishedAs(
      'editing-upgrade-published-as-version-2',
      page,
      lineageId,
      2,
    ),
  );
  checks.push(
    await attempt('editing-upgrade-new-interview-uses-version-2', async () => {
      const visitor = await participant();
      const started = await startOn(
        visitor,
        lineageId,
        2,
        'editing-version-2',
        MADE.upgraded,
      );
      const kept = interviewVersionProblems(await read(), {
        interviewId: unfinished.id,
        lineageId,
        version: 1,
      });
      const { pathname } = new URL(visitor.url());
      const problems = pathname.startsWith('/interview/')
        ? kept
        : [...kept, `the interview ran at ${pathname}`];
      return {
        pass: started.pass && problems.length === 0,
        detail: [
          started.detail,
          ...(problems.length
            ? problems
            : [`the unfinished interview ${unfinished.id} is on version 1`]),
        ].join('; '),
      };
    }),
  );
}

async function freshPhase() {
  const page = await researcher();
  let lineageId = '';

  checks.push(
    await attempt('editing-protocol-made-from-nothing', async () => {
      await page.goto(protocolsUrl, { waitUntil: 'networkidle' });
      await page.getByRole('button', { name: 'New protocol' }).click();
      const dialog = page.getByRole('dialog', { name: 'New protocol' });
      await dialog
        .getByRole('textbox', { name: 'Protocol Name' })
        .fill(MADE.empty);
      await dialog.getByRole('button', { name: 'Create Protocol' }).click();
      lineageId = await draftOnScreen(page);
      await addFirstStage(page, MADE.first);
      const { versions } = await read();
      return {
        pass: !versions.some((version) => version.lineageId === lineageId),
        detail: `the draft ${lineageId} has a new stage, and no version is stored before one is published`,
      };
    }),
  );
  if (!lineageId) throw new Error('no protocol was made');

  checks.push(
    await attempt('editing-resource-reaches-storage', async () => {
      await page.goto(`${protocolsUrl}/${lineageId}/draft/resources`, {
        waitUntil: 'networkidle',
      });
      const name = basename(PICTURE);
      await page
        .getByRole('region', { name: 'Import resource' })
        .locator('input[type=file]')
        .setInputFiles(PICTURE);
      await page
        .getByRole('grid', { name: 'Resource library' })
        .getByRole('heading', { name })
        .waitFor({ timeout: 60_000 });
      await saved(page);
      const key = draftFile(lineageId);
      const object = await storage.send(
        new GetObjectCommand({ Bucket: STORAGE.bucket, Key: key }),
      );
      const bytes = Buffer.from(await object.Body.transformToByteArray());
      return {
        pass: bytes.equals(readFileSync(PICTURE)),
        detail: `${name} is stored as ${key} with ${bytes.length} bytes, SHA-256 ${createHash('sha256').update(bytes).digest('hex')}`,
      };
    }),
  );

  checks.push(
    await publishedAs('editing-version-1-published', page, lineageId, 1),
  );
  const first = await participant();
  let firstInterview = '';
  checks.push(
    await attempt('editing-interview-uses-version-1', async () => {
      const { interviewId, ...verdict } = await startOn(
        first,
        lineageId,
        1,
        'editing-version-1',
        MADE.first,
      );
      firstInterview = interviewId;
      return verdict;
    }),
  );

  checks.push(
    await attempt('editing-draft-continues-after-publication', async () => {
      await page.goto(`${protocolsUrl}/${lineageId}/v1/stages`, {
        waitUntil: 'networkidle',
      });
      await editingOf(page)
        .getByRole('button', { name: 'Edit from this version' })
        .click();
      await draftOnScreen(page);
      await page
        .getByRole('region', { name: 'Map of the stages' })
        .getByRole('button', { name: `${MADE.stage}, Information` })
        .press('Enter');
      await writeContent(page, MADE.second);
      await finishStage(page);
      const { versions } = await read();
      const live = liveVersion({ versions }, lineageId);
      return {
        pass:
          live?.versionNumber === 1 &&
          !JSON.stringify(live.stages).includes(MADE.second),
        detail: `version ${live?.versionNumber} is still live, without the words that were written in the draft`,
      };
    }),
  );
  checks.push(
    await publishedAs('editing-version-2-published', page, lineageId, 2),
  );
  checks.push(
    await attempt('editing-each-interview-keeps-its-version', async () => {
      const second = await startOn(
        await participant(),
        lineageId,
        2,
        'editing-version-2',
        MADE.second,
      );
      await openInterview(
        first,
        `${config.baseUrl}/interview/${firstInterview}`,
      );
      const problems = interviewVersionProblems(await read(), {
        interviewId: firstInterview,
        lineageId,
        version: 1,
      });
      if (!(await shows(first, MADE.first)))
        problems.push(
          `interview ${firstInterview} no longer shows "${MADE.first}"`,
        );
      return {
        pass: second.pass && problems.length === 0,
        detail: [
          second.detail,
          ...(problems.length
            ? problems
            : [
                `interview ${firstInterview} was opened again and still shows version 1`,
              ]),
        ].join('; '),
      };
    }),
  );

  checks.push(
    await attempt('editing-protocol-made-from-a-template', async () => {
      await page.goto(`${protocolsUrl}/templates`, {
        waitUntil: 'networkidle',
      });
      await page
        .getByRole('list', { name: 'Templates' })
        .getByRole('button', { name: /^Sample Protocol / })
        .click();
      await page.getByRole('button', { name: 'Use this template' }).click();
      const dialog = page.getByRole('dialog');
      await dialog
        .getByRole('textbox', { name: 'Protocol Name' })
        .fill(MADE.template);
      await dialog.getByRole('button', { name: 'Create Protocol' }).click();
      const made = await draftOnScreen(page);
      const before = await read();
      const files = Number(
        psql(
          `select count(*) from "_AssetToProtocolDraft" link join "Asset" a on a.key = link."A" where link."B" = ${sqlText(made)} and a.type <> 'apikey';`,
        ),
      );
      const problems = missingFileProblems(before);
      if (files === 0) problems.push('the template brought no file');
      await publish(page, 1);
      problems.push(
        ...publishedVersionProblems(before, await read(), {
          lineageId: made,
          version: 1,
        }),
      );
      return outcome(
        problems,
        `the template became ${made} with ${files} file(s), each of them in storage, and was published`,
      );
    }),
  );

  checks.push(
    await attempt('editing-recorded-in-the-activity-list', async () => {
      const found = {
        created: countEvents('Protocol Created', MADE.empty),
        fromTemplate: countEvents('Protocol Created', MADE.template),
        published: countEvents('Protocol Published', MADE.empty),
      };
      return {
        pass:
          found.created === 1 &&
          found.fromTemplate === 1 &&
          found.published === 2,
        detail: `the activity list has ${JSON.stringify(found)}; expected one creation of each protocol and two publications of the first`,
      };
    }),
  );
}

const countEvents = (type, name) =>
  Number(
    psql(
      `select count(*) from "Events" where type = ${sqlText(type)} and position(${sqlText(name)} in message) > 0;`,
    ),
  );

/** The one file that the lane uploaded to the protocol it made. */
function draftFile(lineageId) {
  const keys = jsonOf(
    `select coalesce(json_agg(a.key), '[]') from "Asset" a join "_AssetToProtocolDraft" link on link."A" = a.key where link."B" = ${sqlText(lineageId)};`,
  );
  if (keys.length !== 1)
    throw new Error(`the draft ${lineageId} has ${keys.length} files, not 1`);
  return keys[0];
}

async function sweepPhase() {
  checks.push(
    await attempt('editing-startup-deletes-only-unused-files', async () => {
      const unused = `release-test-unused-${Date.now()}.txt`;
      await storage.send(
        new PutObjectCommand({
          Bucket: STORAGE.bucket,
          Key: unused,
          Body: 'nothing uses this file',
        }),
      );
      const used = psql(
        `select link."A" from "_AssetToProtocol" link join "Protocol" p on p.id = link."B" where p.name = ${sqlText(MADE.empty)} limit 1;`,
      );
      if (!used)
        throw new Error(
          `"${MADE.empty}" has no file; run the fresh phase first`,
        );
      psql(
        `insert into "UnreferencedFile" (key, "deleteAfter") values (${sqlText(unused)}, now() - interval '1 hour'), (${sqlText(used)}, now() - interval '1 hour') on conflict (key) do update set "deleteAfter" = excluded."deleteAfter";`,
      );
      const before = await read();
      const restartedAt = new Date().toISOString();
      const container = frescoContainer(laneName);
      execFileSync('docker', ['restart', container], { stdio: 'ignore' });
      await healthy();
      const after = await read();
      const problems = sweepProblems(before, after, { unused, used });
      const log = execFileSync(
        'docker',
        ['logs', '--since', restartedAt, container],
        { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] },
      );
      const line = /^Deleted \d+ files that nothing uses\.$/m.exec(log)?.[0];
      if (line !== 'Deleted 1 files that nothing uses.')
        problems.push(`the start-up log says: ${line ?? 'nothing about it'}`);
      return outcome(
        problems,
        `${unused} is gone; the other ${after.storedKeys.length} object(s) remain, ${after.usedKeys.length} of them in use, ${used} included although it was listed as due`,
      );
    }),
  );
}

async function healthy() {
  const deadline = Date.now() + 180_000;
  for (;;) {
    const answered = await fetch(`${config.baseUrl}/api/health`)
      .then((response) => response.ok)
      .catch(() => false);
    if (answered) return;
    if (Date.now() > deadline)
      throw new Error('the container did not answer after its restart');
    await new Promise((resolve) => setTimeout(resolve, 2000));
  }
}

try {
  if (!Object.hasOwn(PHASES, phase))
    throw new Error(
      `--phase must be ${Object.keys(PHASES).join(', ')} (got "${phase}")`,
    );
  await PHASES[phase]();
  result.ok = true;
} catch (error) {
  result.error = error.message;
  checks.push(
    check(`editing-${phase || 'phase'}-completed`, false, error.message),
  );
} finally {
  for (const browser of browsers) await browser.close().catch(() => {});
}
if (Object.hasOwn(PHASES, phase))
  writeFileSync(join(outDir, `${phase}-result.json`), JSON.stringify(result));
report(result);
process.exit(0);
