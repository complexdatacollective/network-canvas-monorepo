import type { Dialog as BaseDialog } from '@base-ui/react/dialog';
import type { RefObject } from 'react';

/** Base UI's own `finalFocus` prop type, and the pieces of its function form. */
type BaseFinalFocus = NonNullable<BaseDialog.Popup.Props['finalFocus']>;
type BaseFinalFocusFn = Extract<BaseFinalFocus, (...args: never[]) => unknown>;

/** How the popup was closed — 'mouse', 'touch', 'keyboard', … */
export type FinalFocusCloseType = Parameters<BaseFinalFocusFn>[0];

/**
 * What Base UI's function form may return.
 * - an element: focus goes there
 * - `null`: use Base UI's own default target
 * - `false`: do not move focus at all
 */
export type FinalFocusResult = ReturnType<BaseFinalFocusFn>;

/**
 * Normalises any accepted `finalFocus` value to a concrete answer, resolving a
 * ref to its element. Base UI's FUNCTION form may not return a ref, so a
 * wrapper that forwards a caller's `finalFocus` has to resolve it first.
 *
 * `undefined` (nothing declared) and a function answering `undefined` both come
 * back as `null` — "no opinion, use the default" — which leaves `false` as the
 * only way to say "leave focus exactly where it is".
 */
export const normaliseFinalFocus = (
  finalFocus: BaseFinalFocus | undefined,
  closeType: FinalFocusCloseType,
): HTMLElement | null | boolean => {
  if (finalFocus === undefined) return null;
  if (typeof finalFocus === 'boolean') return finalFocus;
  if (typeof finalFocus === 'function') return finalFocus(closeType) ?? null;
  return finalFocus.current;
};

/**
 * Something that can name the control focus should return to when a dialog
 * closes.
 *
 * A function is resolved LAZILY, when focus is actually being returned. That
 * matters more than it looks: a list row unmounts its controls while its editor
 * is open and mounts fresh ones when the editor closes, so an element captured
 * at open time is a dead node by the time it would be focused.
 */
export type FinalFocusTarget =
  | HTMLElement
  | null
  | undefined
  | RefObject<HTMLElement | null>
  | (() => HTMLElement | null | undefined);

/**
 * `Node.ELEMENT_NODE`, written as its literal value.
 *
 * Every predicate below asks what a node IS without using `instanceof`, which
 * compares against the constructor of the realm the checking code was loaded
 * in. These are asked about `activeElement` read from a document the CALLER
 * supplies — `ModalPopup`, `focusFirstError` and `RouteFocus` all take an
 * `ownerDocument` — and a UI rendered into an iframe or a popped-out window
 * gives them elements from that window's realm, which no `instanceof` in this
 * one recognises. A focused control would then read as "nothing is focused"
 * and whoever asked would move focus off the researcher using it.
 *
 * The literal rather than `Node.ELEMENT_NODE`, and the string rather than a
 * constant off some element, for the same reason the check exists: those are
 * reached through THIS realm's bindings. Both values are fixed by the DOM
 * standard and identical in every realm, which is what makes reading them off
 * the node itself realm-independent.
 */
const ELEMENT_NODE = 1;

/** The namespace every `HTMLElement` is in, and nothing else is. */
const HTML_NAMESPACE = 'http://www.w3.org/1999/xhtml';

/**
 * Whether `node` is an element, in any realm.
 *
 * Same answer as `node instanceof Element` for a node from this realm, and the
 * right answer for one from another.
 */
const isElement = (node: Node | null | undefined): node is Element =>
  node?.nodeType === ELEMENT_NODE;

/**
 * Whether `node` is an `HTMLElement`, in any realm.
 *
 * Same answer as `node instanceof HTMLElement`: an element is exposed through
 * an HTML interface exactly when it is in the XHTML namespace — an unknown
 * name there is still an `HTMLUnknownElement`, and anything outside it (SVG,
 * MathML) is not an `HTMLElement`, which is the distinction the destination
 * question below turns on.
 */
const isHtmlElement = (node: Node | null | undefined): node is HTMLElement =>
  isElement(node) && node.namespaceURI === HTML_NAMESPACE;

/**
 * Whether `node` is something meaningfully HOLDING focus right now.
 *
 * The STATE question, and deliberately separate from the destination question
 * below. "Is anyone holding focus?" and "may I hand Base UI this element as a
 * focus-return target?" differ in exactly one way, and it matters: a target has
 * to be an `HTMLElement`, because that is what Base UI's `finalFocus` accepts —
 * but plenty of things that are not `HTMLElement`s can legitimately hold focus.
 * An `<a href>` or a `tabindex` inside an inline `<svg>` focuses as an
 * `SVGElement`, as does a `tabindex` on MathML.
 *
 * Asking the destination question about live focus therefore reports a real
 * focus owner as "nothing is focused", and whoever asked then moves focus away
 * from someone who was using it. No interface in this repo focuses a non-HTML
 * element today, so the two predicates currently agree on every element the
 * products actually render — but this is a published library, a consumer can
 * render one, and the two callers below ask the STATE question, so they get
 * the predicate that answers it rather than the one that happens to agree.
 *
 * `body` and `documentElement` are rejected for the same reason the destination
 * predicate rejects them: the browser parks focus there when nothing owns it.
 */
export const holdsFocus = (node: Node | null | undefined): node is Element =>
  isElement(node) &&
  node.isConnected &&
  node !== node.ownerDocument.body &&
  node !== node.ownerDocument.documentElement;

/**
 * Whether `element` is worth handing to Base UI as a focus-return target.
 *
 * The DESTINATION question: `holdsFocus` plus the `HTMLElement` typing Base
 * UI's `finalFocus` requires. Composed rather than restated, so the shared
 * half — the `body`/`documentElement`/disconnected rejections — cannot drift
 * between the two.
 *
 * Why those rejections: a disconnected node cannot be focused, and
 * `document.body` is worse than nothing — Base UI resolves a return target
 * through `getFirstTabbableElement`, which for `body` yields the FIRST TABBABLE
 * ELEMENT IN THE DOCUMENT. Handing it `body` would send focus to the page
 * header on every close, exactly the "focus restarts at the header" symptom
 * this exists to remove. Base UI's own default path excludes `body` for the
 * same reason, and an explicit target bypasses that check. `<html>` is as bad,
 * and for the same reason: not tabbable itself, so it resolves to the
 * document's first tabbable element.
 *
 * Nor is an element inside an `inert` subtree, which cannot take focus. A
 * list's row on its way out stays in the document, `inert`, until its exit
 * animation ends: a dialog opened from a control in that row (the row's own
 * Delete) would otherwise hand focus back to that control, and focus would be
 * left on `<body>` instead of moving to the row that takes its place.
 *
 * Nor is an element inside a `hidden` subtree. The popup of a combobox stays in the
 * document, `hidden`, once it has been opened: a dialog opened by a choice from
 * its list would otherwise hand focus back to the popup's search box.
 *
 * Exported because EVERY path that names a target explicitly needs it: an
 * explicit `finalFocus` bypasses Base UI's own connectivity check, so a target
 * that has since been removed is strictly worse than answering "no opinion".
 */
export const isUsableFinalFocusTarget = (
  element: HTMLElement | null | undefined,
): element is HTMLElement =>
  holdsFocus(element) && element.closest('[inert], [hidden]') === null;

/**
 * Narrows an arbitrary node — in practice `document.activeElement`, which is
 * typed `Element | null` — to a focus-return target worth naming, or `null`.
 *
 * The single place the "is this an HTMLElement, and is it usable?" pair is
 * written. Every caller that reads the active element to remember it, or to ask
 * whether focus has meaningfully moved, goes through here so the two halves
 * cannot drift apart.
 */
export const asFinalFocusTarget = (
  node: Node | null | undefined,
): HTMLElement | null =>
  isHtmlElement(node) && isUsableFinalFocusTarget(node) ? node : null;

const resolveOne = (target: FinalFocusTarget): HTMLElement | null => {
  if (!target) return null;

  const element =
    typeof target === 'function'
      ? target()
      : 'current' in target
        ? target.current
        : target;

  return isUsableFinalFocusTarget(element) ? element : null;
};

/**
 * Resolves the first usable target from `targets`, in priority order.
 *
 * Returns `null` when nothing is usable, which is the value Base UI's
 * `finalFocus` treats as "fall back to your own default" — as opposed to
 * `undefined`/`false`, which suppress focus return altogether and would leave
 * focus on `<body>`.
 */
export const resolveFinalFocus = (
  ...targets: FinalFocusTarget[]
): HTMLElement | null => {
  for (const target of targets) {
    const resolved = resolveOne(target);
    if (resolved) return resolved;
  }
  return null;
};
