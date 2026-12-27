'use client';

import {
  createContext,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';

import type { useStageIssues } from '@codaco/protocol-builder/issues/useStageIssues';
import type { PreviewStart } from '@codaco/protocol-builder/preview/previewStart';
import type { PreviewTarget } from '@codaco/protocol-builder/preview/usePreviewLauncher';
import type { StageHistoryStore } from '@codaco/protocol-builder/stage-editor-contract';
import type { CurrentProtocol } from '@codaco/protocol-validation';

import type { ChangedSetting } from '../_stage/changedSettings';

export type StageToolbarSlot = Readonly<{
  history: StageHistoryStore;
  /** Null when the stage can only be read. */
  finish: Readonly<{
    /** Nothing has changed, so there is nothing to save. */
    disabled: boolean;
    pending: boolean;
    formId: string;
    /** Saves the changes and leaves the stage open. Null without changes. */
    save: (() => Promise<boolean>) | null;
  }> | null;
  /** Whether the stage has nothing that closing it would lose, or not add. */
  isUnchanged: boolean;
  onCancel: () => void;
}>;

export type PreviewSource = Readonly<{
  /** The accessible name of the button, such as “Preview this stage”. */
  label: string;
  /** What the preview would show now, or undefined while that is not known. */
  start: PreviewStart | undefined;
  read: () => Promise<PreviewTarget>;
}>;

/** The issues of the open stage, for the list of issues in the bottom bar. */
export type StageIssuesSlot = Pick<
  ReturnType<typeof useStageIssues>,
  'stage' | 'count' | 'open' | 'onOpenChange' | 'finalFocus'
>;

/** The work in the open stage, as it is when `read` is called. */
export type StageWorkSlot = Readonly<{
  stageId: string;
  read: (protocol: CurrentProtocol) => StageWork;
}>;

export type StageWork = Readonly<{
  hasChanges: boolean;
  /** The protocol with the changes, which may not be complete yet. */
  protocol: Readonly<Record<string, unknown>>;
  changes: readonly ChangedSetting[];
}>;

type Setters = Readonly<{
  setStageIssues: Dispatch<SetStateAction<StageIssuesSlot | null>>;
  setStageWork: Dispatch<SetStateAction<StageWorkSlot | null>>;
  setStageToolbar: Dispatch<SetStateAction<StageToolbarSlot | null>>;
  setPreviewSource: Dispatch<SetStateAction<PreviewSource | null>>;
}>;

const SettersContext = createContext<Setters | null>(null);
const StageToolbarContext = createContext<StageToolbarSlot | null>(null);
const PreviewSourceContext = createContext<PreviewSource | null>(null);
const StageIssuesContext = createContext<StageIssuesSlot | null>(null);
const StageWorkContext = createContext<StageWorkSlot | null>(null);

/** Lets a page put its own actions in the shell around it. */
export function PageSlotsProvider({
  children,
}: Readonly<{ children: ReactNode }>) {
  const [stageToolbar, setStageToolbar] = useState<StageToolbarSlot | null>(
    null,
  );
  const [previewSource, setPreviewSource] = useState<PreviewSource | null>(
    null,
  );
  const [stageIssues, setStageIssues] = useState<StageIssuesSlot | null>(null);
  const [stageWork, setStageWork] = useState<StageWorkSlot | null>(null);
  const setters = useMemo(
    () => ({
      setStageToolbar,
      setPreviewSource,
      setStageIssues,
      setStageWork,
    }),
    [],
  );
  return (
    <SettersContext.Provider value={setters}>
      <StageToolbarContext.Provider value={stageToolbar}>
        <PreviewSourceContext.Provider value={previewSource}>
          <StageIssuesContext.Provider value={stageIssues}>
            <StageWorkContext.Provider value={stageWork}>
              {children}
            </StageWorkContext.Provider>
          </StageIssuesContext.Provider>
        </PreviewSourceContext.Provider>
      </StageToolbarContext.Provider>
    </SettersContext.Provider>
  );
}

const useSetters = () => {
  const setters = useContext(SettersContext);
  if (setters === null) {
    throw new Error('A page slot was used outside PageSlotsProvider');
  }
  return setters;
};

// A page that was left stays mounted for a while, and the next page can
// register before it cleans up, so each page removes only its own slot.
const useSlot = <T,>(
  setSlot: Dispatch<SetStateAction<T | null>>,
  slot: T | null,
) => {
  useEffect(() => {
    if (slot === null) return undefined;
    setSlot(() => slot);
    return () => setSlot((current) => (current === slot ? null : current));
  }, [setSlot, slot]);
};

/** The history of the open stage and the ways to close it. Memoize the slot. */
export const useStageToolbar = (slot: StageToolbarSlot | null): void =>
  useSlot(useSetters().setStageToolbar, slot);

/** What Preview shows while the page is open. Memoize the source. */
export const usePreviewSource = (source: PreviewSource | null): void =>
  useSlot(useSetters().setPreviewSource, source);

/** The issues of the open stage. Memoize the slot. */
export const usePublishedStageIssues = (slot: StageIssuesSlot | null): void =>
  useSlot(useSetters().setStageIssues, slot);

/** The work in the open stage, if it has to be rescued. Memoize the slot. */
export const usePublishedStageWork = (slot: StageWorkSlot | null): void =>
  useSlot(useSetters().setStageWork, slot);

export const useStageIssuesSlot = () => useContext(StageIssuesContext);
export const useStageWorkSlot = () => useContext(StageWorkContext);
export const useStageToolbarSlot = () => useContext(StageToolbarContext);
export const usePreviewSourceSlot = () => useContext(PreviewSourceContext);
