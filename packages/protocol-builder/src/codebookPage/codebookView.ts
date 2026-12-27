import { createContext } from 'react';

/** How the researcher has arranged the Codebook page. */
export type CodebookView = Readonly<{
  search: string;
  unusedOnly: boolean;
  /** The keys of the sections that are closed. */
  collapsed: ReadonlySet<string>;
}>;

export type CodebookViewStore = Readonly<{
  get: () => CodebookView;
  set: (next: CodebookView) => void;
  /** Forgets the arrangement: another protocol has another codebook. */
  clear: () => void;
}>;

const INITIAL_VIEW: CodebookView = {
  search: '',
  unusedOnly: false,
  collapsed: new Set(),
};

export const createCodebookView = (): CodebookViewStore => {
  let view = INITIAL_VIEW;
  return {
    get: () => view,
    set: (next) => {
      view = next;
    },
    clear: () => {
      view = INITIAL_VIEW;
    },
  };
};

/**
 * Where the page keeps its arrangement. A host that gives one store for as long
 * as the protocol is open finds the page as it was left after going to a stage
 * and coming back. Without one the page starts afresh each time.
 */
export const CodebookViewContext = createContext<CodebookViewStore | undefined>(
  undefined,
);
