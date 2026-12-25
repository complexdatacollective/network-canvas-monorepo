import { configureStore } from '@reduxjs/toolkit';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { describe, expect, it, vi } from 'vitest';

import DialogProvider from '@codaco/fresco-ui/dialogs/DialogProvider';
import { documentationLinks } from '@codaco/protocol-builder/display/documentationLinks';
import type { CurrentProtocol } from '@codaco/protocol-validation';
import { setActiveProtocol } from '~/ducks/modules/activeProtocol';
import { setProtocolLockState } from '~/ducks/modules/app';
import { rootReducer } from '~/ducks/modules/root';
import { ArchitectI18nProvider } from '~/i18n/ArchitectI18nProvider';
import { editProtocol } from '~/protocolBuilder/__tests__/editProtocol';
import { ArchitectEditorHostProvider } from '~/protocolBuilder/ArchitectEditorHostProvider';
import {
  getIsProtocolReviewEnabled,
  getProtocolReviewStudyContext,
} from '~/selectors/protocol';

import ExperimentsPage from '../ExperimentsPage';

vi.unmock('@codaco/fresco-ui/dialogs/useDialog');

const protocol: CurrentProtocol = {
  name: 'Study',
  schemaVersion: 9,
  localization: { defaultLocale: 'en', locales: ['en'] },
  assetManifest: {},
  codebook: { node: {}, edge: {}, ego: {} },
  stages: [],
};

const makeStore = () => {
  const store = configureStore({
    reducer: rootReducer,
    middleware: (getDefaultMiddleware) =>
      getDefaultMiddleware({ serializableCheck: false }),
  });
  store.dispatch(setActiveProtocol(protocol));
  store.dispatch(setProtocolLockState('owned'));
  return store;
};

const renderPage = (store = makeStore()) => {
  render(
    <Provider store={store}>
      <ArchitectI18nProvider>
        <ArchitectEditorHostProvider>
          <DialogProvider>
            <ExperimentsPage />
          </DialogProvider>
        </ArchitectEditorHostProvider>
      </ArchitectI18nProvider>
    </Provider>,
  );
  return store;
};

const reviewSwitch = () =>
  screen.getByRole('switch', { name: 'Automated Protocol Review' });

const question = () =>
  screen.findByRole('dialog', { name: 'Turn off Automated Protocol Review?' });

const answer = async (name: string) =>
  userEvent.click(within(await question()).getByRole('button', { name }));

describe('<ExperimentsPage />', () => {
  it('explains the page and links to the forum and the schema documentation', () => {
    renderPage();

    expect(
      screen.getByRole('heading', { level: 1, name: 'Experimental features' }),
    ).toBeVisible();
    expect(
      screen.getByRole('link', { name: 'community forum' }),
    ).toHaveAttribute('href', documentationLinks.communityForum);
    expect(
      screen.getByRole('link', { name: 'protocol schema versioning' }),
    ).toHaveAttribute('href', documentationLinks.protocolSchema);
    expect(
      screen.getByText(
        'There are no other experimental features at the moment.',
      ),
    ).toBeVisible();
  });

  it('puts the version notice in an information alert', () => {
    renderPage();

    const notice = screen.getByRole('status');
    expect(notice).toHaveTextContent(
      'is not subject to protocol schema versioning',
    );
  });

  it('shows the switch off for a protocol that has not turned the review on', () => {
    renderPage();

    expect(reviewSwitch()).not.toBeChecked();
  });

  it('turns the review on without asking', async () => {
    const store = renderPage();

    await userEvent.click(reviewSwitch());

    expect(getIsProtocolReviewEnabled(store.getState())).toBe(true);
    expect(reviewSwitch()).toBeChecked();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('turns the review off without asking when no study details are saved', async () => {
    const store = makeStore();
    editProtocol(store, { type: 'enableProtocolReview' });
    renderPage(store);
    expect(reviewSwitch()).toBeChecked();

    await userEvent.click(reviewSwitch());

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(getIsProtocolReviewEnabled(store.getState())).toBe(false);
  });

  describe('with study details saved', () => {
    const studyContext = {
      synopsis: 'A survey of first-year students.',
      population: 'First-year students',
      administration: 'face_to_face' as const,
      researchQuestions: ['How do students find support?'],
    };

    const storeWithDetails = () => {
      const store = makeStore();
      editProtocol(store, { type: 'enableProtocolReview' });
      editProtocol(store, { type: 'setReviewStudyContext', studyContext });
      return store;
    };

    it('asks first, saying the details will be removed, and removes them when confirmed', async () => {
      const store = storeWithDetails();
      renderPage(store);

      await userEvent.click(reviewSwitch());

      expect(await question()).toHaveTextContent(
        'The study details saved in this protocol for Automated Protocol Review will be removed.',
      );
      expect(getIsProtocolReviewEnabled(store.getState())).toBe(true);
      await answer('Turn off and remove details');
      await waitFor(() =>
        expect(getIsProtocolReviewEnabled(store.getState())).toBe(false),
      );
      expect(getProtocolReviewStudyContext(store.getState())).toBeUndefined();
    });

    it('also asks when the saved details are unfinished', async () => {
      const store = makeStore();
      store.dispatch(
        setActiveProtocol({
          ...protocol,
          experiments: {
            protocolReview: { studyContext: { population: 'Adults' } },
          },
        }),
      );
      renderPage(store);

      await userEvent.click(reviewSwitch());

      expect(await question()).toBeVisible();
    });

    it('changes nothing when another tab takes the protocol while the question is open', async () => {
      const store = storeWithDetails();
      renderPage(store);

      await userEvent.click(reviewSwitch());
      await question();
      act(() => {
        store.dispatch(setProtocolLockState('open-elsewhere'));
      });
      await answer('Turn off and remove details');
      await waitFor(() =>
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
      );

      expect(getIsProtocolReviewEnabled(store.getState())).toBe(true);
      expect(getProtocolReviewStudyContext(store.getState())).toEqual(
        studyContext,
      );
    });

    it('changes nothing when the researcher cancels', async () => {
      const store = storeWithDetails();
      renderPage(store);

      await userEvent.click(reviewSwitch());

      await answer('Cancel');
      await waitFor(() =>
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
      );
      expect(getIsProtocolReviewEnabled(store.getState())).toBe(true);
      expect(getProtocolReviewStudyContext(store.getState())).toEqual(
        studyContext,
      );
    });
  });

  it('turns off without asking when the stored content holds no study details', async () => {
    const store = makeStore();
    store.dispatch(
      setActiveProtocol({
        ...protocol,
        experiments: { protocolReview: { studyContext: { questions: 'x' } } },
      }),
    );
    renderPage(store);

    await userEvent.click(reviewSwitch());

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(getIsProtocolReviewEnabled(store.getState())).toBe(false);
  });

  it('disables the switch while the protocol is read only', async () => {
    const store = makeStore();
    store.dispatch(setProtocolLockState('open-elsewhere'));
    renderPage(store);

    expect(reviewSwitch()).toBeDisabled();
    await userEvent.click(reviewSwitch());
    expect(getIsProtocolReviewEnabled(store.getState())).toBe(false);
  });
});
