'use client';

import { Selection } from '@tiptap/pm/state';
import {
  NodeViewContent,
  NodeViewWrapper,
  type ReactNodeViewProps,
} from '@tiptap/react';
import {
  type MouseEvent as ReactMouseEvent,
  useContext,
  useMemo,
  useRef,
} from 'react';

import { cx } from '../../../utils/cva';
import { isOneEmptyLine } from './allowedHere';
import {
  type BlockChrome,
  BlockChromeContext,
  selectBlock,
  selectBlockKeepingFocus,
} from './blockFrames';
import { useSelectionInBlock } from './blockShelf';
import { LOGIC_BLEED, LOGIC_INSET } from './conditionalSectionGeometry';
import {
  branchesOf,
  branchesWithContent,
  branchOf,
  conditionalSectionFieldScope,
  NO_FIELD_SCOPE,
  type RichTextConditionalSectionActions,
  setConditionalSection,
} from './conditionalSectionNode';
import { useConditionalSectionOpen } from './conditionalSectionOpen';
import { ConditionalSectionsContext } from './conditionalSectionsContext';
import { HoldStill } from './conditionalSectionSettings';
import { dispatchRemoval, takeBackInsertion } from './insertionTakeBack';
import { SplitIcon } from './SplitIcon';

/*
 * The node views of a conditional section and of its branches. This module exports
 * React components only, so that React Fast Refresh can update them in
 * place while the editor stays mounted.
 */

/*
 * How a conditional section is drawn. At rest: a rail down the start from a round
 * node, with a branch to the label of each case, and a pale line down what
 * the case shows. While its settings are shown, its frame is the one box round
 * the cases, which reach it and each other, each under a band of its settings.
 * At rest, what the cases show is set in from the text round the block, past
 * the rail; while the settings are shown, it is level with that text at both
 * ends, as the settings are.
 */

type CaseState = Readonly<{
  first: boolean;
  /** Whether its settings stand in the place of its label. */
  configured: boolean;
  empty: boolean;
}>;

const caseClass = ({ first, configured, empty }: CaseState) =>
  configured
    ? cx(!first && 'border-info/40 border-t')
    : cx(
        'ps-9',
        '[.react-renderer:not(:last-child)>&]:pb-5',
        // The branch, which turns into its case. It and the rail are centred on
        // the round node (6 units wide, from 1.25 down), at any root size.
        'before:border-info before:absolute before:inset-s-[calc(--spacing(3)-1px)] before:w-[calc(--spacing(6)+1px)] before:border-b-2',
        first
          ? 'before:top-[calc(--spacing(4.25)-1px)]'
          : 'before:top-0 before:h-[calc(--spacing(4.25)+1px)] before:rounded-es-sm before:border-s-2',
        // The rail, on to the next case, from the foot of the round node,
        // which it must not cross.
        'after:border-info after:absolute after:inset-s-[calc(--spacing(3)-1px)] after:bottom-0 after:border-s-2',
        first ? 'after:top-7' : 'after:top-0',
        '[.react-renderer:last-child>&]:after:hidden',
        // One line, where there is room for it: the label, and that nothing
        // is shown.
        empty && 'flex flex-wrap items-baseline gap-x-3',
      );

const caseContentClass = ({ configured, empty }: CaseState) => {
  if (configured) return cx(LOGIC_INSET, empty ? 'py-2' : 'pt-3 pb-3.5');
  return empty
    ? 'min-w-0 flex-[1_1_8rem]'
    : 'border-info/20 border-s-2 ps-3 pt-3 pb-1';
};

/**
 * What a conditional section's view, and the settings of each of its branches, can
 * do with the block and ask of it.
 */
const conditionalSectionActions = (
  { editor, getPos }: BlockChrome,
  editable: boolean,
): RichTextConditionalSectionActions => ({
  update: (meta, branches) => {
    const position = getPos();
    if (!editable || position === undefined) return;
    setConditionalSection(editor, position, meta, branches);
  },
  fieldScope: () => {
    const position = getPos();
    return position === undefined
      ? NO_FIELD_SCOPE
      : conditionalSectionFieldScope(editor.state.doc, position);
  },
  branchesWithContent: () => {
    const position = getPos();
    const block =
      position === undefined ? null : editor.state.doc.nodeAt(position);
    return block === null ? [] : branchesWithContent(block);
  },
});

/**
 * A conditional section, drawn as part of the document: it has no box and no heading
 * of its own. Its frame and its handle are drawn outside it (see
 * `BlockFrameLayer`).
 */
export function ConditionalSectionView({
  node,
  selected,
  editor,
  getPos,
  deleteNode,
}: ReactNodeViewProps) {
  const { blocks, editable, active } = useContext(ConditionalSectionsContext);
  const frame = useRef<HTMLElement>(null);
  const chrome = useMemo(() => ({ editor, getPos }), [editor, getPos]);
  const open = useConditionalSectionOpen(chrome) && editable;
  const content = (
    <NodeViewContent
      data-logic-branches=""
      className={open ? cx('-my-2', LOGIC_BLEED) : '-ms-3'}
    />
  );
  return (
    <NodeViewWrapper
      ref={frame}
      data-conditional-section-view=""
      data-selected={selected || undefined}
      // Its settings' margins stay inside it (`flow-root`).
      className="relative flow-root"
    >
      <HoldStill chrome={chrome} open={open} />
      {blocks === null ? (
        content
      ) : (
        <BlockChromeContext value={chrome}>
          <blocks.View
            meta={node.attrs.meta as unknown}
            branches={branchesOf(node)}
            content={content}
            selected={selected}
            editable={editable}
            active={active}
            open={open}
            {...conditionalSectionActions(chrome, editable)}
            remove={() => {
              if (!editable) return;
              deleteNode();
              editor.view.focus();
            }}
            takeBack={({ focus = true } = {}) => {
              if (!editable) return;
              const position = getPos();
              if (position === undefined) return;
              // Another block can be there once the section has been moved,
              // until this view goes.
              const block = editor.state.doc.nodeAt(position);
              if (
                block?.type !== node.type ||
                block.attrs.meta !== node.attrs.meta
              ) {
                return;
              }
              if (takeBackInsertion(editor, position, { focus })) return;
              // Removed as an ordinary change, where the block was.
              const tr = editor.state.tr.delete(
                position,
                position + block.nodeSize,
              );
              dispatchRemoval(
                editor,
                tr,
                Selection.near(tr.doc.resolve(tr.mapping.map(position)), -1),
                { focus },
              );
            }}
            select={() => selectBlock(editor, getPos)}
            selectKeepingFocus={() => selectBlockKeepingFocus(editor, getPos)}
            element={() => frame.current}
          />
        </BlockChromeContext>
      )}
    </NodeViewWrapper>
  );
}

/**
 * One branch of a conditional section: its label, and what it shows, joined to it.
 * While the block is being worked in, the settings of the branch
 * (`BranchSettings`) stand in the place of its label, and are stronger while
 * the caret is in it. At rest, a branch that shows nothing says so beside its
 * label (`emptyBranchText`).
 */
export function LogicBranchView({ node, editor, getPos }: ReactNodeViewProps) {
  const { blocks, editable } = useContext(ConditionalSectionsContext);
  const position = getPos();
  const $branch =
    position === undefined ? null : editor.state.doc.resolve(position);
  const block = $branch?.parent;
  const index = $branch?.index() ?? 0;
  const empty = isOneEmptyLine(node);
  const branch = branchOf(node);

  const branchChrome = useMemo<BlockChrome>(
    () => ({ editor, getPos }),
    [editor, getPos],
  );
  const blockChrome = useMemo<BlockChrome>(
    () => ({
      editor,
      getPos: () => {
        const at = getPos();
        if (at === undefined) return undefined;
        const $at = editor.state.doc.resolve(at);
        return $at.depth === 0 ? undefined : $at.before();
      },
    }),
    [editor, getPos],
  );
  const selectionInBranch = useSelectionInBlock(branchChrome);
  const configured = useConditionalSectionOpen(blockChrome) && editable;
  const state: CaseState = { first: index === 0, configured, empty };

  // A press on a label selects the block, as a press on a field outside its
  // text does. ProseMirror finds no place in the text there. What the browser
  // would do with the press is prevented, so the editor takes the keyboard
  // here. The settings that take the label's place have presses of their own.
  const pressLabel = (event: ReactMouseEvent<HTMLElement>) => {
    if (event.button !== 0 || !editable || configured) return;
    event.preventDefault();
    selectBlock(editor, blockChrome.getPos);
  };

  return (
    <NodeViewWrapper
      data-logic-branch-view=""
      data-key={branch.key}
      data-empty={empty || undefined}
      data-active-case={(selectionInBranch && configured) || undefined}
      className={cx('group/case relative flow-root', caseClass(state))}
    >
      {blocks !== null && (
        // The label says its own language (`RichTextConditionalSections.BranchLabel`).
        // The keyboard selects the block with Escape.
        // oxlint-disable-next-line jsx-a11y/no-static-element-interactions
        <div
          contentEditable={false}
          onMouseDown={pressLabel}
          data-logic-caption=""
          // The first label stands for the heading of the block.
          data-conditional-section-heading={index === 0 ? '' : undefined}
          className="max-w-full cursor-default select-none"
        >
          {configured ? (
            <BlockChromeContext value={blockChrome}>
              <blocks.BranchSettings
                key={branch.key}
                blockMeta={block?.attrs.meta as unknown}
                branches={block === undefined ? [] : branchesOf(block)}
                branch={branch}
                index={index}
                {...conditionalSectionActions(blockChrome, editable)}
              />
            </BlockChromeContext>
          ) : (
            <>
              {index === 0 && (
                <span
                  aria-hidden
                  className="bg-info text-info-contrast absolute inset-s-0 top-1.25 flex size-6 items-center justify-center rounded-full"
                >
                  <SplitIcon
                    byWeight
                    className="block size-3.5 shrink-0 rotate-90 rtl:-rotate-90"
                  />
                </span>
              )}
              <blocks.BranchLabel
                blockMeta={block?.attrs.meta as unknown}
                branch={branch}
                index={index}
                empty={empty}
              />
            </>
          )}
        </div>
      )}
      <NodeViewContent
        data-logic-branch-content=""
        className={caseContentClass(state)}
      />
    </NodeViewWrapper>
  );
}
