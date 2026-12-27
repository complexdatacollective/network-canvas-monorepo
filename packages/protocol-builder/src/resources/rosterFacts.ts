import { createMessageError } from '@codaco/app-i18n/message-errors';
import {
  findCollidingAttributeNames,
  isUsableExternalAttributeName,
  readDataFileColumns,
  readRosterCsv,
} from '@codaco/protocol-validation';
import {
  entityAttributesProperty,
  VariableValueSchema,
} from '@codaco/shared-consts';

import { resourceFailureMessages } from './resourceMessages.ts';

/**
 * The bytes a roster was read from, and what the file was called.
 *
 * Read from one module by every host that has to say whether a file can be
 * the roster a stage points at: the gateway Architect's editors call today,
 * and the protocol-builder contract's `resources.inspect`. A researcher whose
 * CSV a stage editor accepts is one whose CSV the host accepts.
 */
export type RosterContent = Readonly<{
  bytes: Uint8Array;
  contentType: string;
  /** The file the researcher picked; its extension decides the format. */
  source?: string;
}>;

/**
 * One column of a roster, as protocol-validation's `readDataFileColumns`
 * reads it: its heading and the type inferred from its values.
 */
export type RosterColumn = Awaited<
  ReturnType<typeof readDataFileColumns>
>[number];

export type RosterFacts = Readonly<{
  counts: Readonly<{ nodes: number; edges: number }>;
  /** Every attribute name, sorted, for a summary of the file. */
  variableNames: readonly string[];
  /**
   * The columns in the order of the file, each with the type inferred from
   * its values, for a stage that maps them to attributes. Read with the
   * reader that the 8→9 migration uses, so the editor and the migration see
   * the same columns.
   */
  columns: readonly RosterColumn[];
}>;

/**
 * Why a file cannot be the roster a stage points at, in the researcher's
 * terms. Lower case and without a full stop, because every surface that shows
 * it puts it after a clause of its own.
 *
 * The string is an encoded message rather than English prose: it crosses the
 * port's string-only `ResourceGatewayFailure.message` on its way to the
 * editor, which decodes it in the reader's own language.
 */
export type RosterProblem = Readonly<{ unreadable: string }>;

/**
 * The refusal, with the specific fault named when there is one.
 *
 * `detail` is itself an encoded message, carried as a reference rather than
 * pasted in as text: a sentence assembled from two languages' worth of
 * fragments reads as neither, so the whole of it is resolved at once where it
 * is rendered.
 */
function unreadableRoster(detail?: string): RosterProblem {
  return Object.freeze({
    unreadable:
      detail === undefined
        ? createMessageError(resourceFailureMessages.rosterUnreadable)
        : createMessageError(resourceFailureMessages.rosterUnreadableDetail, {
            detail: { messageError: detail },
          }),
  });
}

/**
 * A file that parsed perfectly and still cannot be committed as a roster.
 *
 * Kept apart from {@link unreadableRoster} because it is a different thing to
 * tell a researcher: nothing is wrong with how the file is written, so saying
 * it "is not a readable network" would send them looking for a corruption that
 * is not there.
 */
function unusableRoster(reason: string): RosterProblem {
  return Object.freeze({ unreadable: reason });
}

/**
 * A roster with nothing in it: the mistake a spreadsheet makes when a filtered
 * or empty sheet is exported.
 *
 * Refused rather than described, because a stage pointing at it saves and
 * validates exactly like any other and then presents no participant at all
 * when the interview runs — and this is the last moment at which choosing a
 * different file is still what the researcher would do.
 */
const EMPTY_ROSTER = createMessageError(resourceFailureMessages.rosterEmpty);

/**
 * The attribute names a roster may carry: names an interview can match to a
 * variable.
 *
 * {@link isUsableExternalAttributeName} and
 * {@link findCollidingAttributeNames} are the rules Architect's import applies
 * too, so a file one accepts is a file the other accepts. A heading with a
 * stray space round it is refused rather than trimmed: the interview matches
 * the heading as written, so a trimmed name here would point the stage at a
 * column the interview cannot pair with any variable. Two headings that are
 * one name written two ways are refused because the interview would fill one
 * variable from both and keep only one column's values.
 */
function unusableAttributeName(
  names: readonly string[],
): RosterProblem | undefined {
  for (const name of names) {
    if (isUsableExternalAttributeName(name)) continue;
    return unusableRoster(
      createMessageError(resourceFailureMessages.rosterAttributeNameUnusable, {
        name,
      }),
    );
  }
  const [collision] = findCollidingAttributeNames(names);
  const [first, second] = collision ?? [];
  if (first !== undefined && second !== undefined) {
    return unusableRoster(
      createMessageError(resourceFailureMessages.rosterAttributeNameDuplicate, {
        first,
        second,
      }),
    );
  }
  return undefined;
}

/**
 * The facts a researcher picks a roster on, read from the file the same way
 * Architect reads it: which format the resource is in is decided by its
 * filename, exactly as Architect's own `networkReader` switches on the
 * extension, and the media type answers only for a resource whose name says
 * nothing.
 */
export function readRosterFacts(
  content: RosterContent,
): Promise<RosterFacts | RosterProblem> {
  const text = new TextDecoder().decode(content.bytes);
  return isCsvRoster(content) ? parseCsvRoster(text) : parseJsonRoster(text);
}

function isCsvRoster(content: RosterContent): boolean {
  const source = content.source?.toLowerCase() ?? '';
  if (source.endsWith('.csv')) return true;
  if (source.endsWith('.json')) return false;
  return content.contentType.split(';')[0]?.trim().toLowerCase() === 'text/csv';
}

/**
 * A CSV roster is one node per row, its columns that node's attributes, and no
 * edges — read with the interview's own reader, which Architect's import uses
 * too, so the columns listed here are the ones the interview holds and a row
 * is numbered as a spreadsheet numbers it. A row carrying more or fewer values
 * than the header names is content the researcher has to fix, not a row to
 * silently keep half of.
 */
async function parseCsvRoster(
  text: string,
): Promise<RosterFacts | RosterProblem> {
  const csv = await readRosterCsv(text).catch(() => undefined);
  if (csv === undefined) return unreadableRoster();
  const { columns, rows } = csv;
  if (rows.some(({ cells }) => cells !== columns.length)) {
    return unreadableRoster();
  }
  for (const { row, values } of rows) {
    const unreadableValue = unreadableAttributeValue(values, {
      kind: 'row',
      position: row,
    });
    if (unreadableValue !== undefined) return unreadableValue;
  }

  if (rows.length === 0) return unusableRoster(EMPTY_ROSTER);
  const variableNames = attributeNames(rows.map(({ values }) => values));
  const unusableName = unusableAttributeName(variableNames);
  if (unusableName !== undefined) return unusableName;

  const read = await columnsOf(text, 'csv');
  if (read === undefined) return unreadableRoster();
  return Object.freeze({
    counts: Object.freeze({ nodes: rows.length, edges: 0 }),
    variableNames,
    columns: read,
  });
}

/**
 * A JSON roster, read exactly as far as the interview runtime reads it.
 *
 * Every entry of `nodes` is checked, not just counted: `loadExternalData`'s
 * `parseExternalNode` throws on an entry that is not an object, on one whose
 * attributes are not an object, and on any attribute value its
 * `VariableValueSchema` rejects, so a roster carrying any of those is a file
 * the interview cannot load. Counting it as a readable node here is what lets
 * a protocol commit a field pointing at a roster that fails when it is used,
 * with a manifest entry that looks perfectly valid — so the entry is named
 * and the file is refused instead.
 */
async function parseJsonRoster(
  text: string,
): Promise<RosterFacts | RosterProblem> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return unreadableRoster();
  }
  if (!isAttributeRecord(parsed)) return unreadableRoster();
  const nodes: readonly unknown[] | undefined = Array.isArray(parsed.nodes)
    ? parsed.nodes
    : undefined;
  const edges: readonly unknown[] = Array.isArray(parsed.edges)
    ? parsed.edges
    : [];
  if (nodes === undefined) return unreadableRoster();

  const nodeAttributes: Readonly<Record<string, unknown>>[] = [];
  for (const [index, node] of nodes.entries()) {
    // One-based, in the order the file lists its nodes.
    const position = index + 1;
    if (!isAttributeRecord(node)) {
      return unreadableRoster(
        createMessageError(resourceFailureMessages.rosterNodeNotObject, {
          position,
        }),
      );
    }
    const attributes: unknown = node[entityAttributesProperty];
    if (attributes === undefined) continue;
    if (!isAttributeRecord(attributes)) {
      return unreadableRoster(
        createMessageError(
          resourceFailureMessages.rosterNodeAttributesNotObject,
          { position },
        ),
      );
    }
    const unreadableValue = unreadableAttributeValue(attributes, {
      kind: 'node',
      position,
    });
    if (unreadableValue !== undefined) return unreadableValue;
    nodeAttributes.push(attributes);
  }

  if (nodes.length === 0 && edges.length === 0) {
    return unusableRoster(EMPTY_ROSTER);
  }
  const variableNames = attributeNames(nodeAttributes);
  const unusableName = unusableAttributeName(variableNames);
  if (unusableName !== undefined) return unusableName;

  const columns = await columnsOf(text, 'json');
  if (columns === undefined) return unreadableRoster();
  return Object.freeze({
    counts: Object.freeze({ nodes: nodes.length, edges: edges.length }),
    variableNames,
    columns,
  });
}

/**
 * The columns of a roster that has already been read and accepted, or
 * `undefined` in the case that should not arise: the shared reader refusing a
 * file that the checks above accepted.
 */
async function columnsOf(
  text: string,
  kind: 'csv' | 'json',
): Promise<readonly RosterColumn[] | undefined> {
  try {
    return Object.freeze(await readDataFileColumns({ content: text, kind }));
  } catch {
    return undefined;
  }
}

/**
 * The value check both roster formats are read through, because the interview
 * reads them through one: `loadExternalData`'s `parseExternalAttributes` runs
 * every attribute of a JSON node and of a CSV row through
 * {@link VariableValueSchema}, and throws on a value it rejects — a nested
 * object is the ordinary way a hand-edited roster gets one. The schema itself
 * is used rather than a check written to look like it, so a variable value the
 * protocol format learns to hold is one this gateway learns to accept.
 *
 * An absent value is passed over rather than refused, exactly as the runtime
 * passes over it: an empty cell is a value the roster does not carry, not a
 * value it carries wrongly.
 *
 * `entry` names the row in the researcher's own file, which with the attribute
 * name is the whole of what they have to go and fix. It picks between two
 * whole sentences rather than being dropped into one: "row" and "node" sit
 * inside a clause whose wording a translator has to be able to change.
 */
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

/** Which entry of the researcher's own file a roster problem is about. */
type RosterEntryPosition = Readonly<{
  kind: 'node' | 'row';
  /**
   * For a row, the row a spreadsheet shows, with the header as row 1; for a
   * node, its place in the file's list of nodes, counting from 1.
   */
  position: number;
}>;

/**
 * Sorted rather than in the order the file happens to list them, because this
 * is what a summary shows a researcher comparing two similarly named rosters,
 * and a row that names its columns in a different order is the same roster.
 */
function attributeNames(
  attributes: readonly Readonly<Record<string, unknown>>[],
): readonly string[] {
  const names = new Set<string>();
  for (const record of attributes) {
    for (const name of Object.keys(record)) names.add(name);
  }
  return Object.freeze([...names].toSorted());
}

function isAttributeRecord(
  value: unknown,
): value is Readonly<Record<string, unknown>> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
