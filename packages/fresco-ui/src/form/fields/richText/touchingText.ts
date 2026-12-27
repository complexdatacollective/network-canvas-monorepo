import { Extension } from '@tiptap/core';
import type { Node as ProseMirrorNode } from '@tiptap/pm/model';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';

import { INLINE_VALUE_NODE } from './inlineValueNode';
import { VERSIONS_NODE } from './versionsNodeName';
import {
  settleConditionalTextRunsIn,
  TOUCHING_TEXT_ATTRIBUTE,
} from './versionsPill';

/**
 * The pills that are drawn among the words of a line: a value (an attribute,
 * or a function with its parameters) and conditional text. A field is a block of
 * its own, never inside a line.
 */
const PILLS: ReadonlySet<string> = new Set([INLINE_VALUE_NODE, VERSIONS_NODE]);

/** The spaces where a line never breaks. */
const NO_BREAK_SPACES = /[\u00A0\u2007\u202F\uFEFF]/u;

/**
 * Whether `character` is a space where a line may break: any space except a
 * no-break space, the figure space, the narrow no-break space and the zero
 * width no-break space.
 */
const isBreakingSpace = (character: string): boolean =>
  /\s/u.test(character) && !NO_BREAK_SPACES.test(character);

const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

/**
 * The last character of `text`, as a reader counts characters (one
 * grapheme), read from the end of `text` alone.
 */
const lastCharacter = (text: string): string => {
  let last = '';
  for (const { segment } of graphemes.segment(text.slice(-32))) last = segment;
  return last;
};

/**
 * The character of `node` that touches a pill (its first or last character),
 * when `node` is text and that character is not a space where a line may
 * break.
 */
const touchingCharacter = (
  node: ProseMirrorNode | null,
  side: 'first' | 'last',
): string | undefined => {
  if (node === null || !node.isText) return undefined;
  const text = node.text ?? '';
  const character =
    side === 'last'
      ? lastCharacter(text)
      : String.fromCodePoint(text.codePointAt(0) ?? 0x20);
  return character === '' || isBreakingSpace(character) ? undefined : character;
};

/**
 * U+2060 WORD JOINER: a character of no width, where a line never breaks on
 * either side.
 */
const WORD_JOINER = '\u2060';

/**
 * No line break inside an element or straight after it: the element does not
 * wrap, and ends in a word joiner, which the browser draws from the
 * element's `data-word-joiner` attribute. The word joiner is not in the
 * document, so it is never copied, and its alternative text is empty, so it
 * is never read out.
 */
const NO_BREAK_AFTER =
  "whitespace-nowrap after:content-[attr(data-word-joiner)_/_'']";

/**
 * The same, for a pill: important, to win over TipTap's own style for an
 * element that cannot be edited (`white-space: normal`), which is in no
 * cascade layer.
 */
const NO_BREAK_AFTER_PILL =
  "whitespace-nowrap! after:content-[attr(data-word-joiner)_/_'']";

const decorationsOf = (doc: ProseMirrorNode): DecorationSet => {
  const decorations: Decoration[] = [];
  doc.descendants((line, position) => {
    if (!line.inlineContent) return true;
    line.forEach((pill, offset, index) => {
      if (!PILLS.has(pill.type.name)) return;
      const from = position + 1 + offset;
      const before = touchingCharacter(
        index > 0 ? line.child(index - 1) : null,
        'last',
      );
      if (before !== undefined) {
        decorations.push(
          Decoration.inline(from - before.length, from, {
            'class': NO_BREAK_AFTER,
            'data-word-joiner': WORD_JOINER,
          }),
        );
      }
      const after = touchingCharacter(
        index < line.childCount - 1 ? line.child(index + 1) : null,
        'first',
      );
      const sides = [
        ...(before === undefined ? [] : ['start']),
        ...(after === undefined ? [] : ['end']),
      ];
      if (sides.length === 0) return;
      decorations.push(
        Decoration.node(from, from + pill.nodeSize, {
          [TOUCHING_TEXT_ATTRIBUTE]: sides.join(' '),
          ...(after === undefined
            ? {}
            : {
                'class': NO_BREAK_AFTER_PILL,
                'data-word-joiner': WORD_JOINER,
              }),
        }),
      );
    });
    return false;
  });
  return DecorationSet.create(doc, decorations);
};

const TOUCHING_TEXT = new PluginKey<DecorationSet>('touchingText');

/**
 * Text that touches a pill wraps with it, as punctuation wraps with the word
 * that it touches: a line never breaks between a pill and a character
 * straight before or after it, with no space between them
 * ("{pill}/{pill}", "({pill})", "{pill}’s"). A space beside a pill is a place
 * to break, as it is anywhere else, and a long piece of conditional text still
 * wraps at the spaces inside it.
 *
 * A browser may break a line before and after an element drawn as a box of
 * its own (a value's pill, or the words at the start and at the end of a
 * piece of conditional text: `ConditionalTextTogetherRun`) where the element before
 * the break, or one that closes there, lets its lines wrap, or where the
 * characters on either side allow a break. So the last character before a
 * pill, and a pill that has a character straight after it, do not wrap, and
 * end in a word joiner. Conditional text never wraps after its last box, while
 * its words wrap inside it (`ConditionalTextPillContent`).
 *
 * Where such a box and the character that touches it are wider together
 * than a line, the browser breaks the line between them, as it breaks a word
 * that is wider than a line. So each pill that text touches names the sides
 * where it does (`TOUCHING_TEXT_ATTRIBUTE`), and the words at that side of a
 * piece of conditional text are then drawn among the pill's words, wrapping at
 * their spaces, rather than as a box (`ConditionalTextTogetherRun`).
 */
export const TouchingText = Extension.create({
  name: 'touchingText',

  addProseMirrorPlugins() {
    return [
      new Plugin<DecorationSet>({
        key: TOUCHING_TEXT,
        state: {
          init: (_config, { doc }) => decorationsOf(doc),
          apply: (tr, decorations) =>
            tr.docChanged ? decorationsOf(tr.doc) : decorations,
        },
        props: {
          decorations: (state) => TOUCHING_TEXT.getState(state),
        },
        // Whether the words that end or start a piece of conditional text are a
        // box of their own depends on the characters that touch them, which
        // a change to the text can add without resizing anything that those
        // words watch (`ConditionalTextTogetherRun`). So they are settled again,
        // once the change is drawn.
        view: (view) => {
          let frame: number | undefined;
          return {
            update: (_view, previous) => {
              if (view.state.doc.eq(previous.doc) || frame !== undefined) {
                return;
              }
              frame = requestAnimationFrame(() => {
                frame = undefined;
                settleConditionalTextRunsIn(view.dom);
              });
            },
            destroy: () => {
              if (frame !== undefined) cancelAnimationFrame(frame);
            },
          };
        },
      }),
    ];
  },
});
