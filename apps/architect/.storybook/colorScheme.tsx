import type { Decorator } from '@storybook/react-vite';
import { type ReactNode, useLayoutEffect } from 'react';

const COLOR_SCHEME_KEY = 'colorScheme';

type ColorScheme = 'light' | 'dark';

/**
 * Puts the attribute where the app puts it (`src/theme/colorTheme.ts`): on
 * `<html>`, so that it also covers the dialogs and menus that are rendered
 * outside the story.
 */
const PageColorScheme = ({
  colorScheme,
  children,
}: {
  colorScheme: ColorScheme;
  children: ReactNode;
}) => {
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = colorScheme;
  }, [colorScheme]);
  return children;
};

/**
 * Draws a story in the light or the dark colors of Architect. A story can ask
 * for one of them with `globals: { colorScheme: 'dark' }`.
 *
 * It has the name and the icon of the control in the Storybook of
 * `@codaco/fresco-ui`, which is not part of what that package exports: that
 * one also chooses between the themes of the apps, and Architect has only its
 * own.
 */
export const withColorScheme: Decorator = (Story, { globals }) => (
  <PageColorScheme
    colorScheme={globals[COLOR_SCHEME_KEY] === 'dark' ? 'dark' : 'light'}
  >
    <Story />
  </PageColorScheme>
);

export const colorSchemeGlobalTypes = {
  [COLOR_SCHEME_KEY]: {
    name: 'Color scheme',
    description: 'The light or the dark colors of Architect',
    toolbar: {
      icon: 'contrast' as const,
      items: [
        { value: 'light', title: 'Light' },
        { value: 'dark', title: 'Dark' },
      ],
      showName: true,
      dynamicTitle: true,
    },
  },
};

export const colorSchemeInitialGlobals = { [COLOR_SCHEME_KEY]: 'light' };
