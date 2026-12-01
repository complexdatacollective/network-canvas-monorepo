'use client';

import { useCallback, useEffect, useMemo } from 'react';

import { commonMessages } from '@codaco/app-i18n/common';
import { useAppIntl, AppMessage } from '@codaco/app-i18n/react';
import type { ItemProps } from '@codaco/fresco-ui/collection/types';
import type { DragMetadata, DropCallback } from '@codaco/fresco-ui/dnd/types';
import Icon from '@codaco/fresco-ui/Icon';
import Heading from '@codaco/fresco-ui/typography/Heading';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';
import type { Panel as PanelType } from '@codaco/protocol-validation';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  type NcNode,
} from '@codaco/shared-consts';

import Loading from '../../../components/Loading';
import NodeList from '../../../components/NodeList';
import Panel from '../../../components/Panel';
import { DynamicTextParts } from '../../../dynamicValues/DynamicText';
import useExternalData from '../../../hooks/useExternalData';
import { useStageSelector } from '../../../hooks/useStageSelector';
import { useLocalizedString } from '../../../localization/ProtocolLocalizationProvider';
import { getPanelNodes } from '../../../selectors/name-generator';
import { getCodebookVariablesForSubjectType } from '../../../selectors/protocol';
import { getStageSubject } from '../../../selectors/session';
import PassphraseNotice from '../../Anonymisation/PassphraseNotice';
import { usePassphrase } from '../../Anonymisation/usePassphrase';
import { writesEncryptedValue } from '../../Anonymisation/utils';
import { interfaceMessages } from '../../messages';
import ExternalNodeItem from './ExternalNodeItem';

type NodePanelProps = {
  panelConfig: PanelType;
  disableDragging: boolean;
  accepts: string[];
  panelNumber: number;
  minimize: boolean;
  onDrop: DropCallback;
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
    accepts,
    animationKey,
    disableDragging,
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

  const nodes = useStageSelector(getPanelNodes(panelConfig, externalData));

  // Adding a person from external data stores its values, and those of
  // encrypted variables can only be stored once the interview's passphrase
  // has been entered.
  const stageVariables = useStageSelector(getCodebookVariablesForSubjectType);
  const { unlocked, requirePassphrase } = usePassphrase();
  const needsPassphrase =
    isExternalData &&
    !unlocked &&
    nodes.some((node) =>
      writesEncryptedValue(node[entityAttributesProperty], stageVariables),
    );

  useEffect(() => {
    if (needsPassphrase) requirePassphrase();
  }, [needsPassphrase, requirePassphrase]);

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

  const acceptsFilter = useCallback(
    (metadata: DragMetadata | undefined) => {
      if (!metadata) return false;

      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- drag metadata is the dragged node plus its itemType, set by the Node drag source (fresco-ui types it as a record)
      const node = metadata as NcNode & { itemType?: string };

      // Only accept nodes from the main panel
      if (node.itemType !== 'EXISTING_NODE') return false;

      if (panelConfig.dataSource === 'existing') {
        // Existing network panels accept nodes that were on multiple prompts
        // (i.e. they existed before this prompt and were shown in this panel)
        return (node.promptIDs?.length ?? 0) > 1;
      }

      // External data panels only accept nodes that originated from this
      // specific data source (their ID exists in the full node index) AND
      // were added on the current prompt only (promptIDs.length === 1).
      // Nodes with multiple promptIDs came via the existing network panel.
      return (
        (node.promptIDs?.length ?? 0) === 1 &&
        fullNodeIndex.has(node[entityPrimaryKeyProperty])
      );
    },
    [panelConfig.dataSource, fullNodeIndex],
  );

  const disabledKeys = useMemo(
    () =>
      disableDragging
        ? nodes.map((node) => node[entityPrimaryKeyProperty])
        : undefined,
    [disableDragging, nodes],
  );

  // A data file's row is not in the network yet, so its Node number is its
  // position in the data file, as on roster cards: adding a row to the
  // network does not renumber the rows after it.
  const nodeNumbers = useMemo(
    () =>
      new Map(
        (isExternalData ? (externalData ?? []) : nodes).map((node, index) => [
          node[entityPrimaryKeyProperty],
          index + 1,
        ]),
      ),
    [externalData, isExternalData, nodes],
  );

  const renderItem = useCallback(
    (node: NcNode, itemProps: ItemProps) => (
      <ExternalNodeItem
        node={node}
        itemProps={itemProps}
        size="sm"
        nodeNumber={nodeNumbers.get(node[entityPrimaryKeyProperty])}
      />
    ),
    [nodeNumbers],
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
      ) : needsPassphrase ? (
        <PassphraseNotice status="locked" className="flex-1" />
      ) : (
        <NodeList
          items={nodes}
          id={id}
          itemType="NEW_NODE"
          onDrop={onDrop}
          // A person dropped back on a panel is taken off the question.
          dropSound="toggle-off"
          accepts={accepts}
          acceptsFilter={acceptsFilter}
          nodeSize="sm"
          animationKey={animationKey}
          announcedName={title}
          disabledKeys={disabledKeys}
          renderItem={isExternalData ? renderItem : undefined}
        />
      )}
    </Panel>
  );
}

export default NodePanel;
