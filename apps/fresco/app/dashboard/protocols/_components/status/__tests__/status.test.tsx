import { render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { FrescoI18nProvider } from '~/i18n/FrescoI18nProvider';

import PersonMark from '../PersonMark';
import StatusBadge from '../StatusBadge';
import VersionChip from '../VersionChip';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: vi.fn() }),
}));
vi.mock('~/actions/locale', () => ({ updateLocale: vi.fn() }));

const show = (children: ReactNode) =>
  render(
    <FrescoI18nProvider
      initial={{
        locale: 'en',
        preference: null,
        requested: ['en'],
        userId: 'user',
      }}
      messages={{}}
    >
      {children}
    </FrescoI18nProvider>,
  );

const person = { userId: 'one', username: 'Maria del Carmen Ortiz' };

describe('StatusBadge', () => {
  it.each([
    [<StatusBadge key="live" status="live" />, 'Live'],
    [<StatusBadge key="draft" status="draft" />, 'Draft'],
    [<StatusBadge key="earlier" status="earlier" />, 'Earlier version'],
    [<StatusBadge key="schema" status="older-schema" schema={8} />, 'Schema 8'],
    [
      <StatusBadge key="editing" status="editing" person={person} />,
      'Maria del Carmen Ortiz is editing',
    ],
  ])('says the status in words', (badge, words) => {
    const { container } = show(badge);
    expect(container).toHaveTextContent(words);
  });
});

describe('VersionChip', () => {
  it('is named by the whole word', () => {
    show(<VersionChip version={3} />);
    expect(screen.getByRole('img', { name: 'Version 3' })).toHaveTextContent(
      'v3',
    );
  });
});

describe('PersonMark', () => {
  it.each([
    ['Ana Ruiz', 'AR'],
    ['Maria del Carmen Ortiz', 'MO'],
    ['jm629', 'J'],
    ['Élodie', 'É'],
    ['', '?'],
  ])('shows the initials of %j as %s', (username, initials) => {
    const { container } = show(
      <PersonMark person={{ userId: 'x', username }} />,
    );
    expect(container).toHaveTextContent(initials);
  });

  it('is hidden from screen readers, because the name is beside it', () => {
    const { container } = show(<PersonMark person={person} />);
    expect(container.firstElementChild).toHaveAttribute('aria-hidden', 'true');
  });
});
