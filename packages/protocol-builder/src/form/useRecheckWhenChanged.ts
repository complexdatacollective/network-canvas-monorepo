import { useEffect, useRef } from 'react';

import { useStageEditorForm } from './stageEditorContext.ts';

/**
 * Asks the editor's check of the draft to run again whenever `input` changes:
 * for a field rule that reads something the form does not hold (a file still
 * being read, the columns of a data file, another stage), whose verdict can
 * change while the form stays as it was. Compared by identity, and not on
 * mount, when the check runs anyway.
 */
export function useRecheckWhenChanged(input: unknown): void {
  const { recheck } = useStageEditorForm();
  const last = useRef(input);
  useEffect(() => {
    if (Object.is(last.current, input)) return;
    last.current = input;
    recheck();
  }, [input, recheck]);
}
