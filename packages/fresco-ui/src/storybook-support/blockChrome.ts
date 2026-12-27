import { waitFor } from 'storybook/test';

/**
 * Measures for the stories that check a rich text editor's block chrome:
 * the tab of the block that shows it (`[data-block-tab]`), its shelf
 * (`[data-block-shelf]`), the handle drawn over the editor
 * (`[data-block-handle]`) and the corner that resizes a picture
 * (`[data-asset-block-resize]`). None of it may cover what the text shows.
 */

/**
 * A block of the editor that can show a tab. A conditional section has none: its
 * settings are drawn in it.
 */
export const CHROME_BLOCK_SELECTOR =
  '[data-field-block-view], [data-asset-block]';

const CONDITIONAL_SECTION_SELECTOR = '[data-conditional-section-view]';

const CHROME_SELECTOR =
  '[data-block-tab], [data-block-shelf], [data-block-handle], [data-asset-block-resize]';

const CHROME_MARKERS = [
  'data-block-tab',
  'data-block-shelf',
  'data-block-handle',
  'data-asset-block-resize',
] as const;

/**
 * What a block shows of its own: a field's question, hint and drawn input
 * control, a file, and a conditional section's heading and cases. Its chrome must
 * leave all of it clear.
 */
export const BLOCK_OWN_CONTENT =
  '[data-field-label], [data-field-hint], [data-field-control], [data-block-box], [data-conditional-section-heading], [data-section-case-content]';

/** Whether two boxes share more than a hair of their area. */
const overlaps = (one: DOMRect, other: DOMRect) =>
  one.left < other.right - 0.5 &&
  other.left < one.right - 0.5 &&
  one.top < other.bottom - 0.5 &&
  other.top < one.bottom - 0.5;

/** From top to bottom, where `element`'s content is: inside its padding. */
const writtenIn = (element: HTMLElement) => {
  const box = element.getBoundingClientRect();
  const style = getComputedStyle(element);
  return {
    top: box.top + element.clientTop + Number.parseFloat(style.paddingTop),
    bottom:
      box.top +
      element.clientTop +
      element.clientHeight -
      Number.parseFloat(style.paddingBottom),
  };
};

/** Resolves once `element` has been drawn in the same place for two frames. */
export const settledAt = async (element: Element): Promise<DOMRect> => {
  const frame = () =>
    new Promise<DOMRect>((resolve) => {
      requestAnimationFrame(() => resolve(element.getBoundingClientRect()));
    });
  let last = await frame();
  for (;;) {
    const next = await frame();
    if (
      next.top === last.top &&
      next.bottom === last.bottom &&
      next.left === last.left &&
      next.right === last.right
    ) {
      return next;
    }
    last = next;
  }
};

/**
 * Moves the pointer to (`x`, `y`) of the window, as a mouse with no button
 * pressed does, over whatever is drawn there, or over `fallback` where nothing
 * is (a point outside the window).
 */
export const pointTo = (
  document: Document,
  x: number,
  y: number,
  fallback: Element = document.body,
) => {
  const target = document.elementFromPoint(x, y) ?? fallback;
  target.dispatchEvent(
    new PointerEvent('pointermove', {
      bubbles: true,
      clientX: x,
      clientY: y,
      pointerType: 'mouse',
    }),
  );
};

/**
 * Moves the pointer over `block`, as the editor hears a mouse: the middle
 * of its own content where it has any (a conditional section's heading, rather than
 * a block in one of its cases), or of the element.
 */
export const pointAtBlock = (block: Element) => {
  const own =
    block.querySelector('[data-conditional-section-heading]') ??
    block.querySelector(BLOCK_OWN_CONTENT) ??
    block;
  const box = own.getBoundingClientRect();
  pointTo(
    block.ownerDocument,
    box.left + box.width / 2,
    box.top + box.height / 2,
    block,
  );
};

/**
 * Points at `block` and resolves with its tab, the only one drawn, once both
 * are at rest. What was done just before can still move the page (settings
 * that close, a scroll), and the tab goes as its block moves from under the
 * pointer: the block is then pointed at again. Call it right before a press
 * on the tab, too.
 */
export const tabOfPointedBlock = (
  host: Element,
  block: HTMLElement,
): Promise<HTMLElement> =>
  waitFor(
    async () => {
      await settledAt(block);
      pointAtBlock(block);
      await settledAt(block);
      const shown = [...host.querySelectorAll<HTMLElement>('[data-block-tab]')];
      const [tab] = shown;
      if (tab === undefined || shown.length > 1 || !block.contains(tab)) {
        throw new Error(
          `${shown.length} tabs are drawn, and not the block’s alone`,
        );
      }
      return tab;
    },
    { timeout: 5000 },
  );

/**
 * Points at the conditional section `block`, at rest, and resolves with its handle,
 * the only chrome drawn, once it is drawn beside the block's first label.
 */
export const handleOfPointedSection = async (
  editor: HTMLElement,
  block: HTMLElement,
): Promise<HTMLElement> => {
  const host = editor.closest('[data-block-frames-host]') ?? editor;
  block.scrollIntoView({ block: 'center' });
  return waitFor(async () => {
    await settledAt(block);
    pointAtBlock(block);
    await settledAt(block);
    const [handle, ...others] =
      host.querySelectorAll<HTMLElement>(CHROME_SELECTOR);
    const label = block.querySelector('[data-conditional-section-heading]');
    if (
      handle?.hasAttribute('data-block-handle') !== true ||
      others.length > 0 ||
      label === null ||
      handle.getBoundingClientRect().top > label.getBoundingClientRect().bottom
    ) {
      throw new Error(
        'The handle of the conditional section is not drawn alone',
      );
    }
    return handle;
  });
};

/** Sends a pointer event of a drag at (`x`, `y`) of the window, as a mouse does. */
export const pointer = (
  type: 'pointerdown' | 'pointermove' | 'pointerup',
  on: EventTarget,
  x: number,
  y: number,
) =>
  on.dispatchEvent(
    new PointerEvent(type, {
      bubbles: true,
      cancelable: true,
      clientX: x,
      clientY: y,
      pointerId: 1,
      pointerType: 'mouse',
      isPrimary: true,
      button: 0,
      buttons: type === 'pointerup' ? 0 : 1,
    }),
  );

/**
 * Picks a block up by its `handle`, from whatever the pointer reaches at the
 * handle's middle, and moves the pointer in steps to (`x`, `y`). Returns
 * what lets the block go there.
 */
export const pickUpHandle = (
  handle: HTMLElement,
  to: Readonly<{ x: number; y: number }>,
) => {
  const from = handle.getBoundingClientRect();
  const x = from.left + from.width / 2;
  const y = from.top + from.height / 2;
  const page = handle.ownerDocument;
  const grabbed = page.elementFromPoint(x, y);
  if (grabbed === null) throw new Error('Nothing under the handle');
  pointer('pointerdown', grabbed, x, y);
  const steps = 12;
  for (let step = 1; step <= steps; step += 1) {
    pointer(
      'pointermove',
      page,
      x + ((to.x - x) * step) / steps,
      y + ((to.y - y) * step) / steps,
    );
  }
  return () => pointer('pointerup', page, to.x, to.y);
};

/**
 * What the chrome drawn for `block` covers that it must not, one line for
 * each: another block's line, the block's own content (`BLOCK_OWN_CONTENT`),
 * anything outside the case or the text that the block is in, from top
 * to bottom (its tab, outside their content; the rest, outside their
 * border), or anything outside the editor's frame, from side to side.
 *
 * A field's tab may cover one line: the one right before the field. The space
 * between the two is the interview's, which is less than the tab's height, and
 * the tab goes as the pointer moves over that line.
 *
 * `counts` says how much was measured, so that a story can check that the
 * answer is not empty for want of anything to check.
 */
export const blockChromeProblems = (
  editor: HTMLElement,
  block: HTMLElement,
): Readonly<{
  problems: readonly string[];
  counts: Readonly<{ chrome: number; own: number; others: number }>;
}> => {
  const host = editor.closest('[data-block-frames-host]') ?? editor;
  const name = (block.textContent ?? '').slice(0, 32);
  const lines = [
    ...editor.querySelectorAll<HTMLElement>(
      ':scope > *, [data-section-case-content] > *',
    ),
  ];
  // Only the block's own content: not that of a block inside it, nor its
  // shelf's.
  const own = [...block.querySelectorAll(BLOCK_OWN_CONTENT)]
    .filter(
      (part) =>
        part.closest('[data-block-shelf]') === null &&
        part.closest(
          `${CHROME_BLOCK_SELECTOR}, ${CONDITIONAL_SECTION_SELECTOR}`,
        ) === block,
    )
    .map((part) => part.getBoundingClientRect());
  const others = lines
    .filter((line) => !line.contains(block) && !block.contains(line))
    .map((line) => ({ line, box: line.getBoundingClientRect() }));
  // The innermost line that the block is in: that of the case, for a block
  // in a conditional section.
  const before = lines.findLast((line) =>
    line.contains(block),
  )?.previousElementSibling;
  const isField = block.matches('[data-field-block-view]');
  const mayCover = (marker: string, line: HTMLElement) =>
    isField && marker === 'data-block-tab' && line === before;
  const sectionCase = block.parentElement?.closest(
    '[data-section-case-content]',
  );
  const inCase =
    sectionCase instanceof HTMLElement && editor.contains(sectionCase)
      ? sectionCase
      : null;
  const frame = host.getBoundingClientRect();
  const text = editor.parentElement ?? editor;
  // The block's own chrome, and the handle drawn over the editor for it.
  const chrome = [...host.querySelectorAll<HTMLElement>(CHROME_SELECTOR)]
    .filter((part) => block.contains(part) || !editor.contains(part))
    .map((part) => ({
      marker:
        CHROME_MARKERS.find((attribute) => part.hasAttribute(attribute)) ??
        part.tagName,
      drawn: part.getBoundingClientRect(),
    }))
    .filter(({ drawn }) => drawn.width > 0 && drawn.height > 0);
  const problems: string[] = [];
  for (const { marker, drawn } of chrome) {
    const what = `${name}: ${marker}`;
    if (
      others.some(
        ({ line, box }) => overlaps(drawn, box) && !mayCover(marker, line),
      )
    ) {
      problems.push(`${what} covers another line`);
    }
    if (own.some((box) => overlaps(drawn, box))) {
      problems.push(`${what} covers its block`);
    }
    // The tab stays where the case's content is; the rest, within the
    // case's border.
    const bounds =
      inCase === null
        ? null
        : marker === 'data-block-tab'
          ? writtenIn(inCase)
          : inCase.getBoundingClientRect();
    if (
      bounds !== null &&
      (drawn.top < bounds.top - 0.5 || drawn.bottom > bounds.bottom + 0.5)
    ) {
      problems.push(`${what} is outside its case`);
    }
    const inText =
      marker === 'data-block-tab'
        ? writtenIn(text)
        : text.getBoundingClientRect();
    if (drawn.top < inText.top - 0.5 || drawn.bottom > inText.bottom + 0.5) {
      problems.push(`${what} is above or below the text`);
    }
    if (drawn.left < frame.left - 0.5 || drawn.right > frame.right + 0.5) {
      problems.push(`${what} is outside the editor`);
    }
  }
  return {
    problems,
    counts: { chrome: chrome.length, own: own.length, others: others.length },
  };
};
