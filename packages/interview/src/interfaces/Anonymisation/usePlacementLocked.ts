'use client';

import { useEffect, useMemo } from 'react';

import type { NcNode } from '@codaco/shared-consts';

import { useStageSelector } from '../../hooks/useStageSelector';
import { getCodebookVariablesForSubjectType } from '../../selectors/protocol';
import { useNodeLabelEncryption } from './useNodeLabel';
import { usePassphrase } from './usePassphrase';

type PlacementLock = {
  /**
   * The people's labels show an answer that the passphrase protects, so
   * their names cannot be shown: nobody can be placed until it is entered.
   */
  namesLocked: boolean;
  /**
   * The answer that placing someone saves would be protected by the
   * passphrase, so it cannot be saved until it is entered. Only text answers
   * can be protected.
   */
  answerLocked: boolean;
};

/**
 * What a stage that asks the participant to place people has to wait for
 * before they can place anyone, while the passphrase has not been entered.
 * While the stage waits for either, it asks for the passphrase.
 */
export function usePlacementLocked(
  nodes: readonly NcNode[],
  savedVariable: string | undefined,
): PlacementLock {
  const variables = useStageSelector(getCodebookVariablesForSubjectType);
  const { unlocked, requirePassphrase } = usePassphrase();
  const labelEncryption = useNodeLabelEncryption();

  const namesProtected = useMemo(
    () => nodes.some((node) => labelEncryption(node).length > 0),
    [nodes, labelEncryption],
  );
  const answerProtected =
    savedVariable !== undefined && !!variables[savedVariable]?.encrypted;

  const namesLocked = namesProtected && !unlocked;
  const answerLocked = answerProtected && !unlocked;

  useEffect(() => {
    if (namesLocked || answerLocked) requirePassphrase();
  }, [namesLocked, answerLocked, requirePassphrase]);

  return { namesLocked, answerLocked };
}
