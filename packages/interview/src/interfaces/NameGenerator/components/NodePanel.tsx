'use client';

import { useCallback, useEffect, useMemo } from 'react';

import { commonMessages } from '@codaco/app-i18n/common';
import { useAppIntl, AppMessage } from '@codaco/app-i18n/react';
import type { ItemProps } from '@codaco/fresco-ui/collection/types';
import Icon from '@codaco/fresco-ui/Icon';
import Heading from '@codaco/fresco-ui/typography/Heading';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';
import type { Panel as PanelType } from '@codaco/protocol-validation';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  type NcNode,
} from '@codaco/shared-consts';

import type { DropTargetProp } from '../../../components/dragAndDropProps';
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

  const renderItem = useCallback(
    (node: NcNode, itemProps: ItemProps) => (
      <ExternalNodeItem node={node} itemProps={itemProps} size="sm" />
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
      ) : needsPassphrase ? (
        <PassphraseNotice className="flex-1" />
      ) : (
        <NodeList
          items={nodes}
          id={id}
          dragSource={{ type: PANEL_NODE }}
          dropTarget={dropTarget}
          nodeSize="sm"
          animationKey={animationKey}
          disabledKeys={disabledKeys}
          renderItem={isExternalData ? renderItem : undefined}
        />
      )}
    </Panel>
  );
}

export default NodePanel;
