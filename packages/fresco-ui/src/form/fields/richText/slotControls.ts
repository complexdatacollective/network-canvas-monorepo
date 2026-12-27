import { DOMSerializer } from '@tiptap/pm/model';

import {
  arrowStep,
  createSlottedContent,
  type InlineValueSlot,
  type RichTextInlineValueSlots,
  SLOT_BUTTON_ATTRIBUTE,
  SLOT_CONTROL_ATTRIBUTE,
  type SlottedContent,
} from './inlineValueSlots';

/**
 * Where a value with slots is: in the text of an editor, whose document
 * contains its data (`inlineValueNode`), or on its own in a form
 * (`InlineValueControl`).
 */
export type SlotControlsHost = Readonly<{
  /** The element that the value is drawn into. */
  frame: HTMLElement;
  /** The consumer's slots, or undefined where it gives none. */
  slots: () => RichTextInlineValueSlots | undefined;
  /** Whether the slots can be edited now: otherwise none are drawn. */
  editable?: () => boolean;
  id: () => string;
  /** The value's data now, with every change made so far. */
  data: () => unknown;
  /** Changes the value's data, and draws it again (`draw`). */
  change: (data: unknown) => void;
  /**
   * The keyboard leaves the value: past its last slot (`after`), past its
   * first (`before`), or to somewhere else (`none`). The host calls `left`.
   */
  leave: (side: 'after' | 'before' | 'none') => void;
  /** Whether the value is being left or is gone, so a blur is not a leave. */
  leaving?: () => boolean;
  /**
   * What only a value in the text of an editor does. Without it, the value
   * is in a form: Tab moves through its slots as it does through any
   * controls, Escape and the undo keys keep their usual meaning, and Enter in
   * an input is the form's.
   */
  text?: Readonly<{
    /** Starts a new undo step. */
    separate: () => void;
    /** A slot has taken the keyboard. */
    entered: () => void;
    /** Opens the value's settings. False where it has none. */
    activate: () => boolean;
    /** An undo or redo key, which goes to the editor and not to the input. */
    history: (event: KeyboardEvent) => void;
  }>;
}>;

export type SlotControls = Readonly<{
  /**
   * Draws the value's slots, or brings them up to date. False where it has
   * none, for the host to draw the value itself.
   */
  draw: () => boolean;
  /** Whether the slots are drawn. */
  drawn: () => boolean;
  /** The key of the slot that a DOM node is in, if it is in one. */
  keyOf: (target: Node | null) => string | undefined;
  /**
   * Gives the keyboard to the first or last slot, with the caret at the end
   * of its value. With `opensEmptyMenu`, a slot that is an empty chip opens
   * its menu. False where there is no slot to give it to.
   */
  enter: (
    which: 'first' | 'last',
    options?: Readonly<{ opensEmptyMenu?: boolean }>,
  ) => boolean;
  /** Whether a slot's menu is open, so that the keyboard is in it. */
  menuOpen: () => boolean;
  /** No slot has the keyboard any more. */
  left: () => void;
  /** Stops listening. */
  destroy: () => void;
}>;

/** The menu button that a DOM node is in, if it is in one. */
const buttonOf = (target: EventTarget | null): Element | null =>
  target instanceof Element
    ? target.closest(`[${SLOT_BUTTON_ATTRIBUTE}]`)
    : null;

let descriptionIds = 0;

/**
 * The slots of one value as a person uses them: the keyboard's way through
 * them, typing, clearing and choosing from their menus, and when the value is
 * left. One implementation for a value in an editor's text and for a value on
 * its own in a form.
 */
export const createSlotControls = (host: SlotControlsHost): SlotControls => {
  const { frame, text } = host;
  const document = frame.ownerDocument;
  const listening = new AbortController();
  descriptionIds += 1;
  const descriptionId = `inline-value-description-${descriptionIds}`;

  /** The slots as drawn, and what the frame they are in was drawn from. */
  let slotted: { content: SlottedContent; signature: string } | null = null;
  /** A slot's menu is open, so the keyboard is in it. */
  let menuOpen = false;
  /** The pointer went down on the value outside its slots. */
  let activating = false;
  /** A `{` typed in a slot that opens its menu once it is in. */
  let menuAfterInput: string | undefined;
  /**
   * The slot that last had the keyboard. Moving to another one, by any means,
   * starts a new undo step, as leaving the value does.
   */
  let slotWithKeyboard: string | undefined;

  const slotOf = (key: string): InlineValueSlot | undefined =>
    slotted?.content.slotNamed(key)?.slot;
  const controlOf = (key: string): HTMLElement | null =>
    slotted?.content.slotNamed(key)?.control ?? null;

  const focusSlot = (
    key: string,
    caret: 'start' | 'end' | 'all' = 'end',
  ): boolean => {
    const control = controlOf(key);
    if (control === null) return false;
    control.focus();
    if (control instanceof HTMLInputElement) {
      const length = control.value.length;
      if (caret === 'all') control.setSelectionRange(0, length);
      else {
        const at = caret === 'start' ? 0 : length;
        control.setSelectionRange(at, at);
      }
    }
    return true;
  };

  const draw = (): boolean => {
    const slots = host.slots();
    const frameSpec =
      host.editable?.() === false
        ? undefined
        : slots?.frame(host.id(), host.data());
    if (slots === undefined || frameSpec === undefined) {
      slotted = null;
      if (text !== undefined) frame.removeAttribute('aria-describedby');
      return false;
    }
    const parts = slots.parts(host.id(), host.data());
    const each = slots.slots(host.id(), host.data());
    const signature = JSON.stringify(frameSpec);
    if (slotted?.signature === signature) {
      slotted.content.draw(parts, each);
      return true;
    }
    const active = document.activeElement;
    const focusedKey =
      active instanceof HTMLElement && frame.contains(active)
        ? active.getAttribute(SLOT_CONTROL_ATTRIBUTE)
        : null;
    const { dom, contentDOM } = DOMSerializer.renderSpec(document, frameSpec);
    const hole =
      contentDOM instanceof HTMLElement
        ? contentDOM
        : dom instanceof HTMLElement
          ? dom
          : frame;
    if (text === undefined) frame.replaceChildren(dom);
    else {
      // How the slots of a value that is selected in the text are reached.
      const description = document.createElement('span');
      description.id = descriptionId;
      description.className = 'sr-only';
      description.setAttribute('lang', 'en');
      description.textContent = slots.description;
      frame.replaceChildren(dom, description);
      frame.setAttribute('aria-describedby', descriptionId);
    }
    slotted = {
      content: createSlottedContent(hole, { tabStops: text === undefined }),
      signature,
    };
    slotted.content.draw(parts, each);
    if (focusedKey !== null) focusSlot(focusedKey, 'end');
    return true;
  };

  /** The next or previous slot, or out of the value past either end. */
  const step = (
    key: string,
    direction: 1 | -1,
    caret: 'start' | 'end' | 'all',
  ) => {
    const controls = slotted?.content.controls() ?? [];
    const index = controls.findIndex(
      (control) => control.getAttribute(SLOT_CONTROL_ATTRIBUTE) === key,
    );
    const nextKey = controls[index + direction]?.getAttribute(
      SLOT_CONTROL_ATTRIBUTE,
    );
    if (nextKey !== null && nextKey !== undefined) {
      focusSlot(nextKey, direction === 1 ? caret : 'end');
      return;
    }
    // In a form, the arrow keys stay among the slots.
    if (text !== undefined) host.leave(direction === 1 ? 'after' : 'before');
  };

  const setExpanded = (key: string, expanded: boolean) => {
    const made = slotted?.content.slotNamed(key);
    for (const element of [made?.control, made?.button]) {
      if (
        element !== null &&
        element !== undefined &&
        made?.slot.menu &&
        // A text box cannot say it (see `createSlottedContent`).
        !(element instanceof HTMLInputElement)
      ) {
        element.setAttribute('aria-expanded', String(expanded));
      }
    }
  };

  /**
   * The keyboard comes back from a slot's menu: to the slot or, in a form
   * and for a nested value (which has no control of its own), to its button.
   */
  const returnTo = (key: string) => {
    if (focusSlot(key) || text !== undefined) return;
    slotted?.content.slotNamed(key)?.button?.focus();
  };

  const openMenu = (key: string, typed: string) => {
    const slots = host.slots();
    const made = slotted?.content.slotNamed(key);
    if (slots === undefined || made === undefined || !made.slot.menu) return;
    menuOpen = true;
    setExpanded(key, true);
    let settled = false;
    const close = () => {
      settled = true;
      menuOpen = false;
      setExpanded(key, false);
    };
    slots.openMenu({
      id: host.id(),
      data: host.data(),
      key,
      anchor: made.frame,
      typed,
      choose: (data, focus) => {
        if (settled) return;
        close();
        text?.separate();
        host.change(data);
        text?.separate();
        if (!focusSlot(focus ?? key)) returnTo(key);
      },
      dismiss: () => {
        if (settled) return;
        close();
        returnTo(key);
      },
    });
  };

  const onSlotKey = (event: KeyboardEvent, key: string) => {
    const slot = slotOf(key);
    const control = controlOf(key);
    if (slot === undefined || control === null) return;
    const isInput = control instanceof HTMLInputElement;
    // A shortcut is a modifier with a character: the modifier with a key that
    // is not one (an arrow, Home, Backspace) moves the caret or deletes in the
    // input, as it does in any other.
    if (
      (event.ctrlKey || event.metaKey) &&
      !event.altKey &&
      event.key.length === 1
    ) {
      if (text === undefined) return;
      const letter = event.key.toLowerCase();
      if (letter === 'z' || letter === 'y') {
        event.preventDefault();
        text.history(event);
        if (host.leaving?.() !== true) focusSlot(key);
        return;
      }
      // Selecting, copying, cutting and pasting work in an input as they
      // always do; formatting keys do nothing in a slot.
      if (isInput && ['a', 'c', 'v', 'x'].includes(letter)) return;
      event.preventDefault();
      return;
    }
    if (event.key === 'Tab') {
      if (text === undefined) return;
      event.preventDefault();
      step(key, event.shiftKey ? -1 : 1, 'end');
      return;
    }
    if (event.key === 'Escape') {
      if (text === undefined) return;
      event.preventDefault();
      event.stopPropagation();
      host.leave('after');
      return;
    }
    if (event.key === 'ArrowDown' && event.altKey) {
      event.preventDefault();
      openMenu(key, '');
      return;
    }
    if (event.key === 'Enter') {
      if (text === undefined && isInput) return;
      event.preventDefault();
      event.stopPropagation();
      // The value is the selection while a slot has the keyboard, so
      // Shift+Enter opens its settings, as it does for the selected value in
      // the text.
      if (event.shiftKey && text !== undefined) {
        activating = true;
        activating = text.activate();
      } else if (!isInput && slot.menu) openMenu(key, '');
      else host.leave('after');
      return;
    }
    const arrow = arrowStep(event, control);
    if (arrow !== undefined) {
      event.preventDefault();
      step(key, arrow === 'forward' ? 1 : -1, 'start');
      return;
    }
    if (isInput) {
      if (event.key === '{' && slot.menu) menuAfterInput = key;
      return;
    }
    if (event.key === 'Backspace' || event.key === 'Delete') {
      event.preventDefault();
      const slots = host.slots();
      if (slots === undefined) return;
      host.change(slots.cleared(host.id(), host.data(), key));
      focusSlot(key);
      return;
    }
    if (event.key === ' ') {
      event.preventDefault();
      openMenu(key, '');
      return;
    }
    if (event.key.length === 1 && !event.altKey && slot.menu) {
      event.preventDefault();
      openMenu(key, event.key);
    }
  };

  const typedInto = (key: string) => {
    const control = controlOf(key);
    const slots = host.slots();
    if (!(control instanceof HTMLInputElement) || slots === undefined) return;
    host.change(slots.typed(host.id(), host.data(), key, control.value));
    if (menuAfterInput === key) {
      menuAfterInput = undefined;
      openMenu(key, '{');
    }
  };

  const keyOf = (target: EventTarget | null): string | undefined =>
    slotted?.content.keyOf(target instanceof Node ? target : null);

  const on = <K extends keyof HTMLElementEventMap>(
    type: K,
    listener: (event: HTMLElementEventMap[K]) => void,
  ) => {
    frame.addEventListener(type, listener, { signal: listening.signal });
  };

  on('keydown', (event) => {
    const key = keyOf(event.target);
    if (key === undefined) return;
    if (
      event.target instanceof Element &&
      event.target.hasAttribute(SLOT_BUTTON_ATTRIBUTE)
    ) {
      return;
    }
    // An input method's own keys (Enter to confirm, Escape to cancel, the
    // arrows and Tab to move among its candidates) belong to it while it is
    // composing, never to the value.
    if (
      event.isComposing ||
      event.keyCode === 229 ||
      slotted?.content.composing() === true
    ) {
      return;
    }
    onSlotKey(event, key);
  });
  on('input', (event) => {
    const key = keyOf(event.target);
    if (key === undefined) return;
    if (
      (event instanceof InputEvent && event.isComposing) ||
      slotted?.content.composing() === true
    ) {
      return;
    }
    typedInto(key);
  });
  on('compositionstart', () => {
    slotted?.content.setComposing(true);
  });
  on('compositionend', (event) => {
    slotted?.content.setComposing(false);
    const key = keyOf(event.target);
    if (key !== undefined) typedInto(key);
  });
  on('mousedown', (event) => {
    if (buttonOf(event.target) !== null) {
      // The keyboard stays where it is until the menu takes it.
      event.preventDefault();
      return;
    }
    if (
      text !== undefined &&
      slotted !== null &&
      keyOf(event.target) === undefined
    ) {
      activating = true;
    }
  });
  on('click', (event) => {
    const { target } = event;
    const button = buttonOf(target);
    const key = button?.getAttribute(SLOT_BUTTON_ATTRIBUTE) ?? keyOf(target);
    if (key === undefined || key === null) return;
    const control = controlOf(key);
    if (
      button !== null ||
      (control !== null &&
        !(control instanceof HTMLInputElement) &&
        control.contains(target instanceof Node ? target : null))
    ) {
      event.preventDefault();
      openMenu(key, '');
    }
  });
  on('focusin', (event) => {
    const key = keyOf(event.target);
    const slots = host.slots();
    if (key === undefined || slots === undefined) return;
    activating = false;
    if (slotWithKeyboard !== undefined && slotWithKeyboard !== key) {
      text?.separate();
    }
    slotWithKeyboard = key;
    text?.entered();
    const made = slotted?.content.slotNamed(key);
    if (made !== undefined) {
      slots.onFocusChange?.({
        id: host.id(),
        data: host.data(),
        key,
        element: made.frame,
      });
    }
  });
  on('focusout', (event) => {
    if (slotted === null || host.leaving?.() === true) return;
    const next = event.relatedTarget;
    if (next instanceof Node && frame.contains(next)) return;
    if (menuOpen) return;
    if (activating) {
      activating = false;
      return;
    }
    // Decided once focus has settled: a window that loses focus to another
    // application leaves the value as it is.
    setTimeout(() => {
      if (listening.signal.aborted || host.leaving?.() === true || menuOpen) {
        return;
      }
      const active = document.activeElement;
      if (active !== null && frame.contains(active)) return;
      if (!document.hasFocus()) return;
      host.leave('none');
    }, 0);
  });

  return {
    draw,
    drawn: () => slotted !== null,
    keyOf,
    enter: (which, options) => {
      const controls = slotted?.content.controls() ?? [];
      const control = which === 'first' ? controls[0] : controls.at(-1);
      const key = control?.getAttribute(SLOT_CONTROL_ATTRIBUTE);
      if (key === null || key === undefined) return false;
      focusSlot(key, 'end');
      const slot = slotOf(key);
      if (
        options?.opensEmptyMenu === true &&
        slot?.menu === true &&
        slot.entry.kind === 'chip' &&
        slot.entry.display === null
      ) {
        openMenu(key, '');
      }
      return true;
    },
    menuOpen: () => menuOpen,
    left: () => {
      host.slots()?.onFocusChange?.(null);
      slotWithKeyboard = undefined;
    },
    destroy: () => listening.abort(),
  };
};
