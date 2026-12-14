/*
 * The seam between the interview host and HOW a network is stored in REDCap.
 *
 * A storage design maps a protocol's codebook onto REDCap instruments and
 * fields. The host, the module's PHP save path and the survey flow only ever
 * talk to this interface, so a different design (one instrument per entity
 * kind, an EAV-style instrument, …) is swapped in by changing
 * `selectedDesign.ts` and nothing else.
 *
 * Contract every design must keep, because the PHP save path enforces it
 * without knowing the design:
 * - every instrument a design creates is named `nc_…` (the module refuses to
 *   write any other instrument, apart from its own host-instrument fields);
 * - record rows use REDCap's flat import shape: the project's record-id field,
 *   and `redcap_repeat_instrument` / `redcap_repeat_instance` for repeating
 *   instruments, with instances numbered 1..n without gaps (the module deletes
 *   instances above n left by an earlier save);
 * - every row carries every field of its instrument, blank when unanswered,
 *   because the module saves with overwriteBehavior "overwrite".
 */
import type { DictionaryRow, RowsResult } from './dictionary.ts';

type Localized = string | Readonly<Record<string, string>>;

type CodebookOption = {
  readonly value: string | number | boolean;
  readonly label?: Localized;
};

export type CodebookVariable = {
  readonly name: string;
  readonly type: string;
  readonly component?: string;
  readonly options?: readonly CodebookOption[];
  /** Read structurally: shapes differ by component. */
  readonly parameters?: Readonly<Record<string, unknown>>;
};

type EntityDefinition = {
  readonly name?: string;
  readonly variables?: Readonly<Record<string, CodebookVariable>>;
};

/** Structural view of a schema-9 protocol (local, so Node can load it). */
export type MappableProtocol = {
  readonly name?: string;
  readonly localization?: { readonly defaultLocale?: string };
  /** Stages, read structurally by designs that need them (see edgeNodeTypes). */
  readonly stages?: readonly unknown[];
  readonly codebook: {
    readonly ego?: EntityDefinition;
    readonly node?: Readonly<Record<string, EntityDefinition>>;
    readonly edge?: Readonly<Record<string, EntityDefinition>>;
  };
};

type Attributes = Readonly<Record<string, unknown>>;
type Entity = { readonly _uid: string; readonly attributes: Attributes };

/** Structural view of a session network (NcNetwork). */
export type MappableNetwork = {
  readonly ego?: Entity;
  readonly nodes: readonly (Entity & { readonly type: string })[];
  readonly edges: readonly (Entity & {
    readonly type: string;
    readonly from: string;
    readonly to: string;
  })[];
};

export type DesignContext = {
  /** Instrument that hosts the interview; its `nc_` fields are reserved. */
  readonly hostInstrument: string;
  /**
   * Name parts fixed when a variable or entity type was first created
   * (the protocol editor keeps them), by variable id and by type id. With
   * them, renaming a variable or type changes REDCap labels, not field or
   * instrument names. Without them names follow the codebook's names.
   */
  readonly names?: StableNames;
  /**
   * The project's own fields (not the module's). A new field is never given
   * one of their names. Fields with a stored name keep it.
   */
  readonly projectFields?: Iterable<string>;
};

export type StableNames = {
  readonly variables?: Readonly<Record<string, string>>;
  readonly types?: Readonly<Record<string, string>>;
  /**
   * Choice codes fixed when an option value first appears, by variable id and
   * then by the option value as JSON (`"a"`, `1`, `true`). Entries are never
   * removed, so adding, removing or reordering options never changes the
   * meaning of a stored code. A variable without an entry gets the codes
   * that this design always gave it (the value itself, or positions 1..n).
   */
  readonly codes?: Readonly<Record<string, Readonly<Record<string, string>>>>;
  /**
   * The REDCap field name of each field, by slot (`ego:uid`,
   * `node:<typeId>:uid`, `node:<typeId>:var:<variableId>`, …), stored the
   * first time the field is created. A design uses a stored name as it is and
   * never gives it to another slot, even after its own slot has gone, so a
   * field keeps its name (and its data) whatever else is added or deleted.
   * A slot without an entry gets a new name that is not in use.
   */
  readonly fields?: Readonly<Record<string, string>>;
  /**
   * Where each name part was used (`ego`, `node:<typeId>`, `edge:<typeId>`,
   * or `node`/`edge` for types). The protocol editor uses it to retire the
   * names of deleted variables; designs do not read it.
   */
  readonly scopes?: Readonly<Record<string, string>>;
};

export type DesignDictionary = {
  /** The design's own fields; host-instrument fields are added separately. */
  readonly rows: readonly DictionaryRow[];
  /** Repeating instruments and their record-home-page labels. */
  readonly repeatingForms: readonly {
    form_name: string;
    custom_form_label: string;
  }[];
  /** What the design cannot represent exactly (the network file keeps it). */
  readonly lossy: readonly string[];
  /**
   * The name that REDCap shows for each instrument that the design creates
   * (a data dictionary cannot set it: REDCap derives "Nc Ego" from "nc_ego").
   */
  readonly instrumentLabels?: Readonly<Record<string, string>>;
  /** The field name of each slot, to be stored (`StableNames.fields`). */
  readonly fieldNames?: Readonly<Record<string, string>>;
};

export type StorageDesign = {
  readonly id: string;
  dictionary(protocol: MappableProtocol, ctx: DesignContext): DesignDictionary;
  records(
    protocol: MappableProtocol,
    network: MappableNetwork,
    ctx: DesignContext & {
      readonly recordIdField: string;
      readonly record: string;
    },
  ): RowsResult;
};
