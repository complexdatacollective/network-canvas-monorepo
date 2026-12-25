import { useRef, useState } from 'react';

import type { ProtocolOperation } from '@codaco/protocol-builder-core/operations/types';

import { useEditorHost } from '../host/EditorHostProvider.tsx';
import { useWithdrawableEdit } from '../host/useWithdrawableEdit.ts';
import { describeEditFailure } from '../languages/describeEditFailure.ts';

type Commit = Readonly<{ id: number; value: string; settled: boolean }>;

/**
 * Tells the changes that a field sent itself from the changes that were made
 * elsewhere, such as an undo. A field may contain newer typing by the time its
 * own change arrives, so only a change from elsewhere replaces what it shows.
 *
 * Several changes can be on their way at once. Each is recognised once, when it
 * arrives, and is forgotten when its save is over, so that an undo which later
 * brings the same value back counts as a change from elsewhere.
 */
export const useFieldCommits = (
  stored: string,
  onExternalChange: () => void,
) => {
  const host = useEditorHost();
  const { edit, withdraw, abandon } = useWithdrawableEdit(host.edit);
  const [commits, setCommits] = useState<readonly Commit[]>([]);
  const [failure, setFailure] = useState<string | null>(null);
  const [adopted, setAdopted] = useState(stored);
  const newestId = useRef(0);

  // Adjusted during render, so that the field never shows the previous value
  // first. An arriving value and the end of its save can reach the same render,
  // so the arrival is matched before the finished commits are dropped.
  if (stored !== adopted) {
    setAdopted(stored);
    const own = commits.findIndex(({ value }) => value === stored);
    setCommits(own === -1 ? [] : commits.slice(own + 1));
    if (own === -1) {
      setFailure(null);
      onExternalChange();
    }
  } else if (commits.some(({ settled }) => settled)) {
    setCommits(commits.filter(({ settled }) => !settled));
  }

  const commit = async (value: string, operation: ProtocolOperation) => {
    newestId.current += 1;
    const id = newestId.current;
    setFailure(null);
    setCommits((current) => [...current, { id, value, settled: false }]);

    const { outcome, isNewest } = await edit(operation);
    setCommits((current) =>
      current.map((each) =>
        each.id === id ? { ...each, settled: true } : each,
      ),
    );
    if (isNewest) setFailure(describeEditFailure(outcome));
  };

  return {
    /** What the protocol will contain once every change that was sent is saved. */
    latest: commits.at(-1)?.value ?? stored,
    failure,
    clearFailure: () => setFailure(null),
    /** Call it when the value changes: a failed save is then not made later. */
    withdrawFailure: () => {
      withdraw();
      setFailure(null);
    },
    commit,
    /** Treats changes that are still on their way as made elsewhere. */
    forgetCommits: () => setCommits([]),
    /** Withdraws every change that is not saved, and the one on its way if it fails. */
    abandonCommits: abandon,
  };
};
