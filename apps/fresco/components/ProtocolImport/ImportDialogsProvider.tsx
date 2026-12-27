'use client';

import {
  createContext,
  Fragment,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import { focusRouteTarget } from '@codaco/fresco-ui/navigation/RouteFocus';

type RenderDialog = (
  state: Readonly<{
    open: boolean;
    /** Whether the component that asked for the dialog is still shown. */
    isCallerShown: boolean;
    close: () => void;
    remove: () => void;
  }>,
) => ReactNode;

type Waiting = Readonly<{ id: number; caller: symbol; render: RenderDialog }>;

type ImportDialogs = Readonly<{
  waiting: readonly Waiting[];
  show: (caller: symbol, render: RenderDialog) => void;
  /** Returns a function that says that the caller is not shown any more. */
  register: (caller: symbol) => () => void;
}>;

const ImportDialogsContext = createContext<ImportDialogs | null>(null);

/**
 * Shows the dialogs of the import, one at a time. It is beside the toasts of
 * the import, because an import continues after its page was left.
 *
 * Every page of Fresco has this provider, also the interviews, so it must not
 * import the dialogs. The callers bring them.
 */
export default function ImportDialogsProvider({
  children,
}: Readonly<{ children: ReactNode }>) {
  const [waiting, setWaiting] = useState<readonly Waiting[]>([]);
  const [closingId, setClosingId] = useState<number | null>(null);
  const [callers, setCallers] = useState<ReadonlySet<symbol>>(new Set());
  const nextId = useRef(0);

  const show = useCallback((caller: symbol, render: RenderDialog) => {
    const id = (nextId.current += 1);
    setWaiting((others) => [...others, { id, caller, render }]);
  }, []);
  const register = useCallback((caller: symbol) => {
    setCallers((others) => new Set(others).add(caller));
    return () =>
      setCallers(
        (others) => new Set([...others].filter((other) => other !== caller)),
      );
  }, []);
  const value = useMemo(
    () => ({ waiting, show, register }),
    [waiting, show, register],
  );

  const [current] = waiting;
  const currentId = current?.id;
  const remove = (id: number) =>
    setWaiting((others) => others.filter((other) => other.id !== id));

  // A dialog cannot return the focus when the page with the control that had it
  // was left. The timeout lets a removed dialog return the focus first.
  useEffect(() => {
    if (currentId === undefined) return undefined;
    return () => {
      window.setTimeout(() => focusRouteTarget(), 0);
    };
  }, [currentId]);

  return (
    <ImportDialogsContext value={value}>
      {children}
      {current && (
        <Fragment key={current.id}>
          {current.render({
            open: closingId !== current.id,
            isCallerShown: callers.has(current.caller),
            close: () => setClosingId(current.id),
            remove: () => remove(current.id),
          })}
        </Fragment>
      )}
    </ImportDialogsContext>
  );
}

/** For one component that shows dialogs of the import. */
export function useImportDialogs() {
  const dialogs = useContext(ImportDialogsContext);
  if (!dialogs) throw new Error('An import needs ImportDialogsProvider');
  const { waiting, show, register } = dialogs;
  const [caller] = useState(() => Symbol('caller of an import dialog'));

  // A layout effect, because it is undone at once when Next hides the page.
  useLayoutEffect(() => register(caller), [register, caller]);

  return {
    show: useCallback(
      (render: RenderDialog) => show(caller, render),
      [show, caller],
    ),
    /** Whether a dialog of this component is shown, or waits for others. */
    isAsking: waiting.some((each) => each.caller === caller),
  };
}
