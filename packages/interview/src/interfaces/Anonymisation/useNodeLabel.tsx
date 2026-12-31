'use client';

import { createSelector } from '@reduxjs/toolkit';
import { useCallback, useEffect, useMemo } from 'react';
import { useSelector } from 'react-redux';

import { useAppIntl } from '@codaco/app-i18n/react';
import {
  buildConnectivityIndex,
  type ConnectivityIndex,
  createNetworkIndex,
  createValueCache,
  EMPTY_CONNECTIVITY,
  labelPlan,
  type NetworkIndex,
} from '@codaco/network-query';
import {
  entityPrimaryKeyProperty,
  type NcEdge,
  type NcNode,
} from '@codaco/shared-consts';

import { useDrawnNetwork } from '../../dynamicValues/drawnNetwork';
import { runtimeMessages } from '../../i18n/runtimeMessages';
import { useTextFormatting } from '../../localization/ProtocolLocalizationProvider';
import { getConnectivityIndex } from '../../nodeLabels/connectivity';
import { networkSignature } from '../../nodeLabels/labelSignature';
import {
  getInterviewDate,
  getInterviewValues,
} from '../../selectors/interviewReads';
import { getNetworkIndex } from '../../selectors/networkIndex';
import { getCodebook } from '../../store/modules/protocol';
import type { RootState } from '../../store/store';
import {
  decryptInScope,
  type EncryptedValue,
  type OutcomeOf,
} from './decryptionScope';
import {
  type NodeLabelContext,
  type NodeLabelOptions,
  type NodeLabelOutcome,
  readNodeLabel,
} from './nodeLabel';
import { outcomesIn, useDecryptionScope } from './useDecryptionScope';
import { usePassphrase } from './usePassphrase';
import { useReportUnreadable } from './useReportUnreadable';

type LabelBase = Omit<
  NodeLabelContext,
  'networkIndex' | 'connectivity' | 'values' | 'outcomeOf'
>;

/**
 * What every Label is read with: the codebook, language and formats, the
 * interview's own values, and today's date as the stage's text and rules read it (`getInterviewDate`). The
 * values already worked out are not part of it, because they belong to one
 * network, and each reader reads its own.
 */
function useLabelBase(): LabelBase {
  const codebook = useSelector(getCodebook);
  const { locale, formatters } = useTextFormatting();
  const unavailable = useAppIntl().formatMessage(
    runtimeMessages.answerUnavailable,
  );
  const today = useSelector(getInterviewDate);
  const interviewValues = useSelector(getInterviewValues);
  return useMemo(
    () => ({
      codebook,
      locale,
      formatters,
      unavailable,
      today,
      interviewValues,
    }),
    [codebook, locale, formatters, unavailable, today, interviewValues],
  );
}

/** Whether any node type's Label asks about edges. */
const getAnyLabelReadsEdges = createSelector(getCodebook, (codebook) =>
  Object.keys(codebook?.node ?? {}).some(
    (type) => labelPlan(codebook, type).readsEdges,
  ),
);

const NO_OUTCOMES: OutcomeOf = () => undefined;

const NO_LABELS: readonly NodeLabelOutcome[] = [];

/**
 * Does what showing these Labels still needs: decrypts the encrypted answers
 * that they show, asks for the passphrase if none is in force, and reports each
 * answer that can never be read.
 */
function useSettleLabels(outcomes: readonly NodeLabelOutcome[]): void {
  const scope = useDecryptionScope();
  const { requirePassphrase } = usePassphrase();
  const reportUnreadable = useReportUnreadable();

  // Runs again when an outcome is recorded, since that replaces the scope.
  useEffect(() => {
    for (const { unreadable } of outcomes) {
      for (const reason of unreadable) reportUnreadable(reason);
    }
    const pending = outcomes.flatMap((outcome) => outcome.pending);
    if (pending.length === 0) return;
    if (!scope) {
      requirePassphrase();
      return;
    }
    for (const value of pending) void decryptInScope(scope, value);
  }, [outcomes, scope, requirePassphrase, reportUnreadable]);
}

/**
 * What one node's Label reads of the network, kept until that changes: the
 * network as it was when it last changed what the Label reads, and that
 * reading (`networkSignature`).
 */
type NetworkView = Readonly<{
  signature: string;
  networkIndex: NetworkIndex | undefined;
  connectivity: ConnectivityIndex | undefined;
}>;

const NO_VIEW: NetworkView = {
  signature: '',
  networkIndex: undefined,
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
 * Where the stage draws a node that is not saved yet, the network that it draws
 * is read in place of the stored one (`useDrawnNetwork`).
 *
 * It decrypts only the encrypted answers the Label shows, asking for the
 * passphrase if none is in force, and reports an answer that can never be
 * read. The component hears of a change to the network only when it
 * changes what this node's Label reads (`networkSignature`), so adding a
 * node of another type, or an edge elsewhere, redraws nothing here.
 */
export function useNodeLabel(
  node: NcNode | undefined,
  { nodeNumber }: NodeLabelOptions = {},
): string | undefined {
  const base = useLabelBase();
  const scope = useDecryptionScope();
  const drawn = useDrawnNetwork();

  const view = useSelector((state: RootState): NetworkView => {
    if (node === undefined) return NO_VIEW;
    const networkIndex = drawn?.networkIndex ?? getNetworkIndex(state);
    const connectivity = labelPlan(base.codebook, node.type).readsEdges
      ? (drawn?.connectivity ?? getConnectivityIndex(state))
      : EMPTY_CONNECTIVITY;
    return {
      signature: networkSignature({
        node,
        codebook: base.codebook,
        today: base.today,
        interviewValues: base.interviewValues,
        networkIndex,
        connectivity,
        nodeNumber,
      }),
      networkIndex,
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
        networkIndex: view.networkIndex,
        connectivity: view.connectivity,
        outcomeOf: outcomesIn(scope),
      },
      nodeNumber === undefined ? {} : { nodeNumber },
    );
  }, [node, base, view, scope, nodeNumber]);

  useSettleLabels(
    useMemo(() => (outcome === undefined ? NO_LABELS : [outcome]), [outcome]),
  );

  return outcome?.text;
}

/**
 * The label that each of `nodes` shows (`useNodeLabel`), by id, read against
 * `network` instead of the interview's own: for a stage that draws people
 * before they are saved. Node numbers, counts of nodes, edges and the
 * interview's dynamic attributes are all read from `network`, which must
 * therefore be the whole network.
 */
export function useNodeLabelsIn(
  nodes: readonly NcNode[],
  network: Readonly<{ nodes: readonly NcNode[]; edges: readonly NcEdge[] }>,
): ReadonlyMap<string, string> {
  const base = useLabelBase();
  const scope = useDecryptionScope();
  const readsEdges = useSelector(getAnyLabelReadsEdges);
  const { nodes: allNodes, edges: allEdges } = network;
  const networkIndex = useMemo(() => createNetworkIndex(allNodes), [allNodes]);
  const connectivity = useMemo(
    () =>
      readsEdges
        ? buildConnectivityIndex(allNodes, allEdges)
        : EMPTY_CONNECTIVITY,
    [readsEdges, allNodes, allEdges],
  );

  const outcomes = useMemo(() => {
    const context: NodeLabelContext = {
      ...base,
      networkIndex,
      connectivity,
      values: createValueCache(),
      outcomeOf: outcomesIn(scope),
    };
    return nodes.map((node) => readNodeLabel(node, context));
  }, [nodes, base, networkIndex, connectivity, scope]);
  useSettleLabels(outcomes);

  return useMemo(
    () =>
      new Map(
        nodes.map((node, at) => [
          node[entityPrimaryKeyProperty],
          outcomes[at]?.text ?? '',
        ]),
      ),
    [nodes, outcomes],
  );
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
  const networkIndex = useSelector(getNetworkIndex);
  const readsEdges = useSelector(getAnyLabelReadsEdges);
  const connectivity = useSelector((state: RootState) =>
    readsEdges ? getConnectivityIndex(state) : EMPTY_CONNECTIVITY,
  );

  // A node is a new object whenever its answers change, so a kept label is
  // found only for the node as it still is.
  const kept = useMemo(
    () => new WeakMap<NcNode, { key: string; outcome: NodeLabelOutcome }>(),
    // The labels kept are those of this codebook, in this language.
    // oxlint-disable-next-line react-hooks/exhaustive-deps, react/memo-dependencies
    [base],
  );

  // Shared by the Labels of one network on one date, in one codebook.
  const values = useMemo(
    () => createValueCache(),
    // oxlint-disable-next-line react-hooks/exhaustive-deps, react/memo-dependencies -- a change of any of these makes the cached values out of date
    [base, networkIndex, connectivity],
  );

  return useCallback(
    (node, outcomeOf, { nodeNumber } = {}) => {
      const key = networkSignature({
        node,
        codebook: base.codebook,
        today: base.today,
        interviewValues: base.interviewValues,
        networkIndex,
        connectivity,
        nodeNumber,
      });
      const known = kept.get(node);
      if (known !== undefined && known.key === key) return known.outcome;
      const outcome = readNodeLabel(
        node,
        { ...base, networkIndex, connectivity, values, outcomeOf },
        nodeNumber === undefined ? {} : { nodeNumber },
      );
      // oxlint-disable-next-line react/immutability -- a cache: a kept outcome is what reading the node again would give
      if (!outcome.showsEncrypted) kept.set(node, { key, outcome });
      return outcome;
    },
    [base, networkIndex, connectivity, values, kept],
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
