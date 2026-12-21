import { render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

import { ecosystemLocales } from '@codaco/app-i18n/locales';
import { AppI18nProvider } from '@codaco/app-i18n/react';

import { NewAttributeTypeStep } from '../NewAttributeTypeStep.tsx';

const directionOfName = (name: string) => {
  const { unmount } = render(
    <AppI18nProvider
      locale="ar"
      locales={ecosystemLocales}
      manageDocument={false}
    >
      <NewAttributeTypeStep
        name={name}
        onBack={vi.fn()}
        onChoose={vi.fn()}
        refusal={undefined}
      />
    </AppI18nProvider>,
  );
  const direction = screen.getByText(name).getAttribute('dir');
  unmount();
  return direction;
};

// The name that the researcher typed is isolated in the heading in the
// direction that the heading would isolate it in as text: a name with no
// direction of its own, such as "2024", reads right to left in a
// right-to-left heading, and a name with one reads in its own.
it('isolates the new attribute’s name in the direction that its heading isolates it in', () => {
  expect(directionOfName('2024')).toBe('rtl');
  expect(directionOfName('العمر')).toBe('auto');
});
