/*
 * The module's "Network Canvas export" page (pages/export.php). Produces the
 * same zip of CSV and GraphML files that Interviewer and Fresco produce, by
 * running Interviewer's own export runner (@codaco/network-exporters) in the
 * browser on the records this user may export.
 *
 * Two sources for each interview's network:
 * - "fields" (default): rebuilt from the record's REDCap fields
 *   (rowsToNetwork), so edits made in REDCap after the interview are
 *   exported, and REDCap's de-identification has already been applied by
 *   the server;
 * - "file": the network file (nc_network), exactly as the interview recorded
 *   it when it finished, or at its last save for an interview in progress;
 *   full export rights only.
 */
import { unzipSync } from 'fflate';

import { SUPPLIED_WORDING } from '@codaco/interview/supplied-wording';
// Interviewer's own runner: the same code path as Interviewer's Export dialog.
import { runPipelineWithData } from '@codaco/interviewer/src/lib/export/exportPipelineRunner';
import type {
  InterviewExportInput,
  ProtocolExportInput,
} from '@codaco/network-exporters/input';
import {
  CURRENT_SCHEMA_VERSION,
  getLayoutUsage,
  hashProtocol,
} from '@codaco/protocol-validation';

import { type ProtocolPayload, preparePayload } from '../prepareProtocol';
import {
  isFinishOutcome,
  type NetworkFile,
  repairEmptyObjects,
} from '../redcap/networkFile';
import { buildPlan } from '../redcap/perTypeInstruments';
import { type RebuiltNetwork, rowsToNetwork } from '../redcap/rowsToNetwork';

type Ctx = {
  pid: number;
  host: string;
  recordIdField: string;
  forms: { form: string; label: string; right: string }[];
  removedFields: string[];
  hashRecordId: boolean;
  networkFileAllowed: boolean;
  /** Longitudinal: one entry per event (wave) with an interview; `event` is the unique event name. */
  records: {
    record: string;
    event?: string;
    eventLabel?: string;
    finished: boolean;
    networkFile: boolean;
  }[];
};

/** An interview's key: the record, and in a longitudinal project its unique event name. */
const interviewKey = (record: string, event?: string) =>
  event ? `${record}|${event}` : record;
type Row = Record<string, string>;

declare global {
  // oxlint-disable-next-line typescript/consistent-type-definitions -- global augmentation needs an interface
  interface Window {
    NC_EXPORT?: {
      ctx: Ctx;
      ajax: (action: string, payload: unknown) => Promise<unknown>;
    };
    NC_EXPORT_RESULT?: unknown;
  }
}

const RIGHTS: Record<string, string> = {
  '0': 'No access',
  '1': 'Full data set',
  '2': 'De-identified',
  '3': 'Remove identifiers',
};
// The exporter needs a start time. When REDCap withholds dates from this
// user, the session columns are written blank (see blankSentinel).
const NO_DATE = new Date(Date.UTC(1900, 0, 1));
const NO_DATE_TEXT = NO_DATE.toISOString();

type Child = Node | string | null | undefined | false;
function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Record<string, string> = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  for (const c of children) if (c) el.append(c);
  return el;
}
function table(
  headers: string[],
  rows: Child[][],
  attrs: Record<string, string> = {},
): HTMLElement {
  return h(
    'table',
    {
      class: 'table table-sm table-bordered',
      style: 'font-size:13px',
      ...attrs,
    },
    h(
      'thead',
      {},
      h('tr', {}, ...headers.map((t) => h('th', { class: 'bg-light' }, t))),
    ),
    h(
      'tbody',
      {},
      ...rows.map((r) => h('tr', {}, ...r.map((c) => h('td', {}, c)))),
    ),
  );
}

async function ajax<T>(action: string, payload: unknown): Promise<T> {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the module's own PHP action (ExportTrait.php) answers with the shape that each caller names
  const res = (await window.NC_EXPORT!.ajax(action, payload)) as T & {
    error?: string;
  };
  if (res && typeof res === 'object' && 'error' in res && res.error)
    throw new Error(res.error);
  return res;
}

/** `items` in the order of `ref`; items that `ref` does not contain go last. */
function order<T extends { _uid: string }>(
  items: T[],
  ref: readonly { _uid: string }[],
): T[] {
  const pos = new Map(ref.map((r, i) => [r._uid, i]));
  return items
    .map((x, i) => ({ x, k: pos.get(x._uid) ?? ref.length + i }))
    .toSorted((a, b) => a.k - b.k)
    .map(({ x }) => x);
}

/**
 * The "fields" source with the network file at hand: the fields stay the
 * authority for every codebook variable and for which nodes and edges exist;
 * the file adds what REDCap fields do not hold: attributes that are not in the
 * codebook (data from external rosters), and the order of nodes and edges
 * across types (the exporter numbers nodes in network order).
 */
function supplementFromFile(
  rebuilt: RebuiltNetwork,
  file: InterviewExportInput['network'],
  plan: ReturnType<typeof buildPlan>,
): RebuiltNetwork {
  const declared = new Map<string, Set<string>>();
  for (const e of plan.entities)
    declared.set(
      e.typeId ?? 'ego',
      new Set(e.variables.map((v) => v.variableId)),
    );
  const extra = <E extends { attributes: Record<string, unknown> }>(
    e: E,
    from: { attributes: unknown } | undefined,
    type: string,
  ): E => {
    if (
      !from ||
      typeof from.attributes !== 'object' ||
      from.attributes === null
    )
      return e;
    const known = declared.get(type) ?? new Set<string>();
    // In the file's order (GraphML writes <data> in attribute order): codebook
    // variables take the fields' value, other attributes the file's.
    const attributes: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(from.attributes)) {
      if (!known.has(k)) attributes[k] = v;
      else if (k in e.attributes) attributes[k] = e.attributes[k];
    }
    for (const [k, v] of Object.entries(e.attributes))
      if (!(k in attributes)) attributes[k] = v;
    return { ...e, attributes };
  };
  const fileNodes = new Map(file.nodes.map((n) => [n._uid, n]));
  const fileEdges = new Map(file.edges.map((n) => [n._uid, n]));
  return {
    ego: extra(
      rebuilt.ego,
      file.ego?._uid === rebuilt.ego._uid ? file.ego : undefined,
      'ego',
    ),
    nodes: order(
      rebuilt.nodes.map((n) => extra(n, fileNodes.get(n._uid), n.type)),
      file.nodes,
    ),
    edges: order(
      rebuilt.edges.map((n) => extra(n, fileEdges.get(n._uid), n.type)),
      file.edges,
    ),
  };
}

function blankSentinel(
  files: Record<string, Uint8Array>,
): Record<string, string> {
  const out: Record<string, string> = {};
  const dec = new TextDecoder();
  for (const [name, bytes] of Object.entries(files))
    out[name] = dec.decode(bytes).split(NO_DATE_TEXT).join('');
  return out;
}

/** A version of the protocol as the exporter reads it. */
type ExportVersion = {
  hash: string;
  plan: ReturnType<typeof buildPlan>;
  input: ProtocolExportInput;
  /** Variables left out because REDCap withholds their fields from this user. */
  withheld: string[];
  /** The protocol is in the current schema, so the interview's hash is the same as this one. */
  hashesMatch: boolean;
};

async function exportVersion(
  ctx: Ctx,
  payload: ProtocolPayload,
): Promise<ExportVersion> {
  const { protocol, names } = await preparePayload(payload);
  const plan = buildPlan(protocol, { hostInstrument: ctx.host, names });
  // Variables whose fields REDCap withholds from this user leave the codebook,
  // so their columns are left out, as REDCap's own export leaves them out.
  const removed = new Set(ctx.removedFields);
  const withheld: string[] = [];
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- a validated protocol's codebook is the exporter's codebook; the two types are declared separately
  const codebook = structuredClone(
    protocol.codebook,
  ) as unknown as ProtocolExportInput['codebook'];
  for (const e of plan.entities) {
    const defs =
      e.entity === 'ego'
        ? codebook.ego?.variables
        : (
            codebook[e.entity] as
              | Record<string, { variables?: Record<string, unknown> }>
              | undefined
          )?.[e.typeId!]?.variables;
    for (const v of e.variables) {
      const fields =
        v.redcapType === 'checkbox'
          ? [v.field]
          : [v.field, v.fieldY].filter(Boolean);
      if (fields.some((f) => removed.has(f!)) && defs) {
        delete (defs as Record<string, unknown>)[v.variableId];
        withheld.push(`${e.typeName}.${v.variableName}`);
      }
    }
  }
  const hash = hashProtocol(protocol);
  const source: unknown = JSON.parse(payload.protocol);
  const schemaVersion =
    typeof source === 'object' && source !== null && 'schemaVersion' in source
      ? source.schemaVersion
      : undefined;
  return {
    hash,
    plan,
    // GraphML labels each node with its type's Label, in the protocol's
    // default language, as Interviewer's export does.
    input: {
      hash,
      name: protocol.name ?? payload.name,
      codebook,
      layoutNodeTypes: Object.fromEntries(
        Object.entries(getLayoutUsage(protocol)).map(([layoutId, usage]) => [
          layoutId,
          usage.nodeTypes,
        ]),
      ),
      localization: protocol.localization,
      ...(protocol.interfaceText !== undefined && {
        interfaceText: protocol.interfaceText,
      }),
      suppliedWording: SUPPLIED_WORDING,
    },
    withheld,
    hashesMatch: schemaVersion === CURRENT_SCHEMA_VERSION,
  };
}

/** The kept versions of the protocol other than the current one, by hash. */
async function keptVersions(ctx: Ctx): Promise<Map<string, ExportVersion>> {
  const { versions } = await ajax<{
    versions: { doc: number; current: boolean }[];
  }>('export-versions', {});
  const out = new Map<string, ExportVersion>();
  for (const v of versions) {
    if (v.current) continue;
    const version = await exportVersion(
      ctx,
      await ajax<ProtocolPayload>('export-version', { doc: v.doc }),
    );
    out.set(version.hash, version);
  }
  return out;
}

async function run(
  ctx: Ctx,
  opts: {
    source: 'fields' | 'file';
    supplement: boolean;
    /**
     * The selected interviews: a record, and in a longitudinal project its
     * unique event name. The server returns only these, with the record ID
     * hashed if this user's export rights require it.
     */
    interviews: { record: string; event?: string }[];
    exportCSV: boolean;
    exportGraphML: boolean;
    useScreenLayoutCoordinates: boolean;
    screenLayoutWidth: number;
    screenLayoutHeight: number;
  },
) {
  const t0 = performance.now();
  // protocol.json only: the export needs the codebook, not the resources.
  const proto = await ajax<ProtocolPayload>('export-protocol', {});
  const current = await exportVersion(ctx, proto);
  const { plan } = current;
  const data = await ajax<{ rows: Row[]; files: Record<string, NetworkFile> }>(
    'export-records',
    {
      interviews: opts.interviews,
      source: opts.source,
    },
  );
  const protocols: Record<string, ProtocolExportInput> = {
    [current.hash]: current.input,
  };
  const withheld = new Set(current.withheld);
  // A network file names the version of the protocol that its interview
  // used. An earlier version is found among the kept ones by its hash, so
  // that the interview is exported with the codebook that it was made with.
  // A protocol in an earlier schema is migrated at every load with new IDs,
  // so its hashes cannot be matched.
  let kept: Promise<Map<string, ExportVersion>> | null = null;
  let unidentified = false;
  const versionOf = async (hash: string | undefined) => {
    if (!hash || hash === current.hash) return current;
    if (!current.hashesMatch) {
      unidentified = true;
      return current;
    }
    kept ??= keptVersions(ctx);
    return (await kept).get(hash) ?? null;
  };

  // One interview per record, or per record and event (wave) in a
  // longitudinal project: each wave is a session of its own, and the
  // sessions of one participant share the record ID as participant ID.
  const byRecord = new Map<string, Row[]>();
  for (const row of data.rows) {
    const key = interviewKey(row[ctx.recordIdField]!, row.redcap_event_name);
    byRecord.set(key, [...(byRecord.get(key) ?? []), row]);
  }
  const warnings: string[] = [];
  const sessions: InterviewExportInput[] = [];
  let datesWithheld = false;
  for (const [key, rows] of byRecord) {
    const base = rows.find((r) => !r.redcap_repeat_instrument) ?? {};
    const record = base[ctx.recordIdField] ?? key;
    const stored =
      opts.supplement || opts.source === 'file' ? data.files[key] : undefined;
    const file = opts.source === 'file' ? stored : undefined;
    if (opts.source === 'file' && !file) {
      warnings.push(`record ${key}: no network file; left out`);
      continue;
    }
    let version = current;
    if (file) {
      const found = await versionOf(file.progress?.protocolHash ?? undefined);
      if (found) version = found;
      else
        warnings.push(
          `record ${key}: the version of the protocol that the interview used is no longer kept, so the interview is exported with the current version`,
        );
      protocols[version.hash] ??= version.input;
      for (const w of version.withheld) withheld.add(w);
    }
    let network: InterviewExportInput['network'];
    if (file) {
      network = repairEmptyObjects(file.session.network);
    } else {
      const rebuilt = rowsToNetwork(plan, rows, record);
      warnings.push(...rebuilt.warnings);
      // With full rights, the network file supplies what fields cannot hold.
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- rowsToNetwork builds the network that the exporter reads; RebuiltNetwork declares only the parts that it sets
      network = (stored
        ? supplementFromFile(
            rebuilt.network,
            repairEmptyObjects(stored.session.network),
            plan,
          )
        : rebuilt.network) as unknown as InterviewExportInput['network'];
    }
    // nc_started keeps whole seconds; the file of the same session keeps milliseconds.
    const sameSession =
      stored &&
      (!base.nc_session_id || stored.session.id === base.nc_session_id);
    const started =
      file?.session.startTime ??
      (sameSession ? stored.session.startTime : undefined) ??
      base.nc_started_iso;
    const finished = (file?.session.finishTime ?? null) || base.nc_finished_iso;
    if (!started) datesWithheld = true;
    const outcome = base.nc_outcome || file?.finish?.outcome || null;
    sessions.push({
      id: base.nc_session_id || file?.session.id || `redcap-${ctx.pid}-${key}`,
      participantIdentifier: record,
      startTime: started ? new Date(started) : NO_DATE,
      finishTime: finished ? new Date(finished) : null,
      network,
      protocolHash: version.hash,
      finishOutcome: isFinishOutcome(outcome) ? outcome : null,
    });
  }

  if (unidentified)
    warnings.push(
      'the protocol is in an earlier schema version, so the version of the protocol that each interview used cannot be identified: the interviews are exported with the current version',
    );

  const exported = await runPipelineWithData({
    data: { sessions, protocols },
    options: {
      exportCSV: opts.exportCSV,
      exportGraphML: opts.exportGraphML,
      globalOptions: {
        useScreenLayoutCoordinates: opts.useScreenLayoutCoordinates,
        screenLayoutWidth: opts.screenLayoutWidth,
        screenLayoutHeight: opts.screenLayoutHeight,
      },
      appVersion: 'redcap-module',
      commitHash: 'redcap',
    },
  });
  if (!exported.blob) throw new Error('The exporter produced no file.');
  let blob = exported.blob;
  const files = blankSentinel(
    unzipSync(new Uint8Array(await blob.arrayBuffer())),
  );
  if (datesWithheld) {
    const { zipSync, strToU8 } = await import('fflate');
    blob = new Blob(
      [
        zipSync(
          Object.fromEntries(
            Object.entries(files).map(([n, t]) => [n, strToU8(t)]),
          ),
        ),
      ],
      {
        type: 'application/zip',
      },
    );
  }
  return {
    blob,
    fileName: exported.fileName ?? 'networkCanvasExport.zip',
    files,
    status: exported.result.status,
    failed: exported.result.failedExports.map(
      (f) => `${f.kind}: ${'sessionId' in f ? f.sessionId : ''}`,
    ),
    exportWarnings: exported.result.warnings,
    warnings,
    withheld: [...withheld],
    sessions: sessions.map((s) => ({
      record: s.participantIdentifier,
      id: s.id,
      protocolHash: s.protocolHash,
      nodes: s.network.nodes.length,
      edges: s.network.edges.length,
    })),
    ms: Math.round(performance.now() - t0),
  };
}

function main() {
  const root = document.getElementById('nc-export')!;
  const ctx = window.NC_EXPORT!.ctx;
  root.replaceChildren();

  root.append(
    h(
      'p',
      {},
      'Download the files that Network Canvas exports for the interviews in this project: for each interview, an ego CSV file, a CSV file for each node type and each edge type, and a GraphML file. The files are made in your browser by the exporter that Interviewer and Fresco use.',
    ),
  );

  // Export rights
  const rightsRows = ctx.forms.map((f) => [
    f.label,
    h('code', {}, f.form),
    RIGHTS[f.right] ?? f.right,
  ]);
  root.append(
    h('h5', {}, 'Your export rights'),
    table(['Instrument', 'Name', 'Export rights'], rightsRows, {
      style: 'font-size:13px;max-width:700px',
    }),
  );
  if (ctx.removedFields.length) {
    root.append(
      h(
        'div',
        {
          'class': 'alert alert-warning',
          'data-nc': 'deid',
          'style': 'max-width:900px',
        },
        `As in REDCap's own Data Exports, ${ctx.removedFields.length} fields are left out for you: `,
        h('code', {}, ctx.removedFields.join(', ')),
        '. The variables in these fields are left out of the files. Node and edge IDs that are left out are replaced by IDs made from the instance numbers.',
        ctx.hashRecordId ? ' Record IDs are replaced by hashed values.' : '',
      ),
    );
  }

  // Source
  const sourceFields = h('input', {
    type: 'radio',
    name: 'nc-source',
    id: 'nc-source-fields',
    value: 'fields',
    checked: '',
  });
  const sourceFile = h('input', {
    type: 'radio',
    name: 'nc-source',
    id: 'nc-source-file',
    value: 'file',
  });
  if (!ctx.networkFileAllowed) sourceFile.disabled = true;
  const supplement = h('input', {
    type: 'checkbox',
    id: 'nc-supplement',
  });
  supplement.checked = ctx.networkFileAllowed;
  supplement.disabled = !ctx.networkFileAllowed;
  root.append(
    h('h5', { class: 'mt-3' }, 'Source of the network'),
    h(
      'div',
      { class: 'form-check' },
      sourceFields,
      h(
        'label',
        { class: 'form-check-label', for: 'nc-source-fields' },
        h('b', {}, 'Record fields'),
        ' — the values stored in REDCap now, including changes made after the interview.',
      ),
      h(
        'div',
        { class: 'form-check ms-2' },
        supplement,
        h(
          'label',
          { class: 'form-check-label', for: 'nc-supplement' },
          'Add what REDCap fields do not contain from the network file: data from external sources such as rosters, and the order of the nodes.',
        ),
      ),
    ),
    h(
      'div',
      { class: 'form-check' },
      sourceFile,
      h(
        'label',
        { class: 'form-check-label', for: 'nc-source-file' },
        h('b', {}, 'Network file'),
        ' — the network exactly as the interview recorded it when it finished (or when it was last saved, for an interview in progress). Changes made in REDCap afterwards are not included.',
        ctx.networkFileAllowed
          ? ''
          : ' (Needs full export rights on every instrument listed above.)',
      ),
    ),
  );

  // Options (the same as Interviewer's export dialog)
  const csv = h('input', {
    type: 'checkbox',
    id: 'nc-csv',
    checked: '',
  });
  const graphml = h('input', {
    type: 'checkbox',
    id: 'nc-graphml',
    checked: '',
  });
  const screen = h('input', {
    type: 'checkbox',
    id: 'nc-screen',
  });
  const width = h('input', {
    type: 'number',
    id: 'nc-width',
    value: '1920',
    class: 'form-control form-control-sm d-inline-block',
    style: 'width:90px',
  });
  const height = h('input', {
    type: 'number',
    id: 'nc-height',
    value: '1080',
    class: 'form-control form-control-sm d-inline-block',
    style: 'width:90px',
  });
  root.append(
    h('h5', { class: 'mt-3' }, 'File types'),
    h(
      'div',
      { class: 'form-check form-check-inline' },
      csv,
      h('label', { class: 'form-check-label', for: 'nc-csv' }, 'CSV'),
    ),
    h(
      'div',
      { class: 'form-check form-check-inline' },
      graphml,
      h('label', { class: 'form-check-label', for: 'nc-graphml' }, 'GraphML'),
    ),
    h(
      'div',
      { class: 'form-check mt-1' },
      screen,
      h(
        'label',
        { class: 'form-check-label', for: 'nc-screen' },
        'Use screen layout coordinates: ',
      ),
      ' ',
      width,
      ' × ',
      height,
      ' pixels',
    ),
  );

  // Records
  const boxes = ctx.records.map((r) => {
    const box = h('input', {
      'type': 'checkbox',
      'data-record': r.record,
      'data-key': interviewKey(r.record, r.event),
    });
    box.checked = r.finished;
    return { r, box };
  });
  root.append(
    h('h5', { class: 'mt-3' }, 'Interviews'),
    table(
      [
        '',
        'Record',
        ...(ctx.records.some((r) => r.event) ? ['Event'] : []),
        'Interview',
        'Network file',
      ],
      boxes.map(({ r, box }) => [
        box,
        r.record,
        ...(ctx.records.some((x) => x.event)
          ? [r.eventLabel ?? r.event ?? '']
          : []),
        r.finished ? 'Finished' : 'Not finished',
        r.networkFile ? 'Yes' : 'No',
      ]),
      { style: 'font-size:13px;max-width:500px' },
    ),
  );

  const button = h(
    'button',
    { class: 'btn btn-primary btn-sm', id: 'nc-run' },
    'Export',
  );
  const out = h('div', { id: 'nc-export-result', class: 'mt-3' });
  root.append(button, out);

  button.addEventListener('click', async () => {
    button.disabled = true;
    out.replaceChildren(h('p', {}, 'Exporting…'));
    try {
      const res = await run(ctx, {
        source: sourceFile.checked ? 'file' : 'fields',
        supplement: supplement.checked,
        interviews: boxes
          .filter((b) => b.box.checked)
          .map((b) => ({ record: b.r.record, event: b.r.event })),
        exportCSV: csv.checked,
        exportGraphML: graphml.checked,
        useScreenLayoutCoordinates: screen.checked,
        screenLayoutWidth: Number(width.value),
        screenLayoutHeight: Number(height.value),
      });
      const url = URL.createObjectURL(res.blob);
      const fileRows = Object.entries(res.files).map(([name, text]) => [
        h('code', {}, name),
        name.endsWith('.csv')
          ? (() => {
              const rows = text.split('\n').filter(Boolean).length - 1;
              return `${rows} ${rows === 1 ? 'row' : 'rows'}`;
            })()
          : `${(text.match(/<node /g) ?? []).length} nodes, ${(text.match(/<edge /g) ?? []).length} edges`,
        `${new Blob([text]).size.toLocaleString()} bytes`,
      ]);
      out.replaceChildren(
        h(
          'div',
          {
            'class': 'alert alert-success',
            'data-nc': 'done',
            'style': 'max-width:900px',
          },
          `Exported ${res.sessions.length} interviews from the ${sourceFile.checked ? 'network files' : 'record fields'} in ${res.ms} ms. `,
          h(
            'a',
            {
              href: url,
              download: res.fileName,
              id: 'nc-download',
              class: 'btn btn-success btn-sm',
            },
            `Download ${res.fileName}`,
          ),
        ),
        res.withheld.length
          ? h('p', {}, `Variables left out: ${res.withheld.join(', ')}.`)
          : '',
        res.warnings.length || res.failed.length
          ? h(
              'div',
              { class: 'alert alert-warning', style: 'max-width:900px' },
              ...[...res.failed, ...res.warnings].map((w) => h('div', {}, w)),
            )
          : '',
        table(['File', 'Contents', 'Size'], fileRows, {
          style: 'font-size:13px;max-width:900px',
        }),
      );
      window.NC_EXPORT_RESULT = { ...res, blob: undefined };
      root.dataset.ready = 'done';
    } catch (e) {
      out.replaceChildren(
        h(
          'div',
          { class: 'alert alert-danger' },
          e instanceof Error ? e.message : String(e),
        ),
      );
      root.dataset.ready = 'error';
      window.NC_EXPORT_RESULT = { error: String(e) };
    } finally {
      button.disabled = false;
    }
  });
  root.dataset.ready = 'page';
}

main();
