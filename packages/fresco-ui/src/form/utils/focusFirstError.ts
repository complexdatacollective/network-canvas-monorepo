import { prefersReducedMotion } from '../../reducedMotion';
import { holdsFocus } from '../../utils/finalFocus';
import { scrollParent } from '../../utils/scrollParent';
import type { FlattenedErrors } from '../store/types';

const FIELD_CONTAINER_SELECTOR = '[data-field-path], [data-field-name]';

const FIELD_FORM_ATTRIBUTE = 'data-field-form';

/**
 * The field container an error key names.
 *
 * `data-field-path` is the store's own key and is unique, so it wins. A public
 * `data-field-name` is only trusted when exactly one element carries it —
 * several fields may share a public name across namespaces, and guessing
 * between them would scroll to the wrong question. The fallback is
 * load-bearing beyond form fields: Architect's whole-editor contradiction
 * alert carries `data-field-name` alone (and no focusable child), and is
 * reached only this way.
 */
const findFieldContainer = (
  candidates: HTMLElement[],
  fieldName: string,
): HTMLElement | undefined => {
  const pathMatch = candidates.find(
    (candidate) => candidate.getAttribute('data-field-path') === fieldName,
  );
  if (pathMatch) return pathMatch;

  const publicNameMatches = candidates.filter(
    (candidate) => candidate.getAttribute('data-field-name') === fieldName,
  );
  return publicNameMatches.length === 1 ? publicNameMatches[0] : undefined;
};

/**
 * Where an invalid field wants focus sent, in priority order.
 *
 * The tiers exist because `querySelector` with a comma list answers in DOCUMENT
 * ORDER, not selector order: widening one selector to include `button` would
 * silently change which element wins in any field that renders a button ahead
 * of its real control. Each tier is queried separately so the established
 * behaviour (a native form control) always wins, and the wider matches are only
 * consulted when a field has no native control at all.
 *
 * `data-field-focus-target` lets a composite field name its own control
 * explicitly — the variable picker's "Select variable" button is the control
 * that actually resolves its error, and it is not the first button in the
 * field.
 *
 * A composite field with several such controls (a table with one in each row)
 * marks the ones that its error is about as `invalid`, and they come first.
 *
 * The last tier is what reaches a Base UI Switch. Its real control is a bare
 * `<button role="switch">` carrying no `tabindex` of its own, so the three
 * tiers above it match only the `aria-hidden` proxy checkbox beside it — which
 * `isOperable` then rejects, leaving nothing at all. A form that refuses to
 * submit has to put focus somewhere the researcher can act.
 */
const FOCUS_TARGET_TIERS = [
  '[data-field-focus-target="invalid"]',
  '[data-field-focus-target]',
  'input:not([type="hidden"]), textarea, select, [contenteditable="true"]',
  '[tabindex]:not([tabindex="-1"])',
  'button:not(:disabled), a[href]',
];

/**
 * Rejects candidates that exist in the DOM but are not something a person can
 * be handed.
 *
 * `input` has to be matched broadly (a control may carry no `tabindex` of its
 * own), which sweeps up the hidden proxy inputs several Base UI primitives
 * render alongside their real control — a Switch renders `<button role="switch">`
 * followed by an `aria-hidden`, `tabindex="-1"` checkbox. Focusing that proxy
 * leaves the researcher with no visible focus ring and hands a screen reader a
 * node marked as not existing.
 *
 * `[inert]` is included for the same reason: an inert subtree cannot take focus
 * at all, so calling `focus()` on something inside one silently leaves focus on
 * `<body>`.
 *
 * Split in two because the `tabindex="-1"` clause is about CONTROLS only.
 * `isReachable` carries the conditions that hold for any focus target;
 * `isOperable` adds the proxy-input rejection on top. The container fallback
 * below must use `isReachable`, because `tabindex="-1"` is the very thing it
 * stamps — gating it on `isOperable` made the whole mechanism one-shot: the
 * first failed submit stamped the container, and every submit after that found
 * it "inoperable" and dropped focus on `<body>`. That is the collision of two
 * correct changes — the proxy-input clause and the container fallback — which
 * is why it survived a green suite: no test invoked the fallback twice.
 */
const isReachable = (candidate: HTMLElement) =>
  candidate.getAttribute('aria-hidden') !== 'true' &&
  !candidate.hasAttribute('disabled') &&
  !candidate.closest('[aria-hidden="true"]') &&
  !candidate.closest('[inert]');

const isOperable = (candidate: HTMLElement) =>
  isReachable(candidate) && candidate.getAttribute('tabindex') !== '-1';

/**
 * The first control inside `container` that a person can actually operate,
 * taking the tiers in priority order.
 *
 * Deliberately PURE — it is also used as a predicate to decide which errored
 * field wins, and a predicate that mutated the DOM would stamp every errored
 * container it merely inspected.
 */
const findOperableControl = (
  container: HTMLElement,
): HTMLElement | undefined => {
  for (const selector of FOCUS_TARGET_TIERS) {
    const match = [...container.querySelectorAll<HTMLElement>(selector)].find(
      isOperable,
    );
    if (match) return match;
  }

  return undefined;
};

/**
 * Last resort: make the field container itself take the focus.
 *
 * A field with nothing focusable in it at all still has to take focus, or the
 * submit that produced the error leaves focus on `<body>` and the error is
 * never announced. Making the container programmatically focusable is the
 * standard fallback; `-1` keeps it out of the tab sequence.
 *
 * Returns undefined when the container cannot take focus either. Field
 * containers are looked up across the whole document, so a background form's
 * field can win while a dialog is open; focusing something inert is a silent
 * no-op that would leave focus on `<body>` AND permanently mutate a background
 * element.
 */
const makeContainerFocusable = (
  container: HTMLElement,
): HTMLElement | undefined => {
  if (!isReachable(container)) return undefined;

  if (!container.hasAttribute('tabindex')) {
    container.setAttribute('tabindex', '-1');
  }
  return container;
};

/**
 * The mounted field one error key names — the element `Field` stamps with the
 * store's own key, which is the whole of what a field owns in the DOM.
 *
 * The one place the lookup lives, so everything that has to find a field by
 * its error key agrees about which element that is: this, the focus target
 * below, and the whole-form sweep at the bottom. Architect's Issues panel is
 * the caller that needs the CONTAINER rather than a control, because what it
 * reads off a field — the label the researcher knows it by, and an id worth
 * linking to — belongs to the field, not to whichever control happens to sit
 * first inside it.
 *
 * Returns `undefined` when the field is not in the DOM at all.
 */
export const resolveFieldContainer = (
  fieldName: string,
  root?: ParentNode | null,
): HTMLElement | undefined => {
  const resolveWithin = (scope: ParentNode) =>
    findFieldContainer(
      Array.from(scope.querySelectorAll<HTMLElement>(FIELD_CONTAINER_SELECTOR)),
      fieldName,
    );

  return (root ? resolveWithin(root) : undefined) ?? resolveWithin(document);
};

/**
 * Where focus should go for ONE named errored field — the same answer
 * `focusFirstError` would reach for that field, through the same tiers.
 *
 * Exists for callers that already know which error the person chose:
 * Architect's Issues panel lists every message, and a researcher who clicks
 * the third one means the third one. Scrolling alone is not enough — the
 * scroll target is an `sr-only` anchor with no control in it, so a keyboard or
 * screen-reader user is left holding the button they clicked while the thing
 * to correct sits somewhere off-screen.
 *
 * Returns `undefined` when the field is not in the DOM at all. A field that IS
 * mounted but owns nothing operable falls back to its own container, exactly
 * as an invalid submit does, so focus lands on the error rather than being
 * silently dropped on `<body>`.
 */
export const resolveFieldErrorTarget = (
  fieldName: string,
  root?: ParentNode | null,
): HTMLElement | undefined => {
  const container = resolveFieldContainer(fieldName, root);
  if (!container) return undefined;

  return findOperableControl(container) ?? makeContainerFocusable(container);
};

const inDocument = () =>
  Array.from(document.querySelectorAll<HTMLElement>(FIELD_CONTAINER_SELECTOR));

/**
 * Every field container one form may claim: what its markup contains, plus
 * what carries its store's identity wherever it was drawn. De-duplicated,
 * because `findFieldContainer` only trusts a public `data-field-name` carried
 * by exactly ONE candidate, and the same element twice disqualifies it.
 */
const fieldCandidates = (
  root: ParentNode | null | undefined,
  formId: string | undefined,
): HTMLElement[] => {
  if (!root && formId === undefined) return inDocument();

  const found = new Set<HTMLElement>();
  if (root) {
    for (const candidate of root.querySelectorAll<HTMLElement>(
      FIELD_CONTAINER_SELECTOR,
    )) {
      found.add(candidate);
    }
  }
  if (formId !== undefined) {
    for (const candidate of inDocument()) {
      if (candidate.getAttribute(FIELD_FORM_ATTRIBUTE) === formId) {
        found.add(candidate);
      }
    }
  }
  return [...found];
};

/** The earliest of `containers` in document order. */
const earliestInDocument = (
  containers: HTMLElement[],
): HTMLElement | undefined =>
  containers.reduce<HTMLElement | undefined>(
    (earliest, candidate) =>
      earliest === undefined ||
      (earliest.compareDocumentPosition(candidate) &
        Node.DOCUMENT_POSITION_PRECEDING) !==
        0
        ? candidate
        : earliest,
    undefined,
  );

/**
 * The errored field that a refused submission goes to, of `fieldNames`: the
 * topmost in the document to scroll to, and the topmost that a person can act
 * on to focus. Pure, so that a caller can ask which field that is before
 * anything is focused (`firstErrorFieldName`).
 */
const firstError = (
  fieldNames: readonly string[],
  root: ParentNode | null | undefined,
  formId: string | undefined,
):
  | Readonly<{
      scrollTarget: HTMLElement;
      /** The field to focus, and its control unless the container itself takes focus. */
      focus:
        | Readonly<{
            fieldName: string;
            container: HTMLElement;
            control: HTMLElement | undefined;
          }>
        | undefined;
    }>
  | undefined => {
  const candidates = fieldCandidates(root, formId);
  const named = new Map<HTMLElement, string>();
  for (const fieldName of fieldNames) {
    const container = findFieldContainer(candidates, fieldName);
    if (container && !named.has(container)) named.set(container, fieldName);
  }
  const containers = [...named.keys()];

  const scrollTarget = earliestInDocument(containers);
  if (!scrollTarget) return undefined;

  // Scroll to the topmost problem, but focus the topmost problem a person can
  // actually act on. Architect's whole-editor contradiction alert is a
  // container with no control in it, and it renders above every field: without
  // this split it would win document order and swallow the focus for the whole
  // submission, parking the researcher on a heading with every offending
  // control still to be found by hand.
  const operable = earliestInDocument(
    containers.filter((candidate) => findOperableControl(candidate)),
  );
  // Only when NO errored field owns a control does the container itself become
  // the target. Ordered after the search above, never merged into it: a
  // container fallback that competed on equal terms would let the contradiction
  // alert win document order over the real fields below it, which is the case
  // the split exists to prevent.
  //
  // `isReachable`, not `isOperable`: a container this fallback has already
  // stamped on an earlier failed submit still carries its `tabindex="-1"`,
  // and filtering it out here would silently skip the topmost problem.
  const container =
    operable ?? earliestInDocument(containers.filter(isReachable));
  const fieldName = container === undefined ? undefined : named.get(container);
  return {
    scrollTarget,
    focus:
      container === undefined || fieldName === undefined
        ? undefined
        : {
            fieldName,
            container,
            control:
              operable === undefined
                ? undefined
                : findOperableControl(operable),
          },
  };
};

/**
 * The name of the errored field that `focusFirstError` would focus for the
 * same errors, without focusing anything: for a caller that has to act on
 * that field's error first, such as showing the language that its problem is
 * in.
 */
export const firstErrorFieldName = (
  errors: FlattenedErrors | null,
  root?: ParentNode | null,
  formId?: string,
): string | undefined =>
  errors === null
    ? undefined
    : firstError(Object.keys(errors.fieldErrors), root, formId)?.focus
        ?.fieldName;

/**
 * Send the person filling in the form to the first thing that blocked
 * submission.
 *
 * "First" means first in DOCUMENT order, across every errored field — not the
 * arbitrary insertion order of the error map, which does not track the order
 * the questions are read in (and never did for multi-column or namespaced
 * forms).
 *
 * Focus is applied SYNCHRONOUSLY. Callers reach this from a layout effect
 * keyed on the form store's error state (`useForm`), which runs after React
 * has committed the render that produced those errors — and therefore after
 * any focus restoration React performs during that commit. Because there is
 * no deferral there is no window in which focus rests on `document.body`, and
 * no race for React's commit to win: the previous implementation waited for
 * `scrollend` or an 800 ms fallback, which left focus on `body` for the whole
 * wait and dropped it entirely whenever the commit had moved focus meanwhile.
 *
 * Focus is taken BEFORE the scroll, so ours is the last scroll issued. A
 * control that scrolls its own internals into view on focus — chromium does
 * this for a date input's segment selection even with `preventScroll` — can
 * then no longer leave the scroller somewhere other than where we put it.
 *
 * Scoped to one form by two facts, and neither is sufficient: `root` is the
 * form's markup, which a host's field drawn outside the element is not in, and
 * `formId` is the store's identity, which Architect's whole-editor
 * contradiction alert does not carry. Nothing outside that scope is a
 * candidate, for the focus OR the scroll — two forms mounted at once render
 * the same field paths, and the background one must not be reached. With
 * neither given the scope is the whole document.
 */
export const focusFirstError = (
  errors: FlattenedErrors | null,
  root?: ParentNode | null,
  formId?: string,
) => {
  if (!errors) return;

  const fieldNames = Object.keys(errors.fieldErrors);
  if (fieldNames.length === 0) return;

  const first = firstError(fieldNames, root, formId);

  // If no errored field is in the DOM, prevent crash.
  if (!first) {
    // eslint-disable-next-line no-console -- tells the developer why the focus did not move
    console.warn(
      `focusFirstError(): no element found in DOM for ${fieldNames
        .map((fieldName) => `[data-field-name="${fieldName}"]`)
        .join(', ')}`,
    );
    return;
  }
  const { scrollTarget } = first;
  const focusTarget = first.focus?.container;
  const focusableElement =
    first.focus === undefined
      ? undefined
      : (first.focus.control ?? makeContainerFocusable(first.focus.container));

  const ownerDocument = scrollTarget.ownerDocument;

  // Focus that already sits inside this field is left alone: the person is
  // mid-correction, and re-taking it would reset an in-progress selection
  // (a date input's segment, a text caret) for no gain.
  //
  // Focus resting on `<body>` or the document element is not a person
  // mid-correction — it is focus that has been LOST, which is exactly what
  // happens when the submit button that held it is disabled for the submit and
  // the browser blurs it. That must never read as "leave it alone"; it is the
  // case this function exists for.
  //
  // `holdsFocus` is the shared answer to that question, and the reason it is
  // shared: it is the STATE predicate, so it admits anything that can hold
  // focus rather than only the `HTMLElement`s a focus-RETURN target must be.
  const active = ownerDocument.activeElement;
  const focusWasLost = !holdsFocus(active);
  const personIsMidCorrection =
    !focusWasLost && focusTarget !== undefined && focusTarget.contains(active);

  if (focusableElement && !personIsMidCorrection) {
    focusableElement.focus({ preventScroll: true });
  }

  const scroller = scrollParent(scrollTarget);
  // Only an element from another realm (an iframe's) has no scroll parent.
  if (!scroller) return;
  const scrollStart = scroller.scrollTop;
  const scrollerOffset = Number.parseInt(
    scroller.getBoundingClientRect().top.toString(),
    10,
  );
  const destinationOffset = Number.parseInt(
    scrollTarget.getBoundingClientRect().top.toString(),
    10,
  );

  // Subtract 200 to put more of the input in view.
  const scrollEnd = destinationOffset + scrollStart - scrollerOffset - 200;
  scroller.scrollTo({
    top: scrollEnd,
    behavior: prefersReducedMotion(ownerDocument) ? 'auto' : 'smooth',
  });
};
