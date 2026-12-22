import { configureStore } from '@reduxjs/toolkit';
import { render, screen } from '@testing-library/react';
import { Provider } from 'react-redux';
import { describe, expect, it } from 'vitest';

import { ecosystemLocales } from '@codaco/app-i18n/locales';
import { AppI18nProvider } from '@codaco/app-i18n/react';
import type { CurrentProtocol } from '@codaco/protocol-validation';
import { actionCreators as protocolActions } from '~/ducks/modules/activeProtocol';
import { rootReducer } from '~/ducks/modules/root';
import { protocolWithReachableLayouts } from '~/templates/__tests__/layoutReadFixtures';

import { UnusedAssetsIssue } from '../AssetBrowser/UnusedAssetsAlert';

const renderIssue = (assetManifest: CurrentProtocol['assetManifest']) => {
  const store = configureStore({
    reducer: rootReducer,
    middleware: (getDefault) =>
      getDefault({ serializableCheck: false, immutableCheck: false }),
  });
  store.dispatch(
    protocolActions.setActiveProtocol({
      ...structuredClone(protocolWithReachableLayouts()),
      assetManifest,
    }),
  );
  return render(
    <AppI18nProvider
      locale="en"
      locales={ecosystemLocales}
      manageDocument={false}
    >
      <Provider store={store}>
        <UnusedAssetsIssue />
      </Provider>
    </AppI18nProvider>,
  );
};

describe('the issue about resources that no stage uses', () => {
  it('says how many resources are unused, without naming them, and links to the Resource Library', () => {
    renderIssue({
      map: { name: 'Map of the town', type: 'image', source: 'map.png' },
    });

    expect(screen.getByText('1 unused resource')).toBeInTheDocument();
    expect(screen.queryByText(/Map of the town/)).toBeNull();
    expect(
      screen.getByRole('link', { name: 'Go to the Resource Library' }),
    ).toHaveAttribute('href', '/protocol/assets');
  });

  it('shows nothing while there is no unused resource', () => {
    const { container } = renderIssue({});

    expect(container).toBeEmptyDOMElement();
  });
});
