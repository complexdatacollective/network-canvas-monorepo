'use client';

import { Split } from 'lucide-react';
import { Fragment, type ReactNode, useLayoutEffect, useRef } from 'react';

import {
  distinctReadings,
  keepWithWords,
  type WordPieces,
} from '@codaco/shared-consts';

import {
  type PresentationalText,
  presentationalTextValue,
} from '../../../PresentationalText';
import { cx } from '../../../utils/cva';

/**
 * The look of the pill that inline logic is drawn as, wherever it is drawn
 * (in an editor, or in a read-only summary of text): a logic block drawn
 * among words, in the logic block's colour and the type of the text around
 * it, wrapping like that text, with no padding above or below, so the line
 * keeps its baseline and its height.
 *
 * The pill, its mark (`InlineLogicPillMark`) and its separator
 * (`InlineLogicPillSeparator`) are drawn in `--inline-logic-tone`, which is
 * the logic block's colour (`info`) unless an ancestor sets it. A place that
 * draws text on a coloured surface, such as a list card, where `info` would
 * not be legible, sets `[--inline-logic-tone:currentColor]`, so that the
 * pill follows the colour of the text on that surface, as the attribute
 * pills there do.
 */
export const inlineLogicPillLookClasses = (className?: string) =>
  cx(
    'mx-0.5 rounded-xs border-[1.5px] box-decoration-clone px-1.5 py-0',
    'border-(--inline-logic-tone,var(--color-info))/50 bg-(--inline-logic-tone,var(--color-info))/10',
    className,
  );

/**
 * The classes of the pill that inline logic is drawn as in an editor (a set
 * of versions whose settings the consumer opens: `RichTextVersionsOptions`,
 * mode `'settings'`): its look, and how it shows that it can be activated
 * and is selected. The ring of a selected pill stays inside the pill's
 * margin (no offset, as wide as the margin), so it never covers the
 * characters on either side.
 */
export const inlineLogicPillClasses = (className?: string) =>
  inlineLogicPillLookClasses(
    cx(
      'cursor-pointer',
      'data-selected:outline-info data-selected:outline-2 data-selected:outline-offset-0',
      className,
    ),
  );

/**
 * The icon of logic, wherever logic is shown or put in: the toolbar's Logic
 * and Logic block buttons, a logic block's heading, the heading of inline
 * logic's settings and the mark of its pill. Always upright, so that every
 * one of them looks the same. Decorative: what it marks is named beside it.
 */
export const LogicIcon = ({ className }: { className?: string }) => (
  <Split aria-hidden className={className} />
);

/** The logic mark at the start of an inline logic pill. */
export const InlineLogicPillMark = () => (
  <LogicIcon className="me-1 inline-block size-[0.9em] align-[-0.1em] text-(--inline-logic-tone,var(--color-info))" />
);

/**
 * The slash between two versions in an inline logic pill. It is drawn at the
 * end of the version before it, and kept on a line with that version's last
 * word (`keepWithWords`).
 */
export const InlineLogicPillSeparator = () => (
  <span
    aria-hidden
    data-inline-logic-separator=""
    className="mx-1 font-normal text-(--inline-logic-tone,var(--color-info))/70"
  >
    /
  </span>
);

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
      if (wrapsInsideItself(run)) toFlow.push(run);
    } else if (fitsOnALine(run)) {
      toBox.push(run);
    }
  }
  for (const run of toBox) delete run.dataset.flows;
  // A run's pieces of line leave out the spaces where it was broken, so one
  // that only seemed to fit wraps once it is a box, and goes back among the
  // words.
  for (const run of toBox) if (wrapsInsideItself(run)) toFlow.push(run);
  for (const run of toFlow) run.dataset.flows = '';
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
 * A run of a version of inline logic that is kept together (`keepWithWords`):
 * one box, which moves to the next line whole when it does not fit at the end
 * of a line.
 *
 * The pill's tint and outline are drawn on each of the pill's own lines, but
 * not on the lines inside a box. So a run that is wider than a whole line, and
 * would wrap inside its box, is drawn among the pill's words instead
 * (`data-flows`), wrapping at its spaces like them, until it fits on a line
 * again.
 */
export const InlineLogicTogetherRun = ({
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
      data-inline-logic-together=""
      className="inline-block data-flows:inline"
    >
      {children}
    </span>
  );
};

/** The most characters of one version that the pill shows before `…`. */
export const INLINE_LOGIC_VERSION_LENGTH = 40;

/** A piece of a version as its pill shows it. */
export type InlineLogicPart =
  | Readonly<{ kind: 'text'; text: string; bold: boolean; italic: boolean }>
  | Readonly<{ kind: 'value'; id: string }>
  | Readonly<{ kind: 'nested'; text: string }>;

/** One version as its pill shows it, and whether it was cut short. */
export type InlineLogicVersionPreview = Readonly<{
  key: string;
  parts: readonly InlineLogicPart[];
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
export const inlineLogicVersionPreview = (
  key: string,
  content: readonly PreviewNode[],
  words: Readonly<{
    value: (id: string) => string;
    nested: (node: PreviewNode) => string;
  }>,
  limit: number = INLINE_LOGIC_VERSION_LENGTH,
): InlineLogicVersionPreview => {
  const parts: InlineLogicPart[] = [];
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
export const inlineLogicPreviewText = (
  preview: InlineLogicVersionPreview,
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
export const inlineLogicVersionLook = (
  preview: InlineLogicVersionPreview,
): string => {
  if (preview.parts.length === 0) return '';
  const looks: InlineLogicPart[] = [];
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

type PillPiece =
  | InlineLogicPart
  | Readonly<{ kind: 'mark' }>
  | Readonly<{ kind: 'separator' }>
  | Readonly<{ kind: 'fallback'; text: string }>;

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
 * The pill's contents: the logic mark, then each version that shows
 * something, each wording once (`distinctReadings`), separated by slashes. A
 * version's values are drawn by `renderValue`. The pill wraps like the words
 * around it, except that each value stays on a line with the word before it
 * and the word after it, the mark with the first word, and each slash with
 * the last word before it (`keepWithWords`). With no version that shows anything, `fallback` (what
 * the versions depend on) stands in their place.
 */
export const InlineLogicPillContent = ({
  versions,
  fallback,
  renderValue,
}: {
  versions: readonly InlineLogicVersionPreview[];
  fallback: PresentationalText;
  renderValue: (id: string) => ReactNode;
}) => {
  const shown = distinctReadings(versions, inlineLogicVersionLook);
  const drawPiece = (piece: PillPiece, at: number): ReactNode => {
    if (piece.kind === 'mark') return <InlineLogicPillMark key={at} />;
    if (piece.kind === 'separator') {
      return <InlineLogicPillSeparator key={at} />;
    }
    if (piece.kind === 'value') {
      return <Fragment key={at}>{renderValue(piece.id)}</Fragment>;
    }
    if (piece.kind === 'fallback' || piece.kind === 'nested') {
      return (
        <span
          key={at}
          className={piece.kind === 'fallback' ? 'italic opacity-70' : 'italic'}
        >
          {piece.text}
        </span>
      );
    }
    const text = piece.italic ? <em>{piece.text}</em> : piece.text;
    return piece.bold ? (
      <strong key={at}>{text}</strong>
    ) : (
      <Fragment key={at}>{text}</Fragment>
    );
  };
  const draw = (pieces: readonly PillPiece[]) =>
    keepWithWords(pieces, PILL_PIECES).map((run, at) =>
      run.together ? (
        <InlineLogicTogetherRun key={at}>
          {run.pieces.map(drawPiece)}
        </InlineLogicTogetherRun>
      ) : (
        <Fragment key={at}>{run.pieces.map(drawPiece)}</Fragment>
      ),
    );
  if (shown.length === 0) {
    return (
      <>
        {draw([
          { kind: 'mark' },
          { kind: 'fallback', text: presentationalTextValue(fallback) },
        ])}
      </>
    );
  }
  return (
    <>
      {shown.map((version, index) => (
        <span key={version.key} data-inline-logic-version="">
          {draw([
            ...(index === 0 ? [{ kind: 'mark' } as const] : []),
            ...version.parts,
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
          ])}
        </span>
      ))}
    </>
  );
};
