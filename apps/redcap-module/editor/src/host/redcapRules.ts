import type { SectionIssue } from '@codaco/protocol-builder/state/hooks';
import {
  EdgeDefinitionSchema,
  EgoDefinitionSchema,
  NodeDefinitionSchema,
} from '@codaco/protocol-validation';
import type { SectionDoc } from '@codaco/studio-sync/apply';
import { SettingsSectionSchema } from '@codaco/studio-sync/section-validation';
import {
  parseSectionId,
  sectionId,
  type ProtocolSectionId,
} from '@codaco/studio-sync/taxonomy';

import type { DictionaryRow } from '../../../host/src/redcap/dictionary.ts';
import { moduleDictionary } from '../../../host/src/redcap/dictionaryMerge.ts';
import { storageDesign } from '../../../host/src/redcap/selectedDesign.ts';
import type {
  DesignDictionary,
  MappableProtocol,
} from '../../../host/src/redcap/storageDesign.ts';
import { fixNames, recordFieldNames, type Names } from '../redcap/names.ts';

const FIELD_NAME = /^[a-z][a-z0-9_]{0,99}$/;
const NAME_PART = /^[a-z][a-z0-9_]*$/;
const FORM_NAME = /^[a-z][a-z0-9_]{0,63}$/;

type ProtocolOfSections = MappableProtocol & {
  codebook: NonNullable<Parameters<typeof fixNames>[0]>;
};

export function mappableProtocol(
  documents: Readonly<Record<string, SectionDoc>>,
): ProtocolOfSections {
  const node: Record<
    string,
    ReturnType<typeof NodeDefinitionSchema.parse>
  > = {};
  const edge: Record<
    string,
    ReturnType<typeof EdgeDefinitionSchema.parse>
  > = {};
  let ego: ReturnType<typeof EgoDefinitionSchema.parse> | undefined;
  let name: string | undefined;
  let defaultLocale: string | undefined;
  const stages: unknown[] = [];
  const order = documents[sectionId({ kind: 'stageOrder' })]?.stages;
  for (const [id, document] of Object.entries(documents)) {
    const ref = parseSectionId(id);
    if (ref.kind === 'codebookNode')
      node[ref.typeId] = NodeDefinitionSchema.parse(document);
    else if (ref.kind === 'codebookEdge')
      edge[ref.typeId] = EdgeDefinitionSchema.parse(document);
    else if (ref.kind === 'codebookEgo')
      ego = EgoDefinitionSchema.parse(document);
    else if (ref.kind === 'settings') {
      const settings = SettingsSectionSchema.parse(document);
      name = settings.name;
      defaultLocale = settings.localization.defaultLocale;
    }
  }
  if (Array.isArray(order))
    for (const stageId of order)
      if (typeof stageId === 'string')
        stages.push(documents[sectionId({ kind: 'stage', stageId })]);
  return {
    ...(name === undefined ? {} : { name }),
    ...(defaultLocale === undefined ? {} : { localization: { defaultLocale } }),
    stages,
    codebook: { node, edge, ...(ego === undefined ? {} : { ego }) },
  };
}

export type RedcapIssue = Readonly<{
  sectionId: ProtocolSectionId | undefined;
  issue: SectionIssue;
}>;

export type RedcapFields =
  | Readonly<{
      status: 'ok';
      names: Names;
      generated: DesignDictionary;
    }>
  | Readonly<{ status: 'refused'; issues: readonly RedcapIssue[] }>;

function sectionOfSlot(slot: string): ProtocolSectionId | undefined {
  const [entity, typeId] = slot.split(':');
  if (entity === 'ego') return sectionId({ kind: 'codebookEgo' });
  if ((entity === 'node' || entity === 'edge') && typeId !== undefined)
    return sectionId({
      kind: entity === 'node' ? 'codebookNode' : 'codebookEdge',
      typeId,
    });
  return undefined;
}

function variableOfSlot(slot: string): string | undefined {
  const parts = slot.split(':');
  const at = parts.indexOf('var');
  return at === -1 ? undefined : parts[at + 1];
}

function issueAt(slot: string | undefined, message: string): RedcapIssue {
  const variableId = slot === undefined ? undefined : variableOfSlot(slot);
  return {
    sectionId: slot === undefined ? undefined : sectionOfSlot(slot),
    issue: {
      path: variableId === undefined ? [] : ['variables', variableId],
      message,
    },
  };
}

// Refused before storing: the PHP would drop a name REDCap rejects, and the field would lose its name.
function nameProblems(
  rows: readonly DictionaryRow[],
  generated: DesignDictionary,
  names: Names,
): RedcapIssue[] {
  const slotOf = new Map(
    Object.entries(generated.fieldNames ?? {}).map(([slot, field]) => [
      field,
      slot,
    ]),
  );
  const issues: RedcapIssue[] = [];
  const seen = new Set<string>();
  for (const row of rows) {
    const slot = slotOf.get(row.field_name);
    if (!FIELD_NAME.test(row.field_name))
      issues.push(
        issueAt(
          slot,
          `REDCap does not allow a field named "${row.field_name}": a field name has at most 100 lowercase letters, digits and underscores, and starts with a letter.`,
        ),
      );
    if (seen.has(row.field_name))
      issues.push(
        issueAt(
          slot,
          `Two REDCap fields would be named "${row.field_name}". Rename one of the variables.`,
        ),
      );
    seen.add(row.field_name);
    if (!FORM_NAME.test(row.form_name))
      issues.push(
        issueAt(
          slot,
          `REDCap does not allow an instrument named "${row.form_name}".`,
        ),
      );
  }
  for (const [kind, parts] of [
    ['variable', names.variables],
    ['type', names.types],
  ] as const)
    for (const [id, part] of Object.entries(parts))
      if (!NAME_PART.test(part))
        issues.push({
          sectionId: undefined,
          issue: {
            path: [],
            message: `REDCap cannot name the ${kind} ${id} "${part}".`,
          },
        });
  return issues;
}

export function redcapFields(
  protocol: ProtocolOfSections,
  names: Names,
  projectFields: ReadonlySet<string>,
  legacyCodes: boolean,
  hostInstrument: string,
): RedcapFields {
  const next = structuredClone(names);
  try {
    fixNames(protocol.codebook, next, projectFields, legacyCodes);
  } catch (error) {
    return {
      status: 'refused',
      issues: [
        {
          sectionId: undefined,
          issue: {
            path: [],
            message: error instanceof Error ? error.message : String(error),
          },
        },
      ],
    };
  }
  const generated = moduleDictionary(
    storageDesign,
    protocol,
    hostInstrument,
    next,
    projectFields,
  );
  recordFieldNames(next, generated.fieldNames);
  const issues = nameProblems(generated.rows, generated, next);
  if (issues.length > 0) return { status: 'refused', issues };
  return { status: 'ok', names: next, generated };
}
