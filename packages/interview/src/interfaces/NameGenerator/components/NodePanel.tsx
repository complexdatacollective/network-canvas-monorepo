'use client';

import { useCallback, useEffect, useMemo } from 'react';

import { commonMessages } from '@codaco/app-i18n/common';
import { useAppIntl, AppMessage } from '@codaco/app-i18n/react';
import type { ItemProps } from '@codaco/fresco-ui/collection/types';
import Icon from '@codaco/fresco-ui/Icon';
import Heading from '@codaco/fresco-ui/typography/Heading';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';
import type { Panel as PanelType } from '@codaco/protocol-validation';
import { entityPrimaryKeyProperty, type NcNode } from '@codaco/shared-consts';

import type { DropTargetProp } from '../../../components/dragAndDropProps';
import Loading from '../../../components/Loading';
import NodeList from '../../../components/NodeList';
import Panel from '../../../components/Panel';
import { DynamicTextParts } from '../../../dynamicValues/DynamicText';
import useExternalData from '../../../hooks/useExternalData';
import { useStageSelector } from '../../../hooks/useStageSelector';
import { useLocalizedString } from '../../../localization/ProtocolLocalizationProvider';
import { getPanelNodes } from '../../../selectors/name-generator';
import { getStageSubject } from '../../../selectors/session';
import { interfaceMessages } from '../../messages';
import {
  PANEL_NODE,
  PROMPT_LIST_NODE,
  panelAcceptsNode,
} from '../panelAcceptsNode';
import ExternalNodeItem from './ExternalNodeItem';

type NodePanelProps = {
  panelConfig: PanelType;
  /** Whether a person in the panel may not be dragged onto the prompt. */
  isNodeDisabled: (node: NcNode) => boolean;
  panelNumber: number;
  minimize: boolean;
  /** Takes the people dropped on the panel off the prompt. */
  onDrop: DropTargetProp['onDrop'];
  onUpdate: (nodeCount: number, nodeIndex: Set<string>) => void;
  id: string;
  animationKey?: string | number;
};

function NodePanel(props: NodePanelProps) {
  const intl = useAppIntl();
  const {
    panelNumber,
    id,
    onUpdate,
    panelConfig,
    onDrop,
    minimize,
    animationKey,
    isNodeDisabled,
  } = props;

  const stageSubject = useStageSelector(getStageSubject);
  const { text: title, parts: titleParts } = useLocalizedString(
    panelConfig.title,
  );

  const { externalData, status } = useExternalData(
    panelConfig.dataSource,
    stageSubject,
    panelConfig.columnMapping,
  );

  const isExternalData = panelConfig.dataSource !== 'existing';

  // A data file's rows never need the passphrase: the panel's column mapping
  // keeps only the mapped columns, and a column is never mapped to an
  // encrypted attribute. Encrypted prompt attributes are written when a row
  // is dropped, which asks for the passphrase then.
  const nodes = useStageSelector(getPanelNodes(panelConfig, externalData));

  // Because the index is used to determine whether node originated in this list
  // we need to supply an index for the unfiltered list for externalData.
  const fullNodeIndex = useMemo(() => {
    const allNodes =
      panelConfig.dataSource === 'existing' ? nodes : (externalData ?? []);

    return new Set(allNodes.map((node) => node[entityPrimaryKeyProperty]));
  }, [externalData, nodes, panelConfig.dataSource]);

  useEffect(() => {
    onUpdate(nodes.length, fullNodeIndex);
  }, [nodes.length, onUpdate, fullNodeIndex]);

  const dropTarget = useMemo(
    () => ({
      // The panel takes only people dragged from the list for the prompt.
      accepts: [PROMPT_LIST_NODE],
      announcedName: title,
      onDrop,
      acceptsFilter: (node: NcNode) =>
        panelAcceptsNode(panelConfig.dataSource, fullNodeIndex, node),
      // A person dropped back on a panel is taken off the question.
      dropSound: 'toggle-off' as const,
    }),
    [title, onDrop, panelConfig.dataSource, fullNodeIndex],
  );

  const disabledKeys = useMemo(() => {
    const keys = nodes
      .filter(isNodeDisabled)
      .map((node) => node[entityPrimaryKeyProperty]);
    return keys.length > 0 ? keys : undefined;
  }, [isNodeDisabled, nodes]);

  // A data file's row is not in the network yet, so its Node number is its
  // position in the data file, as on roster cards: adding a row to the
  // network does not renumber the rows after it. The list labels each row
  // with it, and the row shows that label.
  const nodeNumbers = useMemo(
    () =>
      new Map(
        (externalData ?? []).map((node, index) => [
          node[entityPrimaryKeyProperty],
          index + 1,
        ]),
      ),
    [externalData],
  );

  const renderItem = useCallback(
    (node: NcNode, itemProps: ItemProps, label: string) => (
      <ExternalNodeItem
        node={node}
        itemProps={itemProps}
        size="sm"
        label={label}
      />
    ),
    [],
  );

  return (
    <Panel
      title={
        titleParts === undefined ? (
          title
        ) : (
          <DynamicTextParts parts={titleParts} />
        )
      }
      panelNumber={panelNumber}
      minimize={minimize}
      testId="node-panel"
    >
      {/*
        `idle` counts as loading here: an external panel that has not started
        reading yet has no nodes, and showing its empty list would be the same
        false statement the roster used to make.
      */}
      {isExternalData &&
      (status.state === 'idle' || status.state === 'loading') ? (
        <div className="flex flex-1 items-center justify-center">
          <Loading message={intl.formatMessage(commonMessages.loading)} />
        </div>
      ) : isExternalData && status.state === 'error' ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-2">
          <Icon name="warning" aria-hidden />
          <Heading level="h4" className="sr-only" lang="en">
            {/* oxlint-disable-next-line formatjs/no-literal-string-in-jsx -- screen-reader text stays English */}
            {'Something went wrong'}
          </Heading>
          <Paragraph>
            <AppMessage message={interfaceMessages.externalDataError} />
          </Paragraph>
        </div>
      ) : (
        <NodeList
          items={nodes}
          id={id}
          dragSource={{ type: PANEL_NODE }}
          dropTarget={dropTarget}
          nodeSize="sm"
          animationKey={animationKey}
          disabledKeys={disabledKeys}
          {...(isExternalData && { nodeNumbers, renderItem })}
        />
      )}
    </Panel>
  );
}

export default NodePanel;
