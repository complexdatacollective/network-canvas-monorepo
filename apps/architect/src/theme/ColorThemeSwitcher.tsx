import { type ComponentProps, useSyncExternalStore } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import ThemeSwitcher from '@codaco/fresco-ui/navigation/ThemeSwitcher';
import { cx } from '~/utils/cva';

import {
  getColorTheme,
  setColorTheme,
  subscribeToColorTheme,
} from './colorTheme';

const messages = defineMessages({
  light: {
    id: 'architect.theme.colorThemeSwitcher.light',
    defaultMessage: 'Light',
    description:
      'Choice in the menu for the colors of Architect: dark text on a light background.',
  },
  dark: {
    id: 'architect.theme.colorThemeSwitcher.dark',
    defaultMessage: 'Dark',
    description:
      'Choice in the menu for the colors of Architect: light text on a dark background.',
  },
  system: {
    id: 'architect.theme.colorThemeSwitcher.system',
    defaultMessage: 'System',
    description:
      'Choice in the menu for the colors of Architect: light or dark, whichever the device is set to.',
  },
  current: {
    id: 'architect.theme.colorThemeSwitcher.current',
    defaultMessage:
      'Color theme: {theme, select, light {light} dark {dark} other {system}}',
    description:
      'Label of the button that opens the menu for the colors of Architect, with the current choice.',
  },
});

type ColorThemeSwitcherProps = Pick<
  ComponentProps<typeof ThemeSwitcher>,
  'view'
> & {
  /**
   * The trigger's look, from the row it sits among. Without it the trigger is
   * the switcher's own button, for a header that has no look for controls.
   */
  className?: string;
};

/** The menu in Architect's headers that chooses light or dark colors. */
const ColorThemeSwitcher = ({ className, view }: ColorThemeSwitcherProps) => {
  const intl = useAppIntl();
  const theme = useSyncExternalStore(subscribeToColorTheme, getColorTheme);
  return (
    <ThemeSwitcher
      view={view}
      size="sm"
      renderTrigger={
        className === undefined ? undefined : (
          // Named by the switcher, which sets its label at runtime.
          // oxlint-disable-next-line jsx-a11y/control-has-associated-label
          <button
            type="button"
            className={cx(
              'inline-flex cursor-pointer items-center border-0 bg-transparent p-0',
              className,
            )}
          />
        )
      }
      theme={theme}
      onThemeChange={setColorTheme}
      labels={{
        label: 'Color theme',
        triggerLabel: (selected) =>
          intl.formatMessage(messages.current, { theme: selected }),
        light: intl.formatMessage(messages.light),
        dark: intl.formatMessage(messages.dark),
        system: intl.formatMessage(messages.system),
      }}
    />
  );
};

export default ColorThemeSwitcher;
