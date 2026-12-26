import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import {
  createProtocolObjectId,
  ProtocolObjectIdSchema,
} from '@codaco/protocol-validation';
import type {
  CurrentProtocol,
  SkipLogicDestination,
} from '@codaco/protocol-validation';

import SummaryContext from '../../SummaryContext.tsx';
import SkipLogic from '../SkipLogic.tsx';

const DEBRIEF_STAGE_ID = ProtocolObjectIdSchema.parse(
  '6627d054-db08-47c3-83fb-eb8234b60e9e',
);

const protocol = {
  schemaVersion: 9,
  name: 'Skip destination protocol',
  localization: { defaultLocale: 'en', locales: ['en', 'fr'] },
  codebook: { node: {}, edge: {}, ego: {} },
  assetManifest: {},
  stages: [
    {
      id: createProtocolObjectId(),
      type: 'Information',
      label: 'Source',
      content: { en: '# Source', fr: '# Source' },
    },
    {
      id: DEBRIEF_STAGE_ID,
      type: 'Information',
      label: 'Debrief',
      content: { en: '# Debrief', fr: '# Bilan' },
    },
  ],
} satisfies CurrentProtocol;

describe('Protocol Summary skip logic', () => {
  const renderSkipLogic = (
    destination?: SkipLogicDestination,
    localization: CurrentProtocol['localization'] = protocol.localization,
  ) =>
    render(
      <SummaryContext.Provider
        value={{
          protocol: { ...protocol, localization },
          protocolName: protocol.name,
          index: [],
        }}
      >
        <SkipLogic
          skipLogic={{
            action: 'SKIP',
            destination,
            filter: { join: 'AND', rules: [] },
          }}
        />
      </SummaryContext.Provider>,
    );

  const destinationRow = () => screen.getByText('Destination').closest('tr');

  it('includes the resolved destination stage', () => {
    renderSkipLogic({ type: 'stage', stageId: DEBRIEF_STAGE_ID });

    expect(destinationRow()).toHaveTextContent(/Destination\s*Debrief$/);
  });

  it('names the destination stage by its name, whatever the default language is', () => {
    renderSkipLogic(
      { type: 'stage', stageId: DEBRIEF_STAGE_ID },
      { defaultLocale: 'fr', locales: ['en', 'fr'] },
    );

    expect(destinationRow()).toHaveTextContent(/Destination\s*Debrief$/);
    // A stage's name is one plain string, in no particular language, and is
    // read in its own direction.
    expect(screen.getByText('Debrief').tagName).toBe('BDI');
    expect(screen.getByText(/Debrief/).closest('[lang]')).toBeNull();
  });

  it('shows the next available stage for legacy skip logic', () => {
    renderSkipLogic();

    expect(screen.getByText('Next available stage')).toBeInTheDocument();
  });

  it('shows the interview end for a finish destination', () => {
    renderSkipLogic({ type: 'finish' });

    expect(screen.getByText('End interview')).toBeInTheDocument();
  });
});
