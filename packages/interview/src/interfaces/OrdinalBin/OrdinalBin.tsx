'use client';

import { AnimatePresence, motion } from 'motion/react';
import { useMemo } from 'react';

import { stagger } from '@codaco/fresco-ui/motion';
import type { Stage } from '@codaco/protocol-validation';
import { entityPrimaryKeyProperty } from '@codaco/shared-consts';

import BinPrompts from '../../components/BinPrompts';
import BinSelectAnnouncer from '../../components/BinSelectAnnouncer';
import NodeDrawer from '../../components/NodeDrawer';
import { usePrompts } from '../../components/Prompts/usePrompts';
import { useBinSelection } from '../../hooks/useBinSelection';
import useCompletePlacement from '../../hooks/useCompletePlacement';
import { useStageSelector } from '../../hooks/useStageSelector';
import { useStageWording } from '../../localization/useStageWording';
import {
  getCurrentStageId,
  getNetworkNodesForType,
} from '../../selectors/session';
import type { StageProps } from '../../types';
import OrdinalBinItem, {
  BIN_NODE_DRAG_SOURCE,
} from './components/OrdinalBinItem';
import { useOrdinalBins } from './useOrdinalBins';

type OrdinalBinStageProps = StageProps<'OrdinalBin'>;

type OrdinalBinPrompts = Extract<
  Stage,
  { type: 'OrdinalBin' }
>['prompts'][number];

const binsContainerVariants = {
  initial: { opacity: 0 },
  animate: {
    opacity: 1,
    transition: {
      staggerChildren: stagger.tight,
      when: 'beforeChildren' as const,
    },
  },
  exit: { opacity: 0 },
};

const OrdinalBin = ({ stage }: OrdinalBinStageProps) => {
  const selectMode = stage.behaviours?.interactionMode === 'select';

  const {
    prompt,
    prompt: { variable: activePromptVariable },
  } = usePrompts<OrdinalBinPrompts>();

  const stageId = useStageSelector(getCurrentStageId);
  const { bins, unplacedNodes } = useOrdinalBins();
  const binValues = useMemo(() => bins.map((bin) => bin.value), [bins]);
  const stageNodes = useStageSelector(getNetworkNodesForType);
  const { focalNode, settling, choose, advanceFrom } = useBinSelection({
    enabled: selectMode,
    nodes: stageNodes,
    unplacedNodes,
    sortRules: prompt.bucketSortOrder,
  });

  useCompletePlacement({
    unplacedCount: unplacedNodes.length,
    required: stage.behaviours?.requireCompletePlacement,
    notice: useStageWording(stage).shown('unplacedNodesNotice'),
  });

  return (
    // The columns end above the navigation's row and stay put when the
    // drawer opens over their foot.
    <div className="interface overflow-hidden pb-(--interview-bottom-row) portrait:pt-(--interview-top-row)">
      <BinPrompts focalNode={focalNode} />
      <div className="min-h-0 w-full flex-1">
        <AnimatePresence mode="wait">
          {prompt && activePromptVariable && (
            <motion.div
              key={prompt.id}
              // The header track still sizes to its labels, so a short label
              // keeps a band that hugs it. What it must not do is change size
              // for any other reason: `minmax(0,...)` on the node track drops
              // the automatic content minimum that otherwise squeezes the
              // header as people arrive in a bin, and `fit-content` caps a
              // sentence-length label before it takes the whole bin. Both keep
              // the box BinLabel fits to from moving under it mid-fit.
              className="grid h-full auto-cols-fr grid-flow-col grid-rows-[fit-content(45%)_minmax(0,1fr)] gap-x-2 portrait:grid-flow-row portrait:auto-rows-fr portrait:grid-cols-[fit-content(40%)_minmax(0,1fr)] portrait:grid-rows-none portrait:gap-x-0 portrait:gap-y-2"
              variants={binsContainerVariants}
              initial="initial"
              animate="animate"
              exit="exit"
            >
              {bins.map((bin, index) => (
                <OrdinalBinItem
                  key={index}
                  bin={bin}
                  index={index}
                  activePromptVariable={activePromptVariable}
                  stageId={stageId}
                  promptId={prompt.id}
                  sortOrder={prompt.binSortOrder}
                  totalBins={bins.length}
                  binValues={binValues}
                  select={
                    selectMode
                      ? {
                          focalNode,
                          onPlaced: advanceFrom,
                          onChoose: choose,
                        }
                      : undefined
                  }
                />
              ))}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      {selectMode && (
        <BinSelectAnnouncer
          node={focalNode}
          settling={settling}
          promptId={prompt.id}
        />
      )}
      <NodeDrawer
        nodes={unplacedNodes}
        // In select mode the participant taps people instead of dragging them.
        dragSource={selectMode ? undefined : BIN_NODE_DRAG_SOURCE}
        collapsible={!selectMode}
        selectedNodeId={focalNode?.[entityPrimaryKeyProperty]}
        onNodeClick={selectMode ? choose : undefined}
        selectionKey={prompt.id}
      />
    </div>
  );
};

export default OrdinalBin;
