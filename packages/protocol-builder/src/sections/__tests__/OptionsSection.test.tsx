import { render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';

import Section from '@codaco/fresco-ui/Section';

import { LockedOptionsSection } from '../OptionsSection.tsx';

const levelOf = (name: string) =>
  /--surface-depth:(\d)/.exec(
    screen.getByRole('region', { name }).className,
  )?.[1];

describe('the surface of the options section', () => {
  it.each<[string, string, (options: ReactNode) => ReactNode]>([
    [
      'one section',
      '1',
      (options) => <Section title="Around the options">{options}</Section>,
    ],
    [
      'two sections',
      '2',
      (options) => (
        <Section title="Outer">
          <Section title="Around the options">{options}</Section>
        </Section>
      ),
    ],
  ])('is one level deeper than the last of %s', (_, level, enclose) => {
    render(enclose(<LockedOptionsSection options={[]} />));

    expect(levelOf('Options')).toBe(level);
    expect(Number(level) - Number(levelOf('Around the options'))).toBe(1);
  });

  it('draws options that cannot be changed one level deeper than the section', () => {
    render(
      <Section title="Outer">
        <Section title="Around the options">
          <LockedOptionsSection options={[]} />
        </Section>
      </Section>,
    );

    expect(levelOf('Options')).toBe('2');
    expect(screen.getByRole('table').parentElement).toHaveClass('bg-surface-3');
  });
});
