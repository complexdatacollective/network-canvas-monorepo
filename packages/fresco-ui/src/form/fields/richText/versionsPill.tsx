'use client';

import { SquareSplitVertical } from 'lucide-react';
import { Fragment, type ReactNode, useLayoutEffect, useRef } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import {
  distinctReadings,
  keepWithWords,
  type WordPieces,
  type WordRun,
} from '@codaco/shared-consts';

import { useInterfaceLanguage } from '../../../interfaceLanguage';
import {
  type PresentationalText,
  presentationalTextValue,
} from '../../../PresentationalText';
import { cx } from '../../../utils/cva';
import { SplitIcon } from './SplitIcon';

export const conditionalTextMessages = defineMessages({
  nothing: {
    id: 'frescoUi.richTextEditor.versionShowsNothing',
    defaultMessage: 'nothing',
    description:
      'Stands for a case of conditional text that has no words, among the words of its other cases, in the element that shows the conditional text in a sentence (“friend / nothing”), in an editor or in a read-only summary of the text, and in its tooltip (“Otherwise: nothing”). Lowercase, as it is read among the words of the text.',
  },
});

/**
 * The look of the pill that conditional text is drawn as, wherever it is drawn
 * (in an editor, or in a read-only summary of text): a conditional section drawn
 * among words, in the conditional section's colour and the type of the text around
 * it, wrapping like that text, with no padding above or below, so the line
 * keeps its baseline and its height.
 *
 * The pill, its mark (`ConditionalTextPillMark`) and its separator
 * (`ConditionalTextPillSeparator`) are drawn in `--conditional-text-tone`, which is
 * the conditional section's colour (`info`) unless an ancestor sets it. A place that
 * draws text on a coloured surface, such as a list card, where `info` would
 * not be legible, sets `[--conditional-text-tone:currentColor]`, so that the
 * pill follows the colour of the text on that surface, as the attribute
 * pills there do.
 */
export const conditionalTextPillLookClasses = (className?: string) =>
  cx(
    'mx-0.5 rounded-xs border-[1.5px] box-decoration-clone px-1.5 py-0',
    'border-(--conditional-text-tone,var(--color-info))/50 bg-(--conditional-text-tone,var(--color-info))/10',
    className,
  );

/**
 * The classes of the pill that conditional text is drawn as in an editor (a set
 * of versions whose settings the consumer opens: `RichTextVersionsOptions`,
 * mode `'settings'`): its look, and how it shows that it can be activated
 * and has focus. It has the focus ring while it is selected, and while its
 * settings are open (`useInlineSettingsOpen`). The ring stays inside the
 * pill's margin (no offset, as wide as the margin), so it never covers the
 * characters on either side.
 */
export const conditionalTextPillClasses = (className?: string) =>
  conditionalTextPillLookClasses(
    cx(
      'cursor-pointer',
      'ring-(--focus-color,currentColor)',
      // Under the pointer, at once: no transition.
      'not-data-selected:not-data-settings-open:hover:ring-2 not-data-selected:not-data-settings-open:hover:ring-(--conditional-text-tone,var(--color-info))/40',
      'in-data-[focused-part=inline]:data-selected:ring-2 in-data-[focused-part=inline]:data-selected:outline-hidden',
      'data-settings-open:ring-2 data-settings-open:outline-hidden',
      className,
    ),
  );

/**
 * The icon of logic within a sentence, wherever it is shown or put in: the
 * Insert menu's Conditional text item, the heading of its settings and the
 * mark of its pill. Always upright, so that every one of them looks the same.
 * Decorative: what it marks is named beside it.
 */
export const LogicIcon = ({ className }: { className?: string }) => (
  <SplitIcon className={className} />
);

/** The icon of a conditional section: in the Insert menu, and in its heading. */
export const ConditionalSectionIcon = ({
  className,
}: {
  className?: string;
}) => <SquareSplitVertical aria-hidden className={className} />;

/** The logic mark at the start of a conditional text pill. */
export const ConditionalTextPillMark = () => (
  <LogicIcon className="me-1 inline-block size-[0.9em] align-[-0.1em] text-(--conditional-text-tone,var(--color-info))" />
);

/**
 * The slash between two versions in a conditional text pill. It is drawn at the
 * end of the version before it, and kept on a line with that version's last
 * word (`keepWithWords`).
 */
export const ConditionalTextPillSeparator = () => (
  <span
    aria-hidden
    data-conditional-text-separator=""
    className="mx-1 font-normal text-(--conditional-text-tone,var(--color-info))/70"
  >
    /
  </span>
);

/**
 * What stands for a case of conditional text that shows nothing, faded, in a
 * list of what its cases show.
 */
export const ConditionalTextNothing = () => {
  const intl = useAppIntl();
  return (
    <span {...useInterfaceLanguage()} className="italic opacity-75">
      {intl.formatMessage(conditionalTextMessages.nothing)}
    </span>
  );
};

/**
 * Whether a run kept together, drawn as a box of its own, has wrapped inside
 * it because it is wider than a whole line: the box is then taller than one
 * line.
 */
const wrapsInsideItself = (run: HTMLElement): boolean => {
  const style = getComputedStyle(run);
  if (style.display !== 'inline-block') return false;
  const lineHeight =
    Number.parseFloat(style.lineHeight) ||
    Number.parseFloat(style.fontSize) * 1.2;
  return run.getBoundingClientRect().height > lineHeight * 1.5;
};

/** The element whose lines a run is laid out in: its nearest block. */
const lineContainerOf = (run: HTMLElement): HTMLElement | undefined => {
  for (let at = run.parentElement; at !== null; at = at.parentElement) {
    const { display } = getComputedStyle(at);
    if (display !== 'inline' && display !== 'contents') return at;
  }
  return undefined;
};

/**
 * Whether a run drawn among the words would fit on one line of its
 * container: the widths of its pieces of line add up to no more than the
 * container's width.
 */
const fitsOnALine = (run: HTMLElement): boolean => {
  const container = lineContainerOf(run);
  if (container === undefined) return false;
  const style = getComputedStyle(container);
  const width =
    container.clientWidth -
    Number.parseFloat(style.paddingInlineStart) -
    Number.parseFloat(style.paddingInlineEnd);
  let length = 0;
  for (const piece of run.getClientRects()) length += piece.width;
  return length <= width;
};

/**
 * The attribute of a pill that text touches, with no space between them:
 * `start` where a character is straight before the pill, `end` where one is
 * straight after it, or both, separated by a space (set by `TouchingText`).
 * A line never breaks between the pill and that character.
 */
export const TOUCHING_TEXT_ATTRIBUTE = 'data-touching-text';

/** The first or the last text with characters in it inside `node`. */
const textAtEdge = (node: Node, side: 'start' | 'end'): Text | undefined => {
  if (node instanceof Text) return node.data === '' ? undefined : node;
  const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
  for (
    let at = side === 'start' ? walker.firstChild() : walker.lastChild();
    at !== null;
    at = side === 'start' ? walker.nextNode() : walker.previousNode()
  ) {
    if (at instanceof Text && at.data !== '') return at;
  }
  return undefined;
};

/**
 * The text with characters in it that comes straight before or after
 * `element` inside `container`, outside `element`.
 */
const textBeside = (
  element: Element,
  side: 'before' | 'after',
  container: Element,
): Text | undefined => {
  for (
    let at: Node | null = element;
    at !== null && at !== container;
    at = at.parentNode
  ) {
    for (
      let sibling = side === 'after' ? at.nextSibling : at.previousSibling;
      sibling !== null;
      sibling = side === 'after' ? sibling.nextSibling : sibling.previousSibling
    ) {
      const text = textAtEdge(sibling, side === 'after' ? 'start' : 'end');
      if (text !== undefined) return text;
    }
  }
  return undefined;
};

/**
 * The rectangle of the character of `text` at its start or its end (one code
 * point).
 */
const characterRect = (
  text: Text,
  side: 'start' | 'end',
): DOMRect | undefined => {
  const { data } = text;
  const range = document.createRange();
  if (side === 'start') {
    range.setStart(text, 0);
    range.setEnd(text, (data.codePointAt(0) ?? 0) > 0xffff ? 2 : 1);
  } else {
    const last = data.charCodeAt(data.length - 1);
    const low = last >= 0xdc00 && last <= 0xdfff && data.length > 1;
    range.setStart(text, data.length - (low ? 2 : 1));
    range.setEnd(text, data.length);
  }
  return [...range.getClientRects()].find((rect) => rect.width > 0);
};

/** Whether `element` has no characters before or after `run` inside it. */
const runIsAtEdge = (
  run: HTMLElement,
  element: Element,
  side: 'start' | 'end',
): boolean => {
  const range = document.createRange();
  if (side === 'start') {
    range.setStart(element, 0);
    range.setEndBefore(run);
  } else {
    range.setStartAfter(run);
    range.setEnd(element, element.childNodes.length);
  }
  return range.toString() === '';
};

/**
 * The characters that touch a run where it starts or ends a pill that text
 * touches (`TOUCHING_TEXT_ATTRIBUTE`): the character straight before the
 * pill, when the run starts it, and the one straight after the pill, when the
 * run ends it.
 */
const touchingCharacters = (run: HTMLElement): DOMRect[] => {
  const pill = run.closest(`[${TOUCHING_TEXT_ATTRIBUTE}]`);
  const container = lineContainerOf(run);
  if (pill === null || container === undefined) return [];
  const sides = (pill.getAttribute(TOUCHING_TEXT_ATTRIBUTE) ?? '').split(' ');
  const rects: (DOMRect | undefined)[] = [];
  if (sides.includes('start') && runIsAtEdge(run, pill, 'start')) {
    const text = textBeside(pill, 'before', container);
    if (text !== undefined) rects.push(characterRect(text, 'end'));
  }
  if (sides.includes('end') && runIsAtEdge(run, pill, 'end')) {
    const text = textBeside(pill, 'after', container);
    if (text !== undefined) rects.push(characterRect(text, 'start'));
  }
  return rects.filter((rect): rect is DOMRect => rect !== undefined);
};

/**
 * Whether a run drawn as a box of its own is on another line than a
 * character that touches it (`touchingCharacters`). The box and that
 * character are wider together than a line, and the line broke between them
 * as it breaks inside a word that is wider than a line.
 */
const apartFromTouchingText = (run: HTMLElement): boolean => {
  const characters = touchingCharacters(run);
  if (characters.length === 0) return false;
  const box = run.getBoundingClientRect();
  return characters.some((character) => {
    const middle = character.top + character.height / 2;
    return middle < box.top || middle > box.bottom;
  });
};

/**
 * Whether a run drawn as a box of its own must be drawn among the words: it
 * wraps inside itself, or a line breaks between it and a character that
 * touches it. Among the words, the run wraps at its spaces, and that
 * character stays on a line with the run's first or last word.
 */
const boxDoesNotFit = (run: HTMLElement): boolean =>
  wrapsInsideItself(run) || apartFromTouchingText(run);

/**
 * Draws each run as a box of its own when it fits on a line, and among the
 * words (`data-flows`) when it does not. All measuring is done before each
 * change, so that a page of runs is laid out twice, not once for each run.
 */
const settleRuns = (runs: Iterable<HTMLElement>) => {
  const toFlow: HTMLElement[] = [];
  const toBox: HTMLElement[] = [];
  for (const run of runs) {
    if (!run.isConnected) continue;
    if (run.dataset.flows === undefined) {
      if (boxDoesNotFit(run)) toFlow.push(run);
    } else if (fitsOnALine(run)) {
      toBox.push(run);
    }
  }
  for (const run of toBox) delete run.dataset.flows;
  // A run's pieces of line leave out the spaces where it was broken, and
  // the characters that touch it, so one that only seemed to fit does not
  // fit once it is a box, and goes back among the words.
  for (const run of toBox) if (boxDoesNotFit(run)) toFlow.push(run);
  for (const run of toFlow) run.dataset.flows = '';
};

/**
 * Settles again every run kept together inside `root`, for a change that
 * does not resize a run or the element its lines are laid out in, such as a
 * character typed straight after a pill.
 */
export const settleConditionalTextRunsIn = (root: ParentNode) => {
  settleRuns(
    root.querySelectorAll<HTMLElement>('[data-conditional-text-together]'),
  );
};

/**
 * The runs to settle again when an element they depend on (a run, or the
 * element its lines are laid out in) changes size: once, before the next
 * frame is drawn, so that changing them never resizes an element inside the
 * observer's own callback.
 */
const runsOfElement = new Map<Element, Set<HTMLElement>>();
const resizedRuns = new Set<HTMLElement>();
let settleFrame: number | undefined;
let runObserver: ResizeObserver | undefined;

const observer = () => {
  runObserver ??= new ResizeObserver((entries) => {
    for (const entry of entries) {
      for (const run of runsOfElement.get(entry.target) ?? []) {
        resizedRuns.add(run);
      }
    }
    settleFrame ??= requestAnimationFrame(() => {
      settleFrame = undefined;
      const runs = [...resizedRuns];
      resizedRuns.clear();
      settleRuns(runs);
    });
  });
  return runObserver;
};

const watchRun = (run: HTMLElement) => {
  const elements = [run, lineContainerOf(run)].filter(
    (element): element is HTMLElement => element !== undefined,
  );
  for (const element of elements) {
    const runs = runsOfElement.get(element) ?? new Set<HTMLElement>();
    if (runs.size === 0) {
      runsOfElement.set(element, runs);
      observer().observe(element);
    }
    runs.add(run);
  }
  return () => {
    resizedRuns.delete(run);
    for (const element of elements) {
      const runs = runsOfElement.get(element);
      runs?.delete(run);
      if (runs?.size === 0) {
        runsOfElement.delete(element);
        runObserver?.unobserve(element);
      }
    }
  };
};

/**
 * A run of a version of conditional text that is kept together (`keepWithWords`):
 * one box, which moves to the next line whole when it does not fit at the end
 * of a line.
 *
 * The pill's tint and outline are drawn on each of the pill's own lines, but
 * not on the lines inside a box. So a run that is wider than a whole line, and
 * would wrap inside its box, is drawn among the pill's words instead
 * (`data-flows`), wrapping at its spaces like them, until it fits on a line
 * again. So is a run that starts or ends a pill that text touches, where the
 * run and the character that touches it do not fit on a line together
 * (`TOUCHING_TEXT_ATTRIBUTE`): that character then stays on a line with the
 * run's first or last word.
 */
export const ConditionalTextTogetherRun = ({
  children,
}: Readonly<{ children?: ReactNode }>) => {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const run = ref.current;
    if (run === null || typeof ResizeObserver === 'undefined') return undefined;
    settleRuns([run]);
    return watchRun(run);
  }, []);
  return (
    <span
      ref={ref}
      data-conditional-text-together=""
      className="inline-block data-flows:inline"
    >
      {children}
    </span>
  );
};

/** The most characters of one version that the pill shows before `…`. */
export const CONDITIONAL_TEXT_VERSION_LENGTH = 40;

/** A piece of a version as its pill shows it. */
export type ConditionalTextPart =
  | Readonly<{ kind: 'text'; text: string; bold: boolean; italic: boolean }>
  | Readonly<{ kind: 'value'; id: string }>
  | Readonly<{ kind: 'nested'; text: string }>;

/** One version as its pill shows it, and whether it was cut short. */
export type ConditionalTextVersionPreview = Readonly<{
  key: string;
  parts: readonly ConditionalTextPart[];
  cut: boolean;
}>;

type PreviewNode = Readonly<{
  type?: string;
  text?: string;
  marks?: readonly Readonly<{ type: string }>[];
  attrs?: Readonly<Record<string, unknown>>;
}>;

/**
 * What the pill shows of one version's line: its words with their bold and
 * italic, its values, and the name of a set of versions inside it, cut short
 * with `…` after `limit` characters (a value counts as its words). A line
 * that shows nothing but spaces has no parts.
 */
export const conditionalTextVersionPreview = (
  key: string,
  content: readonly PreviewNode[],
  words: Readonly<{
    value: (id: string) => string;
    nested: (node: PreviewNode) => string;
  }>,
  limit: number = CONDITIONAL_TEXT_VERSION_LENGTH,
): ConditionalTextVersionPreview => {
  const parts: ConditionalTextPart[] = [];
  let left = limit;
  let cut = false;
  for (const node of content) {
    if (left <= 0) {
      cut = true;
      break;
    }
    if (node.type === 'text') {
      const characters = Array.from(node.text ?? '');
      const marks = node.marks ?? [];
      const shown = characters.slice(0, left).join('');
      if (characters.length > left) cut = true;
      left -= characters.length;
      if (shown !== '') {
        parts.push({
          kind: 'text',
          text: shown,
          bold: marks.some((mark) => mark.type === 'bold'),
          italic: marks.some((mark) => mark.type === 'italic'),
        });
      }
      continue;
    }
    if (node.type === 'hardBreak') {
      left -= 1;
      parts.push({ kind: 'text', text: ' ', bold: false, italic: false });
      continue;
    }
    const id = node.attrs?.id;
    if (typeof id === 'string') {
      left -= Array.from(words.value(id)).length;
      parts.push({ kind: 'value', id });
      continue;
    }
    const nested = words.nested(node);
    if (nested !== '') {
      left -= Array.from(nested).length;
      parts.push({ kind: 'nested', text: nested });
    }
  }
  const showsSomething = parts.some(
    (part) => part.kind !== 'text' || part.text.trim() !== '',
  );
  return { key, parts: showsSomething ? parts : [], cut };
};

/** The words of a version's preview, each value by its words. */
export const conditionalTextPreviewText = (
  preview: ConditionalTextVersionPreview,
  value: (id: string) => string,
): string =>
  `${preview.parts
    .map((part) => (part.kind === 'value' ? value(part.id) : part.text))
    .join('')
    .replace(/\s+/g, ' ')
    .trim()}${preview.cut ? '…' : ''}`;

/**
 * What a version's preview looks like in the pill, for `distinctReadings`:
 * its words with their bold and italic (spaces read as one, and none at
 * either end), its values, the sets of versions inside it, and whether it is
 * cut short. Two versions that differ only in bold or italic look different,
 * so both are listed. A version with no parts reads as `''`.
 */
export const conditionalTextVersionLook = (
  preview: ConditionalTextVersionPreview,
): string => {
  if (preview.parts.length === 0) return '';
  const looks: ConditionalTextPart[] = [];
  for (const part of preview.parts) {
    const last = looks.at(-1);
    if (
      part.kind === 'text' &&
      last?.kind === 'text' &&
      last.bold === part.bold &&
      last.italic === part.italic
    ) {
      looks[looks.length - 1] = { ...last, text: last.text + part.text };
    } else {
      looks.push(part);
    }
  }
  const lastAt = looks.length - 1;
  return JSON.stringify([
    looks.map((part, at) => {
      if (part.kind !== 'text') return part;
      let text = part.text.replace(/\s+/g, ' ');
      if (at === 0) text = text.trimStart();
      if (at === lastAt) text = text.trimEnd();
      return { ...part, text };
    }),
    preview.cut,
  ]);
};

/** What a version that shows nothing reads as, which no version can say. */
const SHOWS_NOTHING = '\u0000';

/**
 * The versions that conditional text lists wherever it is drawn (its pill in
 * an editor, that pill's accessible name, a read-only summary): each wording
 * once, and all the versions that show nothing as one, since showing nothing
 * is an outcome too. None when every version shows nothing: what the versions
 * depend on is then drawn in their place. `look` is what a version reads as,
 * `''` for one that shows nothing.
 */
export const shownVersions = <Version,>(
  versions: readonly Version[],
  look: (version: Version) => string,
): Version[] =>
  versions.some((version) => look(version) !== '')
    ? distinctReadings(versions, (version) => look(version) || SHOWS_NOTHING)
    : [];

/**
 * Draws a part of a version: its words with their bold and italic, a value by
 * `renderValue`, and the name of a set of versions inside it in italics.
 */
export const drawConditionalTextPart = (
  part: ConditionalTextPart,
  key: number,
  renderValue: (id: string) => ReactNode,
): ReactNode => {
  if (part.kind === 'value') {
    return <Fragment key={key}>{renderValue(part.id)}</Fragment>;
  }
  if (part.kind === 'nested') {
    return (
      <span key={key} className="italic">
        {part.text}
      </span>
    );
  }
  const text = part.italic ? <em>{part.text}</em> : part.text;
  return part.bold ? (
    <strong key={key}>{text}</strong>
  ) : (
    <Fragment key={key}>{text}</Fragment>
  );
};

type PillPiece =
  | ConditionalTextPart
  | Readonly<{ kind: 'mark' }>
  | Readonly<{ kind: 'separator' }>
  /** Words that stand for a version with none, or for every version. */
  | Readonly<{ kind: 'placeholder'; text: string }>;

const PILL_PIECES: WordPieces<PillPiece> = {
  text: (piece) => ('text' in piece ? piece.text : undefined),
  // The logic mark is kept with the first word, and the separator with the
  // last word of the version before it, as a value is.
  kept: (piece) =>
    piece.kind === 'value' ||
    piece.kind === 'mark' ||
    piece.kind === 'separator',
  slice: (piece, text) => ('text' in piece ? { ...piece, text } : piece),
};

/**
 * The pill's contents: the logic mark, then the versions (`shownVersions`),
 * separated by slashes. The versions that show nothing are drawn as the word
 * or words `nothing`, faded. A version's values are drawn by `renderValue`.
 * The pill wraps like the words around it, except that each value stays on a
 * line with the word before it and the word after it, the mark with the first
 * word, and each slash with the last word before it (`keepWithWords`). With
 * no version that shows anything, `fallback` (what the versions depend on)
 * stands in their place.
 */
export const ConditionalTextPillContent = ({
  versions,
  fallback,
  nothing,
  renderValue,
}: {
  versions: readonly ConditionalTextVersionPreview[];
  fallback: PresentationalText;
  /** What stands for a version that shows nothing. */
  nothing: string;
  renderValue: (id: string) => ReactNode;
}) => {
  const shown = shownVersions(versions, conditionalTextVersionLook);
  const drawPiece = (piece: PillPiece, at: number): ReactNode => {
    if (piece.kind === 'mark') return <ConditionalTextPillMark key={at} />;
    if (piece.kind === 'separator') {
      return <ConditionalTextPillSeparator key={at} />;
    }
    if (piece.kind === 'placeholder') {
      return (
        <span key={at} className="italic opacity-75">
          {piece.text}
        </span>
      );
    }
    return drawConditionalTextPart(piece, at, renderValue);
  };
  const drawRun = (run: WordRun<PillPiece>, at: number) =>
    run.together ? (
      <ConditionalTextTogetherRun key={at}>
        {run.pieces.map(drawPiece)}
      </ConditionalTextTogetherRun>
    ) : (
      <Fragment key={at}>{run.pieces.map(drawPiece)}</Fragment>
    );
  // The pill itself does not wrap, so that a line never breaks straight
  // after it (see `TouchingText`): its words wrap inside spans of their own.
  // A browser may break a line after a box (here a run kept together)
  // wherever an element whose words wrap closes after it. So where the pill
  // ends in a run kept together, that run comes after the span of the words
  // before it, and its own words wrap inside it.
  const draw = (pieces: readonly PillPiece[], last: boolean): ReactNode => {
    const runs = keepWithWords(pieces, PILL_PIECES);
    const end = runs.at(-1);
    if (!last || end === undefined || !end.together) {
      return <span className="whitespace-normal">{runs.map(drawRun)}</span>;
    }
    return (
      <>
        <span className="whitespace-normal">
          {runs.slice(0, -1).map(drawRun)}
        </span>
        <ConditionalTextTogetherRun key={runs.length - 1}>
          <span className="whitespace-normal">{end.pieces.map(drawPiece)}</span>
        </ConditionalTextTogetherRun>
      </>
    );
  };
  if (shown.length === 0) {
    return (
      <>
        {draw(
          [
            { kind: 'mark' },
            { kind: 'placeholder', text: presentationalTextValue(fallback) },
          ],
          true,
        )}
      </>
    );
  }
  return (
    <>
      {shown.map((version, index) => (
        <span key={version.key} data-conditional-text-version="">
          {draw(
            [
              ...(index === 0 ? [{ kind: 'mark' } as const] : []),
              ...(version.parts.length === 0
                ? [{ kind: 'placeholder', text: nothing } as const]
                : version.parts),
              ...(version.cut
                ? [
                    {
                      kind: 'text',
                      text: '…',
                      bold: false,
                      italic: false,
                    } as const,
                  ]
                : []),
              ...(index < shown.length - 1
                ? [{ kind: 'separator' } as const]
                : []),
            ],
            index === shown.length - 1,
          )}
        </span>
      ))}
    </>
  );
};
