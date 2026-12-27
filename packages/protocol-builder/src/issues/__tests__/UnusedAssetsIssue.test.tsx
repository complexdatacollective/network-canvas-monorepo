import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import type { CurrentProtocol } from '@codaco/protocol-validation';

import { PROTOCOL_WITHOUT_ISSUES } from '../../testing/issueProtocols.ts';
import { renderWithEditorHost } from '../../testing/renderWithEditorHost.tsx';
import UnusedAssetsIssue from '../UnusedAssetsIssue.tsx';

const renderIssue = (assetManifest: CurrentProtocol['assetManifest']) =>
  renderWithEditorHost(<UnusedAssetsIssue />, {
    protocol: { ...PROTOCOL_WITHOUT_ISSUES, assetManifest },
  });

describe('the issue about resources that no stage uses', () => {
  it('says how many resources are unused, without naming them, and links to the Resource Library', () => {
    const { host } = renderIssue({
      map: { name: 'Map of the town', type: 'image', source: 'map.png' },
    });

    expect(screen.getByText('1 unused resource')).toBeInTheDocument();
    expect(screen.queryByText(/Map of the town/)).toBeNull();
    fireEvent.click(
      screen.getByRole('link', { name: 'Go to the Resource Library' }),
    );
    expect(host.places).toEqual([{ page: 'resources' }]);
  });

  it('shows nothing while there is no unused resource', () => {
    const { container } = renderIssue({});

    expect(container).toBeEmptyDOMElement();
  });
});
