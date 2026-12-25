import {
  CODEBOOK_ENTITIES,
  type Finding,
} from '@codaco/protocol-builder-core/review/contract';
import {
  findArrayMember,
  formatPath,
  isJsonObject,
  parsePath,
  readPath,
} from '@codaco/protocol-builder-core/review/fixPath';
import {
  isLocalizedValue,
  writesPlaceholder,
} from '@codaco/protocol-builder-core/review/protocolFix';
import type { StoredOperation } from '@codaco/protocol-builder-core/review/record';
import {
  collectLocalizedStrings,
  type CurrentProtocol,
  escapeMessageText,
  isBlankText,
  messageText,
} from '@codaco/protocol-validation';

import { isValidationWithNumberValue } from '../codebook/variableValidation.ts';
import type { EditorPlace } from '../host/editorHost.ts';

/**
 * What a fix and a finding mean on screen, as data: the UI turns it into
 * words.
 */

/** One text a fix rewrites: the text now and the text after the fix. */
type FixEditCommon = {
  path: string;
  /** The plain text there now; null when there is none. */
  now: string | null;
  after: string;
  /** The language, when the text is one translation of a localized string. */
  locale: string | null;
  /**
   * The text's translations in the protocol's other languages, which the fix
   * keeps as they are (as the app's own editors do), sorted. They may no
   * longer say the same thing.
   */
  otherTranslations: string[];
  markdown: boolean;
  /** The text is one paragraph, as its field declares. */
  singleLine: boolean;
  /**
   * The localized text's path with array members by position, as
   * `nameLocalizedText` reads it; null for anything but a translation.
   */
  textPath: (string | number)[] | null;
  editable: boolean;
};

/**
 * A text; a stage's name, which is one plain string and not translated; or a
 * number setting: `setting` is its key, such as `maxSelected`, and `owner`
 * the attribute or stage it belongs to.
 */
export type FixTextEdit = FixEditCommon &
  (
    | { kind: 'text' }
    | { kind: 'stageName' }
    | { kind: 'number'; setting: string; owner: string | null }
  );

const STAGE_NUMBER_SETTINGS = new Set([
  'minNodes',
  'maxNodes',
  'concentricCircles',
]);

const numberSettingOwner = (
  protocol: CurrentProtocol,
  segments: readonly string[],
): string | null => {
  const variables = segments.indexOf('variables');
  if (variables !== -1 && variables + 1 < segments.length) {
    const variable = readPath(protocol, segments.slice(0, variables + 2));
    return variable.found &&
      isJsonObject(variable.value) &&
      typeof variable.value.name === 'string'
      ? variable.value.name
      : null;
  }
  if (segments[0] === 'stages') {
    const stage = protocol.stages.find(({ id }) => id === segments[1]);
    return stage?.label || null;
  }
  return null;
};

export type FixEdits = Readonly<Record<string, string>>;

const plainText = (value: string, isTranslation: boolean) =>
  isTranslation ? messageText(value) : value;

const isLiteralMessage = (value: string) =>
  escapeMessageText(messageText(value)) === value;

const probeAt = (value: unknown, segments: readonly string[]): unknown => {
  const [head, ...rest] = segments;
  if (head === undefined) return {};
  if (Array.isArray(value)) {
    return [probeAt(value[findArrayMember(value, head)], rest)];
  }
  const literals = isJsonObject(value)
    ? Object.fromEntries(
        Object.entries(value).filter(
          ([, field]) => typeof field !== 'object' || field === null,
        ),
      )
    : {};
  return {
    ...literals,
    [head]: probeAt(isJsonObject(value) ? value[head] : undefined, rest),
  };
};

type TextShape = Pick<FixEditCommon, 'markdown' | 'singleLine' | 'textPath'>;

const positionPath = (
  protocol: CurrentProtocol,
  segments: readonly string[],
): (string | number)[] | null => {
  const path: (string | number)[] = [];
  let node: unknown = protocol;
  for (const segment of segments) {
    if (Array.isArray(node)) {
      const index = findArrayMember(node, segment);
      if (index === -1) return null;
      path.push(index);
      node = node[index];
    } else {
      path.push(segment);
      node = isJsonObject(node) ? node[segment] : undefined;
    }
  }
  return path;
};

/** The shape and place of the localized text at `segments`. */
const textShapeAt = (
  protocol: CurrentProtocol,
  segments: readonly string[],
): TextShape => {
  const [hit] = collectLocalizedStrings(probeAt(protocol, segments));
  return {
    markdown: hit?.format === 'markdown',
    singleLine: hit?.lines === 'single',
    textPath: positionPath(protocol, segments),
  };
};

const PLAIN_TEXT: TextShape = {
  markdown: false,
  singleLine: false,
  textPath: null,
};

const isStageNamePath = (segments: readonly string[]) =>
  segments.length === 3 && segments[0] === 'stages' && segments[2] === 'label';

const parsed = (value: string | null): unknown => {
  if (value === null) return undefined;
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return undefined;
  }
};

/** One `set` operation's text edits, read against `protocol`. */
const describeSet = (
  protocol: CurrentProtocol,
  operation: StoredOperation,
): FixTextEdit[] => {
  const { locales } = protocol.localization;
  const after = parsed(operation.value);
  const segments = parsePath(operation.path);
  if (segments === null) return [];
  const target = readPath(protocol, segments);

  // A whole localized string: one edit per translation it changes, and the
  // translations it keeps as they are named beside each.
  if (isLocalizedValue(after, locales)) {
    const before =
      target.found && isLocalizedValue(target.value, locales)
        ? target.value
        : {};
    const changed = Object.keys(after)
      .filter((locale) => before[locale] !== after[locale])
      .toSorted();
    const kept = Object.keys(before)
      .filter((locale) => !changed.includes(locale))
      .toSorted();
    const shape = textShapeAt(protocol, segments);
    return changed.map((locale) => {
      const now = before[locale];
      return {
        path: formatPath([...segments, locale]),
        now: now === undefined ? null : plainText(now, true),
        after: plainText(after[locale] ?? '', true),
        locale,
        otherTranslations: kept,
        ...shape,
        kind: 'text',
        editable: isLiteralMessage(after[locale] ?? ''),
      };
    });
  }

  if (typeof after === 'number') {
    const setting = segments.at(-1) ?? '';
    const known = segments.includes('validation')
      ? isValidationWithNumberValue(setting)
      : STAGE_NUMBER_SETTINGS.has(setting);
    if (!known) return [];
    return [
      {
        path: operation.path,
        now:
          target.found && typeof target.value === 'number'
            ? String(target.value)
            : null,
        after: String(after),
        locale: null,
        otherTranslations: [],
        ...PLAIN_TEXT,
        kind: 'number',
        setting,
        owner: numberSettingOwner(protocol, segments),
        editable: true,
      },
    ];
  }

  if (typeof after !== 'string') return [];
  if (isStageNamePath(segments)) {
    return [
      {
        path: operation.path,
        now:
          target.found && typeof target.value === 'string'
            ? target.value
            : null,
        after,
        locale: null,
        otherTranslations: [],
        ...PLAIN_TEXT,
        singleLine: true,
        kind: 'stageName',
        editable: true,
      },
    ];
  }
  const last = segments.at(-1) ?? '';
  const parent = readPath(protocol, segments.slice(0, -1));
  const isTranslation =
    parent.found &&
    locales.includes(last) &&
    (isLocalizedValue(parent.value, locales) ||
      (typeof parent.value === 'object' &&
        parent.value !== null &&
        Object.keys(parent.value).length === 0));
  const now =
    target.found && typeof target.value === 'string'
      ? plainText(target.value, isTranslation)
      : null;
  const otherTranslations =
    isTranslation && parent.found && isLocalizedValue(parent.value, locales)
      ? Object.keys(parent.value)
          .filter((locale) => locale !== last)
          .toSorted()
      : [];
  return [
    {
      path: operation.path,
      now,
      after: plainText(after, isTranslation),
      locale: isTranslation ? last : null,
      otherTranslations,
      ...(isTranslation
        ? textShapeAt(protocol, segments.slice(0, -1))
        : PLAIN_TEXT),
      kind: 'text',
      editable: isTranslation && isLiteralMessage(after),
    },
  ];
};

const describeSetSafely = (
  protocol: CurrentProtocol,
  operation: StoredOperation,
): FixTextEdit[] => {
  try {
    return describeSet(protocol, operation);
  } catch {
    return [];
  }
};

const editedValue = (edit: FixTextEdit, input: string): unknown => {
  if (edit.kind === 'text') return escapeMessageText(input);
  // The rest of a name's rules (its length, and that it is one line) are the
  // schema's, which the edited protocol is checked against. The schema lets a
  // finish stage's name be empty, but a fix that renames a stage names it.
  if (edit.kind === 'stageName') return isBlankText(input) ? undefined : input;
  const number = Number(input);
  return input.trim() !== '' && Number.isFinite(number) ? number : undefined;
};

/**
 * A fix's operations with the researcher's own values, keyed by edit path,
 * in place of the suggested ones. Null when a value cannot be written, such
 * as a number field that does not hold a number or a blank stage name, or when a placeholder
 * (`writesPlaceholder`) is still left to replace.
 */
export const applyFixEdits = (
  protocol: CurrentProtocol,
  operations: readonly StoredOperation[],
  edits: FixEdits,
): StoredOperation[] | null => {
  const result: StoredOperation[] = [];
  for (const operation of operations) {
    if (operation.op !== 'set') {
      result.push(operation);
      continue;
    }
    let value = parsed(operation.value);
    let changed = false;
    for (const edit of describeSetSafely(protocol, operation)) {
      const input = edits[edit.path];
      if (input === undefined || !edit.editable) continue;
      const next = editedValue(edit, input);
      if (next === undefined) return null;
      if (edit.path === operation.path) {
        value = next;
      } else if (edit.locale !== null && isJsonObject(value)) {
        value = { ...value, [edit.locale]: next };
      } else {
        continue;
      }
      changed = true;
    }
    const written = changed
      ? { ...operation, value: JSON.stringify(value) }
      : operation;
    if (writesPlaceholder(written, protocol)) return null;
    result.push(written);
  }
  return result;
};

/**
 * Whether the researcher can replace every placeholder the fix writes by
 * editing its texts. A placeholder anywhere else (in something the fix adds,
 * or in a text it sets that cannot be edited) can only reach participants as
 * it is, so such a fix is not offered.
 */
export const placeholdersReplaceable = (
  protocol: CurrentProtocol,
  operations: readonly StoredOperation[],
): boolean => {
  const replaced = Object.fromEntries(
    describeFixTextEdits(protocol, operations)
      .filter((edit) => edit.editable && edit.kind !== 'number')
      .map((edit) => [edit.path, 'text']),
  );
  const result = applyFixEdits(protocol, operations, replaced);
  return (
    result !== null &&
    !result.some((operation) => writesPlaceholder(operation, protocol))
  );
};

/**
 * Every text a fix's `set` operations write, read against `protocol`: a
 * string, or each translation a whole localized string changes. An
 * operation that cannot be read is left out rather than allowed to throw.
 */
export const describeFixTextEdits = (
  protocol: CurrentProtocol,
  operations: readonly StoredOperation[],
): FixTextEdit[] =>
  operations.flatMap((operation): FixTextEdit[] =>
    operation.op === 'set' ? describeSetSafely(protocol, operation) : [],
  );

type CodebookEntity = (typeof CODEBOOK_ENTITIES)[number];

/** Where a finding is, for display and for a link to it. */
export type FindingLocation =
  | {
      kind: 'stage';
      stageId: string;
      /** 1-based, as the Stages screen numbers stages. */
      position: number;
      label: string;
      /** The stage editor. */
      place: EditorPlace;
    }
  | {
      kind: 'codebook';
      entity: CodebookEntity;
      /** Null for ego and the interview, or when the type no longer exists. */
      typeId: string | null;
      typeName: string | null;
      place: EditorPlace;
    }
  | { kind: 'protocol' };

/**
 * Where `finding` is in `protocol` as it stands now. A stage that has since
 * been deleted reads as the protocol as a whole; a type that has, as the
 * codebook without a type.
 */
export const resolveFindingLocation = (
  protocol: CurrentProtocol,
  finding: Pick<Finding, 'stageId' | 'codebookEntity' | 'codebookTypeId'>,
): FindingLocation => {
  if (finding.stageId !== null) {
    const index = protocol.stages.findIndex(
      (stage) => stage.id === finding.stageId,
    );
    const stage = protocol.stages[index];
    if (stage) {
      return {
        kind: 'stage',
        stageId: stage.id,
        position: index + 1,
        label: stage.label,
        place: { page: 'stage', stageId: stage.id },
      };
    }
  }
  const entity = finding.codebookEntity;
  if (entity === 'ego' || entity === 'interview') {
    return {
      kind: 'codebook',
      entity,
      typeId: null,
      typeName: null,
      place: { page: 'codebook', link: { entity } },
    };
  }
  if (entity === 'node' || entity === 'edge') {
    const typeId = finding.codebookTypeId;
    const types = protocol.codebook[entity] ?? {};
    const type =
      typeId !== null && Object.hasOwn(types, typeId) ? types[typeId] : null;
    return type && typeId !== null
      ? {
          kind: 'codebook',
          entity,
          typeId,
          typeName: type.name,
          place: { page: 'codebook', link: { entity, type: typeId } },
        }
      : {
          kind: 'codebook',
          entity,
          typeId: null,
          typeName: null,
          place: { page: 'codebook' },
        };
  }
  return { kind: 'protocol' };
};

/**
 * Where the researcher makes a fix themselves: a finding's location, or the
 * Stages screen, where stages are added, removed and reordered.
 */
export type FixPlace = FindingLocation | { kind: 'stages'; place: EditorPlace };

const STAGES: FixPlace = { kind: 'stages', place: { page: 'stages' } };

const isCodebookEntity = (value: unknown): value is CodebookEntity =>
  CODEBOOK_ENTITIES.some((entity) => entity === value);

/**
 * The id of the one stage `operations` add, when adding it is the only
 * change they make to the list of stages; null otherwise.
 */
const addedStageId = (
  operations: readonly StoredOperation[],
): string | null => {
  const listChanges = operations.filter((operation) => {
    const segments = parsePath(operation.path);
    return (
      segments?.[0] === 'stages' &&
      (segments.length === 1 ||
        (segments.length === 2 &&
          (operation.op === 'insert' || operation.op === 'remove')))
    );
  });
  const [only] = listChanges;
  if (listChanges.length !== 1 || only?.op !== 'insert') return null;
  const stage = parsed(only.value);
  return isJsonObject(stage) && typeof stage.id === 'string' ? stage.id : null;
};

/**
 * Where a fix's edits land, which is where the researcher would make them:
 * the Stages screen for one that adds or removes stages (or edits several),
 * the stage for one that edits one stage, the codebook (or one type in it)
 * for one that edits only the codebook. Anything else, advice with no edits
 * included, is made where the finding is.
 */
export const resolveFixPlace = (
  protocol: CurrentProtocol,
  operations: readonly StoredOperation[],
  location: FindingLocation,
): FixPlace => {
  const paths = operations.flatMap((operation) => {
    const segments = parsePath(operation.path);
    return segments === null ? [] : [{ op: operation.op, segments }];
  });
  if (paths.length === 0) return location;

  const changesStageList = paths.some(
    ({ op, segments }) =>
      segments[0] === 'stages' &&
      (segments.length === 1 ||
        (segments.length === 2 && (op === 'insert' || op === 'remove'))),
  );
  if (changesStageList) {
    // A fix that only adds one stage is about that stage once it is there:
    // after it is made, it is the place to see and adjust what it added.
    const added = addedStageId(operations);
    if (added !== null) {
      const stage = resolveFindingLocation(protocol, {
        stageId: added,
        codebookEntity: null,
        codebookTypeId: null,
      });
      if (stage.kind === 'stage') return stage;
    }
    return STAGES;
  }

  const stageIds = new Set(
    paths.flatMap(({ segments }) =>
      segments[0] === 'stages' && segments[1] !== undefined
        ? [segments[1]]
        : [],
    ),
  );
  if (stageIds.size > 1) return STAGES;
  const [stageId] = stageIds;
  if (stageId !== undefined) {
    const stage = resolveFindingLocation(protocol, {
      stageId,
      codebookEntity: null,
      codebookTypeId: null,
    });
    return stage.kind === 'stage' ? stage : location;
  }

  if (!paths.every(({ segments }) => segments[0] === 'codebook')) {
    return location;
  }
  const entities = new Set(paths.map(({ segments }) => segments[1]));
  const [entity] = entities;
  // Edits to more than one part of the codebook are made on the page.
  if (entities.size !== 1 || !isCodebookEntity(entity)) {
    return {
      kind: 'codebook',
      entity: 'node',
      typeId: null,
      typeName: null,
      place: { page: 'codebook' },
    };
  }
  const types = new Set(paths.map(({ segments }) => segments[2]));
  const [typeId] = types;
  return resolveFindingLocation(protocol, {
    stageId: null,
    codebookEntity: entity,
    codebookTypeId:
      (entity === 'node' || entity === 'edge') &&
      types.size === 1 &&
      typeId !== undefined
        ? typeId
        : null,
  });
};
