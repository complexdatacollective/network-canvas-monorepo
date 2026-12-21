'use client';

import { createContext } from 'react';

import type { RichTextLogicBlocks } from './logicBlockNode';

/*
 * In a module of its own, apart from the node views that read it
 * (`logicBlockViews`) and the editor that provides it: a module that draws
 * React components exports nothing else, so that React Fast Refresh can
 * update it in place, and the context keeps its identity when they change.
 */

/** What a logic block's views are told of the field around them. */
type LogicBlocksField = Readonly<{
  blocks: RichTextLogicBlocks | null;
  editable: boolean;
  active: boolean;
}>;

export const LogicBlocksContext = createContext<LogicBlocksField>({
  blocks: null,
  editable: true,
  active: false,
});
