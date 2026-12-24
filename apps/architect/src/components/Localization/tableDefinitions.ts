import { isEqual } from 'es-toolkit';

import type { FieldValue } from '@codaco/fresco-ui/form/store/types';
import type {
  TextDefinitionKey,
  OwnerTextDefinitions,
} from '@codaco/protocol-builder-core/operations/localeOperations';
import {
  type CurrentProtocol,
  type LocaleTag,
  ownerOfTextPath,
  type TextOwnerPath,
  type TextPlace,
} from '@codaco/protocol-validation';
import { isRecord, valueAtPath } from '@codaco/shared-consts';
import type { RootState } from '~/ducks/store';
import { getProtocol } from '~/selectors/protocol';

import {
  pathKey,
  readCellValue,
  readTranslationFieldName,
  type TextPath,
  translationFieldName,
  type CellValue,
} from './cellNames';
import {
  type CellLogic,
  latestOrder,
  patchAfterWrite,
  withPatch,
  withPatches,
} from './logicEdits';

/**
 * The conditions and uses of functions of each owner of text (a stage, or a
 * codebook entity type) as the translation table holds them. A cell's logic
 * changes are kept with the cell (see `logicEdits`).
 */

type Values = Readonly<Record<string, FieldValue>>;

type Definitions = Readonly<Record<string, unknown>>;

const NO_DEFINITIONS: Definitions = Object.freeze({});

/** The text definitions that `owner` has in `protocol`, of one kind. */
const storedDefinitions = (
  protocol: CurrentProtocol | null,
  owner: TextOwnerPath,
  key: TextDefinitionKey,
): Definitions => {
  const held = valueAtPath(protocol, [...owner, key]);
  return isRecord(held) ? held : NO_DEFINITIONS;
};

/** A cell the table holds, read from its field. */
type HeldCell = Readonly<{
  name: string;
  path: TextPath;
  locale: LocaleTag;
  value: CellValue;
}>;

const heldCells = (values: Values): HeldCell[] =>
  Object.entries(values).flatMap(([name, value]) => {
    const cell = readTranslationFieldName(name);
    return cell === undefined
      ? []
      : [{ name, ...cell, value: readCellValue(value) }];
  });

/** The cells of the texts of `owner` that have changed its logic. */
const logicOfOwner = (
  values: Values,
  owner: TextOwnerPath,
  except?: string,
): readonly CellLogic[] =>
  heldCells(values).flatMap(({ name, path, value }) => {
    if (name === except || value.logic === undefined) return [];
    const of = ownerOfTextPath(path);
    return of !== undefined && isEqual(of, owner) ? [value.logic] : [];
  });

const TEXT_DEFINITION_KEYS = [
  'conditions',
  'functions',
] as const satisfies readonly TextDefinitionKey[];

/**
 * The conditions or uses of functions of `owner` as the table holds them:
 * the protocol's, with the changes of every cell but `except` applied (see
 * `withPatches`).
 */
export const definitionsInTable = (
  state: RootState,
  values: Values,
  owner: TextOwnerPath,
  key: TextDefinitionKey,
  except?: string,
): Definitions =>
  withPatches(
    storedDefinitions(getProtocol(state), owner, key),
    logicOfOwner(values, owner, except).map((logic) => logic[key]),
  );

/**
 * The conditions and uses of functions that the table changes: each that a
 * cell's logic changed and that differs from the protocol's.
 */
export const definitionDraftsIn = (
  state: RootState,
  values: Values,
): OwnerTextDefinitions[] => {
  const owners = new Map<string, TextOwnerPath>();
  for (const { path, value } of heldCells(values)) {
    const owner = value.logic === undefined ? undefined : ownerOfTextPath(path);
    if (owner !== undefined) owners.set(pathKey(owner), owner);
  }
  const protocol = getProtocol(state);
  return [...owners.values()].flatMap((owner) =>
    TEXT_DEFINITION_KEYS.flatMap((key) => {
      if (logicOfOwner(values, owner).every((logic) => !logic[key])) return [];
      const value = definitionsInTable(state, values, owner, key);
      return isEqual(value, storedDefinitions(protocol, owner, key))
        ? []
        : [{ owner, key, value }];
    }),
  );
};

/**
 * The logic of the cell at `path` in `locale` once its editor writes `next`
 * as its owner's conditions or uses of functions.
 */
export const logicWrite = (
  state: RootState,
  values: Values,
  cell: Readonly<{ path: TextPath; locale: LocaleTag }>,
  key: TextDefinitionKey,
  next: Definitions,
): CellLogic | undefined => {
  const owner = ownerOfTextPath(cell.path);
  const name = translationFieldName(cell.path, cell.locale);
  const current = readCellValue(values[name]).logic;
  if (owner === undefined) return current;
  const patches = heldCells(values).flatMap(({ value }) =>
    value.logic === undefined
      ? []
      : TEXT_DEFINITION_KEYS.map((each) => value.logic?.[each]),
  );
  const patch = patchAfterWrite({
    previous: current?.[key],
    without: definitionsInTable(state, values, owner, key, name),
    shown: definitionsInTable(state, values, owner, key),
    next,
    order: latestOrder(patches) + 1,
  });
  return withPatch(current, key, patch);
};

/**
 * The paths whose cells are read for the conditions and uses of functions
 * of `owner`: each text of the owner, whose cell may have changed its logic.
 */
export const ownerTextPaths = (
  rows: readonly Readonly<{ path: TextPath; place: TextPlace }>[],
  owner: TextOwnerPath,
): TextPath[] =>
  rows.flatMap(({ path, place }) =>
    place.owner !== undefined && isEqual(place.owner, owner) ? [path] : [],
  );
