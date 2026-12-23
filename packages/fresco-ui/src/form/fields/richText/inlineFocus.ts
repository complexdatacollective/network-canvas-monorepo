'use client';

import type { Editor } from '@tiptap/core';
import { NodeSelection } from '@tiptap/pm/state';
import { useEditorState } from '@tiptap/react';
import { useLayoutEffect } from 'react';

/**
 * Whether what is selected in `editor` is one element of a line: a value or
 * inline logic, and not text that contains one.
 */
export const useInlineSelected = (editor: Editor | null): boolean =>
  useEditorState({
    editor,
    selector: () => {
      const selection =
        editor === null || editor.isDestroyed ? null : editor.state.selection;
      return selection instanceof NodeSelection && selection.node.isInline;
    },
  }) ?? false;

/**
 * Keeps the focus ring on a value or inline logic while its settings are open
 * and focus is in them, outside the text. Call it from a component that is
 * mounted only while the settings are open, with the element that they opened
 * from, as `onActivate` gave it. Anything else, such as the button of a
 * block's settings, is left as it is.
 */
export const useInlineSettingsOpen = (openedFrom: unknown): void => {
  useLayoutEffect(() => {
    if (
      !(openedFrom instanceof Element) ||
      !openedFrom.matches('[data-inline-value], [data-versions-pill]')
    ) {
      return undefined;
    }
    openedFrom.setAttribute('data-settings-open', '');
    return () => openedFrom.removeAttribute('data-settings-open');
  }, [openedFrom]);
};
