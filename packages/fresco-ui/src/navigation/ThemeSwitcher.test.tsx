import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import ThemeSwitcher from './ThemeSwitcher';

const labels = {
  label: 'Color theme',
  triggerLabel: (theme: 'light' | 'dark' | 'system') => `Color theme: ${theme}`,
  light: 'Light',
  dark: 'Dark',
  system: 'System',
};

describe('ThemeSwitcher', () => {
  it('uses the selected theme for its accessible trigger label', () => {
    render(
      <ThemeSwitcher
        labels={labels}
        onThemeChange={vi.fn()}
        theme="dark"
        view="desktop"
      />,
    );

    const trigger = screen.getByRole('button', {
      name: 'Color theme: dark',
    });
    expect(trigger.querySelector('.lucide-moon')).toBeInTheDocument();
  });

  it('renders labelled theme options and reports the selected option', () => {
    const onThemeChange = vi.fn();
    render(
      <ThemeSwitcher
        labels={labels}
        onThemeChange={onThemeChange}
        theme="system"
        view="desktop"
      />,
    );

    fireEvent.click(
      screen.getByRole('button', { name: 'Color theme: system' }),
    );

    const lightOption = screen.getByRole('menuitemradio', { name: 'Light' });
    const darkOption = screen.getByRole('menuitemradio', { name: 'Dark' });
    const systemOption = screen.getByRole('menuitemradio', {
      name: 'System',
    });

    expect(lightOption.querySelector('.lucide-sun')).toBeInTheDocument();
    expect(darkOption.querySelector('.lucide-moon')).toBeInTheDocument();
    expect(systemOption.querySelector('.lucide-sun-moon')).toBeInTheDocument();
    expect(document.querySelector('.lucide-check')).not.toBeInTheDocument();
    expect(systemOption).toHaveAttribute('aria-checked', 'true');
    expect(lightOption).toHaveAttribute('aria-checked', 'false');
    expect(darkOption).toHaveAttribute('aria-checked', 'false');

    fireEvent.click(darkOption);
    expect(onThemeChange).toHaveBeenCalledWith('dark');
  });

  it.each([
    ['desktop', 'dark', ''],
    ['mobile', 'dark', 'Color theme: dark'],
  ] as const)(
    'opens its menu from the trigger of a host: %s view',
    (view, theme, text) => {
      const onThemeChange = vi.fn();
      render(
        <ThemeSwitcher
          labels={labels}
          onThemeChange={onThemeChange}
          // oxlint-disable-next-line jsx-a11y/control-has-associated-label -- the switcher names it
          renderTrigger={<button type="button" className="text-lg" />}
          theme={theme}
          view={view}
        />,
      );

      // The host's element is the only button, with nothing of the switcher's
      // own look on it.
      const trigger = screen.getByRole('button');
      expect(trigger).toHaveAccessibleName('Color theme: dark');
      expect(trigger).toHaveAttribute('class', 'text-lg');
      expect(trigger).toHaveTextContent(text);
      expect(trigger.querySelectorAll('svg')).toHaveLength(1);
      expect(trigger.querySelector('.lucide-moon')).toHaveAttribute(
        'aria-hidden',
        'true',
      );
      expect(trigger).toHaveAttribute('aria-expanded', 'false');

      fireEvent.click(trigger);
      expect(trigger).toHaveAttribute('aria-expanded', 'true');
      fireEvent.click(screen.getByRole('menuitemradio', { name: 'Light' }));
      expect(onThemeChange).toHaveBeenCalledWith('light');
    },
  );

  it('has the size of the controls beside it, with lighter strokes below the default', () => {
    const trigger = (size?: 'sm' | 'lg') => {
      const { unmount } = render(
        <ThemeSwitcher
          labels={labels}
          onThemeChange={vi.fn()}
          size={size}
          theme="dark"
          view="desktop"
        />,
      );
      const { className } = screen.getByRole('button');
      unmount();
      return className;
    };
    const heavy = 'stroke-[3.5]';
    expect(trigger('lg')).toBe(trigger());
    expect(trigger()).toContain(heavy);
    expect(trigger('sm')).not.toContain(heavy);
    const withoutStrokes = (className: string) =>
      className.split(' ').filter((name) => !name.includes('stroke'));
    expect(withoutStrokes(trigger('sm'))).not.toEqual(
      withoutStrokes(trigger('lg')),
    );
  });
});
