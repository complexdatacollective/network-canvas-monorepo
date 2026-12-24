import type { Root } from 'mdast';
import {
  type CompileContext,
  fromMarkdown,
  type Token,
} from 'mdast-util-from-markdown';

/**
 * Stored markdown as it is read everywhere: standard CommonMark, with none of
 * GitHub's additions (no strikethrough, tables, footnotes, task lists or
 * bare web addresses read as links) and no emoji shortcodes.
 *
 * A schema 9 text means what this parser says it means. Validation, the
 * migrations and Architect's editor all read text through it, so what is
 * checked, what is written and what the researcher edits cannot disagree.
 * Text from older protocols, which was read in other ways, is rewritten into
 * this form once, by the migration from schema 8 (see
 * `legacyMarkdownAsStandard`), and is never read the old way anywhere else.
 */
export const markdownTree = (markdown: string): Root => fromMarkdown(markdown);

/** An address in markdown: what it reads as, and where it is written. */
export type WrittenAddress = Readonly<{
  url: string;
  start: number;
  end: number;
}>;

// The parser drops this character from the start of a text and does not count
// it in the positions that it gives.
const BYTE_ORDER_MARK = '\uFEFF';

/**
 * The address of every image and of every reference definition in markdown, as
 * `markdownTree` reads them. `start` and `end` are around the address as it is
 * written, with its escapes and any angle brackets.
 */
export const writtenImageAddresses = (
  markdown: string,
): readonly WrittenAddress[] => {
  const addresses: WrittenAddress[] = [];
  const skipped = markdown.startsWith(BYTE_ORDER_MARK) ? 1 : 0;
  function readAddress(this: CompileContext, { start, end }: Token) {
    const node = this.stack.at(-1);
    if (node?.type !== 'image' && node?.type !== 'definition') return;
    addresses.push({
      url: node.url,
      start: start.offset + skipped,
      end: end.offset + skipped,
    });
  }
  fromMarkdown(markdown, {
    mdastExtensions: [
      {
        exit: {
          resourceDestination: readAddress,
          definitionDestination: readAddress,
        },
      },
    ],
  });
  return addresses;
};
