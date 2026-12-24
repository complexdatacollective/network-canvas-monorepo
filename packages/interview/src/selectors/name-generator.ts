import { createSelector } from '@reduxjs/toolkit';

import { networkPanelNodes } from '@codaco/network-query';
import { canSearchRosterBy, type Panel } from '@codaco/protocol-validation';
import { entityPrimaryKeyProperty, type NcNode } from '@codaco/shared-consts';

import { filterExternalPanelNodes } from '../contract/rosterData';
import { getCodebook } from '../store/modules/protocol';
import type { RootState } from '../store/store';
import { getNodeVariables } from './interface';
import { getInterviewReads } from './interviewReads';
import {
  getCurrentStage,
  getNetworkEdges,
  getNetworkNodesForType,
  getPromptId,
  getSingleStageNodeType,
  getStageFunctions,
} from './session';
import { notInSet } from './utils';

export const getStageCardOptions = createSelector(getCurrentStage, (stage) => {
  if (stage.type !== 'NameGeneratorRoster') {
    return {};
  }

  return stage.cardOptions ?? {};
});

// Explicit signature: the enlarged stage union makes the inferred selector
// type too large for TS to serialize (TS7056).
export const getNodeIconName: (
  state: RootState,
  currentStep: number,
) => string = createSelector(
  getCodebook,
  getSingleStageNodeType,
  (codebook, nodeType) => {
    const nodeIcon = nodeType
      ? (codebook?.node?.[nodeType]?.icon ?? 'add-a-person')
      : 'add-a-person';

    return nodeIcon;
  },
);

export const getPanelConfiguration = createSelector(
  getCurrentStage,
  (stage) => {
    if (
      stage.type !== 'NameGenerator' &&
      stage.type !== 'NameGeneratorQuickAdd'
    ) {
      return undefined;
    }

    return stage.panels;
  },
);

/**
 * How the roster of the current stage is searched: only by its Text and Number
 * attributes. `undefined` where there is nothing to search it by.
 */
export const getSearchOptions = createSelector(
  getCurrentStage,
  getNodeVariables,
  (stage, variables) => {
    if (stage.type !== 'NameGeneratorRoster' || !stage.searchOptions) {
      return undefined;
    }

    const matchProperties = stage.searchOptions.matchProperties.filter(
      (attribute) => canSearchRosterBy(variables[attribute]),
    );
    if (matchProperties.length === 0) return undefined;
    return { ...stage.searchOptions, matchProperties };
  },
);

export const getSortOptions = createSelector(getCurrentStage, (stage) => {
  if (stage.type !== 'NameGeneratorRoster') {
    return undefined;
  }

  return stage.sortOptions;
});

export const getPanelNodes = (
  panelConfig: Panel,
  externalData: NcNode[] | null,
): ((state: RootState, currentStep: number) => NcNode[]) =>
  createSelector(
    getNetworkNodesForType,
    getPromptId,
    getNetworkEdges,
    getInterviewReads,
    getStageFunctions,
    (nodesOfType, promptId, networkEdges, interview, functions) => {
      if (panelConfig.dataSource === 'existing') {
        return networkPanelNodes(
          { nodes: nodesOfType, edges: networkEdges },
          promptId,
          panelConfig.filter,
          { interview, functions },
        );
      }

      // A row is not listed when a node of the stage's node types already in
      // the network has its key, whichever prompt the node is on.
      const inNetwork = new Set(
        nodesOfType.map((node) => node[entityPrimaryKeyProperty]),
      );
      const nodes =
        externalData?.filter(notInSet(inNetwork)) ?? ([] as NcNode[]);

      return filterExternalPanelNodes(nodes, panelConfig.filter);
    },
  );
