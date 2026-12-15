import type { z } from 'zod';

// NormalizedDesign (+ optional Wording) -> schema 9 protocol input
// (z.input<typeof CurrentProtocolSchema> in production), generated assets,
// a stage map (compiled index -> design stage or compiler-added stage) and a
// codebook source map. Deterministic and total on analyse() output.
import {
  createDefaultFinishSessionStage,
  type CurrentProtocolSchema,
  defaultFinishSessionText,
  fieldBlockMarkdown,
  headingMarkdown,
  PEDIGREE_DEFAULT_GENDER_IDENTITIES,
  PEDIGREE_RELATIONSHIP_KINDS,
  PEDIGREE_RELATIVES_NOT_RECORDED_OPTIONS,
  PEDIGREE_SEX_ASSIGNED_AT_BIRTH,
  type ProtocolObjectId,
  suppliedOptionLabels,
  withDefaultNodeLabel,
} from '@codaco/protocol-validation';
import { TESTING_MAPBOX_TOKEN } from '@codaco/shared-consts';

import type { GeneratedAsset, ProtocolSummary } from '../../shared/api.ts';
import type { NormalizedDesign, NStage } from './analyse.ts';
import { taskIntroductions } from './intros.ts';
import {
  assignCodebookIds,
  assignNestedObjectIds,
  assignOptionIds,
  sketchStageId,
  sketchVariableId,
} from './objectIds.ts';
import {
  type NAttribute,
  type DesignIssue,
  graphemes,
  humanise,
  localized,
  resolveCondition,
  SKETCH_LOCALE,
  slug,
  type ResolvedRule,
  SKETCH_LOCALIZATION,
  variableFor,
} from './rules.ts';
import type { Wording } from './schema.ts';
import { worldCountriesGeojson } from './world-countries.ts';

type Json = Record<string, unknown>;

const isObject = (v: unknown): v is Json => typeof v === 'object' && v !== null;

// A Narrative has no filter of its own: each view narrows the network
// for itself, so the design's one filter goes to every view.
const filterInPresets = (st: Json): Json => {
  const { filter, ...stage } = st;
  if (filter === undefined || !Array.isArray(stage.presets)) return st;
  return {
    ...stage,
    presets: stage.presets.map((preset: unknown) =>
      isObject(preset)
        ? { ...preset, filter: structuredClone(filter) }
        : preset,
    ),
  };
};

/**
 * What compile() emits: the INPUT side of the schema 9 protocol schema (before
 * zod's transforms and brands). The compiler assembles stages from plain
 * records keyed by the design, so the object is built as `Json` and asserted
 * to this type once, at the return. The type documents intent; it is not the
 * check. `validateProtocol` is, and build.ts always runs it.
 */
export type SketchProtocol = z.input<typeof CurrentProtocolSchema>;

export type { GeneratedAsset };
export type StageSource =
  | { designIndex: number; designId: string; kind: string }
  | {
      added:
        | 'researcher notes'
        | 'consent'
        | 'consent gate'
        | 'introduction'
        | 'finish';
    };
export type CompileResult = {
  protocol: SketchProtocol;
  assets: GeneratedAsset[];
  summary: ProtocolSummary;
  stageMap: StageSource[];
  /** protocol path prefix -> design location, for codebook paths */
  sourceMap: Map<string, string>;
};
export type CompileOptions = {
  /** Contents of the world-countries GeoJSON; defaults to the copy bundled with Sketch. Only read when a geospatial stage exists. */
  worldGeojson?: string;
  /** Defaults to TESTING_MAPBOX_TOKEN from @codaco/shared-consts. */
  mapboxToken?: string;
  now?: Date;
  /** issues from analyse(), listed on the researcher-notes screen */
  issues?: DesignIssue[];
  /** the design review's findings, listed on the researcher-notes screen */
  reviewNotes?: string[];
};

export const MAPBOX_ASSET_ID = 'mapbox-testing-token';
export const GEOJSON_ASSET_ID = 'world-countries-geojson';
const MAP_REGION_PRESETS: Record<
  string,
  { center: [number, number]; zoom: number }
> = {
  world: { center: [10, 25], zoom: 1.5 },
  europe: { center: [15, 52], zoom: 3 },
  africa: { center: [20, 2], zoom: 2.5 },
  asia: { center: [90, 30], zoom: 2.2 },
  middle_east: { center: [45, 28], zoom: 3.5 },
  north_america: { center: [-100, 45], zoom: 2.5 },
  south_america: { center: [-60, -15], zoom: 2.5 },
  oceania: { center: [140, -25], zoom: 2.8 },
};
const ICONS = {
  people: 'add-a-person',
  places: 'add-a-place',
  organisations: 'add-a-context',
  other: 'add-a-context',
} as const;
const SHAPES = ['circle', 'square', 'diamond'] as const;
const CONSENT: NAttribute = {
  id: 'consent',
  label: 'Consent',
  question: 'Do you agree to take part in this study?',
  kind: 'yes_no',
  options: ['Yes, I agree to take part', 'No, I do not want to take part'],
  optionScores: [],
  numberRange: [],
  required: true,
  builtin: 'consent',
};
/** The built-in name every node has. */
const nameAttribute = (question: string): NAttribute => ({
  id: 'name',
  label: 'Name',
  question,
  kind: 'text',
  options: [],
  optionScores: [],
  numberRange: [],
  required: true,
  builtin: 'name',
});
/** The text of a localized string Sketch wrote, in its one language. */
const textOf = (text: unknown): string =>
  String(
    isObject(text)
      ? (text[SKETCH_LOCALE] ?? Object.values(text)[0])
      : undefined,
  );

/**
 * Every localized string Sketch wrote under `from`, moved to `to`: Sketch
 * drafts in one language and labels it once the protocol is assembled.
 */
const relabel = (node: unknown, from: string, to: string): unknown => {
  if (Array.isArray(node)) return node.map((x) => relabel(x, from, to));
  if (!isObject(node)) return node;
  const keys = Object.keys(node);
  if (keys.length === 1 && keys[0] === from && typeof node[from] === 'string')
    return { [to]: node[from] };
  return Object.fromEntries(
    Object.entries(node).map(([k, v]) => [k, relabel(v, from, to)]),
  );
};

/** Whether Network Canvas supplies its own interface text in this language. */
const suppliesLanguage = (lang: string) =>
  defaultFinishSessionText(lang) !== undefined;

// Gender identity answers: Network Canvas supplies no labels for them, so
// Sketch writes them, in English.
const GENDER_IDENTITY_LABELS: Record<string, string> = {
  woman: 'Woman',
  man: 'Man',
  nonBinary: 'Non-binary',
  differentIdentity: 'A different identity',
  unknown: 'Don\u2019t know',
  preferNotToSay: 'Prefer not to say',
};

const INHERITANCE_NAMES: Record<string, string> = {
  autosomalDominant: 'autosomal dominant',
  autosomalRecessive: 'autosomal recessive',
  xLinkedDominant: 'X-linked dominant',
  xLinkedRecessive: 'X-linked recessive',
  yLinked: 'Y-linked',
  mitochondrial: 'mitochondrial',
  multifactorial: 'multifactorial',
  unknown: 'unknown',
};

export const DECLINED_TEXT =
  '# Thank you\n\nYou chose not to take part, so the interview has ended. Nothing more will be asked.';

const INFO_TITLES = {
  welcome: 'Welcome',
  instructions: 'Before you begin',
  transition: 'Next',
  closing: 'Thank you',
} as const;

const pick = (...xs: (string | undefined)[]) =>
  xs.find((x) => x && x.trim())?.trim() ?? '';

/**
 * The one text an Information screen shows: its title as the heading that
 * opens the page, then its words, which are markdown already, then any
 * `blocks` (each a markdown block of its own). Any part may be empty.
 */
const pageContent = (
  title: string,
  text: string,
  blocks: readonly string[] = [],
) =>
  localized(
    [title.trim() && headingMarkdown(title), text.trim(), ...blocks]
      .filter(Boolean)
      .join('\n\n'),
  );

/**
 * A form as schema 9 writes it: one document that places a block for each
 * of its fields, in order, below the heading and words that open it, when
 * it has them (only an Ego Form does). Each block names its field by the id
 * the compiler gave it; `assignNestedObjectIds` points it at the field's
 * final id.
 */
const formDocument = <F extends { id: string }>(
  fields: readonly F[],
  intro?: { title: string; text: string },
) => ({
  content: pageContent(
    intro?.title ?? '',
    intro?.text ?? '',
    fields.map((f) => fieldBlockMarkdown(f.id)),
  ),
  fields,
});

const qKey = (scope: string, id: string) =>
  scope === 'ego' ? `ego/${id}` : `${scope}/${id}`;

export const compile = (
  d: NormalizedDesign,
  wording: Wording | undefined,
  opts: CompileOptions,
): CompileResult => {
  const sourceMap = new Map<string, string>();
  const assets: GeneratedAsset[] = [];
  const assetManifest: Json = {};
  const placeholderNotes: string[] = [];

  // ---- wording overlay (only non-empty strings win) ------------------------------
  const W = {
    stage: new Map((wording?.stages ?? []).map((s) => [s.stageKey, s])),
    prompt: new Map((wording?.prompts ?? []).map((p) => [p.promptKey, p])),
    question: new Map(
      (wording?.questions ?? []).map((q) => [q.questionKey, q.text]),
    ),
  };
  const instruments = new Set(d.instrumentAttributes);
  const lang = d.language || SKETCH_LOCALE;
  const supplied = suppliesLanguage(lang);
  const L = supplied
    ? { defaultLocale: lang, locales: [lang] }
    : SKETCH_LOCALIZATION;

  // ---- codebook -------------------------------------------------------------------
  const takenKeys = new Set<string>();
  const keyOf = new Map<string, string>(); // "scope/attrId" -> record key
  const claim = (scope: string, attrId: string, prefix: string) => {
    // "<prefix>_<attr>", without doubling a prefix the model already wrote ("person_closeness" stays as is)
    const tail = attrId.replace('#', '_');
    const base =
      prefix === 'ego' || !tail.startsWith(`${prefix}_`)
        ? `${prefix}_${tail}`
        : tail;
    let k = base;
    for (let n = 2; takenKeys.has(k); n++) k = `${base}_${n}`;
    takenKeys.add(k);
    keyOf.set(`${scope}/${attrId}`, k);
    return k;
  };
  const key = (scope: string, attrId: string) =>
    keyOf.get(`${scope}/${attrId}`)!;
  const nodeKey = new Map<string, string>();
  const layoutKey = new Map<string, string>();
  const relKey = new Map<string, string>();
  const typeKeys = new Set<string>();
  const claimType = (id: string) => {
    let k = slug(id) || 'type';
    for (let n = 2; typeKeys.has(k); n++) k = `${slug(id)}_${n}`;
    typeKeys.add(k);
    return k;
  };
  d.nodeTypes.forEach((n) => nodeKey.set(n.id, claimType(n.id)));
  d.relationships.forEach((r) => relKey.set(r.id, claimType(r.id)));

  // "scope/attr" -> index of the first stage that asks it in a form. A
  // condition reads a yes_no as a form answer only once that form has run;
  // before then, a tag or highlight leaves "no" unset.
  const formFrom = new Map<string, number>();
  const askAt = (k: string, i: number) => {
    if (!formFrom.has(k)) formFrom.set(k, i);
  };
  d.stages.forEach((s, i) => {
    if (s.kind === 'egoForm')
      s.attributeIds.forEach((a) => askAt(`ego/${a}`, i));
    if (
      s.kind === 'alterForm' ||
      (s.kind === 'nameGenerator' && s.method === 'form')
    )
      s.attributeIds.forEach((a) => askAt(`node:${s.nodeTypeId}/${a}`, i));
    if (s.kind === 'relationshipForm')
      s.attributeIds.forEach((a) => askAt(`rel:${s.relationshipId}/${a}`, i));
    if (s.kind === 'familyPedigree')
      s.attributeIds.forEach((a) => askAt(`node:${s.nodeTypeId}/${a}`, i));
    if (s.kind === 'networkComposer') {
      s.attributeIds.forEach((a) => askAt(`node:${s.nodeTypeId}/${a}`, i));
      s.relationships.forEach((e) =>
        e.attributeIds.forEach((a) => askAt(`rel:${e.relationshipId}/${a}`, i)),
      );
    }
  });
  if (d.includeConsent) formFrom.set('ego/consent', -1);
  const askedInForm = { has: (k: string) => formFrom.has(k) };
  const askedBefore = (k: string, s: NStage) =>
    (formFrom.get(k) ?? Infinity) < d.stages.indexOf(s);
  const needsLayout = new Set(
    d.stages
      .filter(
        (s) =>
          s.kind === 'sociogram' ||
          s.kind === 'narrative' ||
          s.kind === 'networkComposer',
      )
      .map((s) => (s as { nodeTypeId: string }).nodeTypeId),
  );
  const otherFor = new Set<string>(); // "node:t/attr" with an Other bin
  for (const s of d.stages)
    if (s.kind === 'bins')
      s.prompts.forEach(
        (p) =>
          p.allowOther && otherFor.add(`node:${s.nodeTypeId}/${p.attributeId}`),
      );

  // node types a family pedigree creates: the stage owns their structural
  // attributes and one family edge type between them
  const pedigrees = d.stages.filter(
    (s): s is Extract<NStage, { kind: 'familyPedigree' }> =>
      s.kind === 'familyPedigree',
  );
  const pedigreeOf = new Map(pedigrees.map((s) => [s.nodeTypeId, s]));
  const pedigreeVars = new Map<
    string,
    { sex: string; gender: string; ego: string; notRecorded: string }
  >();
  const familyEdge = { key: '', kind: '', carrier: '', current: '' };
  const option = (
    set: 'pedigreeSexAssignedAtBirth' | 'pedigreeRelationship',
    value: string,
  ) => ({ value, label: suppliedOptionLabels(set, value, L) });

  const codebook: Json = {};
  const egoList = d.includeConsent
    ? [CONSENT, ...d.egoAttributes]
    : d.egoAttributes;
  if (egoList.length) {
    const vars: Json = {};
    for (const a of egoList) {
      const k = claim('ego', a.id, 'ego');
      vars[k] = variableFor(a, a.id, askedInForm.has(`ego/${a.id}`));
      sourceMap.set(
        `codebook.ego.variables.${k}`,
        a.builtin ? 'the built-in consent question' : `egoAttributes "${a.id}"`,
      );
    }
    codebook.ego = { variables: vars };
  }
  if (d.nodeTypes.length) {
    const nodes: Json = {};
    d.nodeTypes.forEach((n, i) => {
      const scope = `node:${n.id}`;
      const tk = nodeKey.get(n.id)!;
      const vars: Json = {};
      // A relative's name is optional: the participant may not know it.
      vars[claim(scope, 'name', tk)] = pedigreeOf.has(n.id)
        ? { name: 'name', type: 'text', component: 'Text' }
        : variableFor(nameAttribute(n.nameQuestion), 'name', true);
      // every declared id up front, so a generated `<id>_other` never takes one
      const names = new Set(['name', ...n.attributes.map((a) => a.id)]);
      for (const a of n.attributes) {
        const k = claim(scope, a.id, tk);
        vars[k] = variableFor(a, a.id, askedInForm.has(`${scope}/${a.id}`));
        sourceMap.set(
          `codebook.node.${tk}.variables.${k}`,
          `nodeTypes "${n.id}" attribute "${a.id}"`,
        );
        if (otherFor.has(`${scope}/${a.id}`)) {
          let nm = `${a.id}_other`;
          for (let m = 2; names.has(nm); m++) nm = `${a.id}_other_${m}`;
          names.add(nm);
          vars[claim(scope, `${a.id}#other`, tk)] = {
            name: nm,
            type: 'text',
            component: 'Text',
          };
        }
      }
      const pedigree = pedigreeOf.get(n.id);
      if (pedigree) {
        const own = (id: string, variable: Json) => {
          let nm = id;
          for (let m = 2; names.has(nm); m++) nm = `${id}_${m}`;
          names.add(nm);
          // the name is unique among the type's attributes, so it is a key too
          const k = claim(scope, nm, tk);
          vars[k] = { name: nm, ...variable };
          sourceMap.set(
            `codebook.node.${tk}.variables.${k}`,
            `the family pedigree "${pedigree.id}"`,
          );
          return k;
        };
        pedigreeVars.set(n.id, {
          sex: own('sex_assigned_at_birth', {
            type: 'categorical',
            options: PEDIGREE_SEX_ASSIGNED_AT_BIRTH.map((v) =>
              option('pedigreeSexAssignedAtBirth', v),
            ),
          }),
          gender: pedigree.askGenderIdentity
            ? own('gender_identity', {
                type: 'categorical',
                options: PEDIGREE_DEFAULT_GENDER_IDENTITIES.map((g) => ({
                  value: g.value,
                  label: localized(GENDER_IDENTITY_LABELS[g.value] ?? g.value),
                })),
              })
            : '',
          ego: own('is_participant', { type: 'boolean' }),
          notRecorded:
            pedigree.completeness === 'none'
              ? ''
              : own('relatives_not_recorded', {
                  type: 'categorical',
                  options: PEDIGREE_RELATIVES_NOT_RECORDED_OPTIONS.map((o) => ({
                    value: o.value,
                    label: localized(o.label),
                  })),
                }),
        });
      }
      // Every node type has the default Label, which shows the node's name.
      nodes[tk] = withDefaultNodeLabel({
        name: n.singular,
        icon: ICONS[n.represents],
        color: `node-color-seq-${(i % 8) + 1}`,
        shape: { default: SHAPES[i % 3] },
        variables: vars,
      });
      sourceMap.set(`codebook.node.${tk}`, `nodeTypes "${n.id}"`);
    });
    codebook.node = nodes;
    // One layout per placed node type. A layout's name, and the _x and _y
    // columns its positions export to, must clash with no node attribute.
    const takenNames = new Set<string>();
    for (const t of Object.values(nodes))
      if (isObject(t) && isObject(t.variables))
        for (const v of Object.values(t.variables))
          if (isObject(v) && typeof v.name === 'string')
            takenNames.add(v.name.toLowerCase());
    const clashes = (nm: string) =>
      [nm, `${nm}_x`, `${nm}_y`].some((c) => takenNames.has(c));
    const layouts: Json = {};
    for (const n of d.nodeTypes) {
      if (!needsLayout.has(n.id)) continue;
      const lk = `layout_${nodeKey.get(n.id)!}`;
      let nm = lk;
      for (let m = 2; clashes(nm); m++) nm = `${lk}_${m}`;
      takenNames.add(nm);
      layoutKey.set(n.id, lk);
      layouts[lk] = { name: nm };
      sourceMap.set(`codebook.layouts.${lk}`, `nodeTypes "${n.id}"`);
    }
    if (Object.keys(layouts).length) codebook.layouts = layouts;
  }
  const edges: Json = {};
  if (d.relationships.length) {
    d.relationships.forEach((r, i) => {
      const scope = `rel:${r.id}`;
      const tk = relKey.get(r.id)!;
      const vars: Json = {};
      for (const a of r.attributes) {
        const k = claim(scope, a.id, tk);
        vars[k] = variableFor(a, a.id, askedInForm.has(`${scope}/${a.id}`));
        sourceMap.set(
          `codebook.edge.${tk}.variables.${k}`,
          `relationships "${r.id}" attribute "${a.id}"`,
        );
      }
      edges[tk] = {
        name: r.name,
        color: `edge-color-seq-${(i % 8) + 1}`,
        ...(Object.keys(vars).length ? { variables: vars } : {}),
      };
      sourceMap.set(`codebook.edge.${tk}`, `relationships "${r.id}"`);
    });
  }
  // One family edge type serves every pedigree: Sketch has one per study.
  if (pedigrees.length) {
    const takenNames = new Set([
      ...d.nodeTypes.map((n) => n.singular),
      ...d.relationships.map((r) => r.name),
    ]);
    let name = 'Family relationship';
    for (let m = 2; takenNames.has(name); m++)
      name = `Family relationship ${m}`;
    familyEdge.key = claimType('family');
    const scope = 'rel:#family';
    familyEdge.kind = claim(scope, 'relationship_kind', familyEdge.key);
    familyEdge.carrier = claim(scope, 'gestational_carrier', familyEdge.key);
    familyEdge.current = claim(scope, 'current_partner', familyEdge.key);
    edges[familyEdge.key] = {
      name,
      color: `edge-color-seq-${(d.relationships.length % 8) + 1}`,
      variables: {
        [familyEdge.kind]: {
          name: 'relationship_kind',
          type: 'categorical',
          options: PEDIGREE_RELATIONSHIP_KINDS.map((v) =>
            option('pedigreeRelationship', v),
          ),
        },
        [familyEdge.carrier]: {
          name: 'gestational_carrier',
          type: 'boolean',
        },
        [familyEdge.current]: { name: 'current_partner', type: 'boolean' },
      },
    };
    sourceMap.set(
      `codebook.edge.${familyEdge.key}`,
      'the family pedigree (family relationships)',
    );
  }
  if (Object.keys(edges).length) codebook.edge = edges;

  // ---- rules ------------------------------------------------------------------------
  const attrIn = (scope: string, id: string): NAttribute | undefined => {
    if (id === 'name' && scope.startsWith('node:'))
      return nameAttribute(
        d.nodeTypes.find((n) => `node:${n.id}` === scope)?.nameQuestion ?? '',
      );
    const list =
      scope === 'ego'
        ? egoList
        : scope.startsWith('node:')
          ? d.nodeTypes.find((n) => `node:${n.id}` === scope)?.attributes
          : d.relationships.find((r) => `rel:${r.id}` === scope)?.attributes;
    return list?.find((a) => a.id === id);
  };
  let ruleCounter = 0;
  const toRule = (r: ResolvedRule): Json => {
    const scope =
      r.entity === 'ego'
        ? 'ego'
        : r.entity === 'node'
          ? `node:${r.typeId}`
          : `rel:${r.typeId}`;
    const options: Json = {};
    if (r.entity !== 'ego')
      options.type =
        r.entity === 'node' ? nodeKey.get(r.typeId) : relKey.get(r.typeId);
    if (r.attributeId) options.attribute = key(scope, r.attributeId);
    options.operator = r.operator;
    if (r.value !== undefined) options.value = r.value;
    return { id: `rule_${++ruleCounter}`, type: r.entity, options };
  };
  const filterOf = (rules: Json[], match: 'all' | 'any'): Json =>
    rules.length > 1
      ? { join: match === 'any' ? 'OR' : 'AND', rules }
      : { rules };
  const nodeFilter = (s: NStage): Json | undefined => {
    if (!('filter' in s) || !s.filter.conditions.length) return undefined;
    const t = (s as { nodeTypeId: string }).nodeTypeId;
    const rules = s.filter.conditions
      .map((c) =>
        resolveCondition(
          'node',
          t,
          attrIn(`node:${t}`, c.attributeId),
          c.attributeId,
          c.operator,
          c.value,
          askedBefore(`node:${t}/${c.attributeId}`, s),
        ),
      )
      .filter((r): r is ResolvedRule => typeof r !== 'string')
      .map(toRule);
    return rules.length ? filterOf(rules, s.filter.match) : undefined;
  };
  // A family pedigree's nodes include the participant, whom later stages
  // about the family do not ask about.
  const notParticipant = (t: string): Json | undefined => {
    const ego = pedigreeVars.get(t)?.ego;
    return ego
      ? {
          id: `rule_${++ruleCounter}`,
          type: 'node',
          options: {
            type: nodeKey.get(t),
            attribute: ego,
            operator: 'NOT',
            value: true,
          },
        }
      : undefined;
  };

  // skip logic, including the mechanical auto-skip for stages whose nodes / ties may not exist
  const guaranteed = new Set<string>();
  const skipFor = (s: NStage): Json | undefined => {
    const sk = s.skipLogic;
    const rules = sk.conditions
      .map((c) => {
        const entity =
          c.about === 'participant'
            ? 'ego'
            : c.about === 'nodes'
              ? 'node'
              : 'edge';
        const scope =
          entity === 'ego'
            ? 'ego'
            : entity === 'node'
              ? `node:${c.typeId}`
              : `rel:${c.typeId}`;
        return resolveCondition(
          entity,
          c.typeId,
          c.attributeId ? attrIn(scope, c.attributeId) : undefined,
          c.attributeId,
          c.operator,
          c.value,
          askedBefore(`${scope}/${c.attributeId}`, s),
        );
      })
      .filter((r): r is ResolvedRule => typeof r !== 'string')
      .map(toRule);
    const ending = endingStageId.get(s.id);
    const destination =
      sk.whenSkipped === 'end_interview'
        ? {
            destination: ending
              ? { type: 'stage', stageId: ending }
              : { type: 'finish' },
          }
        : {};
    // auto-skip: nothing to show when no node of the type (or no tie) exists
    const nodeType =
      'nodeTypeId' in s &&
      s.kind !== 'nameGenerator' &&
      s.kind !== 'networkComposer' &&
      // the pedigree creates its nodes, starting with the participant
      s.kind !== 'familyPedigree'
        ? s.nodeTypeId
        : '';
    const absentRule: ResolvedRule | undefined =
      nodeType && !guaranteed.has(nodeType)
        ? {
            entity: 'node',
            typeId: nodeType,
            attributeId: '',
            operator: 'NOT_EXISTS',
          }
        : s.kind === 'relationshipForm'
          ? {
              entity: 'edge',
              typeId: s.relationshipId,
              attributeId: '',
              operator: 'NOT_EXISTS',
            }
          : undefined;
    // The auto-skip only ever falls through to the next stage, so it is never merged
    // into a skip that ends the interview.
    const usesAbsent =
      absentRule &&
      (sk.mode === 'always_show' ||
        (sk.mode === 'skip_if' &&
          sk.whenSkipped !== 'end_interview' &&
          (sk.match === 'any' || rules.length === 1)));
    const absent = usesAbsent ? toRule(absentRule) : undefined;
    if (sk.mode === 'always_show')
      return absent
        ? { action: 'SKIP', filter: { rules: [absent] } }
        : undefined;
    if (sk.mode === 'skip_if' && absent)
      return {
        action: 'SKIP',
        filter: { join: 'OR', rules: [...rules, absent] },
        ...destination,
      };
    // show_only_if gets the same guard as a further "and they exist" condition
    if (
      sk.mode === 'show_only_if' &&
      absentRule &&
      sk.whenSkipped !== 'end_interview' &&
      (sk.match === 'all' || rules.length <= 1)
    )
      return {
        action: 'SHOW',
        filter: {
          join: 'AND',
          rules: [...rules, toRule({ ...absentRule, operator: 'EXISTS' })],
        },
      };
    return {
      action: sk.mode === 'skip_if' ? 'SKIP' : 'SHOW',
      filter: filterOf(rules, sk.match),
      ...destination,
    };
  };

  // ---- stages -----------------------------------------------------------------------
  const stages: Json[] = [];
  const stageMap: StageSource[] = [];
  const stageIds = new Set<string>();
  const sid = (id: string) => {
    let x = id;
    for (let n = 2; stageIds.has(x); n++) x = `${id}_${n}`;
    stageIds.add(x);
    return sketchStageId(x);
  };
  // Endings are reserved first: skip logic and the consent gate point at them.
  const endingStageId = new Map<string, ProtocolObjectId>();
  const earlyEndings = d.endings.map((e) => {
    const stageId = sid(`ending_${e.id}`);
    for (const from of e.fromStageIds) endingStageId.set(from, stageId);
    return { ...e, stageId };
  });
  const declinedStageId = d.includeConsent ? sid('consent_declined') : '';
  const label = (designId: string, fallback: string) =>
    graphemes(pick(W.stage.get(designId)?.label, fallback) || 'Stage', 50);
  // Only an Ego Form opens its form with a heading and words.
  const intro = (designId: string, title: string, text: string) => ({
    title: pick(W.stage.get(designId)?.title, title),
    text: pick(W.stage.get(designId)?.text, text),
  });
  const field = (scope: string, attrId: string) => {
    const a = attrIn(scope, attrId)!;
    const qk = a.builtin === 'consent' ? 'consent' : qKey(scope, attrId);
    // validated instruments keep the design's exact wording
    const polished = instruments.has(`${scope}/${attrId}`)
      ? ''
      : W.question.get(qk);
    return {
      id: `field-${key(scope, attrId)}`,
      variable: key(scope, attrId),
      prompt: localized(pick(polished, a.question, a.label)),
    };
  };
  const prompt = (designId: string, i: number, draft: string) =>
    localized(pick(W.prompt.get(`${designId}/p${i + 1}`)?.text, draft));
  const nodeSubject = (t: string) => ({
    entity: 'node',
    types: [nodeKey.get(t)],
  });
  const relName = (id: string) =>
    d.relationships.find((r) => r.id === id)!.name;
  // ties created so far, with the node type they were drawn between: a map
  // shows only the ties between the people on it
  const createdRels: { ek: string; t: string }[] = [];
  const created = (ek: string, t: string) => {
    if (!createdRels.some((r) => r.ek === ek && r.t === t))
      createdRels.push({ ek, t });
  };
  const createdFor = (t: string) =>
    createdRels.filter((r) => r.t === t).map((r) => r.ek);
  const namedBefore = new Set<string>();
  // design id of each family pedigree -> its compiled stage id
  const pedigreeStageId = new Map<string, string>();
  const inheritanceNotes: string[] = [];
  const lastSociogramAuto = new Map<string, boolean>();
  let ordColor = 0;

  // consent placement: after an opening welcome screen that always shows,
  // else first, so no skip logic can end the interview before consent
  const opening = d.stages[0];
  const consentAfter = d.includeConsent
    ? opening?.kind === 'information' &&
      opening.role === 'welcome' &&
      opening.skipLogic.mode === 'always_show'
      ? 0
      : -1
    : null;
  let gatePending = false;
  const intros = taskIntroductions(d);
  const push = (stage: Json, src: StageSource) => {
    // an Information screen before the first stage of a new kind of task,
    // shown exactly when that stage is
    const introFor = 'designId' in src ? intros.get(src.designId) : undefined;
    if (introFor && 'designId' in src) {
      intros.delete(src.designId);
      const w = W.stage.get(`${src.designId}/intro`);
      push(
        {
          id: sid(`${src.designId}_intro`),
          type: 'Information',
          label: localized(
            graphemes(`${textOf(stage.label)} (introduction)`, 50),
          ),
          ...(stage.skipLogic
            ? { skipLogic: structuredClone(stage.skipLogic) }
            : {}),
          content: pageContent(
            pick(w?.title, introFor.title),
            pick(w?.text, introFor.text),
          ),
        },
        { added: 'introduction' },
      );
    }
    if (gatePending) {
      const gate = {
        action: 'SKIP',
        filter: {
          rules: [
            toRule({
              entity: 'ego',
              typeId: '',
              attributeId: 'consent',
              operator: 'EXACTLY',
              value: false,
            }),
          ],
        },
        destination: { type: 'stage', stageId: declinedStageId },
      };
      if (stage.skipLogic) {
        // a stage holds one skipLogic: carry the gate on a short screen
        const w = W.stage.get('consent_given');
        stages.push({
          id: sid('consent_given'),
          type: 'Information',
          label: localized('Consent given'),
          skipLogic: gate,
          content: pageContent(
            pick(w?.title, 'Thank you'),
            pick(w?.text, "Thank you for agreeing to take part. Let's begin."),
          ),
        });
        stageMap.push({ added: 'consent gate' });
      } else stage.skipLogic = gate;
      gatePending = false;
    }
    stages.push(stage);
    stageMap.push(src);
  };
  const emitConsent = () => {
    push(
      {
        id: sid('consent'),
        type: 'EgoForm',
        label: localized(label('consent', 'Consent')),
        form: formDocument(
          [field('ego', 'consent')],
          intro(
            'consent',
            'Taking part',
            d.consentText ||
              'Please read the information about this study before deciding whether to take part.',
          ),
        ),
      },
      { added: 'consent' },
    );
    gatePending = true;
  };
  if (consentAfter === -1) emitConsent();

  d.stages.forEach((s, idx) => {
    const src: StageSource = {
      designIndex: s.rawIndex,
      designId: s.id,
      kind: s.kind,
    };
    const base = (
      id: string,
      type: string,
      lbl: string,
    ): Json & { id: string } => {
      const st: Json & { id: string } = {
        id: sid(id),
        type,
        label: localized(lbl),
      };
      if (s.interviewerNote) st.interviewScript = s.interviewerNote;
      const sk = skipFor(s);
      if (sk) st.skipLogic = sk;
      return st;
    };
    const scope = 'nodeTypeId' in s ? `node:${s.nodeTypeId}` : '';
    const nt =
      'nodeTypeId' in s
        ? d.nodeTypes.find((n) => n.id === s.nodeTypeId)!
        : undefined;
    const withFilter = (st: Json) => {
      const f = nodeFilter(s);
      const others =
        'nodeTypeId' in s ? notParticipant(s.nodeTypeId) : undefined;
      // An "any" filter cannot also require "not the participant": one
      // filter has one join. It keeps the design's filter.
      if (others && f?.join !== 'OR')
        st.filter = {
          ...(f ? { join: 'AND' } : {}),
          rules: [others, ...(Array.isArray(f?.rules) ? f.rules : [])],
        };
      else if (f) st.filter = f;
      return st;
    };
    switch (s.kind) {
      case 'information': {
        const w = W.stage.get(s.id);
        const content = pick(w?.text, s.content);
        push(
          {
            ...base(s.id, 'Information', label(s.id, humanise(s.id))),
            content: pageContent(pick(w?.title, INFO_TITLES[s.role]), content),
          },
          src,
        );
        break;
      }
      case 'egoForm':
        push(
          {
            ...base(s.id, 'EgoForm', label(s.id, humanise(s.id))),
            form: formDocument(
              s.attributeIds.map((a) => field('ego', a)),
              intro(
                s.id,
                'About you',
                'Please answer the following questions about yourself.',
              ),
            ),
          },
          src,
        );
        break;
      case 'alterForm':
        push(
          withFilter({
            ...base(s.id, 'AlterForm', label(s.id, humanise(s.id))),
            subject: nodeSubject(s.nodeTypeId),
            form: formDocument(s.attributeIds.map((a) => field(scope, a))),
          }),
          src,
        );
        break;
      case 'relationshipForm': {
        const r = d.relationships.find((x) => x.id === s.relationshipId)!;
        push(
          {
            ...base(s.id, 'AlterEdgeForm', label(s.id, humanise(s.id))),
            subject: { entity: 'edge', type: relKey.get(r.id) },
            form: formDocument(
              s.attributeIds.map((a) => field(`rel:${r.id}`, a)),
            ),
          },
          src,
        );
        break;
      }
      case 'nameGenerator': {
        const n = nt!;
        const nameKey = key(scope, 'name');
        const prompts = s.prompts.map((p, i) => ({
          id: `p${i + 1}`,
          text: prompt(s.id, i, p.text),
          ...(p.tagAttributeId
            ? {
                additionalAttributes: [
                  {
                    id: 'tag',
                    variable: key(scope, p.tagAttributeId),
                    value: true,
                  },
                ],
              }
            : {}),
        }));
        const behaviours: Json = {};
        if (s.minNodes > 0) behaviours.minNodes = s.minNodes;
        if (s.maxNodes > 0) behaviours.maxNodes = s.maxNodes;
        const common: Json = {
          subject: nodeSubject(n.id),
          prompts,
          ...(Object.keys(behaviours).length ? { behaviours } : {}),
        };
        // An earlier generator named this type, or an earlier prompt here did: either way
        // the people already named are off screen and (with the unique name rule) cannot
        // be retyped, so they must be draggable from a panel.
        const panels =
          (namedBefore.has(n.id) || s.prompts.length > 1) &&
          s.method !== 'roster'
            ? {
                panels: [
                  {
                    id: 'existing',
                    title: localized('Already mentioned'),
                    dataSource: 'existing',
                  },
                ],
              }
            : {};
        const stageLabel = label(s.id, humanise(s.id));
        const st = base(s.id, '', stageLabel);
        if (s.method === 'quick_add')
          push(
            {
              ...st,
              type: 'NameGeneratorQuickAdd',
              ...common,
              quickAdd: nameKey,
              ...panels,
            },
            src,
          );
        else if (s.method === 'form') {
          const w = W.stage.get(s.id);
          push(
            {
              ...st,
              type: 'NameGenerator',
              ...common,
              form: {
                title: localized(
                  pick(w?.title, `Add a ${n.singular.toLowerCase()}`),
                ),
                ...formDocument([
                  {
                    id: `field-${nameKey}`,
                    variable: nameKey,
                    prompt: localized(
                      pick(W.question.get(`${scope}/name`), n.nameQuestion),
                    ),
                  },
                  ...s.attributeIds.map((a) => field(scope, a)),
                ]),
              },
              ...panels,
            },
            src,
          );
        } else {
          const assetId = `${s.id}_roster`;
          // The file's headings are the names of the type's attributes, and
          // the column mapping stores each column in the attribute of that
          // name; the interview keeps no other column. It names the
          // attributes by their keys, which the codebook ids replace once the
          // protocol is built (`assignCodebookIds`).
          const nameColumn = 'name';
          const cols = [nameColumn, ...s.attributeIds];
          const columnMapping = cols.map((column) => ({
            column,
            variable: key(scope, column),
          }));
          // The card, sort and search settings name the mapped attributes by
          // their ids. The codebook ids do not replace what these settings
          // name, so they are written with the ids the keys will be given.
          const idOf = (attributeId: string) =>
            sketchVariableId(key(scope, attributeId));
          // at least as many rows as the stage requires the participant to pick
          const rowCount = Math.max(12, s.minNodes);
          const rows = Array.from({ length: rowCount }, (_, i) => [
            `${n.singular} ${String(i + 1).padStart(2, '0')}`,
            ...s.attributeIds.map((aid) => {
              const a = attrIn(scope, aid)!;
              return a.kind === 'number'
                ? String(
                    a.numberRange.length
                      ? Math.min(a.numberRange[1]!, a.numberRange[0]! + i)
                      : i + 1,
                  )
                : a.kind === 'yes_no'
                  ? String(i % 2 === 0)
                  : `Example ${a.label.toLowerCase()} ${(i % 3) + 1}`;
            }),
          ]);
          const csv = `${[cols, ...rows].map((r) => r.map((c) => (/[",\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(',')).join('\n')}\n`;
          assets.push({
            id: assetId,
            name: `${assetId}.csv`,
            mimeType: 'text/csv',
            content: csv,
          });
          assetManifest[assetId] = {
            id: assetId,
            type: 'network',
            // Architect picks the parser from this name's extension.
            name: `${n.plural} list (PLACEHOLDER, replace before fielding).csv`,
            source: `${assetId}.csv`,
          };
          placeholderNotes.push(
            `**Placeholder roster.** Stage "${stageLabel}" picks ${n.plural.toLowerCase()} from a generated list of ${rowCount} example rows (${assetId}.csv). Replace it in Architect with your real list before fielding, keeping the column headers: ${cols.join(', ')}.`,
          );
          push(
            {
              ...st,
              type: 'NameGeneratorRoster',
              ...common,
              dataSource: assetId,
              columnMapping,
              ...(s.attributeIds.length
                ? {
                    cardOptions: {
                      additionalProperties: s.attributeIds.map((a) => ({
                        id: a,
                        label: localized(attrIn(scope, a)!.label),
                        variable: idOf(a),
                      })),
                    },
                  }
                : {}),
              sortOptions: {
                sortOrder: [
                  { id: 'name', property: idOf(nameColumn), direction: 'asc' },
                ],
                sortableProperties: [
                  {
                    id: 'name',
                    label: localized('Name'),
                    variable: idOf(nameColumn),
                  },
                ],
              },
              searchOptions: {
                fuzziness: 0.5,
                matchProperties: [idOf(nameColumn)],
              },
            },
            src,
          );
        }
        namedBefore.add(n.id);
        if (s.skipLogic.mode === 'always_show' && s.minNodes >= 1)
          guaranteed.add(n.id);
        break;
      }
      case 'sociogram': {
        // Only people already on the map can be connected or highlighted.
        // A map with a position prompt stays manual, so that the positions
        // record where the participant put people, and its position prompts
        // are moved first. A map without one is laid out automatically.
        const automaticLayout = !s.prompts.some((p) => p.task === 'position');
        lastSociogramAuto.set(s.nodeTypeId, automaticLayout);
        const numbered = s.prompts.map((p, i) => ({ p, i }));
        const ordered = [
          ...numbered.filter(({ p }) => p.task === 'position'),
          ...numbered.filter(({ p }) => p.task !== 'position'),
        ];
        const prompts = ordered.map(({ p, i }) => {
          const id = `p${i + 1}`;
          const out: Json = { id, text: prompt(s.id, i, p.text) };
          if (p.task === 'connect') {
            const ek = relKey.get(p.relationshipId)!;
            created(ek, s.nodeTypeId);
            // only the type being drawn: other types on screen while
            // drawing are easily mistaken for the one being created
            out.edges = { create: ek, display: [ek] };
          } else if (createdFor(s.nodeTypeId).length)
            out.edges = { display: createdFor(s.nodeTypeId) };
          if (p.task === 'highlight')
            out.highlight = [
              {
                id: `${id}-highlight`,
                type: nodeKey.get(s.nodeTypeId),
                variable: key(scope, p.attributeId),
              },
            ];
          return out;
        });
        push(
          withFilter({
            ...base(s.id, 'Sociogram', label(s.id, humanise(s.id))),
            subject: nodeSubject(s.nodeTypeId),
            layout: layoutKey.get(s.nodeTypeId)!,
            background: { concentricCircles: 4, skewedTowardCenter: true },
            behaviours: { automaticLayout },
            prompts,
          }),
          src,
        );
        break;
      }
      case 'networkComposer': {
        const composerField = (sc: string, a: string) => {
          const f = field(sc, a);
          return {
            id: f.id,
            variable: f.variable,
            component: variableFor(attrIn(sc, a)!, a, true).component,
            label: f.prompt,
          };
        };
        for (const e of s.relationships) {
          const ek = relKey.get(e.relationshipId)!;
          created(ek, s.nodeTypeId);
        }
        // The participant can switch the composer's layout to manual and
        // arrange people themselves, so a following narrative keeps positions.
        lastSociogramAuto.set(s.nodeTypeId, false);
        namedBefore.add(s.nodeTypeId);
        push(
          {
            ...base(s.id, 'NetworkComposer', label(s.id, humanise(s.id))),
            layout: layoutKey.get(s.nodeTypeId)!,
            nodes: [
              {
                id: 'node1',
                subject: { entity: 'node', type: nodeKey.get(s.nodeTypeId) },
                // the toolbar's add button names the type
                label: localized(
                  d.nodeTypes.find((n) => n.id === s.nodeTypeId)!.singular,
                ),
                quickAdd: key(scope, 'name'),
                ...(s.attributeIds.length
                  ? {
                      form: {
                        fields: s.attributeIds.map((a) =>
                          composerField(scope, a),
                        ),
                      },
                    }
                  : {}),
              },
            ],
            ...(s.groupAttributeId
              ? { convexHullVariable: key(scope, s.groupAttributeId) }
              : {}),
            background: { concentricCircles: 4, skewedTowardCenter: true },
            behaviours: { automaticLayout: true },
            ...(s.relationships.length
              ? {
                  edges: s.relationships.map((e, i) => ({
                    id: `edge${i + 1}`,
                    subject: {
                      entity: 'edge',
                      type: relKey.get(e.relationshipId),
                    },
                    // the toolbar names each relationship
                    label: localized(relName(e.relationshipId)),
                    ...(e.attributeIds.length
                      ? {
                          form: {
                            fields: e.attributeIds.map((a) =>
                              composerField(`rel:${e.relationshipId}`, a),
                            ),
                          },
                        }
                      : {}),
                  })),
                }
              : {}),
          },
          src,
        );
        break;
      }
      case 'narrative':
        push(
          filterInPresets(
            withFilter({
              ...base(s.id, 'Narrative', label(s.id, humanise(s.id))),
              subject: nodeSubject(s.nodeTypeId),
              presets: s.views.map((v, i) => ({
                id: `view${i + 1}`,
                label: localized(
                  pick(W.prompt.get(`${s.id}/view${i + 1}`)?.text, v.label),
                ),
                layout: layoutKey.get(s.nodeTypeId)!,
                ...(v.groupByAttributeId
                  ? { groupVariable: key(scope, v.groupByAttributeId) }
                  : {}),
                ...(v.relationshipIds.length
                  ? {
                      edges: {
                        // the legend names each relationship shown
                        display: v.relationshipIds.map((r) => ({
                          id: r,
                          type: relKey.get(r),
                          label: localized(relName(r)),
                        })),
                      },
                    }
                  : {}),
                ...(v.highlightAttributeIds.length
                  ? {
                      // the legend names each highlighted attribute
                      highlight: v.highlightAttributeIds.map((h) => ({
                        id: h,
                        label: localized(attrIn(scope, h)!.label),
                        attributes: [
                          {
                            id: `${h}-attribute`,
                            type: nodeKey.get(s.nodeTypeId),
                            variable: key(scope, h),
                          },
                        ],
                      })),
                    }
                  : {}),
              })),
              background: { concentricCircles: 4, skewedTowardCenter: true },
              // keep participant-placed positions; re-run the force layout only if the map was automatic
              behaviours: {
                automaticLayout: lastSociogramAuto.get(s.nodeTypeId) ?? true,
                allowRepositioning: true,
                freeDraw: true,
              },
            }),
          ),
          src,
        );
        break;
      case 'bins': {
        const runs: {
          kind: 'OrdinalBin' | 'CategoricalBin';
          prompts: { p: (typeof s.prompts)[number]; i: number }[];
        }[] = [];
        s.prompts.forEach((p, i) => {
          const kind =
            attrIn(scope, p.attributeId)!.kind === 'ordered'
              ? 'OrdinalBin'
              : 'CategoricalBin';
          if (runs.at(-1)?.kind === kind) runs.at(-1)!.prompts.push({ p, i });
          else runs.push({ kind, prompts: [{ p, i }] });
        });
        runs.forEach((run, ri) => {
          const lbl = label(s.id, humanise(s.id));
          const prompts = run.prompts.map(({ p, i }, j) => {
            const out: Json = {
              id: `p${j + 1}`,
              text: prompt(s.id, i, p.text),
              variable: key(scope, p.attributeId),
            };
            if (run.kind === 'OrdinalBin')
              out.color = `ord-color-seq-${(ordColor++ % 10) + 1}`;
            if (run.kind === 'CategoricalBin' && p.allowOther)
              Object.assign(out, {
                otherVariable: key(scope, `${p.attributeId}#other`),
                otherVariablePrompt: localized('Please describe'),
                otherOptionLabel: localized('Other'),
              });
            return out;
          });
          push(
            withFilter({
              ...base(
                ri ? `${s.id}_${ri + 1}` : s.id,
                run.kind,
                ri ? graphemes(`${lbl} (${ri + 1})`, 50) : lbl,
              ),
              subject: nodeSubject(s.nodeTypeId),
              prompts,
            }),
            src,
          );
        });
        break;
      }
      case 'relationshipCensus': {
        const type =
          s.method === 'every_pair'
            ? 'DyadCensus'
            : s.method === 'one_at_a_time'
              ? 'OneToManyDyadCensus'
              : 'TieStrengthCensus';
        const prompts = s.prompts.map((p, i) => {
          const ek = relKey.get(p.relationshipId)!;
          created(ek, s.nodeTypeId);
          const out: Json = {
            id: `p${i + 1}`,
            text: prompt(s.id, i, p.text),
            createEdge: ek,
          };
          if (type === 'OneToManyDyadCensus') {
            // The stage has one node type, so it is both the focal type and
            // the type listed.
            out.focalTypes = [nodeKey.get(s.nodeTypeId)];
            out.listedTypes = [nodeKey.get(s.nodeTypeId)];
            out.removeAfterConsideration = true;
          } else {
            out.nodeTypes = [nodeKey.get(s.nodeTypeId)];
          }
          if (type === 'TieStrengthCensus')
            Object.assign(out, {
              edgeVariable: key(
                `rel:${p.relationshipId}`,
                p.strengthAttributeId,
              ),
              negativeLabel: localized(
                pick(
                  W.prompt.get(`${s.id}/p${i + 1}`)?.negativeLabel,
                  p.noTieLabel,
                  'Not connected',
                ),
              ),
            });
          return out;
        });
        const st = withFilter({
          ...base(s.id, type, label(s.id, humanise(s.id))),
          prompts,
        });
        push(st, src);
        break;
      }
      case 'familyPedigree': {
        const v = pedigreeVars.get(s.nodeTypeId)!;
        const st = base(s.id, 'FamilyPedigree', label(s.id, humanise(s.id)));
        pedigreeStageId.set(s.id, st.id);
        push(
          {
            ...st,
            subject: nodeSubject(s.nodeTypeId),
            prompt: prompt(s.id, 0, s.prompt),
            nodeConfiguration: {
              nameAttribute: key(scope, 'name'),
              ...(v.gender
                ? {
                    genderIdentity: {
                      attribute: v.gender,
                      terms: PEDIGREE_DEFAULT_GENDER_IDENTITIES.map((g) => ({
                        value: g.value,
                        words: g.words,
                      })),
                    },
                  }
                : {}),
              sexAssignedAtBirthAttribute: v.sex,
              egoAttribute: v.ego,
            },
            edgeConfiguration: {
              type: familyEdge.key,
              kindAttribute: familyEdge.kind,
              gestationalCarrierAttribute: familyEdge.carrier,
              currentPartnerAttribute: familyEdge.current,
            },
            ...(s.completeness !== 'none' && v.notRecorded
              ? {
                  completeness: {
                    scope: s.completeness,
                    enforcement: 'recommended',
                    relativesNotRecordedAttribute: v.notRecorded,
                  },
                }
              : {}),
            ...(s.attributeIds.length
              ? {
                  form: formDocument(
                    s.attributeIds.map((a) => field(scope, a)),
                  ),
                }
              : {}),
            ...(s.nominationPrompts.length
              ? {
                  nominationPrompts: s.nominationPrompts.map((p, i) => ({
                    id: `nomination${i + 1}`,
                    text: prompt(s.id, i + 1, p.text),
                    attribute: key(scope, p.attributeId),
                    ...(p.onlyFor === 'anyone'
                      ? {}
                      : { onlyForSexAssignedAtBirth: p.onlyFor }),
                  })),
                }
              : {}),
            wording: {},
          },
          src,
        );
        namedBefore.add(s.nodeTypeId);
        if (s.skipLogic.mode === 'always_show') guaranteed.add(s.nodeTypeId);
        break;
      }
      case 'narrativePedigree': {
        const source = d.stages.find((x) => x.id === s.sourceStageId);
        const t = source?.kind === 'familyPedigree' ? source.nodeTypeId : '';
        const sc = `node:${t}`;
        s.conditions
          .filter((c) => c.inheritancePattern !== 'unknown')
          .forEach((c) =>
            inheritanceNotes.push(
              `${c.label} (${INHERITANCE_NAMES[c.inheritancePattern] ?? c.inheritancePattern})`,
            ),
          );
        push(
          {
            ...base(s.id, 'NarrativePedigree', label(s.id, humanise(s.id))),
            sourceStageId: pedigreeStageId.get(s.sourceStageId),
            showAtRiskStatuses: s.showAtRiskStatuses,
            diseases: s.conditions.map((c, i) => ({
              id: `condition${i + 1}`,
              label: localized(
                pick(W.prompt.get(`${s.id}/condition${i + 1}`)?.text, c.label),
              ),
              color: `node-color-seq-${(i % 8) + 1}`,
              attribute: key(sc, c.attributeId),
              inheritancePattern: c.inheritancePattern,
            })),
          },
          src,
        );
        break;
      }
      case 'geospatial': {
        const region =
          MAP_REGION_PRESETS[s.mapRegion] ?? MAP_REGION_PRESETS.world!;
        assetManifest[MAPBOX_ASSET_ID] = {
          id: MAPBOX_ASSET_ID,
          type: 'apikey',
          name: 'Mapbox token (testing only: replace before fielding)',
          value: opts.mapboxToken ?? TESTING_MAPBOX_TOKEN,
        };
        if (!assetManifest[GEOJSON_ASSET_ID]) {
          assetManifest[GEOJSON_ASSET_ID] = {
            id: GEOJSON_ASSET_ID,
            type: 'geojson',
            name: 'World countries (boundaries)',
            source: 'world-countries.geojson',
          };
          assets.push({
            id: GEOJSON_ASSET_ID,
            name: 'world-countries.geojson',
            mimeType: 'application/geo+json',
            content: opts.worldGeojson ?? worldCountriesGeojson(),
          });
          placeholderNotes.push(
            '**Map token.** The map stage uses the Network Canvas testing Mapbox token, which only works on networkcanvas.com sites and localhost. Replace the "Mapbox token" resource with your own token before fielding.',
          );
        }
        push(
          withFilter({
            ...base(s.id, 'Geospatial', label(s.id, humanise(s.id))),
            subject: nodeSubject(s.nodeTypeId),
            mapOptions: {
              tokenAssetId: MAPBOX_ASSET_ID,
              style: 'mapbox://styles/mapbox/light-v11',
              center: region.center,
              initialZoom: region.zoom,
              dataSourceAssetId: GEOJSON_ASSET_ID,
              color: 'ord-color-seq-1',
              targetFeatureProperty: 'name',
              showTransit: false,
              allowSearch: true,
            },
            prompts: s.prompts.map((p, i) => ({
              id: `p${i + 1}`,
              text: prompt(s.id, i, p.text),
              variable: key(scope, p.locationAttributeId),
            })),
          }),
          src,
        );
        break;
      }
    }
    if (consentAfter === idx) emitConsent();
  });

  // ---- researcher notes (template convention: first stage, delete before fielding) ----
  const changed = (opts.issues ?? []).filter((i) => i.severity === 'degraded');
  const instrumentList = [...instruments].map((x) => x.split('/')[1]);
  const notes = [
    `**About this draft.** Sketch drafted this protocol from a study description. Review every stage before fielding.`,
    d.summary && `**Study.** ${d.summary}`,
    d.rationale && `**Design rationale.** ${d.rationale}`,
    instrumentList.length &&
      `**Validated instruments.** Check the wording and scoring of ${instrumentList.join(', ')} against the published instrument; Sketch reproduces them from memory.`,
    ...placeholderNotes,
    inheritanceNotes.length &&
      `**Inheritance patterns.** Sketch gave these conditions on the family tree the inheritance pattern they are known for: ${inheritanceNotes.join('; ')}. Check them before fielding: the tree marks relatives by them.`,
    !suppliesLanguage(lang) &&
      `**Language.** The interview is in ${lang}. Network Canvas does not supply its own interface text (buttons, notices, the closing screen) in this language, so that text is still in English. Translate it in Architect before fielding.`,
    !lang.toLowerCase().startsWith('en') &&
      `**Text Sketch adds in English.** Sketch writes a few texts of its own in English whatever the interview's language: the answers to the consent question, the "Already mentioned" panel title, the "Other" option and its follow-up, and the family tree's gender identity answers. Translate them in Architect before fielding.`,
    changed.length &&
      `**Changes Sketch made.**\n${changed.map((i) => `- ${i.message}`).join('\n')}`,
    opts.reviewNotes?.length &&
      `**Design review.** A second reviewer checked the design. What it found:\n${opts.reviewNotes.map((n) => `- ${n}`).join('\n')}`,
  ].filter(Boolean) as string[];
  stages.unshift({
    id: sid('researcher_notes'),
    type: 'Information',
    label: localized('Researcher notes (delete before fielding)'),
    content: pageContent('Notes for the research team', notes.join('\n\n')),
  });
  stageMap.unshift({ added: 'researcher notes' });

  // Schema 9 ends every route at a finish stage. The normal ending comes
  // first, with the closing text Network Canvas supplies; early endings
  // follow it, and finish without asking.
  stages.push(
    createDefaultFinishSessionStage({ id: sid('finish'), localization: L }),
  );
  stageMap.push({ added: 'finish' });
  const earlyFinish = (
    id: ProtocolObjectId,
    outcome: 'ineligible' | 'terminated',
    lbl: string,
    message: string,
  ) => {
    stages.push({
      ...createDefaultFinishSessionStage({
        id,
        localization: L,
        mode: 'automatic',
        outcome,
      }),
      label: localized(lbl),
      finishedContent: localized(message),
    });
    stageMap.push({ added: 'finish' });
  };
  if (declinedStageId)
    earlyFinish(
      declinedStageId,
      'ineligible',
      'Consent declined',
      pick(W.stage.get('consent_declined')?.text, DECLINED_TEXT),
    );
  for (const e of earlyEndings)
    earlyFinish(e.stageId, e.outcome, graphemes(humanise(e.id), 50), e.message);
  // Sketch's own text moves to the interview's language before the text
  // Network Canvas supplies is added in it.
  if (supplied && lang !== SKETCH_LOCALE) {
    stages.forEach((stage, i) => {
      const moved = relabel(stage, SKETCH_LOCALE, lang);
      if (isObject(moved) && !Array.isArray(moved)) stages[i] = moved;
    });
    Object.assign(codebook, relabel(codebook, SKETCH_LOCALE, lang));
  }

  assignNestedObjectIds(stages);

  const protocol: Json = {
    name: graphemes(
      pick(
        wording?.protocolName,
        d.workingTitle,
        d.summary.split(/[.!?]/)[0],
        'Untitled study',
      ),
      100,
    ),
    description: pick(wording?.protocolDescription, d.summary),
    schemaVersion: 9,
    lastModified: (opts.now ?? new Date()).toISOString(),
    localization: L,
    codebook,
    ...(Object.keys(assetManifest).length ? { assetManifest } : {}),
    stages,
  };
  const codebookSourceMap = assignCodebookIds(protocol, sourceMap);
  assignOptionIds(protocol);
  const summary: ProtocolSummary = {
    name: String(protocol.name),
    stageCount: stages.length,
    stages: stages.map((st) => ({
      label: textOf(st.label),
      type: String(st.type),
    })),
    nodeTypes: d.nodeTypes.map((n) => n.singular),
    edgeTypes: d.relationships.map((r) => r.name),
    rosterCount: assets.filter((a) => a.mimeType === 'text/csv').length,
  };
  let finished: Json = protocol;
  // Network Canvas has no interface text in this language: the protocol is
  // declared in it, and the text Network Canvas supplied stays in English
  // for the researcher to translate (the researcher notes say so).
  if (!supplied) {
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- relabel keeps the shape
    finished = relabel(finished, SKETCH_LOCALE, lang) as Json;
    finished.localization = {
      defaultLocale: lang,
      locales: [lang],
      fallbackLocale: 'en',
    };
  }
  return {
    // None of the wording Network Canvas supplies is written in: the
    // interview shows it for a protocol that does not hold it.
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- see SketchProtocol
    protocol: finished as SketchProtocol,
    assets,
    summary,
    stageMap,
    sourceMap: codebookSourceMap,
  };
};
