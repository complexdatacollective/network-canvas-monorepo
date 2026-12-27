import { render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { FrescoI18nProvider } from '~/i18n/FrescoI18nProvider';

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
