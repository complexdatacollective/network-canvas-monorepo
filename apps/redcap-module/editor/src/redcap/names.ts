/*
 * Stable REDCap names and choice codes (StableNames in storageDesign.ts).
 *
 * A variable's or entity type's REDCap name part, and each option value's
 * choice code, is fixed the first time the editor saves it, and is never
 * changed or given to anything else afterwards:
 * - renaming a variable or type changes REDCap labels only;
 * - a variable that is deleted and created again with the same name gets a
 *   new field (its name part is retired with the deleted variable), so it
 *   never inherits the old variable's data;
 * - adding, removing or reordering options never changes the meaning of a
 *   stored code;
 * - a new name never clashes with one of the project's own fields;
 * - a REDCap field keeps the name that it was created with (`fields`), so
 *   deleting another variable or type never renames it.
 */
import {
  choiceKey,
  legacyChoiceCodes,
  nextChoiceCode,
  slug,
} from '../../../host/src/redcap/perTypeInstruments.ts';

export type Names = {
  variables: Record<string, string>;
  types: Record<string, string>;
  /** `ego`, `node:<typeId>`, `edge:<typeId>` for variables; `node`/`edge` for types. */
  scopes?: Record<string, string>;
  /** By variable id, then by option value as JSON. */
  codes?: Record<string, Record<string, string>>;
  /** REDCap field names by slot (StableNames.fields). */
  fields?: Record<string, string>;
};

type Option = { value: string | number | boolean };
type Variable = { name: string; type: string; options?: readonly Option[] };
type EntityDef = {
  name?: string;
  variables?: Readonly<Record<string, Variable>>;
};
type Codebook = {
  ego?: EntityDef;
  node?: Readonly<Record<string, EntityDef>>;
  edge?: Readonly<Record<string, EntityDef>>;
};

const isMap = (v: unknown): v is object =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/** The string entries of a map; PHP sends an empty map as `[]`. */
const stringMap = (v: unknown): Record<string, string> =>
  isMap(v)
    ? Object.fromEntries(
        Object.entries(v).filter(
          (entry): entry is [string, string] => typeof entry[1] === 'string',
        ),
      )
    : {};

/** A copy whose maps are plain objects (PHP sends an empty map as `[]`). */
export function normaliseNames(
  names: Partial<Names> | null | undefined,
): Names {
  const out: Names = {
    variables: stringMap(names?.variables),
    types: stringMap(names?.types),
    scopes: stringMap(names?.scopes),
    fields: stringMap(names?.fields),
  };
  if (names && 'codes' in names && names.codes !== undefined) {
    const codes: object = isMap(names.codes) ? names.codes : {};
    out.codes = Object.fromEntries(
      Object.entries(codes).map(([id, byValue]) => [id, stringMap(byValue)]),
    );
  }
  return out;
}

function eachEntity(cb: Codebook) {
  const out: {
    kind: 'ego' | 'node' | 'edge';
    typeId?: string;
    def: EntityDef;
  }[] = [];
  if (cb.ego) out.push({ kind: 'ego', def: cb.ego });
  for (const kind of ['node', 'edge'] as const)
    for (const [typeId, def] of Object.entries(cb[kind] ?? {}))
      out.push({ kind, typeId, def });
  return out;
}

/** Whether a variable or type of the protocol has no name part yet. */
export function needsNames(codebook: Codebook, names: Names): boolean {
  return eachEntity(codebook).some(
    (e) =>
      (e.typeId !== undefined && !names.types[e.typeId]) ||
      Object.keys(e.def.variables ?? {}).some((id) => !names.variables[id]),
  );
}

/** More candidates than any protocol can use up: a sign of a bug. */
const MAX_TRIES = 10_000;

/**
 * A candidate, or the candidate with `_2`, `_3`, … that passes `free`.
 * `significant` is how many leading characters `free` looks at (a type's
 * part is cut to 24 characters for its fields' prefix): the suffix is put
 * within them, so that each try checks different names.
 */
function firstFree(
  candidate: string,
  significant: number,
  free: (name: string) => boolean,
): string {
  let name = candidate;
  for (let n = 2; !free(name); n += 1) {
    if (n > MAX_TRIES)
      throw new Error(
        `no free REDCap name was found for "${candidate}" after ${MAX_TRIES} tries.`,
      );
    const suffix = `_${n}`;
    name = `${candidate.slice(0, significant - suffix.length).replace(/_+$/g, '')}${suffix}`;
  }
  return name;
}

/**
 * Gives every variable and entity type of the protocol that has no name part
 * one, and every option value that has no code a code. `projectFields` are
 * the project's own fields (live and draft): a new REDCap field name must not
 * be one of them. Name parts of deleted variables stay in `names`, so they are
 * never given again within the same entity (`scopes`).
 */
export function fixNames(
  codebook: Codebook,
  names: Names,
  projectFields: ReadonlySet<string>,
  legacyCodes: boolean,
): void {
  const entities = eachEntity(codebook);
  const scopes = (names.scopes ??= {});
  // Where the existing name parts are used (names saved before scopes were).
  for (const e of entities) {
    if (e.typeId !== undefined && names.types[e.typeId])
      scopes[e.typeId] ??= e.kind;
    for (const id of Object.keys(e.def.variables ?? {}))
      if (names.variables[id])
        scopes[id] ??= e.typeId ? `${e.kind}:${e.typeId}` : 'ego';
  }
  // A part whose scope is unknown (a variable deleted before scopes were
  // saved) is avoided in every scope.
  const usedIn = (
    map: Record<string, string>,
    scope: string,
    except: string,
  ): Set<string> =>
    new Set(
      Object.entries(map)
        .filter(
          ([id]) =>
            id !== except && (scopes[id] === undefined || scopes[id] === scope),
        )
        .map(([, part]) => part),
    );

  // Types first: their parts decide the variables' field prefix.
  for (const e of entities) {
    if (e.typeId === undefined || names.types[e.typeId]) continue;
    const used = usedIn(names.types, e.kind, e.typeId);
    const derived = (part: string) => {
      const prefix = slug(part, 24);
      const ends =
        e.kind === 'edge'
          ? ['uid', 'from', 'to', 'from_type', 'to_type', 'from_uid', 'to_uid']
          : ['uid'];
      return ends.map((end) => `${prefix}_${end}`);
    };
    // The checks look at the part's first 24 characters (the prefix of the
    // type's fields), so a suffix goes within them.
    names.types[e.typeId] = firstFree(
      slug(e.def.name ?? e.typeId, 40),
      24,
      (part) =>
        !used.has(part) && !derived(part).some((f) => projectFields.has(f)),
    );
    scopes[e.typeId] = e.kind;
  }
  for (const e of entities) {
    const scope = e.typeId ? `${e.kind}:${e.typeId}` : 'ego';
    const prefix = e.typeId
      ? slug(names.types[e.typeId] ?? e.def.name ?? e.typeId, 24)
      : 'ego';
    for (const [id, v] of Object.entries(e.def.variables ?? {})) {
      if (names.variables[id]) continue;
      const used = usedIn(names.variables, scope, id);
      const fields = (part: string) =>
        v.type === 'layout'
          ? [`${prefix}_${part}_x`, `${prefix}_${part}_y`]
          : [`${prefix}_${part}`];
      names.variables[id] = firstFree(
        slug(v.name, 60),
        60,
        (part) =>
          !used.has(part) && !fields(part).some((f) => projectFields.has(f)),
      );
      scopes[id] = scope;
    }
  }
  fixCodes(entities, names, legacyCodes);
}

function fixCodes(
  entities: ReturnType<typeof eachEntity>,
  names: Names,
  legacyCodes: boolean,
) {
  // Names saved before codes were: each variable keeps the codes that it
  // has always had in REDCap (the values, or positions 1..n), once.
  const legacy = legacyCodes && names.codes === undefined;
  const codes = (names.codes ??= {});
  for (const e of entities) {
    for (const [id, v] of Object.entries(e.def.variables ?? {})) {
      if (v.type !== 'ordinal' && v.type !== 'categorical') continue;
      const options = v.options ?? [];
      const map = (codes[id] ??= legacy ? legacyChoiceCodes(options) : {});
      for (const o of options) {
        const key = choiceKey(o.value);
        map[key] ??= nextChoiceCode(
          o.value,
          Object.values(map),
          v.type === 'categorical',
        );
      }
    }
  }
}

/**
 * Stores the field name of every slot that has none yet: the names that the
 * data dictionary generated with `names` gives REDCap's fields. A stored name
 * is never replaced. Returns whether anything was added.
 */
export function recordFieldNames(
  names: Names,
  fieldNames: Readonly<Record<string, string>> | undefined,
): boolean {
  const stored = (names.fields ??= {});
  let added = false;
  for (const [slot, field] of Object.entries(fieldNames ?? {})) {
    if (stored[slot] !== undefined) continue;
    stored[slot] = field;
    added = true;
  }
  return added;
}
