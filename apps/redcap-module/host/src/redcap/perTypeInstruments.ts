/*
 * Storage design "per-type repeating instruments": one non-repeating `nc_ego`
 * instrument, one repeating instrument per node type (`nc_node_<type>`) and
 * one per edge type (`nc_edge_<type>`, with from/to instance numbers and
 * NC _uids). Implements the StorageDesign seam (storageDesign.ts).
 *
 * - `buildPlan` derives, deterministically from the codebook, every REDCap
 *   instrument and field the interview writes.
 * - `planToDictionary` turns the plan into REDCap data-dictionary rows (CSV or
 *   the API's `content=metadata` JSON).
 * - `networkToRows` turns a finished network into REDCap records using the
 *   same plan, so field names and choice codes always agree with the
 *   dictionary that was generated from the same protocol.
 *
 * This file is loaded both by the browser bundle (Vite) and by Node's own
 * type stripping (scripts/gen-dictionary.mjs), so it uses erasable syntax only
 * and imports nothing at runtime.
 */

import {
  type DictionaryRow,
  emptyRow,
  type RecordRow,
  type RowsResult,
} from './dictionary.ts';
import { HOST_FIELDS } from './hostFields.ts';
import type {
  CodebookVariable,
  DesignContext,
  MappableNetwork,
  MappableProtocol,
  StorageDesign,
} from './storageDesign.ts';

type Localized = string | Readonly<Record<string, string>>;
type CodebookOption = CodebookVariable extends {
  options?: readonly (infer O)[];
}
  ? O
  : never;
type Entity = NonNullable<MappableNetwork['ego']>;

// --------------------------------------------------------------- output types

type Choice = {
  readonly code: string;
  readonly value: string | number | boolean;
  readonly label: string;
};

export type VariablePlan = {
  readonly variableId: string;
  readonly variableName: string;
  readonly ncType: string;
  /** REDCap field (base name; checkbox columns are `${field}___${code}`). */
  readonly field: string;
  /** Layout only: the second field (y). `field` holds x. */
  readonly fieldY?: string;
  readonly redcapType: string;
  readonly choices?: readonly Choice[];
  /** Scalar values are stored ×100 on a 0–100 slider. */
  readonly scale?: number;
  /**
   * The resolution of the dates that the interview records for this
   * variable. `mixed` when stages record it at different resolutions (a
   * NetworkComposer field can set its own), listed in `dateResolutions`.
   */
  readonly dateResolution?: DateResolution | 'mixed';
  readonly dateResolutions?: readonly DateResolution[];
};

type DateResolution = 'full' | 'month' | 'year';

export type EntityPlan = {
  readonly entity: 'ego' | 'node' | 'edge';
  /** Codebook type id (node/edge); undefined for ego. */
  readonly typeId?: string;
  readonly typeName: string;
  readonly instrument: string;
  readonly repeating: boolean;
  readonly uidField: string;
  readonly variables: readonly VariablePlan[];
  /** Edges only. */
  readonly endpoints?: {
    readonly from: string;
    readonly to: string;
    readonly fromUid: string;
    readonly toUid: string;
    /** Dropdown of node-type instruments: edges can join different node types. */
    readonly fromType: string;
    readonly toType: string;
  };
};

/** Module-computed summary fields, written as ordinary fields on nc_ego. */
export type SummaryPlan = {
  readonly nodeCounts: readonly {
    typeId: string;
    field: string;
    label: string;
  }[];
  readonly edgeCounts: readonly {
    typeId: string;
    field: string;
    label: string;
  }[];
  /** Undirected density for edge types that only ever join one node type. */
  readonly densities: readonly {
    edgeTypeId: string;
    nodeTypeId: string;
    field: string;
    label: string;
  }[];
};

export type RedcapPlan = {
  readonly protocolName: string;
  readonly hostInstrument: string;
  readonly entities: readonly EntityPlan[];
  readonly nodeTypeChoices: readonly { code: string; label: string }[];
  readonly summary: SummaryPlan;
  /** Repeating instruments with a label for the record home page. */
  readonly repeatingForms: readonly {
    form_name: string;
    custom_form_label: string;
  }[];
  /** Data that cannot be represented exactly in REDCap fields. */
  readonly lossy: readonly string[];
  /** The field name of every field the plan uses, by slot (`StableNames.fields`). */
  readonly fieldNames: Readonly<Record<string, string>>;
};

// ------------------------------------------------------------------- naming

const MAX_FIELD = 100;
const MAX_FORM = 64;

/** REDCap's own reserved names (Project::$reserved_field_names). */
const RESERVED = new Set([
  'redcap_event_name',
  'redcap_csrf_token',
  'redcap_survey_timestamp',
  'redcap_survey_identifier',
  'redcap_survey_return_code',
  'redcap_data_access_group',
  'hidden_edit_flag',
  'instance',
  'redcap_repeat_instance',
  'redcap_repeat_instrument',
  'event_id',
]);

/**
 * Lowercase ASCII, `[a-z0-9_]`, single underscores, not starting with a digit
 * or underscore and not ending with an underscore — REDCap silently rewrites
 * anything else, which would break the mapping.
 */
export function slug(input: string, max: number): string {
  let s = input
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  if (s === '') s = 'v';
  if (/^[0-9]/.test(s)) s = `v${s}`;
  s = s.slice(0, max).replace(/_+$/g, '');
  return s;
}

class NameAllocator {
  private used = new Set<string>();
  private readonly max: number;
  constructor(max: number, reserved: Iterable<string> = []) {
    this.max = max;
    for (const r of reserved) this.used.add(r);
  }
  reserve(name: string) {
    this.used.add(name);
  }
  /** First come, first served in codebook order: a clash gets `_2`, `_3`, … */
  take(candidate: string): string {
    let base = candidate.slice(0, this.max).replace(/_+$/g, '');
    let name = base;
    for (
      let n = 2;
      this.used.has(name) ||
      name.endsWith('_complete') ||
      name.endsWith('_timestamp');
      n += 1
    ) {
      const suffix = `_${n}`;
      base = candidate.slice(0, this.max - suffix.length).replace(/_+$/g, '');
      name = `${base}${suffix}`;
    }
    this.used.add(name);
    return name;
  }
}

// ------------------------------------------------------------------ helpers

function text(value: Localized | undefined, locale: string): string {
  if (value === undefined) return '';
  if (typeof value === 'string') return value;
  return value[locale] ?? Object.values(value)[0] ?? '';
}

/** Codebook labels are markdown: drop escapes and characters REDCap's choice syntax uses. */
function plain(label: string): string {
  return label
    .replace(/\\([\\`*_{}[\]()#+\-.!|<>~])/g, '$1')
    .replace(/&#39;/g, "'")
    .replace(/[\r\n]+/g, ' ')
    .replace(/\|/g, '/')
    .trim();
}

const CODE_PATTERN = /^[a-z0-9_]+$/;
/** REDCap's rule for a radio or dropdown code (MetaData::error_checking). */
const RADIO_CODE_PATTERN = /^[A-Za-z0-9._-]+$/;

/** The key of an option value in `StableNames.codes`. */
export const choiceKey = (value: string | number | boolean): string =>
  JSON.stringify(value);

/**
 * The codes this design gave a variable's options before codes were stored:
 * the values themselves when every value is lowercase `[a-z0-9_]` and they
 * are distinct, otherwise positions 1..n. Positional codes change meaning
 * when options are added, removed or reordered, so Architect stores the
 * result once (`StableNames.codes`) and assigns later codes one at a time
 * (`nextChoiceCode`).
 */
export function legacyChoiceCodes(
  options: readonly CodebookOption[],
): Record<string, string> {
  const raw = options.map((o) => String(o.value));
  const keepAsIs =
    raw.every((r) => CODE_PATTERN.test(r)) && new Set(raw).size === raw.length;
  return Object.fromEntries(
    options.map((o, i) => [
      choiceKey(o.value),
      keepAsIs ? String(o.value) : String(i + 1),
    ]),
  );
}

/**
 * The code for an option value that has none yet: the value itself when
 * REDCap keeps it as typed and no other option of the variable uses it,
 * otherwise the next integer that is not in use. Checkbox codes become part
 * of a field name on export (`field___code`, lowercased, punctuation as `_`),
 * so only lowercase `[a-z0-9_]` is kept for them; radio codes may use
 * anything that REDCap accepts. Codes are compared without case, because
 * REDCap's data table compares values without case.
 */
export function nextChoiceCode(
  value: string | number | boolean,
  used: readonly string[],
  checkbox: boolean,
): string {
  const taken = new Set(used.map((c) => c.toLowerCase()));
  const raw = String(value);
  const accepted = checkbox
    ? CODE_PATTERN.test(raw)
    : RADIO_CODE_PATTERN.test(raw) && raw.length <= 100;
  if (accepted && !taken.has(raw.toLowerCase())) return raw;
  // Only codes that are integers below Number.MAX_SAFE_INTEGER count: a
  // larger one ("9007199254740992") cannot be increased exactly, so the next
  // code would never change. Past the largest safe integer, the search starts
  // again at 1. One more try than there are codes always finds a free one.
  const integers = used
    .filter((c) => /^(0|[1-9][0-9]*)$/.test(c))
    .map((c) => Number(c))
    .filter((n) => Number.isSafeInteger(n) && n < Number.MAX_SAFE_INTEGER);
  let n = integers.length ? Math.max(...integers) + 1 : 1;
  for (let tries = 0; taken.has(String(n)); tries += 1) {
    if (tries > used.length)
      throw new Error(`no free choice code was found for ${raw}.`);
    n = n >= Number.MAX_SAFE_INTEGER ? 1 : n + 1;
  }
  return String(n);
}

/**
 * Choice codes, from the codes stored for the variable when there are any
 * (`StableNames.codes`), otherwise as this design always numbered them
 * (`legacyChoiceCodes`). The original value is recorded in the field
 * annotation whenever a code differs from it.
 */
function choicesFor(
  options: readonly CodebookOption[],
  locale: string,
  stored: Readonly<Record<string, string>> | undefined,
  checkbox: boolean,
): { choices: Choice[]; remapped: boolean } {
  const codes: Record<string, string> = stored
    ? { ...stored }
    : legacyChoiceCodes(options);
  // A value without a stored code (a protocol edited outside Architect):
  // assigned here, the same way Architect would assign it.
  for (const o of options) {
    const key = choiceKey(o.value);
    codes[key] ??= nextChoiceCode(o.value, Object.values(codes), checkbox);
  }
  const choices = options.map((o) => ({
    code: codes[choiceKey(o.value)]!,
    value: o.value,
    label: plain(text(o.label, locale)) || String(o.value),
  }));
  return {
    choices,
    remapped: choices.some((c) => c.code !== String(c.value)),
  };
}

const toResolution = (t: unknown): DateResolution =>
  t === 'month' || t === 'year' ? t : 'full';

const RESOLUTION_ORDER: readonly DateResolution[] = ['full', 'month', 'year'];
const RESOLUTION_FORMAT: Readonly<Record<DateResolution, string>> = {
  full: 'YYYY-MM-DD',
  month: 'YYYY-MM',
  year: 'YYYY',
};

/** The resolution that a date control records: RelativeDatePicker always records a full date. */
const controlResolution = (
  component: unknown,
  parameters: unknown,
): DateResolution | 'other' =>
  component === undefined || component === 'DatePicker'
    ? toResolution(asRecord(parameters).type)
    : component === 'RelativeDatePicker'
      ? 'full'
      : 'other';

/**
 * The controls of NetworkComposer form fields, which choose their own control
 * and parameters, by `${entity}:${typeId}` and variable id. A field without
 * parameters uses the codebook variable's (as the interview does: see
 * `selectors/forms.ts`), so they are resolved against the codebook later.
 */
type ComposerControl = {
  readonly component: unknown;
  readonly parameters: unknown;
};
function composerControls(
  stages: readonly unknown[],
): Map<string, Map<string, ComposerControl[]>> {
  const out = new Map<string, Map<string, ComposerControl[]>>();
  const add = (key: string, fields: unknown) => {
    if (!Array.isArray(fields)) return;
    for (const field of fields.map(asRecord)) {
      if (typeof field.variable !== 'string') continue;
      const byVariable = out.get(key) ?? new Map<string, ComposerControl[]>();
      byVariable.set(field.variable, [
        ...(byVariable.get(field.variable) ?? []),
        { component: field.component, parameters: field.parameters },
      ]);
      out.set(key, byVariable);
    }
  };
  for (const stage of stages.map(asRecord)) {
    if (stage.type !== 'NetworkComposer') continue;
    // Each node entry names its node type and has its own form.
    if (Array.isArray(stage.nodes)) {
      for (const node of stage.nodes.map(asRecord)) {
        const nodeType = asRecord(node.subject).type;
        if (typeof nodeType === 'string')
          add(`node:${nodeType}`, asRecord(node.form).fields);
      }
    }
    if (!Array.isArray(stage.edges)) continue;
    for (const edge of stage.edges.map(asRecord)) {
      const edgeType = asRecord(edge.subject).type;
      if (typeof edgeType === 'string')
        add(`edge:${edgeType}`, asRecord(edge.form).fields);
    }
  }
  return out;
}

const scalarText = (value: unknown): string =>
  typeof value === 'string' ||
  typeof value === 'number' ||
  typeof value === 'boolean'
    ? String(value)
    : value === undefined || value === null
      ? ''
      : JSON.stringify(value);

const asRecord = (v: unknown): Record<string, unknown> =>
  typeof v === 'object' && v !== null
    ? Object.fromEntries(Object.entries(v))
    : {};

const strings = (value: unknown): string[] =>
  Array.isArray(value)
    ? value.filter((x): x is string => typeof x === 'string')
    : [];

const isPoint = (p: unknown): p is { x?: unknown; y?: unknown } =>
  typeof p === 'object' && p !== null;

// --------------------------------------------------------------------- plan

export function buildPlan(
  protocol: MappableProtocol,
  opts: DesignContext,
): RedcapPlan {
  // Stable names (Architect in REDCap): the name part chosen when a variable
  // or entity type was first created, so a rename changes only labels.
  const stableVar = (id: string) => opts.names?.variables?.[id];
  const stableType = (id: string) => opts.names?.types?.[id];
  const locale = protocol.localization?.defaultLocale ?? 'en';
  const forms = new NameAllocator(MAX_FORM, [opts.hostInstrument]);
  const reservedFields = [...RESERVED, ...Object.values(HOST_FIELDS)];
  // Field names stored when a field was first created (Architect keeps them,
  // StableNames.fields), by slot. A stored name is kept, and is never given
  // to another slot, even after its own slot has gone: otherwise a field
  // that lost a clash (`_2`) would take the name of a deleted field, and its
  // data, when the field that won the clash is deleted.
  const storedFields = opts.names?.fields ?? {};
  const fields = new NameAllocator(MAX_FIELD, [
    ...reservedFields,
    ...Object.values(storedFields),
    ...(opts.projectFields ?? []),
  ]);
  const fieldNames: Record<string, string> = {};
  /** The field for a slot: its stored name, or a new one. */
  const field = (slot: string, candidate: string): string => {
    const name = storedFields[slot] ?? fields.take(candidate);
    fieldNames[slot] = name;
    return name;
  };
  const lossy: string[] = [];
  const entities: EntityPlan[] = [];
  const composerFields = composerControls(protocol.stages ?? []);

  const planVariables = (
    prefix: string,
    defs: Readonly<Record<string, CodebookVariable>> | undefined,
    where: string,
    /** `ego`, `node:<typeId>` or `edge:<typeId>`. */
    entityKey: string,
  ): VariablePlan[] =>
    Object.entries(defs ?? {}).map(([variableId, v]) => {
      const base = `${prefix}_${stableVar(variableId) ?? slug(v.name, 60)}`;
      const slot = `${entityKey}:var:${variableId}`;
      const common = { variableId, variableName: v.name, ncType: v.type };
      switch (v.type) {
        case 'boolean':
          return { ...common, field: field(slot, base), redcapType: 'yesno' };
        case 'number':
          return { ...common, field: field(slot, base), redcapType: 'number' };
        case 'scalar':
          lossy.push(
            `${where}.${v.name} (scalar): stored ×100 rounded to an integer on a 0–100 slider`,
          );
          return {
            ...common,
            field: field(slot, base),
            redcapType: 'slider',
            scale: 100,
          };
        case 'ordinal':
        case 'categorical': {
          const { choices, remapped } = choicesFor(
            v.options ?? [],
            locale,
            opts.names?.codes?.[variableId],
            v.type === 'categorical',
          );
          if (remapped)
            lossy.push(
              `${where}.${v.name} (${v.type}): some option values are stored as other codes (map in field annotation)`,
            );
          return {
            ...common,
            field: field(slot, base),
            redcapType: v.type === 'ordinal' ? 'radio' : 'checkbox',
            choices,
          };
        }
        case 'datetime': {
          // The codebook's own control, and any NetworkComposer field that
          // renders the variable with a control of its own: REDCap's
          // validation must accept every value that any of them records.
          const used = new Set<DateResolution | 'other'>([
            controlResolution(v.component, v.parameters),
            ...(composerFields.get(entityKey)?.get(variableId) ?? []).map((f) =>
              controlResolution(f.component, f.parameters ?? v.parameters),
            ),
          ]);
          const resolutions = RESOLUTION_ORDER.filter((r) => used.has(r));
          const single = used.size === 1 && resolutions.length === 1;
          const resolution = single ? resolutions[0]! : 'mixed';
          if (resolution === 'month')
            lossy.push(
              `${where}.${v.name} (datetime, month): stored as text in the form YYYY-MM, without REDCap date validation`,
            );
          else if (resolution === 'year')
            lossy.push(
              `${where}.${v.name} (datetime, year): stored as the year, with REDCap integer validation`,
            );
          else if (resolution === 'mixed')
            lossy.push(
              `${where}.${v.name} (datetime): stages record it at different resolutions (${
                used.has('other')
                  ? 'one of them without a date control'
                  : resolutions.map((r) => RESOLUTION_FORMAT[r]).join(', ')
              }), so it is stored as text without REDCap validation`,
            );
          return {
            ...common,
            field: field(slot, base),
            redcapType: 'date',
            dateResolution: resolution,
            dateResolutions: resolutions,
          };
        }
        case 'layout': {
          const x = field(slot, `${base}_x`);
          const y = field(`${slot}:y`, `${base}_y`);
          return { ...common, field: x, fieldY: y, redcapType: 'layout' };
        }
        case 'location':
          return {
            ...common,
            field: field(slot, base),
            redcapType: 'location',
          };
        case 'text':
        default:
          return {
            ...common,
            field: field(slot, base),
            redcapType: v.component === 'TextArea' ? 'notes' : 'text',
          };
      }
    });

  // Ego
  const egoInstrument = forms.take('nc_ego');
  fields.reserve(`${egoInstrument}_complete`);
  entities.push({
    entity: 'ego',
    typeName: 'Ego',
    instrument: egoInstrument,
    repeating: false,
    uidField: field('ego:uid', 'ego_uid'),
    variables: planVariables(
      'ego',
      protocol.codebook.ego?.variables,
      'ego',
      'ego',
    ),
  });

  // Nodes: instrument names first, so edges can point at them.
  const nodeInstruments = new Map<string, string>();
  for (const [typeId, def] of Object.entries(protocol.codebook.node ?? {})) {
    const typeSlug = stableType(typeId) ?? slug(def.name ?? typeId, 40);
    nodeInstruments.set(typeId, forms.take(`nc_node_${typeSlug}`));
  }
  for (const [typeId, def] of Object.entries(protocol.codebook.node ?? {})) {
    const instrument = nodeInstruments.get(typeId)!;
    fields.reserve(`${instrument}_complete`);
    const prefix = slug(stableType(typeId) ?? def.name ?? typeId, 24);
    const entityKey = `node:${typeId}`;
    entities.push({
      entity: 'node',
      typeId,
      typeName: def.name ?? typeId,
      instrument,
      repeating: true,
      uidField: field(`${entityKey}:uid`, `${prefix}_uid`),
      variables: planVariables(
        prefix,
        def.variables,
        `node:${def.name}`,
        entityKey,
      ),
    });
  }

  for (const [typeId, def] of Object.entries(protocol.codebook.edge ?? {})) {
    const typeSlug = stableType(typeId) ?? slug(def.name ?? typeId, 40);
    const instrument = forms.take(`nc_edge_${typeSlug}`);
    fields.reserve(`${instrument}_complete`);
    const prefix = slug(stableType(typeId) ?? def.name ?? typeId, 24);
    const entityKey = `edge:${typeId}`;
    entities.push({
      entity: 'edge',
      typeId,
      typeName: def.name ?? typeId,
      instrument,
      repeating: true,
      uidField: field(`${entityKey}:uid`, `${prefix}_uid`),
      endpoints: {
        from: field(`${entityKey}:from`, `${prefix}_from`),
        to: field(`${entityKey}:to`, `${prefix}_to`),
        fromType: field(`${entityKey}:from_type`, `${prefix}_from_type`),
        toType: field(`${entityKey}:to_type`, `${prefix}_to_type`),
        fromUid: field(`${entityKey}:from_uid`, `${prefix}_from_uid`),
        toUid: field(`${entityKey}:to_uid`, `${prefix}_to_uid`),
      },
      variables: planVariables(
        prefix,
        def.variables,
        `edge:${def.name}`,
        entityKey,
      ),
    });
  }

  // Which node types each edge type is created between, from the stages that
  // create edges (sociogram prompts, dyad censuses).
  const edgeNodeTypes = new Map<string, Set<string>>();
  for (const stage of (protocol.stages ?? []).map(asRecord)) {
    const subject = asRecord(stage.subject);
    // The stage's node types: its subject's, or a NetworkComposer's node
    // entries' types.
    const stageNodeTypes =
      stage.type === 'NetworkComposer' && Array.isArray(stage.nodes)
        ? strings(
            stage.nodes.map((node) => asRecord(asRecord(node).subject).type),
          )
        : subject.entity === 'node'
          ? strings(subject.types)
          : [];
    const prompts = Array.isArray(stage.prompts)
      ? stage.prompts.map(asRecord)
      : [];
    // A NetworkComposer stage draws its edge types between its own nodes.
    const composerEdges =
      stage.type === 'NetworkComposer' && Array.isArray(stage.edges)
        ? stage.edges.map((x): Record<string, unknown> => ({
            createEdge: asRecord(asRecord(x).subject).type,
          }))
        : [];
    for (const prompt of [...prompts, ...composerEdges]) {
      const created = asRecord(prompt.edges).create ?? prompt.createEdge;
      const edgeType = typeof created === 'string' ? created : undefined;
      // A census prompt pairs nodes of its own node types.
      const nodeTypes = Array.isArray(prompt.nodeTypes)
        ? strings(prompt.nodeTypes)
        : stageNodeTypes;
      if (!edgeType || nodeTypes.length === 0) continue;
      const set = edgeNodeTypes.get(edgeType) ?? new Set<string>();
      for (const nodeType of nodeTypes) set.add(nodeType);
      edgeNodeTypes.set(edgeType, set);
    }
  }
  const summary: SummaryPlan = {
    nodeCounts: entities
      .filter((e) => e.entity === 'node')
      .map((e) => ({
        typeId: e.typeId!,
        field: field(
          `node:${e.typeId!}:count`,
          `nc_count_${slug(stableType(e.typeId!) ?? e.typeName, 40)}`,
        ),
        label: `Number of ${e.typeName} nodes`,
      })),
    edgeCounts: entities
      .filter((e) => e.entity === 'edge')
      .map((e) => ({
        typeId: e.typeId!,
        field: field(
          `edge:${e.typeId!}:count`,
          `nc_count_${slug(stableType(e.typeId!) ?? e.typeName, 40)}`,
        ),
        label: `Number of ${e.typeName} edges`,
      })),
    densities: entities
      .filter(
        (e) => e.entity === 'edge' && edgeNodeTypes.get(e.typeId!)?.size === 1,
      )
      .map((e) => {
        const nodeTypeId = [...edgeNodeTypes.get(e.typeId!)!][0]!;
        const nodeName =
          protocol.codebook.node?.[nodeTypeId]?.name ?? nodeTypeId;
        return {
          edgeTypeId: e.typeId!,
          nodeTypeId,
          field: field(
            `edge:${e.typeId!}:density`,
            `nc_density_${slug(stableType(e.typeId!) ?? e.typeName, 40)}`,
          ),
          label: `Density of ${e.typeName} edges among ${nodeName} nodes (0–1)`,
        };
      }),
  };

  const nameVariable = (e: EntityPlan) =>
    e.variables.find(
      (v) => v.ncType === 'text' && /^name$/i.test(v.variableName),
    );

  return {
    protocolName: protocol.name ?? 'Network Canvas protocol',
    hostInstrument: opts.hostInstrument,
    entities,
    nodeTypeChoices: entities
      .filter((e) => e.entity === 'node')
      .map((e) => ({ code: e.instrument, label: e.typeName })),
    summary,
    repeatingForms: entities
      .filter((e) => e.repeating)
      .map((e) => {
        const nameVar = nameVariable(e);
        return {
          form_name: e.instrument,
          custom_form_label: e.endpoints
            ? `[${e.endpoints.fromType}] #[${e.endpoints.from}] → [${e.endpoints.toType}] #[${e.endpoints.to}]`
            : nameVar
              ? `[${nameVar.field}]`
              : `[${e.uidField}]`,
        };
      }),
    lossy: [
      ...lossy,
      'Encrypted attributes (stageRequiresEncryption) are not decrypted: written blank, kept in the network file.',
      'Categorical answers whose value is not a codebook option (none expected) are dropped from the checkbox and kept in the network file.',
    ],
    fieldNames,
  };
}

// --------------------------------------------------------------- dictionary

function planToDictionary(plan: RedcapPlan): DictionaryRow[] {
  const rows: DictionaryRow[] = [];
  const typeChoices = plan.nodeTypeChoices
    .map((c) => `${c.code}, ${c.label}`)
    .join(' | ');
  for (const e of plan.entities) {
    const form = e.instrument;
    const source = e.entity === 'ego' ? 'ego' : `${e.entity}:${e.typeName}`;
    const first = (row: DictionaryRow) => {
      if (!rows.some((r) => r.form_name === form)) {
        row.section_header =
          e.entity === 'ego'
            ? 'Ego (the participant)'
            : `${e.entity === 'node' ? 'Node' : 'Edge'} type: ${e.typeName}`;
      }
      rows.push(row);
    };
    first({
      ...emptyRow(
        e.uidField,
        form,
        'text',
        `Network Canvas ${e.entity} ID (_uid)`,
      ),
      field_annotation: `@NC-SOURCE="${source}:_uid"`,
    });
    if (e.endpoints) {
      const p = e.endpoints;
      rows.push(
        emptyRow(
          p.from,
          form,
          'text',
          'From: instance number of the source node',
        ),
      );
      rows.at(-1)!.text_validation_type_or_show_slider_number = 'integer';
      rows.push({
        ...emptyRow(
          p.fromType,
          form,
          'dropdown',
          'From: node type (instrument) of the source node',
        ),
        select_choices_or_calculations: typeChoices,
      });
      rows.push(
        emptyRow(p.to, form, 'text', 'To: instance number of the target node'),
      );
      rows.at(-1)!.text_validation_type_or_show_slider_number = 'integer';
      rows.push({
        ...emptyRow(
          p.toType,
          form,
          'dropdown',
          'To: node type (instrument) of the target node',
        ),
        select_choices_or_calculations: typeChoices,
      });
      rows.push(
        emptyRow(p.fromUid, form, 'text', 'From: Network Canvas node ID'),
      );
      rows.push(emptyRow(p.toUid, form, 'text', 'To: Network Canvas node ID'));
    }
    for (const v of e.variables) {
      const label = v.variableName;
      const tag = `@NC-SOURCE="${source}:${v.variableName}"`;
      const choiceMap = v.choices?.some((c) => c.code !== String(c.value))
        ? // JSON inside single quotes: an apostrophe in an option value is
          // written as the JSON escape ', so the quoted value never ends early.
          ` @NC-CODES='${JSON.stringify(Object.fromEntries(v.choices.map((c) => [c.code, c.value]))).replace(/'/g, '\\u0027')}'`
        : '';
      // Identifiers, so that de-identified exports drop them: free text on
      // any entity (names, and anything else a participant types); locations
      // (map areas smaller than a state); and dates more precise than a year,
      // which HIPAA's Safe Harbor method counts as identifiers.
      const identifier =
        v.ncType === 'text' ||
        v.ncType === 'location' ||
        (v.ncType === 'datetime' && v.dateResolution !== 'year')
          ? 'y'
          : '';
      const base = {
        ...emptyRow(v.field, form, 'text', label),
        field_annotation: tag + choiceMap,
        identifier,
      };
      switch (v.redcapType) {
        case 'yesno':
          rows.push({ ...base, field_type: 'yesno' });
          break;
        case 'number':
          rows.push({
            ...base,
            text_validation_type_or_show_slider_number: 'number',
          });
          break;
        case 'slider':
          rows.push({
            ...base,
            field_type: 'slider',
            select_choices_or_calculations: '0 | 50 | 100',
            text_validation_type_or_show_slider_number: 'number',
            field_note: 'Network Canvas value × 100',
          });
          break;
        case 'radio':
        case 'checkbox':
          rows.push({
            ...base,
            field_type: v.redcapType,
            select_choices_or_calculations: (v.choices ?? [])
              .map((c) => `${c.code}, ${c.label}`)
              .join(' | '),
          });
          break;
        case 'date':
          rows.push({
            ...base,
            // Validation only when every stage records one resolution: no
            // REDCap validation accepts both YYYY-MM-DD and YYYY-MM.
            text_validation_type_or_show_slider_number:
              v.dateResolution === 'full'
                ? 'date_ymd'
                : v.dateResolution === 'year'
                  ? 'integer'
                  : '',
            field_note:
              v.dateResolution === 'month'
                ? 'YYYY-MM'
                : v.dateResolution === 'mixed'
                  ? (v.dateResolutions ?? []).length > 1
                    ? `${(v.dateResolutions ?? []).map((r) => RESOLUTION_FORMAT[r]).join(' or ')}, depending on the stage that recorded it`
                    : 'Recorded by a stage that does not use a date control'
                  : '',
          });
          break;
        case 'layout':
          rows.push({
            ...base,
            field_label: `${label} (x, 0–1)`,
            text_validation_type_or_show_slider_number: 'number',
          });
          rows.push({
            ...emptyRow(v.fieldY!, form, 'text', `${label} (y, 0–1)`),
            text_validation_type_or_show_slider_number: 'number',
            field_annotation: tag,
          });
          break;
        case 'location':
          rows.push({
            ...base,
            field_note:
              'The map area selected during the interview (for example, a census tract ID), stored as text exactly as recorded',
          });
          break;
        case 'notes':
          rows.push({ ...base, field_type: 'notes' });
          break;
        default:
          rows.push(base);
      }
    }
    if (e.entity === 'ego') {
      // @NC-SUMMARY tells the module's PHP how to compute each field again
      // when a researcher saves a form of the record (redcap_save_record):
      // "count <instrument>" or
      // "density <edge instrument> <node instrument> <from> <from type> <to> <to type>".
      const instrumentOf = (typeId: string) =>
        plan.entities.find((x) => x.typeId === typeId);
      const summary = [
        ...plan.summary.nodeCounts.map((c) => ({
          ...c,
          validation: 'integer',
          how: `count ${instrumentOf(c.typeId)?.instrument ?? ''}`,
        })),
        ...plan.summary.edgeCounts.map((c) => ({
          ...c,
          validation: 'integer',
          how: `count ${instrumentOf(c.typeId)?.instrument ?? ''}`,
        })),
        ...plan.summary.densities.map((d) => {
          const edge = instrumentOf(d.edgeTypeId);
          const p = edge?.endpoints;
          return {
            ...d,
            validation: 'number',
            how: p
              ? `density ${edge.instrument} ${instrumentOf(d.nodeTypeId)?.instrument ?? ''} ${p.from} ${p.fromType} ${p.to} ${p.toType}`
              : '',
          };
        }),
      ];
      summary.forEach((c, i) =>
        rows.push({
          ...emptyRow(c.field, form, 'text', c.label),
          section_header:
            i === 0
              ? 'Network summary (calculated by the Network Canvas module when the interview finishes, and again whenever a form of this record is saved)'
              : '',
          text_validation_type_or_show_slider_number: c.validation,
          field_annotation: `@READONLY @NC-SUMMARY="${c.how}"`,
        }),
      );
    }
  }
  return rows;
}

// ------------------------------------------------------------------ records

function formatValue(
  v: VariablePlan,
  value: unknown,
  warnings: string[],
  where: string,
): RecordRow {
  const out: RecordRow = {};
  const empty = value === undefined || value === null;
  switch (v.redcapType) {
    case 'yesno':
      out[v.field] = empty ? '' : value ? '1' : '0';
      break;
    case 'slider':
      out[v.field] =
        typeof value === 'number'
          ? String(Math.round(value * (v.scale ?? 100)))
          : '';
      break;
    case 'radio': {
      const c = v.choices?.find((ch) => ch.value === value);
      if (!empty && !c)
        warnings.push(
          `${where}: value ${JSON.stringify(value)} is not an option`,
        );
      out[v.field] = c?.code ?? '';
      break;
    }
    case 'checkbox': {
      const selected = Array.isArray(value) ? value : empty ? [] : [value];
      for (const ch of v.choices ?? [])
        out[`${v.field}___${ch.code}`] = selected.includes(ch.value)
          ? '1'
          : '0';
      for (const s of selected) {
        if (!(v.choices ?? []).some((ch) => ch.value === s))
          warnings.push(
            `${where}: value ${JSON.stringify(s)} is not an option`,
          );
      }
      break;
    }
    case 'layout': {
      const p = isPoint(value) ? value : undefined;
      out[v.field] = typeof p?.x === 'number' ? String(p.x) : '';
      out[v.fieldY!] = typeof p?.y === 'number' ? String(p.y) : '';
      break;
    }
    case 'location':
      // A location is the value of the selected map area, a string such as a
      // census tract GEOID: stored exactly as recorded, never as JSON, so an
      // all-digit value is read back as the same string.
      out[v.field] = scalarText(value);
      break;
    default:
      if (Array.isArray(value) && value.every((n) => typeof n === 'number')) {
        warnings.push(`${where}: encrypted value not written`);
        out[v.field] = '';
      } else {
        out[v.field] = scalarText(value);
      }
  }
  return out;
}

/**
 * Every row carries every field of its instrument (blank when unanswered), so
 * an "overwrite" save clears values left by an earlier save of the record.
 */
function networkToRows(
  plan: RedcapPlan,
  network: MappableNetwork,
  recordId: { field: string; value: string },
): RowsResult {
  const rows: RecordRow[] = [];
  const warnings: string[] = [];
  const counts: Record<string, number> = {};
  const nodeIndex = new Map<string, { instrument: string; instance: number }>();

  const entityRow = (
    e: EntityPlan,
    entity: Entity,
    instance?: number,
  ): RecordRow => {
    const row: RecordRow = { [recordId.field]: recordId.value };
    if (e.repeating) {
      row.redcap_repeat_instrument = e.instrument;
      row.redcap_repeat_instance = String(instance);
    }
    row[e.uidField] = entity._uid;
    for (const v of e.variables) {
      Object.assign(
        row,
        formatValue(
          v,
          entity.attributes[v.variableId],
          warnings,
          `${e.instrument}.${v.variableName}`,
        ),
      );
    }
    row[`${e.instrument}_complete`] = '2';
    return row;
  };

  for (const e of plan.entities) {
    if (e.entity === 'ego') {
      if (network.ego) rows.push(entityRow(e, network.ego));
      counts[e.instrument] = network.ego ? 1 : 0;
    } else if (e.entity === 'node') {
      const nodes = network.nodes.filter((n) => n.type === e.typeId);
      nodes.forEach((n, i) => {
        nodeIndex.set(n._uid, { instrument: e.instrument, instance: i + 1 });
        rows.push(entityRow(e, n, i + 1));
      });
      counts[e.instrument] = nodes.length;
    }
  }
  for (const e of plan.entities) {
    if (e.entity !== 'edge') continue;
    const edges = network.edges.filter((x) => x.type === e.typeId);
    edges.forEach((edge, i) => {
      const row = entityRow(e, edge, i + 1);
      const p = e.endpoints!;
      const from = nodeIndex.get(edge.from);
      const to = nodeIndex.get(edge.to);
      if (!from || !to)
        warnings.push(`edge ${edge._uid}: endpoint node missing`);
      row[p.from] = from ? String(from.instance) : '';
      row[p.to] = to ? String(to.instance) : '';
      row[p.fromType] = from?.instrument ?? '';
      row[p.toType] = to?.instrument ?? '';
      row[p.fromUid] = edge.from;
      row[p.toUid] = edge.to;
      rows.push(row);
    });
    counts[e.instrument] = edges.length;
  }
  // Summary fields on the ego row (written values, not REDCap calculations:
  // saveData only recalculates calcs triggered by the first imported row).
  const egoRow = rows.find((r) => !r.redcap_repeat_instrument);
  if (egoRow) {
    for (const c of plan.summary.nodeCounts)
      egoRow[c.field] = String(
        network.nodes.filter((n) => n.type === c.typeId).length,
      );
    for (const c of plan.summary.edgeCounts)
      egoRow[c.field] = String(
        network.edges.filter((x) => x.type === c.typeId).length,
      );
    for (const d of plan.summary.densities) {
      const nodeIds = new Set(
        network.nodes.filter((n) => n.type === d.nodeTypeId).map((n) => n._uid),
      );
      const pairs = new Set(
        network.edges
          .filter(
            (x) =>
              x.type === d.edgeTypeId &&
              nodeIds.has(x.from) &&
              nodeIds.has(x.to) &&
              x.from !== x.to,
          )
          .map((x) => [x.from, x.to].toSorted().join('|')),
      );
      const n = nodeIds.size;
      egoRow[d.field] =
        n < 2 ? '' : (pairs.size / ((n * (n - 1)) / 2)).toFixed(4);
    }
  }

  const unknownNodeTypes = new Set(
    network.nodes
      .map((n) => n.type)
      .filter((t) => !plan.entities.some((e) => e.typeId === t)),
  );
  for (const t of unknownNodeTypes)
    warnings.push(`node type ${t} is not in the codebook`);
  return { rows, counts, warnings };
}

export const perTypeInstruments: StorageDesign = {
  id: 'per-type-repeating-instruments',
  dictionary(protocol, ctx) {
    const plan = buildPlan(protocol, ctx);
    return {
      rows: planToDictionary(plan),
      repeatingForms: plan.repeatingForms,
      lossy: plan.lossy,
      fieldNames: plan.fieldNames,
      instrumentLabels: Object.fromEntries(
        plan.entities.map((e) => [
          e.instrument,
          e.entity === 'ego'
            ? 'Network Canvas: ego'
            : `Network Canvas ${e.entity}: ${e.typeName}`,
        ]),
      ),
    };
  },
  records(protocol, network, ctx) {
    return networkToRows(buildPlan(protocol, ctx), network, {
      field: ctx.recordIdField,
      value: ctx.record,
    });
  },
};
