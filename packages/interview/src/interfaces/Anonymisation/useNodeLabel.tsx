'use client';

import { createSelector } from '@reduxjs/toolkit';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSelector } from 'react-redux';

import { useAppIntl } from '@codaco/app-i18n/react';
import {
  type ConnectivityIndex,
  EMPTY_CONNECTIVITY,
  type NetworkIndex,
} from '@codaco/network-query';
import type { NcNode } from '@codaco/shared-consts';

import { useStageDate } from '../../dynamicValues/stageDate';
import { runtimeMessages } from '../../i18n/runtimeMessages';
import { useTextFormatting } from '../../localization/ProtocolLocalizationProvider';
import { getConnectivityIndex } from '../../nodeLabels/connectivity';
import {
  networkSignature,
  nodeDefinitionOf,
  nodeLabelPlan,
} from '../../nodeLabels/labelSignature';
import { getNetworkIndex } from '../../selectors/networkIndex';
import { getCodebook } from '../../store/modules/protocol';
import type { RootState } from '../../store/store';
import {
  decryptInScope,
  type EncryptedValue,
  type OutcomeOf,
  readCachedOutcome,
} from './decryptionScope';
import {
  type NodeLabelContext,
  type NodeLabelOptions,
  type NodeLabelOutcome,
  readNodeLabel,
} from './nodeLabel';
import { useDecryptionScope } from './useDecryptionScope';
import { usePassphrase } from './usePassphrase';
import { useReportUnreadable } from './useReportUnreadable';

type LabelBase = Omit<
  NodeLabelContext,
  'network' | 'connectivity' | 'outcomeOf'
>;

/**
 * What every Label is read with: the codebook, language and formats, and
 * today's date as the stage's text reads it, so that a Label showing the
 * date shows the same date on the node as in the text. Outside a stage it
 * is when the component was first shown.
 */
function useLabelBase(): LabelBase {
  const codebook = useSelector(getCodebook);
  const { locale, formatters } = useTextFormatting();
  const unavailable = useAppIntl().formatMessage(
    runtimeMessages.answerUnavailable,
  );
  const stageDate = useStageDate();
  const [shownAt] = useState(() => new Date());
  const now = stageDate ?? shownAt;
  return useMemo(
    () => ({ codebook, locale, formatters, unavailable, now }),
    [codebook, locale, formatters, unavailable, now],
  );
}

/** Whether any node type's Label asks about edges. */
const getAnyLabelReadsEdges = createSelector(getCodebook, (codebook) =>
  Object.keys(codebook?.node ?? {}).some(
    (type) => nodeLabelPlan(codebook, type).readsEdges,
  ),
);

const NO_OUTCOMES: OutcomeOf = () => undefined;

/**
 * What one node's Label reads of the network, kept until that changes: the
 * network as it was when it last changed what the Label reads, and that
 * reading (`networkSignature`).
 */
type NetworkView = Readonly<{
  signature: string;
  network: NetworkIndex | undefined;
  connectivity: ConnectivityIndex | undefined;
}>;

const NO_VIEW: NetworkView = {
  signature: '',
  network: undefined,
  connectivity: undefined,
};

const sameView = (a: NetworkView, b: NetworkView) =>
  a.signature === b.signature;

/**
 * The label `node` shows: its type's Label (see `readNodeLabel`), or an
 * empty string where the Label comes out blank; undefined without a node.
 * Everything that shows one node by its label reads it here.
 *
 * It is read synchronously, so a label that needs no decrypting is there on
 * the FIRST committed render. Resolving plain labels in an effect left a
 * window where a node's accessible name was still a stand-in; under a
 * starved event loop (loaded CI) that window stretched long enough for
 * name-based queries and assistive tech to see the wrong name.
 *
 * It decrypts only the encrypted answers the Label shows, asking for the
 * passphrase if none is in force, and reports an answer that can never be
 * read. The component hears of a change to the network only when it
 * changes what this node's Label reads (`networkSignature`), so adding a
 * node of another type, or an edge elsewhere, redraws nothing here.
 */
export function useNodeLabel(
  node: NcNode | undefined,
  { nodeNumber, participant }: NodeLabelOptions = {},
): string | undefined {
  const base = useLabelBase();
  const scope = useDecryptionScope();
  const { requirePassphrase } = usePassphrase();
  const reportUnreadable = useReportUnreadable();

  const view = useSelector((state: RootState): NetworkView => {
    if (node === undefined) return NO_VIEW;
    const definition = nodeDefinitionOf(base.codebook, node.type);
    const plan = nodeLabelPlan(base.codebook, node.type);
    const network = getNetworkIndex(state);
    const connectivity = plan.readsEdges
      ? getConnectivityIndex(state)
      : EMPTY_CONNECTIVITY;
    return {
      signature: networkSignature({
        node,
        definition,
        plan,
        network,
        connectivity,
        nodeNumber,
      }),
      network,
      connectivity,
    };
  }, sameView);

  // Plaintext is read from the key's decryption scope on every render rather
  // than copied into component state, so it disappears from the label the
  // moment that key stops being in force.
  const outcome = useMemo((): NodeLabelOutcome | undefined => {
    if (node === undefined) return undefined;
    return readNodeLabel(
      node,
      {
        ...base,
        network: view.network,
        connectivity: view.connectivity,
        outcomeOf: (value) =>
          scope ? readCachedOutcome(scope, value) : undefined,
      },
      {
        ...(nodeNumber !== undefined && { nodeNumber }),
        ...(participant !== undefined && { participant }),
      },
    );
  }, [node, base, view, scope, nodeNumber, participant]);

  // Runs again when an outcome is recorded, since that replaces the scope.
  useEffect(() => {
    if (outcome === undefined) return;
    for (const reason of outcome.unreadable) reportUnreadable(reason);
    if (outcome.pending.length === 0) return;
    if (!scope) {
      requirePassphrase();
      return;
    }
    for (const value of outcome.pending) void decryptInScope(scope, value);
  }, [outcome, scope, requirePassphrase, reportUnreadable]);

  return outcome?.text;
}

type ReadLabel = (
  node: NcNode,
  outcomeOf: OutcomeOf,
  options?: NodeLabelOptions,
) => NodeLabelOutcome;

/**
 * `readNodeLabel` for many nodes at once, against the network as it is now.
 * Each node's Label is kept until the node, or what its Label reads of the
 * network, changes, so reading a list again after one node is added reads
 * only the nodes whose Labels it changed. A Label that shows an encrypted
 * answer is read again each time, since its decryption may have finished.
 */
function useLabelReader(): ReadLabel {
  const base = useLabelBase();
  const network = useSelector(getNetworkIndex);
  const readsEdges = useSelector(getAnyLabelReadsEdges);
  const connectivity = useSelector((state: RootState) =>
    readsEdges ? getConnectivityIndex(state) : EMPTY_CONNECTIVITY,
  );

  // A node is a new object whenever its answers change, so a kept label is
  // found only for the node as it still is.
  const kept = useMemo(
    () => new WeakMap<NcNode, { key: string; outcome: NodeLabelOutcome }>(),
    // The labels kept are those of this codebook, in this language.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
    [base],
  );

  return useCallback(
    (node, outcomeOf, { nodeNumber, participant } = {}) => {
      const signature = networkSignature({
        node,
        definition: nodeDefinitionOf(base.codebook, node.type),
        plan: nodeLabelPlan(base.codebook, node.type),
        network,
        connectivity,
        nodeNumber,
      });
      const key = `${signature} ${String(participant)}`;
      const known = kept.get(node);
      if (known !== undefined && known.key === key) return known.outcome;
      const outcome = readNodeLabel(
        node,
        { ...base, network, connectivity, outcomeOf },
        {
          ...(nodeNumber !== undefined && { nodeNumber }),
          ...(participant !== undefined && { participant }),
        },
      );
      if (!outcome.showsEncrypted) kept.set(node, { key, outcome });
      return outcome;
    },
    [base, network, connectivity, kept],
  );
}

/**
 * A function giving the label a node shows (`useNodeLabel`), reading its
 * encrypted answers' outcomes with `outcomeOf`, for something that labels
 * many nodes at once: a list's typeahead, an announcement, roster cards.
 * Everything that shows or matches a node by its label reads it here or in
 * `useNodeLabel`, so they never disagree. It decrypts nothing.
 */
export function useNodeLabeller(
  outcomeOf: OutcomeOf,
): (node: NcNode, options?: NodeLabelOptions) => string {
  const read = useLabelReader();
  return useCallback(
    (node, options) => read(node, outcomeOf, options).text,
    [read, outcomeOf],
  );
}

/**
 * A function giving the encrypted answers that a node's label shows, for
 * something that decrypts them before it reads the label (`useNodeLabeller`).
 */
export function useNodeLabelEncryption(): (
  node: NcNode,
  options?: NodeLabelOptions,
) => readonly EncryptedValue[] {
  const read = useLabelReader();
  return useCallback(
    (node, options) => read(node, NO_OUTCOMES, options).pending,
    [read],
  );
}
