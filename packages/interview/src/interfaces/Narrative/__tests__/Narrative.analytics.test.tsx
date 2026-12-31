import { configureStore } from '@reduxjs/toolkit';
import { fireEvent, render, screen } from '@testing-library/react';
import { Provider } from 'react-redux';
import { beforeAll, describe, expect, it, vi } from 'vitest';

import { DndStoreProvider } from '@codaco/fresco-ui/dnd/dnd';
import { asEntityAttributeReference } from '@codaco/protocol-validation';
import { withDefaultNodeLabel } from '@codaco/protocol-validation/testing';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
} from '@codaco/shared-consts';

import { testId, testTypeId, testVariableId } from '../../../__tests__/testIds';
import { AnalyticsContext } from '../../../analytics/AnalyticsContext';
import { CurrentStepProvider } from '../../../contexts/CurrentStepContext';
import { InterviewQueryClientProvider } from '../../../contexts/InterviewQueryClientProvider';
import { StageMetadataProvider } from '../../../contexts/StageMetadataContext';
import { ContractProvider } from '../../../contract/context';
import protocol from '../../../store/modules/protocol';
import session from '../../../store/modules/session';
import ui from '../../../store/modules/ui';
import type { StageProps } from '../../../types';
import { TestProtocolLocalization } from '../../__tests__/TestProtocolLocalization';
import Narrative from '../Narrative';

class StubObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

beforeAll(() => {
  vi.stubGlobal('IntersectionObserver', StubObserver);
});

const PERSON = testTypeId('person');
const FRIENDS = testTypeId('friends');
const CLOSE = testVariableId('person-close');
const TRUSTED = testVariableId('person-trusted');
const CIRCLE = testVariableId('person-circle');
const LAYOUT = testId('layout');

type NarrativeStage = StageProps<'Narrative'>['stage'];

const preset = (name: string): NarrativeStage['presets'][number] => {
  const highlight = (label: string, variable: string) => ({
    id: testId(`${name}-${label}`),
    label: { en: label },
    attributes: [
      {
        id: testId(`${name}-${label}-person`),
        type: PERSON,
        variable: asEntityAttributeReference(variable),
      },
    ],
  });
  return {
    id: testId(name),
    label: { en: name },
    layout: LAYOUT,
    groupVariable: asEntityAttributeReference(CIRCLE),
    edges: {
      display: [
        {
          id: testId(`${name}-friends`),
          type: FRIENDS,
          label: { en: 'Friends' },
        },
      ],
    },
    highlight: [highlight('Close', CLOSE), highlight('Trusted', TRUSTED)],
  };
};

const stage: NarrativeStage = {
  id: testId('narrative'),
  type: 'Narrative',
  label: 'Narrative',
  subject: { entity: 'node', types: [PERSON] },
  attributesHeading: { en: 'Attributes' },
  linksHeading: { en: 'Links' },
  groupsHeading: { en: 'Groups' },
  presets: [preset('First view'), preset('Second view')],
  background: { concentricCircles: 3 },
};

const codebook = {
  node: {
    [PERSON]: withDefaultNodeLabel({
      name: 'Person',
      color: 'node-color-seq-1',
      shape: { default: 'circle' },
      variables: {
        [CLOSE]: { name: 'close', type: 'boolean' },
        [TRUSTED]: { name: 'trusted', type: 'boolean' },
        [CIRCLE]: {
          name: 'circle',
          type: 'categorical',
          options: [{ label: { en: 'Family' }, value: 'family' }],
        },
      },
    }),
  },
  edge: { [FRIENDS]: { name: 'Friends', color: 'edge-color-seq-1' } },
  layouts: { [LAYOUT]: { name: 'map' } },
  ego: { variables: {} },
};

function openNarrative() {
  const store = configureStore({
    reducer: { session, protocol, ui },
    preloadedState: {
      session: {
        id: 's',
        promptIndex: 0,
        network: {
          nodes: [
            {
              [entityPrimaryKeyProperty]: 'alex',
              type: PERSON,
              [entityAttributesProperty]: {
                [CLOSE]: true,
                [CIRCLE]: ['family'],
                [LAYOUT]: { x: 0.3, y: 0.3 },
              },
            },
          ],
          edges: [],
          ego: { [entityAttributesProperty]: {} },
        },
      } as never,
      protocol: {
        id: 'p',
        hash: 'h',
        schemaVersion: 9,
        localization: { defaultLocale: 'en', locales: ['en'] },
        codebook,
        stages: [stage],
      } as never,
    },
    middleware: (g) => g({ serializableCheck: false }),
  });
  const track = vi.fn();

  render(
    <Provider store={store}>
      <AnalyticsContext.Provider value={{ track, captureException: vi.fn() }}>
        <InterviewQueryClientProvider protocolKey="test-protocol">
          <ContractProvider
            onFinish={vi.fn()}
            onRequestAsset={vi.fn()}
            flags={{ isE2E: false, isDevelopment: false }}
          >
            <CurrentStepProvider currentStep={0} onStepChange={vi.fn()}>
              <StageMetadataProvider value={vi.fn()}>
                <DndStoreProvider>
                  <TestProtocolLocalization>
                    <Narrative
                      stage={stage}
                      getNavigationHelpers={() => ({
                        moveForward: vi.fn(),
                        moveBackward: vi.fn(),
                      })}
                    />
                  </TestProtocolLocalization>
                </DndStoreProvider>
              </StageMetadataProvider>
            </CurrentStepProvider>
          </ContractProvider>
        </InterviewQueryClientProvider>
      </AnalyticsContext.Provider>
    </Provider>,
  );
  return track;
}

const section = (name: string) => screen.getByRole('button', { name });
const highlight = (name: string) => screen.getByRole('radio', { name });
const nextPreset = () => fireEvent.click(section('Next preset'));

describe('Narrative analytics', () => {
  it('reports nothing when the stage opens', () => {
    const track = openNarrative();

    expect(highlight('Close')).toBeChecked();
    expect(track.mock.calls).toEqual([]);
  });

  it.each([
    ['highlight', () => highlight('Trusted')],
    ['group', () => section('Groups')],
    ['edge_type', () => section('Links')],
  ])(
    'reports a change of %s once, with the preset it was made in',
    (changed, control) => {
      const track = openNarrative();
      nextPreset();
      track.mockClear();

      fireEvent.click(control());

      expect(track.mock.calls).toEqual([
        ['narrative_preset_updated', { preset_index: 1, changed }],
      ]);
    },
  );

  it('reports each time that a section is hidden or shown', () => {
    const track = openNarrative();
    track.mockClear();

    fireEvent.click(section('Links'));
    expect(section('Links')).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(section('Links'));
    expect(section('Links')).toHaveAttribute('aria-expanded', 'true');

    const update = [
      'narrative_preset_updated',
      { preset_index: 0, changed: 'edge_type' },
    ];
    expect(track.mock.calls).toEqual([update, update]);
  });

  it('reports nothing when the current highlight is chosen again', () => {
    const track = openNarrative();
    track.mockClear();

    fireEvent.click(highlight('Close'));

    expect(track.mock.calls).toEqual([]);
  });

  it('reports only the change of preset when it puts back what the participant changed', () => {
    const track = openNarrative();
    fireEvent.click(highlight('Trusted'));
    fireEvent.click(section('Groups'));
    fireEvent.click(section('Links'));
    track.mockClear();

    nextPreset();

    expect(highlight('Close')).toBeChecked();
    expect(section('Groups')).toHaveAttribute('aria-expanded', 'true');
    expect(section('Links')).toHaveAttribute('aria-expanded', 'true');
    expect(track.mock.calls).toEqual([
      ['narrative_preset_changed', { preset_index: 1, direction: 'forward' }],
    ]);
  });
});
