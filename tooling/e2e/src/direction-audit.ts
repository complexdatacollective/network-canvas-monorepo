/**
 * Right-to-left checks over a rendered page, shared by the Storybook suites
 * (in the story's own document) and the Playwright suites (through
 * `page.evaluate`).
 *
 * Every function that reads the DOM is self-contained, with its helpers
 * declared inside it: Playwright sends a function to the page as source text,
 * so nothing it uses may come from this module's scope.
 *
 * `snapshotLayout` + `compareMirrored`: the layout mirrors. Each element's
 * distance from its parent's left edge in one direction equals its distance
 * from the right edge in the other, and an arrow that points along the line
 * points the other way.
 */

import { withoutBidiFormatting } from '@codaco/app-i18n/messages';

/**
 * One element's box inside the box it is measured against (its parent, or
 * for a fixed box its containing block), in one writing direction.
 */
export type PlacedElement = Readonly<{
  /** Child indexes from the root: the same element in both renders. */
  key: string;
  /** Tag, id, first classes and a little text, for a failure message. */
  label: string;
  /** Distance from the left edge of the box it is measured against. */
  left: number;
  /** Distance from this box's right edge to the right edge it is measured against. */
  right: number;
  /**
   * For an icon that points along the line: -1 drawn pointing left, 1 drawn
   * pointing right, after every transform on it and its ancestors.
   */
  pointing?: -1 | 1;
}>;

export type LayoutSnapshot = Readonly<{
  direction: 'ltr' | 'rtl';
  elements: readonly PlacedElement[];
  /** The `dir` attribute of every element that has one, by key. */
  directions: Readonly<Record<string, string>>;
  /**
   * The root's text outside the excluded subtrees, whitespace collapsed: two
   * renders are only comparable when they show the same content.
   */
  text: string;
}>;

export type SnapshotOptions = Readonly<{
  /** Selector for the root; the document body when absent. */
  root?: string;
  /**
   * Elements whose place is not the reading direction's business, with
   * everything inside them: a brand mark, a canvas whose contents are placed
   * by coordinates.
   */
  exclude?: readonly string[];
}>;

/**
 * Records where every visible box sits inside its parent. Plain inline boxes
 * are left out: a run of text inside a line reorders with the text's own
 * direction, which is the bidi algorithm's job, not the layout's. So is an
 * atomic inline box (`inline-block`, `inline-flex`: a pill, a link styled as
 * a button) that shares its line with text, which the bidi algorithm places
 * among the words. One with no text beside it (a button on its own) sits at
 * the start of its line and is recorded like a block.
 */
export function snapshotLayout(options: SnapshotOptions = {}): LayoutSnapshot {
  const root = options.root
    ? document.querySelector(options.root)
    : document.body;
  if (!root) throw new Error(`snapshotLayout: no element for ${options.root}`);
  // `data-direction-exempt` marks a drawing whose place is no business of the
  // reading direction (a spinner's arcs, a brand mark).
  const excluded = ['[data-direction-exempt]', ...(options.exclude ?? [])].join(
    ', ',
  );

  // lucide-react names each icon in a class: `lucide-chevron-right`.
  const inlineArrow =
    /^lucide-(?:arrow|arrow-big|chevron|chevrons|move|circle-arrow|circle-chevron|square-arrow|square-chevron)-(left|right)(?:-(?:to|from)-line|-dash)?(?:-icon)?$/;

  // -1 when the transforms on an element and its ancestors turn it round
  // horizontally an odd number of times. Tailwind's `-scale-x-100` and
  // `rotate-180` set the `scale` and `rotate` properties, not `transform`.
  const horizontalTurn = (element: Element): -1 | 1 => {
    let sign = 1;
    for (
      let node: Element | null = element;
      node && node !== document.documentElement;
      node = node.parentElement
    ) {
      const style = getComputedStyle(node);
      const matrix = /^matrix(?:3d)?\(([^,]+)/.exec(style.transform);
      if (matrix && Number(matrix[1]) < 0) sign = -sign;
      if (style.scale !== 'none' && Number(style.scale.split(' ')[0]) < 0) {
        sign = -sign;
      }
      if (style.rotate !== 'none') {
        const angle = /(-?[\d.]+)(deg|turn|rad|grad)$/.exec(style.rotate);
        if (angle) {
          const value = Number(angle[1]);
          const degrees =
            angle[2] === 'turn'
              ? value * 360
              : angle[2] === 'rad'
                ? (value * 180) / Math.PI
                : angle[2] === 'grad'
                  ? value * 0.9
                  : value;
          if (Math.cos((degrees * Math.PI) / 180) < -0.5) sign = -sign;
        }
      }
    }
    return sign < 0 ? -1 : 1;
  };

  const describe = (element: Element): string => {
    const id = element.id ? `#${element.id}` : '';
    const classes = [...element.classList].slice(0, 3).join('.');
    const text = (element.textContent ?? '').trim().slice(0, 30);
    return `<${element.tagName.toLowerCase()}${id}${classes ? `.${classes}` : ''}>${text ? ` “${text}”` : ''}`;
  };

  // Whether text outside `except` runs through the line boxes of
  // `container`: its own text, or text in a plain inline or
  // `display: contents` child.
  const hasLooseText = (container: Node, except: Element): boolean =>
    [...container.childNodes].some((node) => {
      if (node === except) return false;
      if (node.nodeType === Node.TEXT_NODE) {
        return (node.textContent ?? '').trim() !== '';
      }
      if (!(node instanceof Element)) return false;
      const display = getComputedStyle(node).display;
      return (
        (display === 'inline' || display === 'contents') &&
        hasLooseText(node, except)
      );
    });

  // Whether `element`, an atomic inline box, shares its line with text: text
  // beside it in `parent`, or, where `parent` is itself part of the line (a
  // plain inline or `display: contents` element, such as a run of a pill
  // that contains only the box), text beside `parent` in the line around it.
  const sharesLineWithText = (
    element: Element,
    parent: Element | null,
  ): boolean => {
    let child = element;
    let container = parent;
    while (container) {
      if (hasLooseText(container, child)) return true;
      const display = getComputedStyle(container).display;
      if (display !== 'inline' && display !== 'contents') return false;
      child = container;
      container = container.parentElement;
    }
    return false;
  };

  // The root's text outside the excluded subtrees, whose content is theirs
  // to vary (an animated background of made-up names).
  const visibleText = () => {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let text = '';
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (!node.parentElement?.closest(excluded)) {
        text += node.textContent ?? '';
      }
    }
    return text.replace(/\s+/g, ' ').trim();
  };

  // Whether an element is the containing block of `position: fixed`
  // descendants: a transform of any kind, a filter, perspective,
  // or layout or paint containment, including a `will-change` promising one.
  // Motion's layout animations put a transform on an ancestor for as long
  // as they run, which moves a fixed layer's containing block without
  // moving anything else.
  const containsFixed = (style: CSSStyleDeclaration) =>
    style.transform !== 'none' ||
    style.translate !== 'none' ||
    style.scale !== 'none' ||
    style.rotate !== 'none' ||
    style.perspective !== 'none' ||
    style.filter !== 'none' ||
    style.backdropFilter !== 'none' ||
    /\b(?:layout|paint|strict|content)\b/.test(style.contain) ||
    /\b(?:transform|translate|scale|rotate|perspective|filter|backdrop-filter)\b/.test(
      style.willChange,
    );

  // The left and right edges a box is measured against: its parent's, except
  // for a fixed box, which is placed against the viewport or a transformed
  // ancestor and has nothing to do with its DOM parent. (An absolute box is
  // still measured from its parent: the parent is itself measured from its
  // own, so a fault anywhere up the chain is still caught.)
  const edgesFor = (
    element: Element,
    position: string,
    parent: Element,
  ): { left: number; right: number } => {
    if (position === 'fixed') {
      for (
        let ancestor = element.parentElement;
        ancestor && ancestor !== document.documentElement;
        ancestor = ancestor.parentElement
      ) {
        if (containsFixed(getComputedStyle(ancestor))) {
          const box = ancestor.getBoundingClientRect();
          const left = box.left + ancestor.clientLeft;
          return { left, right: left + ancestor.clientWidth };
        }
      }
      return { left: 0, right: document.documentElement.clientWidth };
    }
    const box = parent.getBoundingClientRect();
    return { left: box.left, right: box.right };
  };

  const elements: PlacedElement[] = [];
  const directions: Record<string, string> = {};
  const visit = (element: Element, key: string) => {
    if (excluded && element.matches(excluded)) return;
    const dir = element.getAttribute('dir');
    if (dir !== null) directions[key] = dir;
    const style = getComputedStyle(element);
    if (style.display === 'none') return;
    // The box the element is laid out in: a `display: contents` ancestor
    // draws no box of its own (its rect is empty), so it is skipped.
    let parent = element.parentElement;
    while (parent && getComputedStyle(parent).display === 'contents') {
      parent = parent.parentElement;
    }
    const isSvg = element instanceof SVGElement;
    if (
      parent &&
      style.display !== 'contents' &&
      style.display !== 'inline' &&
      !(
        style.display.startsWith('inline') &&
        sharesLineWithText(element, element.parentElement)
      ) &&
      style.visibility !== 'hidden'
    ) {
      const box = element.getBoundingClientRect();
      const placedIn = edgesFor(element, style.position, parent);
      // Boxes nobody sees are not laid out for reading: screen-reader text
      // (`sr-only` is 1px and clipped), Base UI's hidden inputs and focus
      // guards.
      const clipped =
        style.clip === 'rect(0px, 0px, 0px, 0px)' ||
        style.clipPath.startsWith('inset(50%');
      if (box.width > 1 && box.height > 1 && !clipped) {
        const arrow = isSvg
          ? [...element.classList]
              .map((name) => inlineArrow.exec(name)?.[1])
              .find(Boolean)
          : undefined;
        elements.push({
          key,
          label: describe(element),
          left: box.left - placedIn.left,
          right: placedIn.right - box.right,
          ...(arrow
            ? {
                pointing: ((arrow === 'left' ? -1 : 1) *
                  horizontalTurn(element)) as -1 | 1,
              }
            : {}),
        });
      }
    }
    // An icon's own shapes are drawn in its coordinates, not laid out.
    if (isSvg) return;
    [...element.children].forEach((child, index) =>
      visit(child, `${key}/${index}`),
    );
  };
  [...root.children].forEach((child, index) => visit(child, `${index}`));

  return {
    direction: getComputedStyle(root).direction === 'rtl' ? 'rtl' : 'ltr',
    elements,
    directions,
    text: visibleText(),
  };
}

/**
 * Where two renders of the same content, one in each direction, fail to
 * mirror: an element whose distance from one edge of its parent is not its
 * distance from the other edge in the other render, and an arrow that points
 * the same way in both. An element in only one render is not compared.
 */
export function compareMirrored(
  first: LayoutSnapshot,
  second: LayoutSnapshot,
  // The same text can measure a pixel or so differently laid out in the
  // other direction (punctuation at the other end of a run); a fault in the
  // layout moves a box by a margin, several pixels.
  tolerance = 2,
): string[] {
  if (first.direction === second.direction) {
    return [`both renders are ${first.direction}`];
  }
  // A story that moves on by itself (a value advanced by a timer, a clock)
  // shows different content each time it is drawn, and every box that
  // depends on that content moves with it: what differs is not the layout.
  if (!sameText(first.text, second.text)) {
    return [
      `the two renders show different content, so they cannot be compared: ${textDifference(withoutBidiFormatting(first.text), withoutBidiFormatting(second.text))}`,
    ];
  }
  const others = new Map(second.elements.map((entry) => [entry.key, entry]));
  // An element whose `dir` is the same in both renders keeps its contents in
  // that direction on purpose (a code, a sample in another language): its
  // own box mirrors, what is inside it does not.
  const pinned = Object.entries(first.directions)
    .filter(([key, dir]) => second.directions[key] === dir)
    .map(([key]) => `${key}/`);
  const issues: string[] = [];
  for (const entry of first.elements) {
    if (pinned.some((prefix) => entry.key.startsWith(prefix))) continue;
    const other = others.get(entry.key);
    if (!other) continue;
    const startMoved = Math.abs(entry.left - other.right) > tolerance;
    const endMoved = Math.abs(entry.right - other.left) > tolerance;
    if (startMoved || endMoved) {
      issues.push(
        `${entry.label} is ${round(entry.left)}px from the left and ${round(entry.right)}px from the right in ${first.direction}, but ${round(other.right)}px from the right and ${round(other.left)}px from the left in ${second.direction}`,
      );
    }
    if (
      entry.pointing !== undefined &&
      other.pointing !== undefined &&
      entry.pointing === other.pointing
    ) {
      issues.push(
        `${entry.label} points ${entry.pointing < 0 ? 'left' : 'right'} in both directions`,
      );
    }
  }
  return issues;
}

const round = (value: number) => Math.round(value * 10) / 10;

/**
 * Whether two renders say the same thing. Bidi formatting characters do not
 * count: a value interpolated into a right-to-left message is wrapped in
 * isolates the left-to-right render does not carry.
 */
const sameText = (first: string, second: string) =>
  withoutBidiFormatting(first) === withoutBidiFormatting(second);

/** The first place two texts part, with a little on either side. */
const textDifference = (first: string, second: string): string => {
  let start = 0;
  while (start < first.length && first[start] === second[start]) start += 1;
  const from = Math.max(0, start - 20);
  const excerpt = (text: string) =>
    `${from > 0 ? '…' : ''}${text.slice(from, start + 20)}${text.length > start + 20 ? '…' : ''}`;
  return `“${excerpt(first)}” then “${excerpt(second)}”`;
};

/**
 * Whether two snapshots of the same render agree: the same elements in the
 * same places. Taking snapshots until two in a row agree is how a caller
 * knows the layout has stopped moving (a table filled in, a component
 * measured itself) before comparing it with another render.
 */
export function layoutsMatch(
  first: LayoutSnapshot,
  second: LayoutSnapshot,
  tolerance = 0.5,
): boolean {
  if (!sameText(first.text, second.text)) return false;
  if (first.elements.length !== second.elements.length) return false;
  return first.elements.every((entry, index) => {
    const other = second.elements[index];
    return (
      other !== undefined &&
      other.key === entry.key &&
      Math.abs(other.left - entry.left) <= tolerance &&
      Math.abs(other.right - entry.right) <= tolerance &&
      other.pointing === entry.pointing
    );
  });
}

/**
 * The render in `direction`, measured once it shows `text`: the content the
 * render in the other direction showed. Two renders caught showing different
 * content cannot be compared, and waiting for them to agree covers both ways
 * that happens: a render caught before it finished (still loading), and a
 * story that moves on by itself (a value a timer advances, which starts again
 * when the story is drawn afresh) and passes the same content again.
 *
 * `snapshot` measures the page as it is (a Playwright caller passes one that
 * goes through `page.evaluate`); snapshots in the old direction, taken before
 * the redraw reaches the page, do not count. The render is measured once it
 * shows the text and holds still for a frame, or at the first frame it showed
 * the text if it moves on straight away. Gives up after `limitMs` and returns
 * the last snapshot, whose text `compareMirrored` then reports.
 */
export async function layoutShowing({
  direction,
  text,
  snapshot,
  nextFrame,
  now,
  limitMs = 5000,
}: Readonly<{
  direction: LayoutSnapshot['direction'];
  text: string;
  snapshot: () => LayoutSnapshot | Promise<LayoutSnapshot>;
  nextFrame: () => Promise<void>;
  now: () => number;
  limitMs?: number;
}>): Promise<LayoutSnapshot> {
  const deadline = now() + limitMs;
  let previous: LayoutSnapshot | undefined;
  let firstMatch: LayoutSnapshot | undefined;
  let current = await snapshot();
  while (now() < deadline) {
    if (current.direction === direction && sameText(current.text, text)) {
      if (
        previous?.direction === direction &&
        sameText(previous.text, text) &&
        layoutsMatch(previous, current)
      ) {
        return current;
      }
      firstMatch ??= current;
    } else if (firstMatch) {
      // It showed the content and moved on (a timer): the frame it showed
      // it is the one to compare.
      return firstMatch;
    }
    previous = current;
    await nextFrame();
    current = await snapshot();
  }
  return firstMatch ?? current;
}
