import { isBlankMessage, isBlankText } from '../localization/blankText.ts';
import { messageText } from '../localization/messageSyntax.ts';
import type { ProtocolValidationIssue } from '../validation/validate-protocol.ts';
import { originalPositionOf } from './originalPositions.ts';

/**
 * A place in a migrated protocol that is empty, where the migration copied
 * the researcher's own content rather than writing anything of its own.
 */
export type RefusedContentProblem = {
  /** Segments from the migrated protocol's root, as the issue reported them. */
  path: (string | number)[];
  /**
   * Where it is, in plain English a researcher can follow in Architect: the
   * stage and field, or the type, attribute and option.
   */
  place: string;
  /**
   * The schema's own message, in English, as validation reports it, or, for
   * a layout, what to choose instead.
   */
  message: string;
};

type Path = readonly (string | number)[];
type Fields = Record<string, unknown>;

const isRecord = (value: unknown): value is Fields =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const valueAt = (root: unknown, path: Path): unknown =>
  path.reduce<unknown>((value, segment) => {
    if (Array.isArray(value) && typeof segment === 'number') {
      return value[segment];
    }
    return isRecord(value) ? value[String(segment)] : undefined;
  }, root);

/** Nothing there, or text that shows nothing, as the schema judges it. */
const isBlankContent = (value: unknown): boolean => {
  if (value === undefined || value === null) return true;
  if (typeof value === 'string') {
    return value.trim() === '' || isBlankText(value) || isBlankMessage(value);
  }
  if (isRecord(value)) {
    return Object.values(value).every(
      (message) => typeof message === 'string' && isBlankMessage(message),
    );
  }
  return false;
};

/** The text a localized field shows in the protocol's default language. */
const shownText = (protocol: unknown, value: unknown): string | undefined => {
  if (typeof value === 'string') return value.trim() || undefined;
  if (!isRecord(value)) return undefined;
  const localization = valueAt(protocol, ['localization', 'defaultLocale']);
  const preferred =
    typeof localization === 'string' ? value[localization] : undefined;
  const message =
    typeof preferred === 'string'
      ? preferred
      : Object.values(value).find(
          (candidate): candidate is string => typeof candidate === 'string',
        );
  if (message === undefined) return undefined;
  return messageText(message).trim() || undefined;
};

const quoted = (text: string) => `“${text}”`;

// Named by its label, not its position: the migration may add stages (an
// introduction before a Family Pedigree), so a position in the migrated
// protocol is not the one the researcher sees in the Architect that made it.
// A stage with no name was given `Stage` and its own position before any
// stage was added, so the label is always there to name it by.
const stagePlace = (protocol: unknown, index: number): string => {
  const label = shownText(
    protocol,
    valueAt(protocol, ['stages', index, 'label']),
  );
  return label === undefined ? 'A stage' : `Stage ${quoted(label)}`;
};

const ENTITY_NAMES = { node: 'Node type', edge: 'Edge type' } as const;

const typePlace = (protocol: unknown, entity: 'node' | 'edge', id: string) => {
  const name = valueAt(protocol, ['codebook', entity, id, 'name']);
  return typeof name === 'string' && name.trim() !== ''
    ? `${ENTITY_NAMES[entity]} ${quoted(name)}`
    : `${ENTITY_NAMES[entity]} with no name`;
};

const ownerPlace = (protocol: unknown, owner: Path): string => {
  const [, entity, id] = owner;
  if (entity === 'ego') return 'Ego';
  return entity === 'node' || entity === 'edge'
    ? typePlace(protocol, entity, String(id))
    : 'Codebook';
};

const attributePlace = (protocol: unknown, attribute: Path): string => {
  const name = valueAt(protocol, [...attribute, 'name']);
  const owner = ownerPlace(protocol, attribute.slice(0, -2));
  return typeof name === 'string' && name.trim() !== ''
    ? `${owner}, attribute ${quoted(name)}`
    : `${owner}, an attribute with no name`;
};

/** A Network Composer stage's form for one edge type, named by that type. */
const edgeFormPlace = (protocol: unknown, stage: number, edge: number) => {
  const type = valueAt(protocol, [
    'stages',
    stage,
    'edges',
    edge,
    'subject',
    'type',
  ]);
  const name =
    typeof type === 'string'
      ? valueAt(protocol, ['codebook', 'edge', type, 'name'])
      : undefined;
  return typeof name === 'string' && name.trim() !== ''
    ? `form for edge type ${quoted(name)}`
    : `form for edge ${numberAt(protocol, ['stages', stage, 'edges', edge])}`;
};

/**
 * The 1-based position of the list item at `at`, as it stood in the protocol
 * the researcher made: repairs may have removed or reordered items before the
 * refusal (see `originalPositions.ts`). An item the migration created keeps
 * its position in the migrated document.
 */
const numberAt = (protocol: unknown, at: Path): number => {
  const index = at.at(-1);
  const original = originalPositionOf(valueAt(protocol, at));
  return (original ?? (typeof index === 'number' ? index : 0)) + 1;
};

/** An option by its position, with its label where it has one. */
const optionPlace = (protocol: unknown, at: Path): string => {
  const label = shownText(protocol, valueAt(protocol, [...at, 'label']));
  const option = `option ${numberAt(protocol, at)}`;
  return label === undefined ? option : `${option} (${quoted(label)})`;
};

const isIndex = (segment: unknown): segment is number =>
  typeof segment === 'number';
const isKey = (segment: unknown): segment is string =>
  typeof segment === 'string';

/**
 * Names a place the migration copies from the researcher's protocol and never
 * writes itself, or answers `undefined` when the path is anywhere else. A
 * trailing segment for a translation's language is allowed.
 */
const describePlace = (protocol: unknown, path: Path): string | undefined => {
  const [root, ...rest] = path;

  // Left empty when the migration to schema 9 removed every character of it,
  // each one a character that XML 1.0 cannot store.
  if (root === 'name' && rest.length === 0) return "The protocol's name";

  if (root === 'stages' && isIndex(rest[0])) {
    const stage = stagePlace(protocol, rest[0]);
    const stageAt = ['stages', rest[0]] as const;
    const [, field, a, b, c] = rest;
    const atEnd = (count: number) =>
      rest.length === count ||
      (rest.length === count + 1 && isKey(rest[count]));

    if (field === 'prompts' && isIndex(a) && b === 'text' && atEnd(4)) {
      return `${stage}, prompt ${numberAt(protocol, [...stageAt, 'prompts', a])}`;
    }
    if (
      field === 'prompts' &&
      isIndex(a) &&
      b === 'otherVariablePrompt' &&
      atEnd(4)
    ) {
      return `${stage}, prompt ${numberAt(protocol, [...stageAt, 'prompts', a])}, the question asking participants to describe an answer that is not listed`;
    }
    if (field === 'prompt' && atEnd(2)) return `${stage}, prompt`;
    if (
      field === 'nominationPrompts' &&
      isIndex(a) &&
      b === 'text' &&
      atEnd(4)
    ) {
      return `${stage}, nomination prompt ${numberAt(protocol, [...stageAt, 'nominationPrompts', a])}`;
    }
    if (
      field === 'form' &&
      a === 'fields' &&
      isIndex(b) &&
      c === 'prompt' &&
      atEnd(5)
    ) {
      return `${stage}, the question of form field ${numberAt(protocol, [...stageAt, 'form', 'fields', b])}`;
    }
    const [, , , , , d, e] = rest;
    // A Network Composer field's caption, present but blank: one left out is
    // given its attribute's name and never reaches here. The migration moves
    // a schema 8 stage's node form into its one node entry.
    if (
      field === 'nodes' &&
      isIndex(a) &&
      b === 'form' &&
      c === 'fields' &&
      isIndex(d) &&
      e === 'label' &&
      atEnd(7)
    ) {
      return `${stage}, node form, the label of field ${numberAt(protocol, [...stageAt, 'nodes', a, 'form', 'fields', d])}`;
    }
    if (
      field === 'edges' &&
      isIndex(a) &&
      b === 'form' &&
      c === 'fields' &&
      isIndex(d) &&
      e === 'label' &&
      atEnd(7)
    ) {
      return `${stage}, ${edgeFormPlace(protocol, rest[0], a)}, the label of field ${numberAt(protocol, [...stageAt, 'edges', a, 'form', 'fields', d])}`;
    }
    return undefined;
  }

  if (root !== 'codebook') return undefined;
  const [entity] = rest;

  // codebook.<node|edge>.<type>.name
  if (
    (entity === 'node' || entity === 'edge') &&
    isKey(rest[1]) &&
    rest[2] === 'name' &&
    rest.length === 3
  ) {
    return `${ENTITY_NAMES[entity]} with no name`;
  }

  // codebook.<node|edge>.<type>.variables.<attribute>… and codebook.ego.variables.<attribute>…
  const attributeAt =
    entity === 'ego' ? 2 : entity === 'node' || entity === 'edge' ? 3 : -1;
  if (attributeAt < 0 || rest[attributeAt - 1] !== 'variables') {
    return undefined;
  }
  if (!isKey(rest[attributeAt])) return undefined;
  const attribute = path.slice(0, attributeAt + 2);
  const below = rest.slice(attributeAt + 1);

  if (below.length === 1 && below[0] === 'name') {
    return `${ownerPlace(protocol, path.slice(0, attributeAt))}, an attribute with no name`;
  }
  if (
    below.length === 3 &&
    below[0] === 'options' &&
    isIndex(below[1]) &&
    below[2] === 'value'
  ) {
    return `${attributePlace(protocol, attribute)}, the value of ${optionPlace(protocol, [...attribute, 'options', below[1]])}`;
  }
  // An option's label is repaired from its value, so a label left blank
  // beside a blank value is refused with it: both say what the option means.
  if (
    (below.length === 3 || (below.length === 4 && isKey(below[3]))) &&
    below[0] === 'options' &&
    isIndex(below[1]) &&
    below[2] === 'label' &&
    isBlankContent(
      valueAt(protocol, [...attribute, 'options', below[1], 'value']),
    )
  ) {
    return `${attributePlace(protocol, attribute)}, the label of ${optionPlace(protocol, [...attribute, 'options', below[1]])}`;
  }
  return undefined;
};

type LayoutOwner = {
  place: string;
  missing: string;
  unknown: string;
};

/**
 * The stage or preset whose layout is at `path`, as schema 9 places it:
 * a Sociogram's layout comes from its prompts' layout variable, a Network
 * Composer's from its own, and a Narrative preset's from its own.
 */
const layoutOwnerAt = (
  protocol: unknown,
  path: Path,
): LayoutOwner | undefined => {
  const [root, stageIndex, field, presetIndex, presetField] = path;
  if (root !== 'stages' || !isIndex(stageIndex)) return undefined;
  const stage = stagePlace(protocol, stageIndex);
  const type = valueAt(protocol, ['stages', stageIndex, 'type']);
  if (field === 'layout' && path.length === 3) {
    if (type === 'Sociogram') {
      return {
        place: stage,
        missing:
          'None of the prompts on this stage chooses a layout variable, so there is no way to tell which layout the stage should use. Choose a layout variable for its prompts.',
        unknown:
          'The layout variable chosen by the prompts on this stage is not a layout attribute of any node type, so there is no way to tell which layout the stage should use. Choose a layout variable that the codebook defines.',
      };
    }
    if (type === 'NetworkComposer') {
      return {
        place: stage,
        missing:
          'This stage does not choose a layout variable, so there is no way to tell which layout the stage should use. Choose a layout variable for the stage.',
        unknown:
          'The layout variable chosen by this stage is not a layout attribute of any node type, so there is no way to tell which layout the stage should use. Choose a layout variable that the codebook defines.',
      };
    }
    return undefined;
  }
  if (
    type === 'Narrative' &&
    field === 'presets' &&
    isIndex(presetIndex) &&
    presetField === 'layout' &&
    path.length === 5
  ) {
    const presetAt = ['stages', stageIndex, 'presets', presetIndex];
    const label = shownText(
      protocol,
      valueAt(protocol, [...presetAt, 'label']),
    );
    const preset = `preset ${numberAt(protocol, presetAt)}`;
    return {
      place: `${stage}, ${label === undefined ? preset : `${preset} (${quoted(label)})`}`,
      missing:
        'This preset does not choose a layout variable, so there is no way to tell which layout the preset should use. Choose a layout variable for the preset.',
      unknown:
        'The layout variable chosen by this preset is not a layout attribute of any node type, so there is no way to tell which layout the preset should use. Choose a layout variable that the codebook defines.',
    };
  }
  return undefined;
};

/**
 * A layout that the migration could not take from the researcher's protocol:
 * schema 8 accepted a Sociogram, Network Composer or Narrative preset that
 * chose no layout variable, or one that is not a layout attribute, and the
 * migration copies the choice as it finds it (`moveLayoutVariablesToLayouts`).
 */
const findLayoutProblem = (
  protocol: unknown,
  issue: ProtocolValidationIssue,
): RefusedContentProblem | undefined => {
  const owner = layoutOwnerAt(protocol, issue.path);
  if (owner === undefined) return undefined;
  const value = valueAt(protocol, issue.path);
  const layouts = valueAt(protocol, ['codebook', 'layouts']);
  const defined =
    typeof value === 'string' &&
    isRecord(layouts) &&
    Object.hasOwn(layouts, value);
  if (defined) return undefined;
  return {
    path: issue.path,
    place: owner.place,
    message: value === undefined ? owner.missing : owner.unknown,
  };
};

/**
 * The content a migration refused to invent, when that is the only reason its
 * result is invalid; otherwise `undefined`.
 *
 * The migration to schema 9 repairs labels and titles, but copies a prompt or
 * question, an ordinal or categorical option's value, and a node type, edge
 * type or attribute name from the researcher's protocol without writing any of
 * them (`schema9BlankRequiredContent` in its notes says so to researchers).
 * The same goes for the protocol's name, which the migration only removes
 * characters from that XML 1.0 cannot store.
 * An option's label left blank beside a blank value goes with it, since the
 * label is repaired only from the value. So does a Network Composer field's
 * caption given as blank: one left out is given its attribute's name, but one
 * given as nothing is copied as written. Text that is only line breaks and
 * spaces is blank before the single-line join as after it, which leaves it as
 * it was, so it is judged the same way.
 * A layout that schema 8 left unchosen, or chose from something that is not
 * a layout attribute, is refused in the same way (`findLayoutProblem`), with
 * a message that says what to choose.
 * The blank-text sweep in `schemas/9/__tests__` proves every such place in two
 * complete protocols is refused here and nowhere else. So an issue
 * at one of those places, where the migrated value is empty or shows nothing,
 * is about the protocol's own content: the researcher left it blank. Any other
 * issue, alone or alongside these, may be a migration of ours that went wrong,
 * and the whole result is left to be reported as one.
 */
export const findRefusedContent = (
  migrated: unknown,
  issues: readonly ProtocolValidationIssue[],
): RefusedContentProblem[] | undefined => {
  if (issues.length === 0) return undefined;
  const problems: RefusedContentProblem[] = [];
  for (const issue of issues) {
    const layoutProblem = findLayoutProblem(migrated, issue);
    if (layoutProblem !== undefined) {
      problems.push(layoutProblem);
      continue;
    }
    const place = describePlace(migrated, issue.path);
    if (place === undefined || !isBlankContent(valueAt(migrated, issue.path))) {
      return undefined;
    }
    problems.push({ path: issue.path, place, message: issue.message });
  }
  return problems;
};

/** One line per problem: where it is, then what is wrong. */
export const formatRefusedContent = (
  problems: readonly RefusedContentProblem[],
): string =>
  problems.map((problem) => `${problem.place}: ${problem.message}`).join('\n');
