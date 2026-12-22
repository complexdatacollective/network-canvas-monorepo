import { render, screen } from '@testing-library/react';
import { Redacted } from 'effect';
import { describe, expect, it } from 'vitest';

import { ecosystemLocales } from '@codaco/app-i18n/locales';
import { AppI18nProvider } from '@codaco/app-i18n/react';

import type { ResourceInspection } from '../../types.ts';
import InspectedResourceCard from '../InspectedResourceCard.tsx';

function image(
  status: 'staged' | 'committed',
  source: string,
): ResourceInspection {
  return {
    descriptor: {
      id: 'image',
      kind: 'image',
      name: Redacted.make('portrait.png'),
      status,
      source: Redacted.make(source),
      byteLength: 2048,
      contentType: 'image/png',
    },
  };
}

describe('the file a card names', () => {
  it('names the file a staged import was picked as', () => {
    render(
      <InspectedResourceCard
        showPreview={false}
        inspection={image('staged', 'holiday snap.png')}
      />,
    );

    expect(screen.getByText('File')).toBeVisible();
    expect(screen.getByText('holiday snap.png')).toBeVisible();
  });

  it('keeps the name a host files committed bytes under to itself', () => {
    const source = `${'d'.repeat(64)}.png`;

    render(
      <InspectedResourceCard
        showPreview={false}
        inspection={image('committed', source)}
      />,
    );

    expect(screen.getByText('portrait.png')).toBeVisible();
    expect(document.body.textContent ?? '').not.toContain(source);
    expect(screen.queryByText('File')).not.toBeInTheDocument();
  });
});

// A name with no direction of its own, such as "2024", is isolated in the
// direction of the list around it, as the list isolates it as text.
it('isolates each attribute name in the direction that the list isolates it in', () => {
  const inspection: ResourceInspection = {
    descriptor: {
      id: 'roster',
      kind: 'network',
      name: Redacted.make('roster.csv'),
      status: 'committed',
      byteLength: 2048,
      contentType: 'text/csv',
    },
    variableNames: Redacted.make(['name', '2024', 'العمر']),
  };

  const { container } = render(
    <AppI18nProvider
      locale="ar"
      locales={ecosystemLocales}
      manageDocument={false}
    >
      <InspectedResourceCard showPreview={false} inspection={inspection} />
    </AppI18nProvider>,
  );

  expect(
    Array.from(container.querySelectorAll('dd bdi'), (name) => [
      name.textContent,
      name.getAttribute('dir'),
    ]),
  ).toStrictEqual([
    ['name', 'auto'],
    ['2024', 'rtl'],
    ['العمر', 'auto'],
  ]);
});

// The list's words are chosen from the names themselves, as Spanish chooses
// "e" rather than "y" before a name that begins with an i sound.
it('joins the attribute names with the list words that the names call for', () => {
  const inspection: ResourceInspection = {
    descriptor: {
      id: 'roster',
      kind: 'network',
      name: Redacted.make('roster.csv'),
      status: 'committed',
      byteLength: 2048,
      contentType: 'text/csv',
    },
    variableNames: Redacted.make(['Ana', 'Isabel']),
  };

  const { container } = render(
    <AppI18nProvider
      locale="es"
      locales={ecosystemLocales}
      manageDocument={false}
    >
      <InspectedResourceCard showPreview={false} inspection={inspection} />
    </AppI18nProvider>,
  );

  const names = container.querySelector('dd bdi[dir]')?.parentElement;
  expect(names?.textContent).toBe('Ana e Isabel');
  expect(
    Array.from(names?.querySelectorAll('bdi') ?? [], (name) => [
      name.textContent,
      name.getAttribute('dir'),
    ]),
  ).toStrictEqual([
    ['Ana', 'ltr'],
    ['Isabel', 'ltr'],
  ]);
});
