'use client';

import type { Editor } from '@tiptap/core';
import {
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';

import { type BlockChrome, BlockChromeContext } from './blockFrames';
import { isFocusGuard, isInPopup } from './popups';
import { conditionalSectionAt } from './sectionBlocks';

/*
 * When a conditional section shows its settings: exactly while it is selected, or the
 * selection is in one of its cases, and the researcher is working in the
 * editor. Of conditional sections in each other, only the innermost does. It needs no
 * button: selecting something else is what puts the settings away.
 */

/** What the researcher is doing in the page round one editor. */
type Attention = Readonly<{
  /**
   * Whether the researcher works in the editor's field, or in something that
   * was opened over the page from it (a list, a dialog).
   */
  engaged: () => boolean;
  /** Whether a pointer is down. */
  pressed: () => boolean;
  /** What the press that is ending, or has just ended, was on. */
  pressedOn: () => Element | null;
  subscribe: (listener: () => void) => () => void;
}>;

const attentions = new WeakMap<Editor, Attention>();

/**
 * Whether `target` is in the field of `editor`, its toolbar and the handles of
 * its blocks included; undefined for something that opened over the page, or
 * for no element of the page, which changes nothing.
 */
const isInField = (
  editor: Editor,
  target: EventTarget | null,
): boolean | undefined => {
  if (!(target instanceof Element) || editor.isDestroyed) return undefined;
  const { dom } = editor.view;
  // First, as one can be in the field.
  if (isFocusGuard(target)) return undefined;
  if ((dom.closest('[data-rich-text-field]') ?? dom).contains(target)) {
    return true;
  }
  return isInPopup(target, dom) || target === dom.ownerDocument.documentElement
    ? undefined
    : false;
};

/**
 * Follows the keyboard and the pointer over the whole page. The field's own
 * account of whether it has focus (`useFocusWithin`) does not do here: it
 * does not know of a dialog that is opened imperatively, such as the question
 * before a case is deleted, behind which the settings must stay.
 */
const attentionOf = (editor: Editor): Attention => {
  const known = attentions.get(editor);
  if (known !== undefined) return known;
  const listeners = new Set<() => void>();
  let engaged = false;
  let pressed = false;
  let pressedOn: Element | null = null;
  let detach: (() => void) | null = null;
  const notify = () => {
    for (const listener of listeners) listener();
  };
  const onUp = () => {
    if (!pressed) return;
    // In the next task, once the press has made its click.
    setTimeout(() => {
      pressed = false;
      notify();
      // Read as the settings show and go (`HoldStill`), which is before the
      // next task.
      setTimeout(() => {
        if (!pressed) pressedOn = null;
      }, 0);
    }, 0);
  };
  const attach = () => {
    const page = editor.view.dom.ownerDocument;
    const { activeElement } = page;
    // First seen with the keyboard in something over the page: the menu that
    // the block is being put in from.
    engaged = isInField(editor, activeElement) ?? activeElement !== null;
    const onFocus = ({ target }: FocusEvent) => {
      const inField = isInField(editor, target);
      if (inField === undefined || inField === engaged) return;
      engaged = inField;
      notify();
    };
    const onDown = ({ target }: PointerEvent) => {
      pressed = true;
      pressedOn = target instanceof Element ? target : null;
      // A press in the field engages it once it takes the keyboard.
      if (isInField(editor, target) === false) engaged = false;
      notify();
    };
    page.addEventListener('focusin', onFocus, true);
    page.addEventListener('pointerdown', onDown, true);
    page.addEventListener('pointerup', onUp, true);
    page.addEventListener('pointercancel', onUp, true);
    return () => {
      page.removeEventListener('focusin', onFocus, true);
      page.removeEventListener('pointerdown', onDown, true);
      page.removeEventListener('pointerup', onUp, true);
      page.removeEventListener('pointercancel', onUp, true);
      pressed = false;
      pressedOn = null;
    };
  };
  const attention: Attention = {
    engaged: () => engaged,
    pressed: () => pressed,
    pressedOn: () => pressedOn,
    subscribe: (listener) => {
      if (listeners.size === 0 && !editor.isDestroyed) detach = attach();
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
        if (listeners.size > 0) return;
        detach?.();
        detach = null;
      };
    },
  };
  attentions.set(editor, attention);
  return attention;
};

/** What the press that is ending, or has just ended, was on. */
export const pressedOnIn = (editor: Editor): Element | null =>
  attentionOf(editor).pressedOn();

/** Whether the conditional section that `chrome` draws is the one being worked in. */
const isWorkedIn = ({ editor, getPos }: BlockChrome): boolean =>
  !editor.isDestroyed &&
  attentionOf(editor).engaged() &&
  conditionalSectionAt(editor.state)?.pos === getPos();

/** Hears of everything that can change `isWorkedIn`. */
const subscribeToWork = (editor: Editor, listener: () => void) => {
  const unsubscribe = attentionOf(editor).subscribe(listener);
  editor.on('transaction', listener);
  return () => {
    unsubscribe();
    editor.off('transaction', listener);
  };
};

/**
 * Whether the conditional section that `chrome` draws shows its settings. What a
 * press changes is held until the press has ended, so that nothing moves
 * under the pointer between the press and its click, or as a block is
 * dragged.
 */
export function useConditionalSectionOpen(chrome: BlockChrome): boolean {
  const { editor } = chrome;
  const subscribe = useCallback(
    (listener: () => void) => subscribeToWork(editor, listener),
    [editor],
  );
  const workedIn = useSyncExternalStore(subscribe, () => isWorkedIn(chrome));
  const pressed = useSyncExternalStore(
    subscribe,
    () => !editor.isDestroyed && attentionOf(editor).pressed(),
  );
  const [held, setHeld] = useState(workedIn);
  if (!pressed && held !== workedIn) setHeld(workedIn);
  return pressed ? held : workedIn;
}

/**
 * Whether the conditional section being worked in is the one with `meta`,
 * wherever it is. A section keeps the object as it is moved.
 */
const isSectionWorkedIn = (editor: Editor, meta: unknown): boolean =>
  !editor.isDestroyed &&
  attentionOf(editor).engaged() &&
  conditionalSectionAt(editor.state)?.node.attrs.meta === meta;

/**
 * Calls `left` once as the researcher leaves the conditional section whose view this
 * is used in, and which has `meta`, while `watching`: when the selection goes out of it, when the
 * keyboard goes to something else on the page, or when a press lands outside
 * the field. For such a press it is called as its click begins, before what was
 * pressed acts on it (Undo, or the button that saves). It is never called
 * while the text is being changed or drawn, so it can change the text. Moving
 * the section does not leave it: the view that is drawn where it went watches
 * it from then on.
 */
export function useLeavingConditionalSection(
  meta: unknown,
  watching: boolean,
  left: () => void,
) {
  const chrome = useContext(BlockChromeContext);
  const latest = useRef({ meta, left });
  useLayoutEffect(() => {
    latest.current = { meta, left };
  });
  useEffect(() => {
    if (!watching || chrome === null || chrome.editor.isDestroyed) {
      return undefined;
    }
    const { editor } = chrome;
    const page = editor.view.dom.ownerDocument;
    // By its place too, as its `meta` changes with what its cases depend on.
    const isIn = () =>
      isWorkedIn(chrome) || isSectionWorkedIn(editor, latest.current.meta);
    let isOver = false;
    let wasIn = isIn();
    const leave = () => {
      if (isOver) return;
      isOver = true;
      latest.current.left();
    };
    const onWork = () => {
      if (isIn()) {
        wasIn = true;
        return;
      }
      // A press is heard of again once it has ended.
      if (!wasIn || attentionOf(editor).pressed()) return;
      queueMicrotask(() => {
        if (!isIn()) leave();
      });
    };
    const onClick = ({ target }: MouseEvent) => {
      // In the field, the selection says whether the block is left (`onWork`):
      // the toolbar puts things in the block, and its handle selects it.
      if (isInField(editor, target) === false) leave();
    };
    const unsubscribe = subscribeToWork(editor, onWork);
    page.addEventListener('click', onClick, true);
    return () => {
      isOver = true;
      unsubscribe();
      page.removeEventListener('click', onClick, true);
    };
  }, [chrome, watching]);
}
