import { type ReactNode, useEffect, useMemo, useState } from 'react';

import { readOnlyRefusal } from '../form/readOnlyRefusal.ts';
import {
  StageEditorFormContext,
  useStageEditorForm,
} from '../form/stageEditorContext.ts';

const PUBLISHED = readOnlyRefusal(
  { kind: 'publishedVersion', versionNumber: 3 },
  undefined,
);

/**
 * Mounts a control on a form that a test can make read-only without taking it
 * away, as part of published version 3 of the protocol.
 *
 * The shell's own transition cannot be driven here: a stage refused for its
 * lock discards the draft and remounts everything under it, so a confirmation
 * opened before that is a closure from a subtree that no longer exists. What
 * the control has to get right is the question it asks when the researcher
 * answers, and the context it reads that from is what moves here.
 */
export function UntilTheEditorIsReadOnly({
  onStop,
  children,
}: Readonly<{
  /** Handed the function that makes the editor read-only, once mounted. */
  onStop: (now: () => void) => void;
  children: ReactNode;
}>) {
  const context = useStageEditorForm();
  const [readOnly, setReadOnly] = useState(false);
  useEffect(() => {
    onStop(() => setReadOnly(true));
  }, [onStop]);
  const value = useMemo(
    () =>
      readOnly ? { ...context, readOnly, writeRefusal: PUBLISHED } : context,
    [context, readOnly],
  );
  return (
    <StageEditorFormContext value={value}>{children}</StageEditorFormContext>
  );
}
