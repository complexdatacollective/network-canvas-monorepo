'use client';

import { Moon, Sun, SunMoon } from 'lucide-react';
import type { ReactElement } from 'react';

import { Button, type ButtonProps, IconButton } from '../Button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '../DropdownMenu';
import useHasHydrated from '../hooks/useHasHydrated';
import { cx } from '../utils/cva';

const themeOptions = [
  { id: 'light', icon: Sun },
  { id: 'dark', icon: Moon },
  { id: 'system', icon: SunMoon },
] as const;

const THEME_ICON_STROKE_CLASS = '[&>.lucide]:stroke-[3.5]';

export type ThemeSwitcherTheme = (typeof themeOptions)[number]['id'];

export type ThemeSwitcherLabels = Record<ThemeSwitcherTheme, string> & {
  label: string;
  triggerLabel: (theme: ThemeSwitcherTheme) => string;
};

export type ThemeSwitcherProps = {
  labels: ThemeSwitcherLabels;
  onThemeChange: (theme: ThemeSwitcherTheme) => void;
  /**
   * The trigger element, in place of the button that this component styles: for
   * a host whose bar dresses its own controls, such as a navigation list the
   * switcher sits in among links. It receives the accessible name and the
   * state of the menu; the icon, and in the mobile view the label, are its
   * children.
   */
  renderTrigger?: ReactElement;
  /**
   * The size of the round button of the desktop view, so that it can match the
   * controls beside it. The strokes of its icon are heavier at the default
   * size, for a header with heavy links.
   */
  size?: ButtonProps['size'];
  theme?: string;
  view: 'desktop' | 'mobile';
};

function isThemeSwitcherTheme(
  theme: string | undefined,
): theme is ThemeSwitcherTheme {
  return themeOptions.some((option) => option.id === theme);
}

/**
 * A controlled colour-theme picker for use in the shared site navigation.
 * Hosts provide their theme-provider state and translated labels so this
 * component stays independent of framework-specific theme and i18n libraries.
 */
export default function ThemeSwitcher({
  labels,
  onThemeChange,
  renderTrigger,
  size = 'lg',
  theme,
  view,
}: ThemeSwitcherProps) {
  const mounted = useHasHydrated();

  // Keep the server and first client render identical. The host's theme
  // provider can restore a persisted preference after hydration, at which
  // point the control shows the configured mode.
  const selectedTheme =
    mounted && isThemeSwitcherTheme(theme) ? theme : 'system';
  const SelectedIcon =
    themeOptions.find((option) => option.id === selectedTheme)?.icon ?? SunMoon;
  const triggerLabel = labels.triggerLabel(selectedTheme);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={renderTrigger ? triggerLabel : undefined}
        render={
          renderTrigger ??
          (view === 'desktop' ? (
            <IconButton
              aria-label={triggerLabel}
              icon={<SelectedIcon aria-hidden />}
              size={size}
              variant="text"
              className={cx(
                'text-text border-transparent',
                size === 'lg' && THEME_ICON_STROKE_CLASS,
              )}
            />
          ) : (
            <Button
              aria-label={triggerLabel}
              icon={<SelectedIcon aria-hidden />}
              size="sm"
              variant="text"
              className={`text-text justify-start border-transparent ${THEME_ICON_STROKE_CLASS}`}
            />
          ))
        }
      >
        {renderTrigger && <SelectedIcon aria-hidden />}
        {view === 'mobile' ? triggerLabel : undefined}
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align={view === 'desktop' ? 'end' : 'start'}
        className="min-w-48"
      >
        <DropdownMenuRadioGroup
          aria-label={labels.label}
          value={selectedTheme}
          onValueChange={(value) => {
            if (isThemeSwitcherTheme(value)) onThemeChange(value);
          }}
          className="flex flex-col"
        >
          {themeOptions.map(({ id, icon: OptionIcon }) => (
            <DropdownMenuRadioItem
              key={id}
              value={id}
              closeOnClick
              icon={<OptionIcon aria-hidden />}
              className={THEME_ICON_STROKE_CLASS}
            >
              {labels[id]}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
