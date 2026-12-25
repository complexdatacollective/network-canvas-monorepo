'use client';

import { CircleAlert } from 'lucide-react';
import { useSyncExternalStore } from 'react';

import { formatMessageError } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import type { StageEditorActionContext } from '@codaco/protocol-builder/stage-editor-contract';

/** What a save is refused for that no section of the stage shows. */
export default function StageProblems({
  problems,
  elsewhere,
}: Pick<StageEditorActionContext, 'problems' | 'elsewhere'>) {
  const intl = useAppIntl();
  const ofStage = useSyncExternalStore(
    problems.subscribe,
    problems.getSnapshot,
    problems.getServerSnapshot,
  );
  const ofProtocol = useSyncExternalStore(
    elsewhere.subscribe,
    elsewhere.getSnapshot,
    elsewhere.getServerSnapshot,
  );
  const read = (sentence: string) =>
    formatMessageError(sentence, intl) ?? sentence;
  if (ofStage.length + ofProtocol.length === 0) return null;
  return (
    <div
      role="alert"
      className="bg-surface mb-6 rounded-sm px-4 py-3 text-sm shadow-sm"
    >
      <ul className="flex flex-col gap-2">
        {[
          ...ofStage.map((problem) => ({ key: problem, words: read(problem) })),
          ...ofProtocol.map(({ key, placeName, problem }) => ({
            key,
            words: `${read(placeName)}: ${read(problem)}`,
          })),
        ].map(({ key, words }) => (
          <li key={key} className="flex items-start gap-2">
            <CircleAlert
              aria-hidden
              className="text-destructive-ink mt-0.5 size-4 shrink-0"
            />
            <span className="min-w-0 wrap-anywhere">{words}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
