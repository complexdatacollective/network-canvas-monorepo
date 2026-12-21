import { isEqual } from 'es-toolkit';
import { useMemo } from 'react';

import {
  RichTextOutsideHistory,
  type RichTextOutsideValue,
} from '@codaco/fresco-ui/form/fields/RichTextEditor';

import { useLatest } from '../../state/useLatest.ts';
import type { EditorOwner, TextDefinitions } from './editorEnvironment.ts';

type Definitions = Readonly<Record<string, unknown>>;

const isDefinitions = (value: unknown): value is Definitions =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isTextDefinitions = (value: unknown): value is TextDefinitions =>
  isDefinitions(value) &&
  isDefinitions(value.conditions) &&
  isDefinitions(value.functions);

/**
 * `current` with each definition that differs between `from` and `to` made
 * as `to` has it: given where `to` has it, and taken out where it does not.
 */
const withChanges = (
  current: Definitions,
  from: Definitions,
  to: Definitions,
): Definitions => {
  const next: Record<string, unknown> = { ...current };
  for (const id of new Set([...Object.keys(from), ...Object.keys(to)])) {
    const inTo = Object.hasOwn(to, id);
    if (inTo === Object.hasOwn(from, id) && isEqual(from[id], to[id])) {
      continue;
    }
    if (inTo) next[id] = to[id];
    else delete next[id];
  }
  return next;
};

/**
 * How an owner that keeps its conditions and uses of functions as they are
 * (`TextDefinitions`), such as a stage, is read and written by the undo
 * history of each of its editors (`EditorOwner['history']`). `read` must give
 * a write at once. A step puts back, or makes again, only the conditions and
 * uses of functions that it changed: a change that another of the owner's
 * editors made meanwhile stands.
 */
export const textDefinitionsHistory = ({
  read,
  write,
}: Readonly<{
  read: () => TextDefinitions;
  write: (next: TextDefinitions) => void;
}>): RichTextOutsideValue => ({
  read,
  write: (to, from) => {
    if (!isTextDefinitions(to) || !isTextDefinitions(from)) return;
    const current = read();
    write({
      conditions: withChanges(
        current.conditions,
        from.conditions,
        to.conditions,
      ),
      functions: withChanges(current.functions, from.functions, to.functions),
    });
  },
});

/**
 * The undo history of one text editor for what its owner keeps outside the
 * text (`EditorOwner['history']`), given to that editor's field as its
 * `outsideHistory`, and the owner's `writeDefinitions` with each write made
 * a step of it: a rule changed in a popover that the editor opens is taken
 * back by the editor's Undo, with the text as it was, and made again by its
 * Redo. Each editor has a history of its own, so an editor opened in one of
 * the popovers takes back only what was changed in it.
 *
 * Undefined where the definitions are only read, or where the owner's writes
 * are no step of a history.
 */
export function useDefinitionsHistory(
  owner: EditorOwner | null,
  /** Whether the editor can write the owner's definitions. */
  writes: boolean,
): Readonly<{
  history: RichTextOutsideHistory;
  writeDefinitions: NonNullable<EditorOwner['writeDefinitions']>;
}> | null {
  const source = writes ? owner?.history : undefined;
  const ownerWrite = writes ? owner?.writeDefinitions : undefined;
  // Read when the history reads or writes, so the one history follows the
  // owner as it is drawn again.
  const latestSource = useLatest(source);
  // One history for the editor's whole life, made whether or not the editor
  // can write at the moment: an editor is disabled while its form is
  // submitted and then enabled again, and the steps that its text's history
  // already contains belong to this history, so a new one would leave them
  // with nothing to undo.
  const kept = useMemo(
    () =>
      new RichTextOutsideHistory({
        read: () => latestSource()?.read(),
        write: (to, from) => latestSource()?.write(to, from),
        historyStart: () => latestSource()?.historyStart?.(),
      }),
    [latestSource],
  );
  const history = source === undefined ? null : kept;
  if (history === null || ownerWrite === undefined) return null;
  return {
    history,
    writeDefinitions: (update) => history.change(() => ownerWrite(update)),
  };
}
