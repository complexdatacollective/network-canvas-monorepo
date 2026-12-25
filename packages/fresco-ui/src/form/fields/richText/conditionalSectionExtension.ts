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
  LOGIC_BRANCH_NODE,
  type ConditionalSectionsSource,
} from './conditionalSectionNode';
import {
  ConditionalSectionView,
  LogicBranchView,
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

const EMPTY_BRANCHES = new PluginKey('conditionalSectionEmptyBranches');

/**
 * Conditional sections and their branches, drawn by the consumer's views
 * (`RichTextConditionalSections`). A block is moved by its handle (see
 * `BlockFrameLayer`) or with Mod-Shift-ArrowUp and Mod-Shift-ArrowDown
 * (`DocumentBlocks`), and copied and pasted whole,
 * between editors too: its logic travels as data attributes. A branch that
 * shows nothing says so (`emptyBranchText`).
 */
export const createConditionalSectionNodes = (
  source: ConditionalSectionsSource,
): AnyExtension[] => {
  const LogicBranch = TiptapNode.create({
    name: LOGIC_BRANCH_NODE,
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
      return [{ tag: 'div[data-logic-branch]', priority: 60 }];
    },

    renderHTML({ HTMLAttributes }) {
      return [
        'div',
        mergeAttributes({ 'data-logic-branch': '' }, HTMLAttributes),
        0,
      ];
    },

    addNodeView() {
      return withBlockChrome(ReactNodeViewRenderer(LogicBranchView));
    },
  });

  const ConditionalSection = TiptapNode.create({
    name: CONDITIONAL_SECTION_NODE,
    group: SECTION_GROUP,
    content: `${LOGIC_BRANCH_NODE}+`,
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
          key: EMPTY_BRANCHES,
          props: {
            decorations: (state) => {
              const text = source.current()?.emptyBranchText;
              if (text === undefined || text === '') return DecorationSet.empty;
              const decorations: Decoration[] = [];
              state.doc.descendants((node, position) => {
                if (node.type.name !== LOGIC_BRANCH_NODE) return true;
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
          // stands clear of the border of the branch that it is in.
          className:
            'not-first:mt-8 not-last:mb-8 in-data-logic-branch-content:ms-6 in-data-logic-branch-content:me-5',
        }),
      );
    },
  });

  return [ConditionalSection, LogicBranch];
};
