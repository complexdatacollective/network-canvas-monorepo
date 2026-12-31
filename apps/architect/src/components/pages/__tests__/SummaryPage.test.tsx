import { Toast } from '@base-ui/react/toast';
import { configureStore } from '@reduxjs/toolkit';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Router } from 'wouter';
import { memoryLocation } from 'wouter/memory-location';

import DialogProvider from '@codaco/fresco-ui/dialogs/DialogProvider';
import { createProtocolObjectId } from '@codaco/protocol-validation';
import type { CurrentProtocol } from '@codaco/protocol-validation';
import { ActionToolbarProvider } from '~/components/ProjectNav/ActionToolbar';
import ProjectLayout from '~/components/ProjectNav/ProjectLayout';
import { setActiveProtocol } from '~/ducks/modules/activeProtocol';
import { setActiveProtocolId, setProtocolLockState } from '~/ducks/modules/app';
import { rootReducer } from '~/ducks/modules/root';
import { developmentProtocol } from '~/templates/development-protocol';

import SummaryPage from '../SummaryPage';

// The header that every page of Architect has takes no part in this.
vi.mock('~/components/ProjectNav/ProjectSiteHeader', () => ({
  default: () => null,
}));

const bilingualProtocol: CurrentProtocol = {
  name: 'Bilingual study',
  schemaVersion: 9,
  localization: { defaultLocale: 'en', locales: ['en', 'fr'] },
  codebook: {},
  assetManifest: {},
  stages: [
    {
      id: createProtocolObjectId(),
      type: 'Information',
      label: 'Welcome',
      content: { en: '# Hello', fr: '# Bonjour' },
    },
    {
      id: createProtocolObjectId(),
      type: 'Information',
      label: 'Thanks',
      content: { en: 'Written in English' },
    },
  ],
};

const renderSummary = (protocol: CurrentProtocol) => {
  const store = configureStore({
    reducer: rootReducer,
    middleware: (getDefault) =>
      getDefault({ serializableCheck: false, immutableCheck: false }),
  });
  store.dispatch(setActiveProtocol(protocol));
  store.dispatch(setActiveProtocolId('protocol-1'));
  store.dispatch(setProtocolLockState('owned'));
  const { hook } = memoryLocation({ path: '/protocol/summary', static: true });
  return render(
    <Provider store={store}>
      <DialogProvider>
        <Toast.Provider>
          <Router hook={hook}>
            <ActionToolbarProvider>
              <ProjectLayout>
                <SummaryPage />
              </ProjectLayout>
            </ActionToolbarProvider>
          </Router>
        </Toast.Provider>
      </DialogProvider>
    </Provider>,
  );
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe('<SummaryPage /> language', () => {
  it('offers no choice of summary language', () => {
    renderSummary(bilingualProtocol);

    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
  });

  it('shows every protocol text in every protocol language', () => {
    renderSummary(bilingualProtocol);

    expect(screen.getByRole('heading', { name: 'Welcome' })).toBeVisible();
    expect(screen.getByText('Hello').closest('[lang]')).toHaveAttribute(
      'lang',
      'en',
    );
    expect(screen.getByText('Bonjour').closest('[lang]')).toHaveAttribute(
      'lang',
      'fr',
    );
    expect(
      screen.getByText('Written in English').closest('[lang]'),
    ).toHaveAttribute('lang', 'en');
    expect(
      screen.getByText('Not translated yet. Participants see it in English.'),
    ).toBeVisible();
  });

  it('sets the reading direction of right-to-left text', () => {
    renderSummary({
      ...bilingualProtocol,
      localization: { defaultLocale: 'ar', locales: ['ar'] },
      stages: [
        {
          id: createProtocolObjectId(),
          type: 'Information',
          label: 'مرحبا',
          content: { ar: '# أهلا' },
        },
      ],
    });

    expect(screen.getByText('أهلا').closest('[dir]')).toHaveAttribute(
      'dir',
      'rtl',
    );
  });

  it('lists the languages on the cover alphabetically, whatever order the protocol declares them in', () => {
    renderSummary({
      ...bilingualProtocol,
      localization: { defaultLocale: 'fr', locales: ['fr', 'de', 'en'] },
    });

    const languages = screen.getByRole('heading', {
      name: 'Languages',
    }).nextElementSibling;
    if (!(languages instanceof HTMLElement)) {
      throw new Error('The cover lists no languages.');
    }
    expect(
      within(languages)
        .getAllByRole('listitem')
        .map((language) => language.textContent),
    ).toEqual(['English', 'FrenchDefault', 'German']);
  });

  it('prints a protocol in one language without naming its language', () => {
    renderSummary({
      ...bilingualProtocol,
      localization: { defaultLocale: 'en', locales: ['en'] },
    });

    expect(
      screen.queryByRole('heading', { name: 'Languages' }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText('Default')).not.toBeInTheDocument();
    expect(screen.getByText('Hello').closest('[lang]')).toHaveAttribute(
      'lang',
      'en',
    );
  });
});

describe('<SummaryPage /> over the open protocol', () => {
  it('has one page heading and prints every stage of the protocol', () => {
    renderSummary(developmentProtocol);

    expect(
      screen.getByRole('heading', { level: 1, name: 'Protocol Summary' }),
    ).toHaveAttribute('data-route-focus-target');
    expect(document.querySelectorAll('[data-route-focus-target]')).toHaveLength(
      1,
    );
    for (const { id } of developmentProtocol.stages) {
      expect(document.getElementById(`stage-${id}`)).not.toBeNull();
    }
  });

  it('prints the protocol under its own name', async () => {
    const titles: string[] = [];
    vi.spyOn(window, 'print').mockImplementation(() => {
      titles.push(document.title);
    });
    renderSummary(bilingualProtocol);

    await userEvent.click(screen.getByRole('button', { name: 'Print' }));

    expect(titles).toEqual([
      expect.stringMatching(
        /^Bilingual study Protocol Summary \(Created .+\)\.pdf$/,
      ),
    ]);
  });
});
