import { type DOMOutputSpec, DOMSerializer } from '@tiptap/pm/model';

import { isRightToLeft } from '../../../utils/horizontalOverflow';

/**
 * A piece of what a value with slots shows (`RichTextInlineValueSlots.parts`):
 * words, which the consumer formats from its own translatable string (a
 * function's name, its brackets, the separators between its parameters), or
 * the place of the slot `slot`.
 */
export type InlineValuePart = string | Readonly<{ slot: string }>;

/**
 * What a slot is drawn as:
 * - `text`: an input in which a value is typed, such as the text that a
 *   function looks for, with words drawn muted before and after it
 *   (`prefix`, `suffix`, such as the slashes round a regular expression);
 * - `chip`: something chosen from the slot's menu, such as an attribute,
 *   drawn as the consumer draws it (`display`), or `placeholder` while there
 *   is none;
 * - `nested`: another value with slots of its own (a function given as the
 *   parameter of another), drawn in `frame`'s content hole with its `parts`.
 */
export type InlineValueSlotEntry =
  | Readonly<{
      kind: 'text';
      value: string;
      placeholder: string;
      inputMode?: 'text' | 'numeric' | 'decimal';
      prefix?: string;
      suffix?: string;
      maxLength?: number;
    }>
  | Readonly<{
      kind: 'chip';
      display: DOMOutputSpec | null;
      placeholder: string;
    }>
  | Readonly<{
      kind: 'nested';
      frame: DOMOutputSpec;
      parts: readonly InlineValuePart[];
    }>;

/** One slot of a value with slots (`RichTextInlineValueSlots.slots`). */
export type InlineValueSlot = Readonly<{
  /** Unique among the value's slots, nested ones included. */
  key: string;
  /**
   * The slot's accessible name, as a screen reader says it: English, as
   * every name that only a screen reader reads is.
   */
  label: string;
  entry: InlineValueSlotEntry;
  /**
   * Whether the slot has a menu of values (`RichTextInlineValueSlots.openMenu`),
   * which `{`, Alt+ArrowDown and the slot's button open.
   */
  menu: boolean;
  /** The accessible name of the slot's menu button: English. */
  menuLabel?: string;
  /** What is wrong with the slot's value, in the interface's language. */
  problem?: string;
  /** Something the researcher should know while the slot has focus. */
  note?: string;
}>;

/**
 * What happens to a value whose slot loses the keyboard to something outside
 * it (`RichTextInlineValueSlots.leaving`): it stays as it is; it is taken
 * back out as if it had never been put in; or its data goes back to
 * `data`. Each change is said to a screen reader (`announcement`).
 */
export type InlineValueLeaving =
  | Readonly<{ outcome: 'keep' }>
  | Readonly<{ outcome: 'takeBack'; announcement: string }>
  | Readonly<{ outcome: 'revert'; data: unknown; announcement: string }>;

/** What a slot's menu is opened with (`RichTextInlineValueSlots.openMenu`). */
export type InlineValueMenuRequest = Readonly<{
  id: string;
  data: unknown;
  key: string;
  /** The slot, for anchoring the menu. */
  anchor: HTMLElement;
  /** The characters whose typing opened the menu: empty for a key or a click. */
  typed: string;
  /**
   * Takes the value's new data, as one undoable change, and gives the
   * keyboard to the slot `focus` (by default, the slot the menu was opened
   * from).
   */
  choose: (data: unknown, focus?: string) => void;
  /** The menu closed without a choice: the keyboard goes back to the slot. */
  dismiss: () => void;
}>;

/**
 * What a consumer whose values have parameters gives, so that each
 * parameter is a slot inside the value, edited where it is: typed into, or
 * chosen from a menu. A value's `data` (`RichTextInlineValueContent`) is the
 * consumer's, and every change to it is a change of the document, undone
 * and redone with the text.
 */
export type RichTextInlineValueSlots = Readonly<{
  /**
   * The frame of a value drawn with slots, with a content hole (`0`) where
   * its parts go; undefined where the value has no slots, or they cannot be
   * edited now, so the value is drawn by `spec`.
   */
  frame: (id: string, data: unknown) => DOMOutputSpec | undefined;
  parts: (id: string, data: unknown) => readonly InlineValuePart[];
  /** Every slot, nested ones too. */
  slots: (id: string, data: unknown) => readonly InlineValueSlot[];
  /** The data after `text` is typed into the slot `key` (pure). */
  typed: (id: string, data: unknown, key: string, text: string) => unknown;
  /** The data after the slot `key` is cleared with Backspace or Delete (pure). */
  cleared: (id: string, data: unknown, key: string) => unknown;
  /** Opens the slot's menu; see `InlineValueMenuRequest`. */
  openMenu: (request: InlineValueMenuRequest) => void;
  /**
   * Decides what happens when the keyboard leaves the value, and when Undo
   * or Redo restores the value while no slot of it has the keyboard.
   */
  leaving: (id: string, data: unknown) => InlineValueLeaving;
  /** A pasted value's id and data, as it arrives (`withPastedData`). */
  pasted?: (
    id: string,
    data: unknown,
  ) => Readonly<{ id: string; data: unknown }>;
  /** Told which value has a slot with the keyboard, or that none has. */
  onFocusChange?: (
    focused: Readonly<{
      id: string;
      data: unknown;
      key: string;
      element: HTMLElement;
    }> | null,
  ) => void;
  /**
   * What a screen reader says of a selected value with slots: how its slots
   * are reached. English.
   */
  description: string;
}>;

/** Marks a slot's frame, with its key. */
export const SLOT_ATTRIBUTE = 'data-inline-slot';
/** Marks the element of a slot that takes the keyboard. */
export const SLOT_CONTROL_ATTRIBUTE = 'data-inline-slot-control';
/** Marks a slot's menu button. */
export const SLOT_BUTTON_ATTRIBUTE = 'data-inline-slot-button';

// An input that sits in a line of text in the pill's own font and line
// height, with no padding above or below it, so the pill keeps the height of
// the line. An input is as tall as its font's normal line unless it is given
// a height, so it is given the line's (`h-lh`). Browsers round an input's
// ascent and descent to whole pixels, which can put its text up to a pixel
// lower or higher in its box than the same text in the line around it; a
// pixel taken from each side of its layout box (`-my-px`) keeps the box
// inside the line wherever its text sits. Its width follows its content
// (`size`), as `field-sizing` is not in every browser.
const INPUT_CLASSES =
  'mx-0 -my-px inline-block h-lh border-0 bg-transparent p-0 font-[inherit] text-[length:inherit] leading-[inherit] text-current outline-none placeholder:text-current/50 placeholder:italic aria-invalid:rounded-sm aria-invalid:ring-2 aria-invalid:ring-destructive focus-visible:rounded-sm focus-visible:ring-2 focus-visible:ring-primary-ink';
const CHIP_CLASSES =
  'inline-flex cursor-pointer items-baseline rounded-full outline-none aria-invalid:ring-2 aria-invalid:ring-destructive focus-visible:ring-2 focus-visible:ring-primary-ink';
const PLACEHOLDER_CLASSES = 'text-current/50 italic';
const MUTED_CLASSES = 'text-current/50';
// The menu button: an icon the size of the text it sits in, with instant
// hover feedback. Its circle is a little taller than the line, so it takes no
// height of its own (`-my-[0.625em]`, half of its size on each side) and is
// centred on the slot beside it: the line keeps its height.
const BUTTON_CLASSES =
  '-my-[0.625em] ms-0.5 inline-flex size-[1.25em] cursor-pointer items-center justify-center self-center rounded-full border-0 bg-transparent p-0 align-middle text-current/70 hover:bg-current/15 hover:text-current';
const CHEVRON =
  '<svg aria-hidden="true" viewBox="0 0 24 24" width="0.9em" height="0.9em" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>';

/** The width of an input, in characters: from 2 up to 16, then it scrolls. */
const sizeFor = (value: string, placeholder: string): number =>
  Math.min(16, Math.max(2, (value === '' ? placeholder : value).length + 1));

/** What a slot's frame needs to draw it and to know it again. */
type DrawnSlot = {
  slot: InlineValueSlot;
  frame: HTMLElement;
  /** The element that takes the keyboard; none for a nested value. */
  control: HTMLElement | null;
  /** What a screen reader reads of the slot's problem and note. */
  described: HTMLElement;
  button: HTMLButtonElement | null;
  /** Where a nested value's parts are drawn. */
  hole: HTMLElement | null;
};

/** What decides whether a drawn slot can be changed where it is. */
const shapeOf = (
  parts: readonly InlineValuePart[],
  slots: readonly InlineValueSlot[],
): string =>
  JSON.stringify([
    parts.map((part) => (typeof part === 'string' ? '' : part.slot)),
    slots.map(({ key, entry, menu }) => [
      key,
      entry.kind,
      entry.kind === 'nested'
        ? [
            entry.frame,
            entry.parts.map((part) =>
              typeof part === 'string' ? '' : part.slot,
            ),
          ]
        : entry.kind === 'text'
          ? [entry.prefix ?? '', entry.suffix ?? '']
          : '',
      menu,
    ]),
  ]);

/**
 * What the node view of a value with slots does with its slots: draws them
 * into `contentDOM` and changes them where they are as the data changes, so
 * that the slot with the keyboard is never replaced.
 */
export type SlottedContent = Readonly<{
  /** Draws `parts` and `slots`, changing in place what can be. */
  draw: (
    parts: readonly InlineValuePart[],
    slots: readonly InlineValueSlot[],
  ) => void;
  /** The slots' controls, in the order in which Tab reaches them. */
  controls: () => HTMLElement[];
  /** The slot drawn for `key`. */
  slotNamed: (key: string) => DrawnSlot | undefined;
  /** The key of the slot that a DOM node is in, if it is in one. */
  keyOf: (target: Node | null) => string | undefined;
  /** Whether an input is being written with an input method. */
  composing: () => boolean;
  setComposing: (composing: boolean) => void;
}>;

// A letter of any script: what gives words a direction of their own.
const LETTER = /\p{L}/u;

/**
 * Shows what a slot's control contains in its own direction: a slot is drawn
 * as a box of its own, which the isolates in the words round it cannot reach,
 * so a Latin value that ends in punctuation ("Team!") would otherwise have
 * the punctuation moved to its other end in a right-to-left sentence. Words
 * without a letter, such as a number, and an empty input whose placeholder
 * is shown, keep the direction of the sentence: the placeholder is in the
 * interface's language, and an input whose direction is chosen by its value
 * would show an empty one left to right.
 */
const showInOwnDirection = (control: HTMLElement, words: string) => {
  if (LETTER.test(words)) control.dir = 'auto';
  else control.removeAttribute('dir');
};

let describedIds = 0;

/**
 * Draws a value's slots (`InlineValueSlot`) into `container`, by `parts`:
 * each slot's control (an input, or a chip that is a button) with its menu
 * button. Drawn again in place for each change, so the input with the
 * keyboard keeps it, and its caret. With `tabStops`, Tab reaches each control,
 * and each menu button beside something that does not open the menu itself.
 */
export const createSlottedContent = (
  container: HTMLElement,
  { tabStops = false }: Readonly<{ tabStops?: boolean }> = {},
): SlottedContent => {
  const drawn = new Map<string, DrawnSlot>();
  let shape = '';
  let composing = false;
  const document = container.ownerDocument;

  const renderSpec = (spec: DOMOutputSpec) =>
    DOMSerializer.renderSpec(document, spec);

  const fillParts = (
    into: HTMLElement,
    parts: readonly InlineValuePart[],
    bySlot: ReadonlyMap<string, InlineValueSlot>,
  ) => {
    const children: Node[] = [];
    for (const part of parts) {
      if (typeof part === 'string') {
        children.push(document.createTextNode(part));
        continue;
      }
      const slot = bySlot.get(part.slot);
      if (slot !== undefined) children.push(createSlot(slot, bySlot));
    }
    into.replaceChildren(...children);
  };

  const createSlot = (
    slot: InlineValueSlot,
    bySlot: ReadonlyMap<string, InlineValueSlot>,
  ): HTMLElement => {
    const frame = document.createElement('span');
    frame.setAttribute(SLOT_ATTRIBUTE, slot.key);
    frame.className = 'inline-flex max-w-full items-baseline';
    describedIds += 1;
    const described = document.createElement('span');
    described.id = `inline-slot-${describedIds}`;
    described.className = 'sr-only';
    described.setAttribute('lang', 'en');
    let control: HTMLElement | null = null;
    let hole: HTMLElement | null = null;
    const { entry } = slot;
    if (entry.kind === 'text') {
      if (entry.prefix !== undefined) {
        const prefix = document.createElement('span');
        prefix.className = MUTED_CLASSES;
        prefix.setAttribute('aria-hidden', 'true');
        prefix.textContent = entry.prefix;
        frame.append(prefix);
      }
      const input = document.createElement('input');
      input.type = 'text';
      input.className = INPUT_CLASSES;
      input.setAttribute('autocomplete', 'off');
      input.spellcheck = false;
      // Its direction follows what is typed in it as it is typed.
      input.addEventListener('input', () => {
        showInOwnDirection(input, input.value);
      });
      control = input;
      frame.append(input);
      if (entry.suffix !== undefined) {
        const suffix = document.createElement('span');
        suffix.className = MUTED_CLASSES;
        suffix.setAttribute('aria-hidden', 'true');
        suffix.textContent = entry.suffix;
        frame.append(suffix);
      }
    } else if (entry.kind === 'chip') {
      const chip = document.createElement('span');
      chip.setAttribute('role', 'button');
      chip.className = CHIP_CLASSES;
      control = chip;
      frame.append(chip);
    } else {
      const { dom, contentDOM } = renderSpec(entry.frame);
      if (contentDOM instanceof HTMLElement) {
        hole = contentDOM;
        fillParts(contentDOM, entry.parts, bySlot);
      }
      frame.append(dom);
    }
    if (control !== null) {
      // In the text of an editor, out of the page's order: Tab in the text
      // leaves the editor, and Tab in a slot moves between the value's slots.
      control.tabIndex = tabStops ? 0 : -1;
      control.setAttribute(SLOT_CONTROL_ATTRIBUTE, slot.key);
      control.setAttribute('draggable', 'false');
      control.setAttribute('aria-describedby', described.id);
    }
    let button: HTMLButtonElement | null = null;
    if (slot.menu) {
      button = document.createElement('button');
      button.type = 'button';
      button.tabIndex = tabStops && entry.kind !== 'chip' ? 0 : -1;
      button.className = BUTTON_CLASSES;
      button.setAttribute(SLOT_BUTTON_ATTRIBUTE, slot.key);
      button.setAttribute('aria-haspopup', 'listbox');
      button.setAttribute('aria-expanded', 'false');
      button.setAttribute('draggable', 'false');
      button.innerHTML = CHEVRON;
      frame.append(button);
    }
    frame.append(described);
    const made: DrawnSlot = {
      slot,
      frame,
      control,
      described,
      button,
      hole,
    };
    drawn.set(slot.key, made);
    update(made, slot);
    return frame;
  };

  /** Brings a drawn slot up to `slot`, keeping its elements. */
  const update = (made: DrawnSlot, slot: InlineValueSlot) => {
    made.slot = slot;
    const { control, button, described } = made;
    const { entry } = slot;
    const said = [slot.problem, slot.note].filter(
      (each): each is string => each !== undefined && each !== '',
    );
    described.textContent = said.join(' ');
    if (button !== null) {
      button.setAttribute('aria-label', slot.menuLabel ?? slot.label);
    }
    if (control === null) return;
    control.setAttribute('aria-label', slot.label);
    if (slot.problem === undefined) control.removeAttribute('aria-invalid');
    else control.setAttribute('aria-invalid', 'true');
    // A form that is refused puts the keyboard in the slot with the problem
    // (`focusFirstError`).
    if (tabStops && slot.problem !== undefined) {
      control.setAttribute('data-field-focus-target', 'invalid');
    } else control.removeAttribute('data-field-focus-target');
    if (slot.menu) {
      control.setAttribute('aria-haspopup', 'listbox');
      // A text box cannot say whether its menu is open (`aria-expanded` is
      // not allowed on one): its menu button says it.
      if (
        !(control instanceof HTMLInputElement) &&
        !control.hasAttribute('aria-expanded')
      ) {
        control.setAttribute('aria-expanded', 'false');
      }
    }
    if (entry.kind === 'text' && control instanceof HTMLInputElement) {
      control.placeholder = entry.placeholder;
      control.inputMode = entry.inputMode ?? 'text';
      if (entry.maxLength === undefined) control.removeAttribute('maxlength');
      else control.maxLength = entry.maxLength;
      // Written only where it differs, and never while an input method is
      // writing in it: the input keeps its own caret.
      if (control.value !== entry.value && !composing) {
        const focused = document.activeElement === control;
        const start = control.selectionStart;
        const end = control.selectionEnd;
        control.value = entry.value;
        if (focused && start !== null && end !== null) {
          const length = entry.value.length;
          control.setSelectionRange(
            Math.min(start, length),
            Math.min(end, length),
          );
        }
      }
      control.size = sizeFor(entry.value, entry.placeholder);
      showInOwnDirection(control, control.value);
      return;
    }
    if (entry.kind === 'chip') {
      if (entry.display === null) {
        const placeholder = document.createElement('span');
        placeholder.className = PLACEHOLDER_CLASSES;
        placeholder.textContent = entry.placeholder;
        control.replaceChildren(placeholder);
      } else {
        control.replaceChildren(renderSpec(entry.display).dom);
      }
      showInOwnDirection(control, control.textContent);
    }
  };

  const draw: SlottedContent['draw'] = (parts, slots) => {
    const bySlot = new Map(slots.map((slot) => [slot.key, slot]));
    const next = shapeOf(parts, slots);
    if (next === shape) {
      // The same slots in the same places: each is brought up to date where
      // it is, and the words between them are written again.
      for (const slot of slots) {
        const made = drawn.get(slot.key);
        if (made !== undefined) update(made, slot);
      }
      rewriteWords(container, parts);
      for (const made of drawn.values()) {
        if (made.hole !== null && made.slot.entry.kind === 'nested') {
          rewriteWords(made.hole, made.slot.entry.parts);
        }
      }
      return;
    }
    shape = next;
    // Drawn afresh. The slot with the keyboard, if it is still there, gets
    // it back, with its caret where it was.
    const active = document.activeElement;
    const focusedKey =
      active instanceof HTMLElement && container.contains(active)
        ? active.getAttribute(SLOT_CONTROL_ATTRIBUTE)
        : null;
    const caret =
      active instanceof HTMLInputElement
        ? { start: active.selectionStart, end: active.selectionEnd }
        : undefined;
    drawn.clear();
    fillParts(container, parts, bySlot);
    if (focusedKey !== null) {
      const control = drawn.get(focusedKey)?.control;
      if (control !== null && control !== undefined) {
        control.focus({ preventScroll: true });
        if (
          control instanceof HTMLInputElement &&
          caret?.start !== null &&
          caret?.start !== undefined &&
          caret.end !== null
        ) {
          control.setSelectionRange(caret.start, caret.end);
        }
      }
    }
  };

  return {
    draw,
    controls: () =>
      Array.from(
        container.querySelectorAll<HTMLElement>(`[${SLOT_CONTROL_ATTRIBUTE}]`),
      ),
    slotNamed: (key) => drawn.get(key),
    keyOf: (target) => {
      const element =
        target instanceof Element ? target : (target?.parentElement ?? null);
      const slot = element?.closest(`[${SLOT_ATTRIBUTE}]`);
      return slot !== null && slot !== undefined && container.contains(slot)
        ? (slot.getAttribute(SLOT_ATTRIBUTE) ?? undefined)
        : undefined;
    },
    composing: () => composing,
    setComposing: (next) => {
      composing = next;
    },
  };
};

/**
 * Writes the words of `parts` into the text nodes between the slots of
 * `container`, which are already drawn in the same places.
 */
const rewriteWords = (
  container: HTMLElement,
  parts: readonly InlineValuePart[],
) => {
  const words = parts.filter(
    (part): part is string => typeof part === 'string',
  );
  const texts = Array.from(container.childNodes).filter(
    (child) => child.nodeType === child.TEXT_NODE,
  );
  words.forEach((word, index) => {
    const node = texts[index];
    if (node !== undefined && node.textContent !== word) {
      node.textContent = word;
    }
  });
};

/**
 * Where an arrow key moves from a slot's input: forward (to the next slot,
 * which the line puts after it in its direction) or back, when the caret is
 * at the end of the input that the key moves it towards; otherwise
 * undefined, and the input moves its caret itself.
 *
 * Which way is forward is the direction of the line that the slots are in,
 * read from the slot's frame. An input or a chip may show its words in a
 * direction of its own (a Latin value in an Arabic sentence), which says
 * only which end of the input the caret is at.
 */
export const arrowStep = (
  event: KeyboardEvent,
  input: HTMLElement,
): 'forward' | 'back' | undefined => {
  if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') {
    return undefined;
  }
  if (event.shiftKey || event.altKey || event.ctrlKey || event.metaKey) {
    return undefined;
  }
  const right = event.key === 'ArrowRight';
  const line = input.closest(`[${SLOT_ATTRIBUTE}]`) ?? input;
  const step = right !== isRightToLeft(line) ? 'forward' : 'back';
  if (!(input instanceof HTMLInputElement)) return step;
  const { selectionStart, selectionEnd, value } = input;
  if (selectionStart === null || selectionStart !== selectionEnd) {
    return undefined;
  }
  const towardsEnd = right !== isRightToLeft(input);
  if (towardsEnd && selectionStart === value.length) return step;
  if (!towardsEnd && selectionStart === 0) return step;
  return undefined;
};
