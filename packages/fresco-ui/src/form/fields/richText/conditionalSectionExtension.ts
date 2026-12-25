'use client';

import {
  type AnyExtension,
  mergeAttributes,
  Node as TiptapNode,
} from '@tiptap/core';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import { ReactNodeViewRenderer } from '@tiptap/react';

import { isOneEmptyLine } from './allowedHere';
import { withBlockChrome } from './blockFrames';
import {
  CONDITIONAL_SECTION_NODE,
  CONDITIONAL_SECTION_CASE_NODE,
  type ConditionalSectionsSource,
} from './conditionalSectionNode';
import {
  ConditionalSectionView,
  ConditionalSectionCaseView,
} from './conditionalSectionViews';
import { PLACEHOLDER_CLASSES } from './placeholderClasses';
import { SECTION_GROUP } from './sectionBlocks';

const META_ATTRIBUTE = 'data-meta';

const parseMeta = (element: HTMLElement): unknown => {
  const written = element.getAttribute(META_ATTRIBUTE);
  if (written === null || written === '') return null;
  try {
    const meta: unknown = JSON.parse(written);
    return meta;
  } catch {
    return null;
  }
};

const metaAttribute = {
  default: null,
  parseHTML: parseMeta,
  renderHTML: (attributes: Record<string, unknown>) =>
    attributes.meta === null || attributes.meta === undefined
      ? {}
      : { [META_ATTRIBUTE]: JSON.stringify(attributes.meta) },
};

const EMPTY_CASES = new PluginKey('conditionalSectionEmptyCases');

/**
 * Conditional sections and their cases, drawn by the consumer's views
 * (`RichTextConditionalSections`). A block is moved by its handle (see
 * `BlockFrameLayer`) or with Mod-Shift-ArrowUp and Mod-Shift-ArrowDown
 * (`DocumentBlocks`), and copied and pasted whole,
 * between editors too: its logic travels as data attributes. A case that
 * shows nothing says so (`emptyCaseText`).
 */
export const createConditionalSectionNodes = (
  source: ConditionalSectionsSource,
): AnyExtension[] => {
  const ConditionalSectionCase = TiptapNode.create({
    name: CONDITIONAL_SECTION_CASE_NODE,
    content: `(block | ${SECTION_GROUP})+`,
    isolating: true,
    defining: true,
    selectable: false,

    addAttributes() {
      return {
        key: {
          default: '',
          parseHTML: (element) => element.getAttribute('data-key') ?? '',
          renderHTML: (attributes) => ({ 'data-key': attributes.key }),
        },
        meta: metaAttribute,
      };
    },

    parseHTML() {
      return [{ tag: 'div[data-section-case]', priority: 60 }];
    },

    renderHTML({ HTMLAttributes }) {
      return [
        'div',
        mergeAttributes({ 'data-section-case': '' }, HTMLAttributes),
        0,
      ];
    },

    addNodeView() {
      return withBlockChrome(ReactNodeViewRenderer(ConditionalSectionCaseView));
    },
  });

  const ConditionalSection = TiptapNode.create({
    name: CONDITIONAL_SECTION_NODE,
    group: SECTION_GROUP,
    content: `${CONDITIONAL_SECTION_CASE_NODE}+`,
    isolating: true,
    selectable: true,
    // Moved by the handle its frame shows (see `BlockFrameLayer`).
    draggable: false,

    addAttributes() {
      return { meta: metaAttribute };
    },

    parseHTML() {
      return [{ tag: 'div[data-conditional-section]', priority: 60 }];
    },

    renderHTML({ HTMLAttributes }) {
      return [
        'div',
        mergeAttributes({ 'data-conditional-section': '' }, HTMLAttributes),
        0,
      ];
    },

    addProseMirrorPlugins() {
      return [
        new Plugin({
          key: EMPTY_CASES,
          props: {
            decorations: (state) => {
              const text = source.current()?.emptyCaseText;
              if (text === undefined || text === '') return DecorationSet.empty;
              const decorations: Decoration[] = [];
              state.doc.descendants((node, position) => {
                if (node.type.name !== CONDITIONAL_SECTION_CASE_NODE)
                  return true;
                if (isOneEmptyLine(node)) {
                  const start = position + 1;
                  decorations.push(
                    Decoration.node(start, start + 2, {
                      'data-placeholder': text,
                      'class': PLACEHOLDER_CLASSES,
                    }),
                  );
                  return false;
                }
                return true;
              });
              return DecorationSet.create(state.doc, decorations);
            },
          },
        }),
      ];
    },

    addNodeView() {
      // Space above and below it unless it is the first or the last block:
      // its frame is drawn outside it, and stands as far from the block above
      // as from the block below. On the element that stands among the
      // document's other blocks (as a field block's is). The interview draws
      // no block: what it shows is spaced by its own blocks.
      return withBlockChrome(
        ReactNodeViewRenderer(ConditionalSectionView, {
          // One inside another is indented at both ends, so that its frame
          // stands clear of the border of the case that it is in.
          className:
            'not-first:mt-8 not-last:mb-8 in-data-section-case-content:ms-6 in-data-section-case-content:me-5',
        }),
      );
    },
  });

  return [ConditionalSection, ConditionalSectionCase];
};
