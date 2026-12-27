import { screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

import { ecosystemLocales } from '@codaco/app-i18n/locales';
import { AppI18nProvider } from '@codaco/app-i18n/react';

import { PROTOCOL_WITHOUT_ISSUES } from '../../testing/issueProtocols.ts';
import { renderWithEditorHost } from '../../testing/renderWithEditorHost.tsx';
import VariableRoleConflictsAlert from '../VariableRoleConflictsAlert.tsx';

// Supply a large count of conflicts without a protocol that has them.
const conflicts = vi.hoisted(() => {
  const entries: never[] = [];
  entries.length = 45_678;
  return entries;
});
vi.mock(
  '@codaco/protocol-builder-core/derived/issues',
  async (importOriginal) => ({
    ...(await importOriginal<
      typeof import('@codaco/protocol-builder-core/derived/issues')
    >()),
    variableRoleConflictsOf: () => conflicts,
  }),
);

it.each([
  ['en', '45,678'],
  ['es', '45.678'],
])(
  'formats the count of attributes in the active locale: %s',
  (locale, count) => {
    renderWithEditorHost(
      <AppI18nProvider
        locale={locale}
        locales={ecosystemLocales}
        manageDocument={false}
      >
        <VariableRoleConflictsAlert />
      </AppI18nProvider>,
      { protocol: PROTOCOL_WITHOUT_ISSUES },
    );

    expect(screen.getByRole('status')).toHaveTextContent(count);
  },
);
