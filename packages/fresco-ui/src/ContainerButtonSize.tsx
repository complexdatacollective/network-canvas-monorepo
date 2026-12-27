'use client';

import { createContext, type ReactNode, useContext } from 'react';

type ContainerSize = 'sm' | 'md';

/** `null` where the app has not asked for buttons to follow their container. */
const ContainerButtonSizeContext = createContext<
  ContainerSize | 'by-action' | null
>(null);

const ButtonSizeByActionContext = createContext(false);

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

/**
 * Makes the buttons of every dialog that are given no `size` take the size of
 * what they do: medium when their color is `primary` or `destructive`, and
 * small otherwise. Icon buttons are always small. A `Section`, a popover or a
 * compact list inside the dialog still makes its buttons small, and a button's
 * own `size` always wins. Outside dialogs, no size is changed.
 *
 * Small buttons do not compete with the main action of the screen: where the
 * container or the kind of button makes a button small, one that asks for the
 * `primary` color is drawn in the default color, unless its own `size` is
 * larger. The Add button of an `ArrayField` never has the `primary` color.
 *
 * An app opts in once, at its root. Without this, dialogs are as
 * `ButtonSizeByContainer` describes. `enabled={false}` opts a part of the app
 * out again, as `ThemedRegion` does for an interview shown inside another app.
 */
export function ButtonSizeByAction({
  enabled = true,
  children,
}: {
  enabled?: boolean;
  children: ReactNode;
}) {
  return (
    <ButtonSizeByActionContext.Provider value={enabled}>
      {children}
    </ButtonSizeByActionContext.Provider>
  );
}

/**
 * Whether the dialogs here mix small and medium buttons, so that a row of them
 * has to center its items.
 */
export const useButtonSizeByAction = (): boolean =>
  useContext(ButtonSizeByActionContext);

/** Marks a dialog as the container of its buttons. */
export function DialogButtonSize({ children }: { children: ReactNode }) {
  const byAction = useButtonSizeByAction();
  if (!byAction) {
    return <ContainerButtonSize size="md">{children}</ContainerButtonSize>;
  }
  return (
    <ContainerButtonSizeContext.Provider value="by-action">
      {children}
    </ContainerButtonSizeContext.Provider>
  );
}

/** The size of a button of this color that is given none. */
export const useDefaultButtonSize = (color?: string): ContainerSize => {
  const size = useContext(ContainerButtonSizeContext) ?? 'md';
  if (size !== 'by-action') return size;
  return color === 'primary' || color === 'destructive' ? 'md' : 'sm';
};

/** The color to draw, where a button that is given no size has `defaultSize`. */
export const useButtonColor = <Color extends string>(
  color: Color | undefined,
  size: string | null | undefined,
  defaultSize: ContainerSize,
): Color | 'default' | undefined => {
  const byAction = useButtonSizeByAction();
  const isSmall = defaultSize === 'sm' && (size ?? 'sm') === 'sm';
  return byAction && isSmall && color === 'primary' ? 'default' : color;
};

/** The size of an icon button that is given none. */
export const useDefaultIconButtonSize = (): ContainerSize => {
  const size = useContext(ContainerButtonSizeContext) ?? 'md';
  return size === 'by-action' ? 'sm' : size;
};
