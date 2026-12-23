'use client';

import { createContext, type ReactNode, useContext } from 'react';

type ContainerSize = 'sm' | 'md';

/** `null` where the app has not asked for buttons to follow their container. */
const ContainerButtonSizeContext = createContext<ContainerSize | null>(null);

/**
 * Makes every button that is given no `size` take the size of its nearest
 * container: small in a `Section`, a popover, a compact list or a block's
 * settings, and medium in a dialog and everywhere else. A button's own `size`
 * always wins.
 *
 * An app opts in once, at its root. Without this, a button with no `size` is
 * medium wherever it is drawn. `enabled={false}` opts a part of the app out
 * again, as `ThemedRegion` does for an interview shown inside another app.
 */
export function ButtonSizeByContainer({
  enabled = true,
  children,
}: {
  enabled?: boolean;
  children: ReactNode;
}) {
  return (
    <ContainerButtonSizeContext.Provider value={enabled ? 'md' : null}>
      {children}
    </ContainerButtonSizeContext.Provider>
  );
}

/**
 * Marks a container, and says which size its buttons are. Has no effect
 * outside `ButtonSizeByContainer`.
 */
export function ContainerButtonSize({
  size,
  children,
}: {
  size: ContainerSize;
  children: ReactNode;
}) {
  const optedIn = useContext(ContainerButtonSizeContext) !== null;
  return (
    <ContainerButtonSizeContext.Provider value={optedIn ? size : null}>
      {children}
    </ContainerButtonSizeContext.Provider>
  );
}

/** The size of a button that is given none. */
export const useDefaultButtonSize = (): ContainerSize =>
  useContext(ContainerButtonSizeContext) ?? 'md';
