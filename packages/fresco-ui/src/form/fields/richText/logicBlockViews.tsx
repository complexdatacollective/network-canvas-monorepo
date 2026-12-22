'use client';

import { Selection } from '@tiptap/pm/state';
import {
  NodeViewContent,
  NodeViewWrapper,
  type ReactNodeViewProps,
} from '@tiptap/react';
import { useContext, useMemo, useRef } from 'react';

import { isOneEmptyLine } from './allowedHere';
import {
  BlockChromeContext,
  selectBlock,
  selectBlockKeepingFocus,
} from './blockFrames';
import { dispatchRemoval, takeBackInsertion } from './insertionTakeBack';
import {
  branchesOf,
  branchesWithContent,
  branchOf,
  logicBlockFieldScope,
  NO_FIELD_SCOPE,
  setLogicBlock,
} from './logicBlockNode';
import { LogicBlocksContext } from './logicBlocksContext';

/*
 * The node views of a logic block and of its branches. This module exports
 * React components only, so that React Fast Refresh can update them in
 * place while the editor stays mounted.
 */

export function LogicBlockView({
  node,
  selected,
  editor,
  getPos,
  deleteNode,
}: ReactNodeViewProps) {
  const { blocks, editable, active } = useContext(LogicBlocksContext);
  const frame = useRef<HTMLElement>(null);
  const chrome = useMemo(() => ({ editor, getPos }), [editor, getPos]);
  const content = <NodeViewContent data-logic-branches="" />;
  return (
    <NodeViewWrapper
      ref={frame}
      data-logic-block-view=""
      data-selected={selected || undefined}
      // A box of its own, with the smaller corners of a boxed block. Its
      // frame and handle are drawn over the page (see `BlockFrameLayer`).
      className="border-info/40 relative rounded-sm border-2"
    >
      {/*
        Clips what the consumer draws (a header's background, say) to the
        block's rounded corners, inside its border. Its tab (`BlockTab`) is
        placed from the block's own box, outside this, and is not clipped.
      */}
      <div className="overflow-clip rounded-[calc(var(--radius-sm)-2px)]">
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
              update={(meta, branches) => {
                const position = getPos();
                if (!editable || position === undefined) return;
                setLogicBlock(editor, position, meta, branches);
              }}
              remove={() => {
                if (!editable) return;
                deleteNode();
                editor.view.focus();
              }}
              takeBack={({ focus = true } = {}) => {
                if (!editable) return;
                const position = getPos();
                if (position === undefined) return;
                if (takeBackInsertion(editor, position, { focus })) return;
                // Removed as an ordinary change, where the block was.
                const tr = editor.state.tr.delete(
                  position,
                  position + node.nodeSize,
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
              fieldScope={() => {
                const position = getPos();
                return position === undefined
                  ? NO_FIELD_SCOPE
                  : logicBlockFieldScope(editor.state.doc, position);
              }}
              branchesWithContent={() => {
                const position = getPos();
                const block =
                  position === undefined
                    ? null
                    : editor.state.doc.nodeAt(position);
                return block === null ? [] : branchesWithContent(block);
              }}
            />
          </BlockChromeContext>
        )}
      </div>
    </NodeViewWrapper>
  );
}

export function LogicBranchView({ node, editor, getPos }: ReactNodeViewProps) {
  const { blocks, editable } = useContext(LogicBlocksContext);
  const position = getPos();
  const $branch =
    position === undefined ? null : editor.state.doc.resolve(position);
  const block = $branch?.parent;
  const empty = isOneEmptyLine(node);
  return (
    <NodeViewWrapper
      data-logic-branch-view=""
      data-key={branchOf(node).key}
      data-empty={empty || undefined}
      className="px-4 pt-3 last:pb-4"
    >
      {blocks !== null && (
        // The label says its own language (`RichTextLogicBlocks.BranchLabel`).
        <div contentEditable={false} className="mb-1.5 select-none">
          <blocks.BranchLabel
            blockMeta={block?.attrs.meta as unknown}
            branch={branchOf(node)}
            index={$branch?.index() ?? 0}
            empty={empty}
            editable={editable}
          />
        </div>
      )}
      {/*
        What the branch shows is written in a box of its own, as wide as the
        block, under its label. The box is not a block: it has no handle and
        is not moved. It starts with a gutter for the drag handles of the
        blocks in it, 40px before them (see `BlockFrameLayer`), and ends with
        one for their tabs (`BlockTab`). An empty branch holds none: its one
        empty line says that nothing is shown.
      */}
      <NodeViewContent
        data-logic-branch-content=""
        className="bg-input rounded-sm border border-current/15 py-2 ps-12 pe-14"
      />
    </NodeViewWrapper>
  );
}
