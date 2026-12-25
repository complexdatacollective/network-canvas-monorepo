'use client';

import { useEffect, useState } from 'react';

import StageChooserDialog from '@codaco/protocol-builder/stageChooser/StageChooserDialog';
import type { StageType } from '@codaco/protocol-validation';
import { useGuardedRouter } from '~/components/navigation/LeaveGuard';
import { protocolPath } from '~/lib/protocol-editing/paths';

import { useProtocol } from '../_shell/ProtocolContext';

type Answer = Readonly<{ type: StageType | null }>;

/** Asks for the interface of a stage, and then opens the editor for it. */
export default function NewStageDialog({
  at,
}: Readonly<{ at: number | null }>) {
  const { lineageId } = useProtocol().summary;
  const { replace } = useGuardedRouter();
  const [answer, setAnswer] = useState<Answer | null>(null);

  // The dialog reports a choice after it has closed, as it also closes when
  // nothing is chosen, so the answer is known only after both reports.
  useEffect(() => {
    if (answer === null) return;
    const { type } = answer;
    void replace(
      protocolPath(
        lineageId,
        'draft',
        type === null
          ? { page: 'stages' }
          : { page: 'newStage', type, position: at ?? undefined },
      ),
    );
  }, [answer, at, lineageId, replace]);

  return (
    <StageChooserDialog
      open={answer === null}
      onOpenChange={() => setAnswer({ type: null })}
      onChoose={(type) => setAnswer({ type })}
    />
  );
}
