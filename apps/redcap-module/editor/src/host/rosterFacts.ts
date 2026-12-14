import { Predicate } from 'effect';

import { createMessageError } from '@codaco/app-i18n/messages';
import { resourceFailureMessages } from '@codaco/protocol-builder/resources/resourceMessages';
import {
  findCollidingAttributeNames,
  isUsableExternalAttributeName,
  readRosterCsv,
} from '@codaco/protocol-validation';
import {
  entityAttributesProperty,
  VariableValueSchema,
} from '@codaco/shared-consts';

export type RosterContent = Readonly<{
  bytes: Uint8Array;
  contentType: string;
  source?: string;
}>;

type RosterFacts = Readonly<{
  counts: Readonly<{ nodes: number; edges: number }>;
  variableNames: readonly string[];
}>;

type RosterProblem = Readonly<{ unreadable: string }>;

type RosterEntryPosition = Readonly<{ kind: 'node' | 'row'; position: number }>;

const EMPTY_ROSTER = createMessageError(resourceFailureMessages.rosterEmpty);

function unreadableRoster(detail?: string): RosterProblem {
  return {
    unreadable:
      detail === undefined
        ? createMessageError(resourceFailureMessages.rosterUnreadable)
        : createMessageError(resourceFailureMessages.rosterUnreadableDetail, {
            detail: { messageError: detail },
          }),
  };
}

const unusableRoster = (reason: string): RosterProblem => ({
  unreadable: reason,
});

function unusableAttributeName(
  names: readonly string[],
): RosterProblem | undefined {
  const unusable = names.find((name) => !isUsableExternalAttributeName(name));
  if (unusable !== undefined)
    return unusableRoster(
      createMessageError(resourceFailureMessages.rosterAttributeNameUnusable, {
        name: unusable,
      }),
    );
  const [collision] = findCollidingAttributeNames(names);
  const [first, second] = collision ?? [];
  if (first !== undefined && second !== undefined)
    return unusableRoster(
      createMessageError(resourceFailureMessages.rosterAttributeNameDuplicate, {
        first,
        second,
      }),
    );
  return undefined;
}

export function readRosterFacts(
  content: RosterContent,
): Promise<RosterFacts | RosterProblem> {
  const text = new TextDecoder().decode(content.bytes);
  return isCsvRoster(content)
    ? parseCsvRoster(text)
    : Promise.resolve(parseJsonRoster(text));
}

function isCsvRoster(content: RosterContent): boolean {
  const source = content.source?.toLowerCase() ?? '';
  if (source.endsWith('.csv')) return true;
  if (source.endsWith('.json')) return false;
  return content.contentType.split(';')[0]?.trim().toLowerCase() === 'text/csv';
}

async function parseCsvRoster(
  text: string,
): Promise<RosterFacts | RosterProblem> {
  const csv = await readRosterCsv(text).catch(() => undefined);
  if (csv === undefined) return unreadableRoster();
  const { columns, rows } = csv;
  if (rows.some(({ cells }) => cells !== columns.length))
    return unreadableRoster();
  for (const { row, values } of rows) {
    const unreadableValue = unreadableAttributeValue(values, {
      kind: 'row',
      position: row,
    });
    if (unreadableValue !== undefined) return unreadableValue;
  }
  if (rows.length === 0) return unusableRoster(EMPTY_ROSTER);
  const variableNames = attributeNames(rows.map(({ values }) => values));
  return (
    unusableAttributeName(variableNames) ?? {
      counts: { nodes: rows.length, edges: 0 },
      variableNames,
    }
  );
}

function parseJsonRoster(text: string): RosterFacts | RosterProblem {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return unreadableRoster();
  }
  if (!Predicate.isObject(parsed)) return unreadableRoster();
  const nodes: readonly unknown[] | undefined = Array.isArray(parsed.nodes)
    ? parsed.nodes
    : undefined;
  const edges: readonly unknown[] = Array.isArray(parsed.edges)
    ? parsed.edges
    : [];
  if (nodes === undefined) return unreadableRoster();

  const nodeAttributes: Readonly<Record<string, unknown>>[] = [];
  for (const [index, node] of nodes.entries()) {
    const position = index + 1;
    if (!Predicate.isObject(node))
      return unreadableRoster(
        createMessageError(resourceFailureMessages.rosterNodeNotObject, {
          position,
        }),
      );
    const attributes: unknown = node[entityAttributesProperty];
    if (attributes === undefined) continue;
    if (!Predicate.isObject(attributes))
      return unreadableRoster(
        createMessageError(
          resourceFailureMessages.rosterNodeAttributesNotObject,
          { position },
        ),
      );
    const unreadableValue = unreadableAttributeValue(attributes, {
      kind: 'node',
      position,
    });
    if (unreadableValue !== undefined) return unreadableValue;
    nodeAttributes.push(attributes);
  }

  if (nodes.length === 0 && edges.length === 0)
    return unusableRoster(EMPTY_ROSTER);
  const variableNames = attributeNames(nodeAttributes);
  return (
    unusableAttributeName(variableNames) ?? {
      counts: { nodes: nodes.length, edges: edges.length },
      variableNames,
    }
  );
}

function unreadableAttributeValue(
  attributes: Readonly<Record<string, unknown>>,
  entry: RosterEntryPosition,
): RosterProblem | undefined {
  for (const [name, value] of Object.entries(attributes)) {
    if (value === null || value === undefined) continue;
    if (VariableValueSchema.safeParse(value).success) continue;
    return unreadableRoster(
      entry.kind === 'row'
        ? createMessageError(resourceFailureMessages.rosterValueUnusableInRow, {
            name,
            row: entry.position,
          })
        : createMessageError(
            resourceFailureMessages.rosterValueUnusableInNode,
            { name, position: entry.position },
          ),
    );
  }
  return undefined;
}

function attributeNames(
  attributes: readonly Readonly<Record<string, unknown>>[],
): readonly string[] {
  const names = new Set<string>();
  for (const record of attributes)
    for (const name of Object.keys(record)) names.add(name);
  return [...names].toSorted();
}
