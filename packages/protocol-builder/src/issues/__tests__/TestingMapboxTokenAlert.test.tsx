import { fireEvent, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { RETIRED_MAPBOX_TOKEN_IDS } from '@codaco/protocol-builder-core/resources/mapboxTokens';
import type { CurrentProtocol } from '@codaco/protocol-validation';
import { TESTING_MAPBOX_TOKEN } from '@codaco/shared-consts';

import type { ProtocolEditorHost } from '../../host/editorHost.ts';
import { PROTOCOL_WITHOUT_ISSUES } from '../../testing/issueProtocols.ts';
import { createMemoryEditorHost } from '../../testing/memoryEditorHost.tsx';
import { renderWithEditorHost } from '../../testing/renderWithEditorHost.tsx';
import TestingMapboxTokenAlert from '../TestingMapboxTokenAlert.tsx';

const mapboxTokenWithId = (id: string) =>
  ['pk', btoa(JSON.stringify({ u: 'networkcanvas', a: id })), 'testsig'].join(
    '.',
  );

const apiKey = (id: string, value: string) => ({
  type: 'apikey' as const,
  name: `Mapbox token ${id}`,
  value,
});

const renderWith = (
  assetManifest: NonNullable<CurrentProtocol['assetManifest']>,
) =>
  renderWithEditorHost(<TestingMapboxTokenAlert />, {
    protocol: { ...PROTOCOL_WITHOUT_ISSUES, assetManifest },
  });

type KeyOrigins = ReturnType<
  ProtocolEditorHost['resources']['apiKeyOrigins']['getSnapshot']
>;

/** A host that says where each key came from and withholds the keys. */
const renderWithWithheldKeys = (origins: KeyOrigins) => {
  const memory = createMemoryEditorHost({ protocol: PROTOCOL_WITHOUT_ISSUES });
  return renderWithEditorHost(<TestingMapboxTokenAlert />, {
    host: {
      ...memory,
      resources: {
        ...memory.resources,
        apiKeyOrigins: {
          subscribe: () => () => undefined,
          getSnapshot: () => origins,
        },
      },
    },
  });
};

// Rebuilt at runtime from its id: the revoked token itself is never written
// into the repository.
const RETIRED_TOKEN = mapboxTokenWithId(RETIRED_MAPBOX_TOKEN_IDS[0]);
const HELP_BUTTON = { name: 'How to get a Mapbox token' };
const REVOKED_HEADING = { name: 'Revoked Mapbox testing token' };

describe('<TestingMapboxTokenAlert />', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders nothing when the protocol carries no Network Canvas testing token', () => {
    const { container } = renderWith({
      own: apiKey('own', mapboxTokenWithId('cmsomeoneelsestoken00000')),
    });

    expect(container).toBeEmptyDOMElement();
  });

  it('reminds, as a polite status, when the protocol carries the current testing token', () => {
    renderWith({ testing: apiKey('testing', TESTING_MAPBOX_TOKEN) });

    // `warning` renders role="status": a reminder, not an interruption.
    const status = screen.getByRole('status');
    expect(status).toHaveTextContent('Using a testing Mapbox token');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(
      screen.queryByRole('heading', REVOKED_HEADING),
    ).not.toBeInTheDocument();
    expect(screen.getByRole('button', HELP_BUTTON)).toBeInTheDocument();
  });

  it('errors, as an assertive alert, when the protocol carries a retired testing token', () => {
    renderWith({ old: apiKey('old', RETIRED_TOKEN) });

    // `destructive` renders role="alert": the map is broken right now.
    const alert = screen.getByRole('alert');
    expect(screen.getByRole('heading', REVOKED_HEADING)).toBeInTheDocument();
    expect(alert).toHaveTextContent(
      'This protocol uses a retired Network Canvas Mapbox testing token. It was revoked on 2 September 2026, so maps in Geospatial stages will not load. Replace it with your own token in the Resource Library.',
    );
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(screen.getByRole('button', HELP_BUTTON)).toBeInTheDocument();
  });

  it('shows only the revoked banner when the protocol carries both tokens', () => {
    renderWith({
      old: apiKey('old', RETIRED_TOKEN),
      testing: apiKey('testing', TESTING_MAPBOX_TOKEN),
    });

    expect(screen.getByRole('heading', REVOKED_HEADING)).toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(
      screen.queryByText('Using a testing Mapbox token'),
    ).not.toBeInTheDocument();
    // One banner, one button.
    expect(screen.getAllByRole('button', HELP_BUTTON)).toHaveLength(1);
  });

  it.each([
    ['testing', 'status', 'Using a testing Mapbox token'],
    ['retired', 'alert', 'Revoked Mapbox testing token'],
  ] as const)(
    'recognises a withheld key by its origin: %s',
    (origin, role, title) => {
      renderWithWithheldKeys(new Map([['key', origin]]));

      expect(screen.getByRole(role)).toHaveTextContent(title);
    },
  );

  it('says nothing about a withheld key of the researcher’s own', () => {
    const { container } = renderWithWithheldKeys(new Map([['key', 'own']]));

    expect(container).toBeEmptyDOMElement();
  });

  it('keeps the Mapbox help link working from the revoked banner', () => {
    const open = vi.spyOn(window, 'open').mockImplementation(() => null);
    renderWith({ old: apiKey('old', RETIRED_TOKEN) });

    fireEvent.click(screen.getByRole('button', HELP_BUTTON));

    expect(open).toHaveBeenCalledWith(
      'https://docs.mapbox.com/help/getting-started/access-tokens/',
      '_blank',
      'noopener,noreferrer',
    );
  });
});
