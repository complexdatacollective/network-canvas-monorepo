// API keys: where does a key's plain value appear? Scans the whole database
// (mysqldump, one row per line) and the project's REDCap files (edocs,
// .netcanvas archives unzipped), and reports each place by table or file,
// never the value. Also lists the stored form of each API key in the
// module's settings and version documents.
//   node e2e/apikey-scan.mjs <pid> <file with the plain key> [<more key files>...]
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';

import { unzipSync, strFromU8 } from 'fflate';

import { env, REDCAP_LOCAL_DIR, sql } from './lib.mjs';

const [pidArg, ...keyFiles] = process.argv.slice(2);
// The project id goes into a regular expression, SQL and file paths below, so
// accept only a whole number.
if (!/^\d+$/.test(pidArg ?? '')) {
  console.error(
    'usage: node e2e/apikey-scan.mjs <pid> <key file> [<more key files>...]',
  );
  process.exit(2);
}
const pid = Number(pidArg);
const keys = keyFiles
  .map((f) => fs.readFileSync(f, 'utf8').trim())
  .filter(Boolean);
const cwd = REDCAP_LOCAL_DIR;
const has = (s) => keys.some((k) => s.includes(k));

// 1. Every database row that contains a plain key.
const dump = execFileSync(
  'docker',
  [
    'compose',
    'exec',
    '-T',
    '-e',
    'MYSQL_PWD', // the value comes from this process's environment, never the command line
    'db',
    'mysqldump',
    '-uroot',
    '--skip-extended-insert',
    '--no-create-info',
    '--compact',
    env.MYSQL_DATABASE,
  ],
  {
    cwd,
    encoding: 'utf8',
    maxBuffer: 1 << 30,
    stdio: ['ignore', 'pipe', 'ignore'],
    env: { ...process.env, MYSQL_PWD: env.MYSQL_ROOT_PASSWORD },
  },
);
const dbHits = {};
for (const line of dump.split('\n')) {
  if (!has(line)) continue;
  const table = /^INSERT INTO `([^`]+)`/.exec(line)?.[1] ?? '?';
  const proj = new RegExp(`\\b(pid|project_id)\\D{0,4}${pid}\\b`).test(line)
    ? `pid ${pid}`
    : 'other';
  dbHits[`${table} (${proj})`] = (dbHits[`${table} (${proj})`] ?? 0) + 1;
}

// 2. The project's files: plain files and the protocol.json inside archives.
const files = execFileSync(
  'docker',
  [
    'exec',
    'redcap-local-web-1',
    'sh',
    '-c',
    `ls /var/redcap/edocs/pid${pid} 2>/dev/null || true`,
  ],
  { encoding: 'utf8' },
)
  .split('\n')
  .filter(Boolean);
const deleted = new Map(
  sql(
    `select stored_name, delete_date is not null from redcap_edocs_metadata where project_id = ${pid}`,
  )
    .split('\n')
    .filter(Boolean)
    .map((r) => r.split('\t')),
);
const fileHits = [];
for (const f of files) {
  const buf = execFileSync(
    'docker',
    ['exec', 'redcap-local-web-1', 'cat', `/var/redcap/edocs/pid${pid}/${f}`],
    { maxBuffer: 1 << 30 },
  );
  let text = '';
  if (buf.subarray(0, 2).toString() === 'PK') {
    try {
      const z = unzipSync(new Uint8Array(buf), {
        filter: (e) => e.name === 'protocol.json',
      });
      text = z['protocol.json'] ? strFromU8(z['protocol.json']) : '';
    } catch {
      text = '';
    }
  } else if (buf.length < 50e6) text = buf.toString('utf8');
  if (has(text))
    fileHits.push({ file: f, markedDeleted: deleted.get(f) === '1' });
}

// 3. How each API key is stored in the module's settings and version documents.
const stored = [];
const setting = (key) =>
  sql(
    `select s.value from redcap_external_module_settings s join redcap_external_modules m on m.external_module_id = s.external_module_id where s.project_id = ${pid} and m.directory_prefix = 'network_canvas' and s.\`key\` = '${key}'`,
  );
const describe = (where, json) => {
  try {
    const p = JSON.parse(json);
    for (const [id, a] of Object.entries(p.assetManifest ?? {})) {
      if (a.type !== 'apikey') continue;
      const v = String(a.value);
      stored.push({
        where,
        asset: id,
        name: a.name,
        stored: keys.includes(v)
          ? 'PLAIN TEXT'
          : `${v.slice(0, 24)}… (${v.length} characters)`,
      });
    }
  } catch (e) {
    stored.push({ where, error: e.message });
  }
};
describe('setting architect-protocol', setting('architect-protocol'));
for (const v of JSON.parse(setting('nc-versions') || '[]')) {
  const name = sql(
    `select stored_name from redcap_edocs_metadata where doc_id = ${Number(v.doc)}`,
  );
  const doc = JSON.parse(
    execFileSync(
      'docker',
      [
        'exec',
        'redcap-local-web-1',
        'cat',
        `/var/redcap/edocs/pid${pid}/${name}`,
      ],
      { encoding: 'utf8', maxBuffer: 1 << 30 },
    ),
  );
  describe(`version ${v.version} (doc ${v.doc})`, doc.protocol);
}
const fileDoc = setting('protocol-file');
if (fileDoc) {
  const name = sql(
    `select stored_name from redcap_edocs_metadata where doc_id = ${Number(fileDoc)}`,
  );
  const buf = execFileSync(
    'docker',
    [
      'exec',
      'redcap-local-web-1',
      'cat',
      `/var/redcap/edocs/pid${pid}/${name}`,
    ],
    { maxBuffer: 1 << 30 },
  );
  describe(
    `protocol-file (doc ${fileDoc})`,
    strFromU8(
      unzipSync(new Uint8Array(buf), {
        filter: (e) => e.name === 'protocol.json',
      })['protocol.json'],
    ),
  );
}
console.log(
  JSON.stringify(
    {
      pid,
      keysChecked: keys.length,
      databaseRowsWithPlainKey: dbHits,
      filesWithPlainKey: fileHits,
      stored,
    },
    null,
    2,
  ),
);
