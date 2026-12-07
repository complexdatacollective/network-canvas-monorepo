// Helpers shared by the drivers: credentials from the local REDCap's .env
// (never printed), the project's API, signing in, REDCap's Data Dictionary
// upload, Mailpit and the local database.
//
// The local REDCap's folder (local-redcap/ copied out of the repository, with
// its .env and REDCap's source) is $REDCAP_LOCAL_DIR, by default
// ~/Projects/redcap-local.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const REDCAP_LOCAL_DIR =
  process.env.REDCAP_LOCAL_DIR ??
  path.join(os.homedir(), 'Projects', 'redcap-local');

export const env = Object.fromEntries(
  fs
    .readFileSync(path.join(REDCAP_LOCAL_DIR, '.env'), 'utf8')
    .split('\n')
    .filter((l) => l.includes('=') && !l.startsWith('#'))
    .map((l) => {
      const i = l.indexOf('=');
      return [l.slice(0, i), l.slice(i + 1).replace(/^["']|["']$/g, '')];
    }),
);

/** REDCap's address, ending in a slash. */
export const ROOT = `http://localhost:${env.REDCAP_PORT ?? '8090'}/redcap/`;
/** The version folder of the installed REDCap (its pages' address). */
export const BASE = `${ROOT}redcap_v${env.REDCAP_VERSION ?? '17.3.28'}`;
export const API = `${ROOT}api/`;
export const MAILPIT = `http://localhost:${env.MAILPIT_PORT ?? '8091'}/api/v1`;

export function loadProject(state) {
  return JSON.parse(fs.readFileSync(`${state}/project.json`, 'utf8'));
}

export async function api(project, params) {
  const res = await fetch(API, {
    method: 'POST',
    body: new URLSearchParams({
      token: project.token,
      format: 'json',
      returnFormat: 'json',
      ...params,
    }),
  });
  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

export async function record(project, id) {
  const rows = await api(project, {
    content: 'record',
    type: 'flat',
    records: id,
    exportSurveyFields: 'true',
  });
  return Array.isArray(rows) ? rows : [];
}

export async function signIn(page) {
  await page.goto(ROOT);
  await page.fill('#username', 'admin');
  await page.fill('#password', env.REDCAP_ADMIN_PASSWORD);
  await Promise.all([page.waitForLoadState('load'), page.click('#login_btn')]);
}

/** Upload a data dictionary CSV through REDCap's own Data Dictionary page. */
export async function uploadThroughRedcap(page, pid, csvPath, shot) {
  await page.goto(`${BASE}/Design/data_dictionary_upload.php?pid=${pid}`);
  // REDCap adds its CSRF token to every form 100 ms after load; a submit
  // before that is refused. (Its onclick also throws "document.form.submit is
  // not a function", harmlessly: the button's default action still submits.)
  await page.waitForFunction(
    () => window.REDCap?.appendCsrfTokenToFormComplete === true,
  );
  await page.setInputFiles('input[name="uploadedfile"]', csvPath);
  await Promise.all([
    page.waitForNavigation({ timeout: 120000 }),
    page.click('button#submit'),
  ]);
  await page
    .waitForSelector(
      'text=/awaits your confirmation|errors were found|ERROR/',
      { timeout: 120000 },
    )
    .catch(() => {});
  const review = (await page.locator('body').innerText()).replace(/\s+/g, ' ');
  await shot?.('review');
  const ok = /awaits your confirmation/.test(review);
  if (!ok) return { ok, review: review.slice(0, 1500) };
  const summary =
    review.match(/The uploaded data dictionary contains[^.]*\./)?.[0] ?? null;
  const warnings = /No errors or warnings were found/.test(review)
    ? 'none'
    : review.slice(
        review.indexOf('awaits your confirmation'),
        review.indexOf('awaits your confirmation') + 600,
      );
  await page.waitForFunction(
    () => window.REDCap?.appendCsrfTokenToFormComplete === true,
  );
  await Promise.all([
    page.waitForNavigation({ timeout: 120000 }),
    page.click('button[name="commit"]'),
  ]);
  await page.waitForSelector(
    'text=/Changes Made Successfully|DRAFT have been made successfully/',
    { timeout: 60000 },
  );
  await shot?.('committed');
  const done = (await page.locator('div.green').first().innerText()).replace(
    /\s+/g,
    ' ',
  );
  return { ok, summary, warnings, done };
}

/* ------------------------------------------------------------- Mailpit */

export async function mailpitClear() {
  await fetch(`${MAILPIT}/messages`, { method: 'DELETE' });
}

/** Wait for a message to `to` whose subject matches, and return its HTML. */
export async function mailpitWait(to, subjectRe, { timeout = 150000 } = {}) {
  const end = Date.now() + timeout;
  for (;;) {
    const list = await (await fetch(`${MAILPIT}/messages?limit=50`)).json();
    const hit = (list.messages ?? []).find(
      (m) =>
        m.To.some((t) => t.Address.toLowerCase() === to.toLowerCase()) &&
        subjectRe.test(m.Subject),
    );
    if (hit) {
      const msg = await (await fetch(`${MAILPIT}/message/${hit.ID}`)).json();
      return {
        subject: msg.Subject,
        html: msg.HTML,
        text: msg.Text,
        created: hit.Created,
      };
    }
    if (Date.now() > end)
      throw new Error(`no email to ${to} matching ${subjectRe}`);
    await new Promise((r) => setTimeout(r, 1000));
  }
}

// Mapbox serves maps from mapbox.com and its subdomains (api.mapbox.com and
// others). Compare the whole host name, so that a host such as notmapbox.com
// is not counted.
export function isMapboxHost(hostname) {
  return hostname === 'mapbox.com' || hostname.endsWith('.mapbox.com');
}

export function linksIn(html) {
  return [...html.matchAll(/href="([^"]+)"/g)].map((m) =>
    m[1].replace(/&amp;/g, '&'),
  );
}

export async function interviewFrame(page, { timeout = 60000 } = {}) {
  const el = await page.waitForSelector('#nc-frame', { timeout });
  const frame = await el.contentFrame();
  await frame.getByRole('button', { name: 'Next Step' }).waitFor({ timeout });
  return frame;
}

/**
 * Saves the interview into the record now, as at a save point (the end of a
 * stage), and waits until REDCap has it. The interview saves only at save
 * points, so a script that checks the record after a change calls this.
 */
export async function saveNow(page) {
  await page.evaluate(() =>
    document.getElementById('nc-frame').contentWindow.NC_SAVE_NOW(),
  );
}

export async function screenText(frame) {
  return (await frame.locator('main').first().innerText()).replace(/\s+/g, ' ');
}

/** A query against the local REDCap database (docker; needs the sandbox off). */
export function sql(query) {
  try {
    return execFileSync(
      'docker',
      [
        'compose',
        'exec',
        '-T',
        'db',
        'mysql',
        '-uroot',
        `-p${env.MYSQL_ROOT_PASSWORD}`,
        env.MYSQL_DATABASE,
        '-N',
        '-e',
        query,
      ],
      {
        cwd: REDCAP_LOCAL_DIR,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
      },
    ).trim();
  } catch (error) {
    // The command line contains the database password: never show it.
    const stderr = String(error.stderr ?? '')
      .replace(/^mysql: \[Warning\].*\n?/gm, '')
      .trim();
    throw new Error(
      `SQL failed: ${stderr || 'no message'}\n  query: ${query.slice(0, 300)}`,
      { cause: error },
    );
  }
}

const quoteSql = (v) => `'${String(v).replace(/[\\']/g, '')}'`;

/**
 * Log entries in which an earlier version of the module kept an unfinished
 * interview (message "nc-progress"); the current version only reads them to
 * resume such an interview, and removes them at its first save.
 */
export function legacyProgressEntries(pid, recordId) {
  const rows = sql(
    `select l.log_id, max(case when p.name='revision' then p.value end), max(case when p.name='writer' then p.value end), ` +
      `max(case when p.name='seq' then p.value end), max(case when p.name='progress' then length(p.value) end) ` +
      `from redcap_external_modules_log l join redcap_external_modules_log_parameters p on p.log_id = l.log_id ` +
      `where l.project_id = ${Number(pid)} and l.record = ${quoteSql(recordId)} and l.message = 'nc-progress' group by l.log_id order by l.log_id`,
  );
  return rows
    ? rows.split('\n').map((r) => {
        const [logId, revision, writer, seq, bytes] = r.split('\t');
        return {
          logId: Number(logId),
          revision: Number(revision),
          writer,
          seq: Number(seq),
          bytes: Number(bytes),
        };
      })
    : [];
}

/**
 * The module's log entries for a record (any message), and the size of
 * their parameters: what the module keeps outside the record.
 */
export function moduleLogEntries(pid, recordId) {
  const [count, bytes] = sql(
    `select count(distinct l.log_id), coalesce(sum(length(p.value)), 0) from redcap_external_modules_log l ` +
      `left join redcap_external_modules_log_parameters p on p.log_id = l.log_id ` +
      `where l.project_id = ${Number(pid)} and l.record = ${quoteSql(recordId)}`,
  ).split('\t');
  return { count: Number(count), bytes: Number(bytes) };
}

/**
 * The network files (nc-network-*.json) that REDCap stores for a project, or
 * for one record: all of them, and those not marked for deletion.
 */
export function storedFiles(pid, recordId = null) {
  const id = String(recordId);
  const names =
    recordId === null
      ? `doc_name like 'nc-network-%'`
      : `(doc_name = ${quoteSql(`nc-network-${id}.json`)} or doc_name like ${quoteSql(`nc-network-${id}-%`)})`;
  const [total, live] = sql(
    `select count(*), coalesce(sum(delete_date is null), 0) from redcap_edocs_metadata where project_id = ${Number(pid)} and ${names}`,
  ).split('\t');
  return { total: Number(total), live: Number(live) };
}

/** The record's network file (nc_network), parsed; null when it has none. */
export async function networkFile(project, recordId, event = null) {
  const res = await api(project, {
    content: 'file',
    action: 'export',
    record: recordId,
    field: 'nc_network',
    ...(event ? { event } : {}),
  });
  return res && typeof res === 'object' && !res.error ? res : null;
}

/**
 * What the record contains of the interview, by event: nc_status, the
 * network file's document ID, the number of instances of each repeating
 * nc_ instrument, the number of nc_ fields with a value in the
 * non-repeating row, and any calculated fields named calc_* (test projects).
 */
export async function recordSummary(project, recordId) {
  const rows = await record(project, recordId);
  const out = {};
  for (const row of rows) {
    const ev = row.redcap_event_name ?? '-';
    out[ev] ??= { status: '', network: '', instances: {}, filled: 0 };
    const e = out[ev];
    if (row.redcap_repeat_instrument) {
      e.instances[row.redcap_repeat_instrument] =
        (e.instances[row.redcap_repeat_instrument] ?? 0) + 1;
      continue;
    }
    e.status = row.nc_status ?? '';
    e.network = row.nc_network ?? '';
    const calcs = Object.entries(row).filter(([k]) => k.startsWith('calc_'));
    if (calcs.length) e.calcs = Object.fromEntries(calcs);
    e.filled = Object.entries(row).filter(
      ([k, v]) => k.startsWith('nc_') && v !== '' && !k.endsWith('_complete'),
    ).length;
  }
  return out;
}

/** REDCap audit-log (redcap_log_event*) entries for a record. */
export function auditCount(pid, recordId) {
  const table = sql(
    `select log_event_table from redcap_projects where project_id = ${Number(pid)}`,
  );
  return Number(
    sql(
      `select count(*) from ${table} where project_id = ${Number(pid)} and pk = ${quoteSql(recordId)}`,
    ),
  );
}
