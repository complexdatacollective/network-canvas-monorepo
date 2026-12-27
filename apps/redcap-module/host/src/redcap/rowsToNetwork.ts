/*
 * The inverse of perTypeInstruments' networkToRows: rebuilds a Network Canvas
 * network (NcNetwork) from a record's REDCap fields, using the same plan, so
 * the export follows any edit a researcher made in REDCap after the
 * interview.
 *
 * What the fields cannot give back exactly (see `lossy`):
 * - external attributes (roster data not in the codebook) are not stored;
 * - encrypted answers are stored as blank fields: read back as unanswered;
 * - an empty categorical answer ([]) and an unanswered one are both all-0
 *   checkboxes: read back as unanswered;
 * - scalars were stored ×100 rounded;
 * - node order across types: nodes come back grouped by type (codebook
 *   order), instance order within a type;
 * - promptIDs / stageId (interview bookkeeping) are not stored.
 * A node or edge added by hand in REDCap without an ID is given one
 * (`redcap-<instrument>-<instance>`); an edge added by hand may name its ends
 * by node type and instance number instead of node IDs.
 */
import type {
  EntityPlan,
  RedcapPlan,
  VariablePlan,
} from './perTypeInstruments';

type Row = Readonly<Record<string, string>>;
type Attributes = Record<string, unknown>;
export type RebuiltNetwork = {
  ego: {
    _uid: string;
    attributes: Attributes;
    _secureAttributes?: Attributes;
  };
  nodes: {
    _uid: string;
    type: string;
    attributes: Attributes;
    /** How each encrypted answer that the network file supplies was encrypted. */
    _secureAttributes?: Attributes;
  }[];
  edges: {
    _uid: string;
    type: string;
    from: string;
    to: string;
    attributes: Attributes;
    _secureAttributes?: Attributes;
  }[];
};

const has = (row: Row, field: string) => Object.hasOwn(row, field);

/** One variable's value, or undefined when blank or withheld from this export. */
function readValue(v: VariablePlan, row: Row): unknown {
  const raw = row[v.field];
  switch (v.redcapType) {
    case 'yesno':
      return raw === '1' ? true : raw === '0' ? false : undefined;
    case 'number':
      return raw === undefined || raw === '' ? undefined : Number(raw);
    case 'slider':
      return raw === undefined || raw === ''
        ? undefined
        : Number(raw) / (v.scale ?? 100);
    case 'radio': {
      if (raw === undefined || raw === '') return undefined;
      return v.choices?.find((c) => c.code === raw)?.value;
    }
    case 'checkbox': {
      const choices = v.choices ?? [];
      if (!choices.some((c) => has(row, `${v.field}___${c.code}`)))
        return undefined;
      const selected = choices
        .filter((c) => row[`${v.field}___${c.code}`] === '1')
        .map((c) => c.value);
      return selected.length ? selected : undefined;
    }
    case 'layout': {
      const x = row[v.field];
      const y = row[v.fieldY!];
      if (x === undefined || y === undefined || x === '' || y === '')
        return undefined;
      return { x: Number(x), y: Number(y) };
    }
    // A location is stored as the string that the interview recorded (such
    // as a census tract GEOID). It is never parsed: JSON.parse would turn an
    // all-digit value into a number and lose the digits of a long one.
    case 'location':
    default:
      return raw === undefined || raw === '' ? undefined : raw;
  }
}

function attributesOf(e: EntityPlan, row: Row): Attributes {
  const out: Attributes = {};
  for (const v of e.variables) {
    const value = readValue(v, row);
    if (value !== undefined) out[v.variableId] = value;
  }
  return out;
}

/**
 * @param rows every row of ONE record (the flat export: the record's
 *   non-repeating row plus one row per repeat instance).
 */
export function rowsToNetwork(
  plan: RedcapPlan,
  rows: readonly Row[],
  record: string,
): { network: RebuiltNetwork; warnings: string[] } {
  const warnings: string[] = [];
  const base = rows.find((r) => !r.redcap_repeat_instrument) ?? {};
  const egoPlan = plan.entities.find((e) => e.entity === 'ego')!;
  const ego = {
    _uid: base[egoPlan.uidField] || `redcap-ego-${record}`,
    attributes: attributesOf(egoPlan, base),
  };
  const nodes: RebuiltNetwork['nodes'] = [];
  // instrument → instance → node _uid, for edges that name their ends by instance.
  const byInstance = new Map<string, Map<string, string>>();
  const instancesOf = (instrument: string) =>
    rows
      .filter((r) => r.redcap_repeat_instrument === instrument)
      .toSorted(
        (a, b) =>
          Number(a.redcap_repeat_instance) - Number(b.redcap_repeat_instance),
      );

  for (const e of plan.entities.filter((x) => x.entity === 'node')) {
    const index = new Map<string, string>();
    for (const row of instancesOf(e.instrument)) {
      const uid =
        row[e.uidField] ||
        `redcap-${e.instrument}-${row.redcap_repeat_instance}`;
      index.set(String(row.redcap_repeat_instance), uid);
      nodes.push({
        _uid: uid,
        type: e.typeId!,
        attributes: attributesOf(e, row),
      });
    }
    byInstance.set(e.instrument, index);
  }
  const nodeIds = new Set(nodes.map((n) => n._uid));

  const edges: RebuiltNetwork['edges'] = [];
  for (const e of plan.entities.filter((x) => x.entity === 'edge')) {
    const p = e.endpoints!;
    for (const row of instancesOf(e.instrument)) {
      const end = (
        uidField: string,
        typeField: string,
        instanceField: string,
      ) => {
        // The instance number and node type are what a researcher edits in
        // REDCap; the stored ID is kept only while it still names that node.
        const byNumber = byInstance
          .get(row[typeField] ?? '')
          ?.get(row[instanceField] ?? '');
        const stored = row[uidField];
        if (byNumber) return byNumber;
        if (stored && nodeIds.has(stored)) return stored;
        return undefined;
      };
      const from = end(p.fromUid, p.fromType, p.from);
      const to = end(p.toUid, p.toType, p.to);
      const uid =
        row[e.uidField] ||
        `redcap-${e.instrument}-${row.redcap_repeat_instance}`;
      if (!from || !to) {
        warnings.push(
          `record ${record}: ${e.instrument} #${row.redcap_repeat_instance}: an end does not name an existing node; edge left out`,
        );
        continue;
      }
      edges.push({
        _uid: uid,
        type: e.typeId!,
        from,
        to,
        attributes: attributesOf(e, row),
      });
    }
  }
  return { network: { ego, nodes, edges }, warnings };
}
