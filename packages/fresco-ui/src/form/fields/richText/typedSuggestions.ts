'use client';

import { type Editor, Extension } from '@tiptap/core';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import type { EditorView } from '@tiptap/pm/view';
import { useCallback, useRef, useState } from 'react';

/** What is typed at the caret to ask for suggestions, and where it starts. */
export type TypedAtCaret = Readonly<{ from: number; typed: string }>;

/**
 * What an editor's suggestions are driven through. The field owns the list
 * and what is highlighted in it; an editor (the field's, or one of a
 * version's) reports what is typed at its caret, and offers each key to the
 * list before acting on it itself.
 */
export type TypedSuggestionHooks = {
  /** What is now typed at the caret of `editor`, or null where nothing is. */
  onTyped: (editor: Editor, found: TypedAtCaret | null) => void;
  /** Whether the list took the key, which the editor then leaves alone. */
  onKey: (event: KeyboardEvent) => boolean;
};

/**
 * Acts on a key in a list of suggestions, and says whether the list took it:
 * the arrow keys highlight the next option or the one before, round from
 * either end to the other, and Enter or Tab picks the one highlighted.
 */
export const takeSuggestionKey = <Option>(
  event: KeyboardEvent,
  {
    options,
    highlighted,
    onHighlight,
    onPick,
  }: Readonly<{
    options: readonly Option[];
    highlighted: Option | undefined;
    onHighlight: (option: Option) => void;
    onPick: (option: Option) => void;
  }>,
): boolean => {
  if (highlighted === undefined) return false;
  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    const step = event.key === 'ArrowDown' ? 1 : -1;
    const index = options.indexOf(highlighted) + step;
    const next = options[(index + options.length) % options.length];
    if (next !== undefined) onHighlight(next);
    return true;
  }
  if (event.key === 'Enter' || event.key === 'Tab') {
    onPick(highlighted);
    return true;
  }
  return false;
};

/**
 * Follows what is typed to ask for suggestions (`:smi`, `/ima`, …) and
 * reports it, so the field can draw a list beside the caret while the
 * keyboard stays in the text. `read` finds it at the end of the text of the
 * line up to the caret. The list opens on an edit, never on the caret merely
 * arriving there, and stays away from a place it was dismissed at until the
 * caret leaves it.
 */
export const createTypedSuggestions = (
  name: string,
  read: (before: string) => string | undefined,
  hooks: TypedSuggestionHooks,
) => {
  const typedAt = (view: EditorView): TypedAtCaret | null => {
    const { selection } = view.state;
    if (!selection.empty || !view.hasFocus()) return null;
    const { $from } = selection;
    const typed = read(
      $from.parent.textBetween(0, $from.parentOffset, undefined, ' '),
    );
    return typed === undefined
      ? null
      : { from: $from.pos - typed.length, typed };
  };
  return Extension.create({
    name,
    // An open list takes its keys before the block that the caret is in: in
    // a field's question, Enter moves to the hint and Escape selects the
    // field. Above `fieldBlock` (1000) and `inlineValueKeys` (1100).
    priority: 1200,
    addProseMirrorPlugins() {
      const { editor } = this;
      let open = false;
      let dismissedAt: number | undefined;
      const report = (found: TypedAtCaret | null) => {
        open = found !== null;
        hooks.onTyped(editor, found);
      };
      return [
        new Plugin({
          key: new PluginKey(name),
          view: () => ({
            update: (view, previous) => {
              const found = typedAt(view);
              if (found === null) {
                dismissedAt = undefined;
                if (open) report(null);
                return;
              }
              if (found.from === dismissedAt) return;
              if (open || !previous.doc.eq(view.state.doc)) report(found);
            },
            destroy: () => {
              if (open) report(null);
            },
          }),
          props: {
            handleKeyDown: (view, event) => {
              if (!open) return false;
              if (event.key === 'Escape') {
                // Escape is spent here: a dialog around the text must not
                // also take it as a request to close.
                event.stopPropagation();
                dismissedAt = typedAt(view)?.from;
                report(null);
                return true;
              }
              return hooks.onKey(event);
            },
            handleDOMEvents: {
              blur: () => {
                if (open) report(null);
                return false;
              },
            },
          },
        }),
      ];
    },
  });
};

/**
 * The character that, typed at the start of a word, opens the Insert menu at
 * the caret; the letters typed after it narrow the menu.
 */
export const INSERT_MENU_TRIGGER = '/';

const TYPED_COMMAND = /(?:^|\s)(\/(?:[\p{L}\p{N}]+(?: [\p{L}\p{N}]+)* ?)?)$/u;

/**
 * What `before` (the text of the line up to the caret) ends with, slash
 * included, where that asks for the Insert menu: `/ima` in "Look: /ima". A
 * slash inside a word or with a space after it ("and/or", "yes / no") is
 * punctuation.
 */
export const typedInsertCommand = (before: string): string | undefined =>
  TYPED_COMMAND.exec(before)?.[1];

/** An editor's Insert menu asked for by typing: in which editor, and where. */
export type TypedInsertCommand = TypedAtCaret & Readonly<{ editor: Editor }>;

/**
 * The state of the Insert menu that `INSERT_MENU_TRIGGER` opens in the text.
 * The editors hold `hooks` for as long as they live, so a key reaches the
 * menu as it was last drawn, which gives its handler to `onKeys`.
 */
export function useTypedInsertCommand() {
  const [command, setCommand] = useState<TypedInsertCommand | null>(null);
  const keys = useRef<(event: KeyboardEvent) => boolean>(() => false);
  const [hooks] = useState((): TypedSuggestionHooks => ({
    onTyped: (editor, found) =>
      setCommand(found === null ? null : { ...found, editor }),
    onKey: (event) => keys.current(event),
  }));
  const onKeys = useCallback((handler: (event: KeyboardEvent) => boolean) => {
    keys.current = handler;
  }, []);
  const close = useCallback(() => setCommand(null), []);
  return { command, close, hooks, onKeys };
}
