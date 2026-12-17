// @vitest-environment node
import { globSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import rehypeRaw from 'rehype-raw';
import remarkFrontmatter from 'remark-frontmatter';
import remarkGfm from 'remark-gfm';
import remarkParse from 'remark-parse';
import remarkRehype from 'remark-rehype';
import { unified } from 'unified';
import { visit } from 'unist-util-visit';
import { describe, expect, it } from 'vitest';

import unwrapBlockComponents from '~/lib/unwrapBlockComponents';

type Element = {
  type: string;
  tagName?: string;
  children?: Element[];
};

// The same steps docs.tsx runs up to and including the unwrap, so the tree
// these tests read is the one rehype-react renders.
const toTree = (markdown: string) => {
  const processor = unified()
    .use(remarkParse)
    .use(remarkGfm)
    .use(remarkFrontmatter)
    .use(remarkRehype, { allowDangerousHtml: true })
    .use(rehypeRaw)
    .use(unwrapBlockComponents);

  return processor.run(processor.parse(markdown)) as Promise<Element>;
};

// Plain HTML elements that may appear inside a paragraph.
const PHRASING_ELEMENTS = new Set([
  'a',
  'abbr',
  'b',
  'br',
  'code',
  'del',
  'em',
  'i',
  'img',
  'ins',
  'kbd',
  'mark',
  'q',
  's',
  'small',
  'span',
  'strong',
  'sub',
  'sup',
  'u',
]);

// Custom components whose markup is allowed inside a <p>: an iframe, an image,
// a link, or only their children.
const PHRASING_COMPONENTS = new Set([
  'apponly',
  'downloadlink',
  'imagefullwidth',
  'screenshot',
  'videoiframe',
]);

const componentsInParagraphs = (tree: Element) => {
  const found: string[] = [];
  visit(tree, { tagName: 'p' } as never, (paragraph: Element) => {
    for (const child of paragraph.children ?? []) {
      if (
        child.type === 'element' &&
        child.tagName !== undefined &&
        !PHRASING_ELEMENTS.has(child.tagName)
      ) {
        found.push(child.tagName);
      }
    }
  });
  return found;
};

describe('unwrapBlockComponents', () => {
  it('lifts a block component authored on its own line out of its paragraph', async () => {
    const tree = await toTree(
      'Intro.\n\n<WorkflowsOverview></WorkflowsOverview>\n\nAfter.\n',
    );

    expect(componentsInParagraphs(tree)).toEqual([]);
  });

  it('leaves a paragraph alone when the component shares it with text', async () => {
    const tree = await toTree(
      'See <DownloadLink href="/a.netcanvas">the file</DownloadLink> here.\n',
    );

    expect(componentsInParagraphs(tree)).toEqual(['downloadlink']);
  });

  // A component that renders a <div>, <table> or other block markup inside a
  // <p> makes the browser close the paragraph early, so the page it builds no
  // longer matches React's and hydration fails (#2005). Add such a component
  // to BLOCK_COMPONENTS in lib/unwrapBlockComponents.ts; add one that renders
  // only phrasing content to PHRASING_COMPONENTS above.
  it('leaves no block component inside a paragraph on any documentation page', async () => {
    const docsRoot = join(import.meta.dirname, '..', '..', 'docs');
    const files = globSync('**/*.{md,mdx}', { cwd: docsRoot });
    expect(files.length).toBeGreaterThan(0);

    const offenders: string[] = [];
    for (const file of files) {
      const tree = await toTree(readFileSync(join(docsRoot, file), 'utf8'));
      for (const tagName of componentsInParagraphs(tree)) {
        if (!PHRASING_COMPONENTS.has(tagName)) {
          offenders.push(`${file}: <${tagName}>`);
        }
      }
    }

    expect(offenders).toEqual([]);
  });
});
