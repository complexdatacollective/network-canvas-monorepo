// Where a protocol names one of its own codebook entries, expressed in
// sections rather than in protocol coordinates.
//
// The reference collectors in `@codaco/protocol-validation` walk the current
// schema and answer in protocol coordinates (`stages[3].form.fields[0]`),
// because that is the shape the schema describes. A host holds sections, so
// every hit is translated here, once, and a host that deletes a codebook entry
// asks the schema what still names it rather than the two or three paths it
// happens to know about.
import {
  collectEntityAttributeReferences,
  collectEntityTypeUses,
  collectLayoutReferences,
  collectStageReferences,
  type EntityTypeWithAttributes,
  findRulesNamingLayout,
} from '@codaco/protocol-validation';

import type { SectionDoc } from './apply.ts';
import { assembleProtocolSections } from './protocolDocument.ts';
import {
  parseSectionId,
  sectionId,
  type ProtocolSectionId,
} from './taxonomy.ts';
import { sectionShapeIssues } from './validation.ts';

type DocumentPath = (string | number)[];

/** One place a section names something: a reference, at its path. */
export type SectionReference = {
  sectionId: ProtocolSectionId;
  path: DocumentPath;
};

/** The owner of a codebook variable. The interview owns none. */
export type AttributeSubject =
  | { entity: 'node'; type: string }
  | { entity: 'edge'; type: string }
  | { entity: 'ego' };

/** A protocol as the collectors walk it, with the stage order that indexes it. */
export type AssembledProtocol = {
  protocol: Record<string, unknown>;
  stageIds: string[];
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** The protocol a set of sections makes, and the stage ids indexing its stages. */
export function assembledProtocol(
  sections: Readonly<Record<string, SectionDoc>>,
): AssembledProtocol {
  const order = sections[sectionId({ kind: 'stageOrder' })]?.stages;
  return {
    protocol: assembleProtocolSections(sections),
    stageIds: Array.isArray(order)
      ? order.filter((entry): entry is string => typeof entry === 'string')
      : [],
  };
}

/** Where a protocol-coordinate path lives in the section model. */
export function sectionReferenceAt(
  path: DocumentPath,
  stageIds: readonly string[],
): SectionReference {
  if (path[0] === 'stages' && typeof path[1] === 'number') {
    const stageId = stageIds[path[1]];
    if (stageId !== undefined) {
      return {
        sectionId: sectionId({ kind: 'stage', stageId }),
        path: path.slice(2),
      };
    }
  }
  if (path[0] === 'codebook') {
    const layoutId = path[2];
    if (path[1] === 'layouts' && typeof layoutId === 'string') {
      return {
        sectionId: sectionId({ kind: 'codebookLayout', layoutId }),
        path: path.slice(3),
      };
    }
    if (path[1] === 'ego' || path[1] === 'interview') {
      return {
        sectionId: sectionId({
          kind: path[1] === 'ego' ? 'codebookEgo' : 'codebookInterview',
        }),
        path: path.slice(2),
      };
    }
    const typeId = path[2];
    if (
      (path[1] === 'node' || path[1] === 'edge') &&
      typeof typeId === 'string'
    ) {
      return {
        sectionId: sectionId({
          kind: path[1] === 'node' ? 'codebookNode' : 'codebookEdge',
          typeId,
        }),
        path: path.slice(3),
      };
    }
  }
  if (path[0] === 'assetManifest') {
    return { sectionId: sectionId({ kind: 'assets' }), path: path.slice(1) };
  }
  // Everything else a protocol carries at its root is the settings section.
  return { sectionId: sectionId({ kind: 'settings' }), path };
}

function sameSubject(a: AttributeSubject, b: AttributeSubject): boolean {
  if (a.entity !== b.entity) return false;
  return a.entity === 'ego' || b.entity === 'ego' || a.type === b.type;
}

/**
 * Every reference to one codebook variable the current schema declares.
 *
 * A hit whose subject the collector could not resolve counts as a reference,
 * because the alternative is deleting a variable something may still name.
 */
export function variableReferences(
  { protocol, stageIds }: AssembledProtocol,
  subject: AttributeSubject,
  variableId: string,
): SectionReference[] {
  return collectEntityAttributeReferences(protocol)
    .filter((hit) => {
      if (hit.variableId !== variableId) return false;
      return hit.subject === undefined || sameSubject(hit.subject, subject);
    })
    .map((hit) => sectionReferenceAt(hit.path, stageIds));
}

/**
 * Every reference to one codebook entity type the current schema declares:
 * stage subjects, edge creation settings, filter rules, the pedigree's relationship type,
 * and the attributes and dynamic attributes the type has, which stop existing
 * with it.
 *
 * `type` says what the type has (`entityTypeWithAttributes`). A host reads it
 * before it removes the type: afterwards, nothing in the protocol says which
 * type an attribute that a function reads belonged to.
 */
export function entityTypeReferences(
  { protocol, stageIds }: AssembledProtocol,
  type: EntityTypeWithAttributes,
): SectionReference[] {
  return collectEntityTypeUses(protocol, type)
    .filter((use) => use.entity === type.entity && use.typeId === type.typeId)
    .map((use) => sectionReferenceAt(use.path, stageIds));
}

/**
 * Every reference to one STAGE the current schema declares: a skip-logic
 * destination, the FamilyPedigree a NarrativePedigree describes the people of,
 * and whatever a stage type is tagged with next.
 *
 * The stage's own place in the stage order is not among them. That pointer is
 * how the protocol holds the stage rather than something naming it, and a
 * deletion rewrites it in the same revision; counting it would refuse every
 * deletion there is. Nor is a reference the stage makes to itself, which the
 * schema refuses a protocol for anyway.
 */
export function stageReferences(
  { protocol, stageIds }: AssembledProtocol,
  stageId: string,
): SectionReference[] {
  const own = sectionId({ kind: 'stage', stageId });
  return collectStageReferences(protocol)
    .filter((hit) => hit.stageId === stageId)
    .map((hit) => sectionReferenceAt(hit.path, stageIds))
    .filter((reference) => reference.sectionId !== own);
}

/**
 * Every reference to one codebook layout, split by what a deletion does with
 * it.
 *
 * `stages` are the stage fields that store or show positions in the layout: a
 * Sociogram's or Network Composer's `layout` and a Narrative preset's. A stage
 * without its layout is not one the researcher would recognise, so each of
 * them refuses the deletion, and a host asks for them before it sweeps
 * anything: the sweep would otherwise drop a Narrative preset as a list entry.
 * `rules` are node rules naming the layout, which go with it as a rule naming
 * a deleted variable does.
 */
export function layoutReferences(
  { protocol, stageIds }: AssembledProtocol,
  layoutId: string,
): { stages: SectionReference[]; rules: SectionReference[] } {
  return {
    stages: collectLayoutReferences(protocol)
      .filter((hit) => hit.layoutId === layoutId)
      .map((hit) => sectionReferenceAt(hit.path, stageIds)),
    rules: findRulesNamingLayout(protocol, layoutId).map((hit) =>
      sectionReferenceAt(hit.path, stageIds),
    ),
  };
}

/**
 * Whether `path` is an entry of the list of values that a rule compares with:
 * the node types that a rule about Node type names
 * (`rules.N.options.value.M`).
 */
const isRuleValueEntry = (path: readonly (string | number)[]): boolean =>
  typeof path.at(-1) === 'number' &&
  path.at(-2) === 'value' &&
  path.at(-3) === 'options' &&
  typeof path.at(-4) === 'number';

/**
 * Where in `path` a list entry can be cut out: the innermost list index. For a
 * row of a Narrative highlight (`presets.N.highlight.M.attributes.K`) and for a
 * value of a rule (`isRuleValueEntry`), the index of the highlight or the rule
 * comes after it.
 */
function removalCuts(path: readonly (string | number)[]): number[] {
  const [innermost, enclosing] = [...path.entries()]
    .filter(([, segment]) => typeof segment === 'number')
    .map(([at]) => at)
    .toReversed();
  if (innermost === undefined) return [];
  if (enclosing !== undefined && isRuleValueEntry(path)) {
    return [innermost, enclosing];
  }
  const highlightRow =
    enclosing !== undefined &&
    innermost === enclosing + 2 &&
    path[innermost - 1] === 'attributes' &&
    path[enclosing - 1] === 'highlight' &&
    typeof path[enclosing - 2] === 'number' &&
    path[enclosing - 3] === 'presets';
  return highlightRow ? [innermost, enclosing] : [innermost];
}

/**
 * The ways of removing the reference at `path`, from the smallest change to
 * the largest. Empty when removing it would mean inventing semantics.
 *
 * A reference inside a list — a prompt, a form field, a filter rule, a sort
 * option — is removed by dropping the entry that holds it. A row of a
 * Narrative highlight's `attributes` can also be removed with its whole
 * highlight, which the caller takes when the highlight would be left with no
 * attribute, and a node type that a rule compares with is removed with the rule
 * when the rule would compare with no other. No other entry goes with the last entry of its own list: the
 * only rule of a preset's or panel's filter and the only attribute of a
 * Sociogram highlight task stay, and the host reports them, because dropping
 * the preset, panel or prompt would lose what the researcher wrote there. A
 * reference that is a property of the section itself, an edge stage's
 * `subject.type` or a quick-add attribute, has no such entry: there is
 * nothing to remove that leaves a stage the researcher would recognise, so
 * the host says so rather than guessing.
 */
function referenceRemovals(
  document: SectionDoc,
  path: readonly (string | number)[],
): SectionDoc[] {
  return removalCuts(path).flatMap((cut, attempt) => {
    const index = path[cut];
    if (typeof index !== 'number') return [];
    const next = structuredClone(document);
    let holder: unknown = next;
    for (const segment of path.slice(0, cut)) {
      if (Array.isArray(holder) && typeof segment === 'number') {
        holder = holder[segment];
        continue;
      }
      holder = isRecord(holder) ? holder[segment] : undefined;
    }
    if (!Array.isArray(holder)) return [];
    holder.splice(index, 1);
    // The shape of a rule allows an empty list of values, for a rule that is
    // still being written, but a protocol with one is not valid.
    if (attempt === 0 && holder.length === 0 && isRuleValueEntry(path)) {
      return [];
    }
    return [next];
  });
}

/**
 * Removals applied deepest and last-first, so an earlier splice cannot move
 * the element a later one names.
 */
function inRemovalOrder(
  references: readonly SectionReference[],
): SectionReference[] {
  return references.toSorted((a, b) => comparePaths(b.path, a.path));
}

function comparePaths(a: DocumentPath, b: DocumentPath): number {
  for (let at = 0; at < Math.max(a.length, b.length); at += 1) {
    const left = a[at];
    const right = b[at];
    if (left === undefined) return -1;
    if (right === undefined) return 1;
    if (left === right) continue;
    if (typeof left === 'number' && typeof right === 'number') {
      return left - right;
    }
    return String(left) < String(right) ? -1 : 1;
  }
  return 0;
}

/** Removes the first reference the sweep can take, saying whether it took one. */
function removeOneReference(
  documents: Record<string, SectionDoc>,
  rewritten: Map<ProtocolSectionId, SectionDoc>,
  remaining: readonly SectionReference[],
): boolean {
  for (const reference of inRemovalOrder(remaining)) {
    // What an edge type names is its endpoint rules. Dropping one would
    // quietly change which node types the edge type connects, so deleting a
    // node type that a rule names is refused until the researcher removes it.
    if (parseSectionId(reference.sectionId).kind === 'codebookEdge') continue;
    const current = documents[reference.sectionId];
    if (current === undefined) continue;
    const next = referenceRemovals(current, reference.path).find(
      (candidate) =>
        sectionShapeIssues(reference.sectionId, candidate).length === 0,
    );
    if (next === undefined) continue;
    documents[reference.sectionId] = next;
    rewritten.set(reference.sectionId, next);
    return true;
  }
  return false;
}

export type ReferenceSweep = {
  /** Sections the sweep rewrote, at the document it rewrote them to. */
  rewritten: Map<ProtocolSectionId, SectionDoc>;
  /** References the sweep could not remove. Empty means the change is safe. */
  remaining: SectionReference[];
};

/**
 * Rewrites every section that stops naming what a change removes.
 *
 * One reference is removed at a time and the protocol is asked again, since
 * removing a list entry moves every path after it. What the sweep cannot
 * remove is left standing and reported: applying the change anyway would leave
 * the protocol naming something that no longer exists.
 */
export function sweepReferences(
  documents: Record<string, SectionDoc>,
  referencesTo: (
    documents: Readonly<Record<string, SectionDoc>>,
  ) => SectionReference[],
): ReferenceSweep {
  const rewritten = new Map<ProtocolSectionId, SectionDoc>();
  let remaining = referencesTo(documents);
  while (remaining.length > 0) {
    if (!removeOneReference(documents, rewritten, remaining)) break;
    remaining = referencesTo(documents);
  }
  return { rewritten, remaining };
}
