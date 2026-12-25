import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type ReactNode, useState } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { getLocaleMetadata } from '@codaco/protocol-validation';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
} from '@codaco/shared-consts';

import type { AnalyticsClient } from '../analytics/tracker';
import type { InterviewPayload } from '../contract/types';
import Shell from '../Shell';
import { testId } from './testIds';

vi.mock('../hooks/useMediaQuery', () => ({ default: () => false }));

vi.mock('../interfaces', () => {
  const ObservedInterface = ({ stage }: { stage: { id: string } }) => (
    <div data-stage-interface={stage.id} />
  );

  return { default: () => ObservedInterface };
});

const payload = {
  session: {
    id: 'session-1',
    startTime: '2026-01-01T00:00:00.000Z',
    finishTime: null,
    exportTime: null,
    lastUpdated: '2026-01-01T00:00:00.000Z',
    localeOptions: [getLocaleMetadata('en')],
    network: {
      ego: {
        [entityPrimaryKeyProperty]: 'ego-1',
        [entityAttributesProperty]: {},
      },
      nodes: [],
      edges: [],
    },
  },
  protocol: {
    id: 'protocol-1',
    hash: 'protocol-hash',
    importedAt: '2026-01-01T00:00:00.000Z',
    name: 'Render-gating protocol',
    schemaVersion: 9,
    localization: { defaultLocale: 'en', locales: ['en'] },
    codebook: {
      ego: { variables: {} },
      node: {},
      edge: {},
    },
    assets: [],
    stages: [
      {
        id: testId('available-stage'),
        type: 'Information',
        label: 'Available stage',
        content: { en: '# Available stage' },
      },
      {
        id: testId('unavailable-stage'),
        type: 'Information',
        label: 'Unavailable stage',
        content: { en: '# Unavailable stage' },
        skipLogic: {
          action: 'SKIP',
          filter: { join: 'AND', rules: [] },
        },
      },
    ],
  },
} satisfies InterviewPayload;

const noActiveAuthoredStagePayload = {
  ...payload,
  protocol: {
    ...payload.protocol,
    stages: [
      {
        id: testId('route-controlling-stage'),
        type: 'Information',
        label: 'Route-controlling stage',
        content: { en: '# Route-controlling stage' },
        skipLogic: {
          action: 'SKIP',
          filter: { join: 'AND', rules: [] },
          destination: { type: 'finish' },
        },
      },
      {
        id: testId('bypassed-stage'),
        type: 'Information',
        label: 'Bypassed stage',
        content: { en: '# Bypassed stage' },
      },
    ],
  },
} satisfies InterviewPayload;

/** The same stages, the skipped one first. */
const skippedFirstPayload = {
  ...payload,
  protocol: {
    ...payload.protocol,
    stages: payload.protocol.stages.toReversed(),
  },
} satisfies InterviewPayload;

function ControlledShell({
  payload: shown,
  opensAt,
  storedStep,
  onStepChange,
  posthogClient,
}: {
  payload: InterviewPayload;
  opensAt: number;
  storedStep?: number;
  onStepChange?: (step: number) => void;
  /** Receives the analytics, which are off without it. */
  posthogClient?: AnalyticsClient;
}) {
  const [currentStep, setCurrentStep] = useState(opensAt);

  return (
    <>
      <button type="button" onClick={() => setCurrentStep(1)}>
        Host moves to 1
      </button>
      <Shell
        payload={shown}
        currentStep={currentStep}
        storedStep={storedStep}
        onStepChange={(step) => {
          onStepChange?.(step);
          setCurrentStep(step);
        }}
        onSync={() => Promise.resolve()}
        requestedLocales={[]}
        onFinish={() => Promise.resolve()}
        onRequestAsset={() => Promise.resolve('')}
        analytics={{ installationId: 'test', hostApp: 'test' }}
        posthogClient={posthogClient}
        disableAnalytics={!posthogClient}
        hideNavigation
      />
    </>
  );
}

function ControlledReviewShell() {
  const [currentStep, setCurrentStep] = useState(
    payload.protocol.stages.length,
  );

  return (
    <Shell
      payload={payload}
      currentStep={currentStep}
      onStepChange={setCurrentStep}
      onSync={() => Promise.resolve()}
      requestedLocales={[]}
      onFinish={() => Promise.resolve()}
      onRequestAsset={() => Promise.resolve('')}
      analytics={{ installationId: 'test', hostApp: 'test' }}
      reviewMode
      hideNavigation
    />
  );
}

function ControlledNoActiveStageReviewShell() {
  const [currentStep, setCurrentStep] = useState(
    noActiveAuthoredStagePayload.protocol.stages.length,
  );

  return (
    <Shell
      payload={noActiveAuthoredStagePayload}
      currentStep={currentStep}
      onStepChange={setCurrentStep}
      onSync={() => Promise.resolve()}
      requestedLocales={[]}
      onFinish={() => Promise.resolve()}
      onRequestAsset={() => Promise.resolve('')}
      analytics={{ installationId: 'test', hostApp: 'test' }}
      reviewMode
      hideNavigation
    />
  );
}

function collectMountedStageIds(records: MutationRecord[], ids: Set<string>) {
  for (const record of records) {
    for (const node of record.addedNodes) {
      if (!(node instanceof Element)) continue;

      const markers = [
        ...(node.matches('[data-stage-interface]') ? [node] : []),
        ...node.querySelectorAll('[data-stage-interface]'),
      ];

      for (const marker of markers) {
        const stageId = marker.getAttribute('data-stage-interface');
        if (stageId) ids.add(stageId);
      }
    }
  }
}

describe('Shell render gating', () => {
  const AVAILABLE = testId('available-stage');
  const UNAVAILABLE = testId('unavailable-stage');
  const mounted = (container: Element, id: string) =>
    container.querySelector(`[data-stage-interface="${id}"]`);

  /** Every stage mounted from the start until `shownAtLast` is the one shown. */
  async function stagesMounted(
    shell: ReactNode,
    shownAtLast: string,
    act?: () => Promise<void>,
  ) {
    const container = document.createElement('div');
    document.body.append(container);
    const mountedStageIds = new Set<string>();
    const observer = new MutationObserver((records) => {
      collectMountedStageIds(records, mountedStageIds);
    });
    observer.observe(container, { childList: true, subtree: true });
    const view = render(shell, { container });
    try {
      await act?.();
      await waitFor(() => {
        expect(mounted(container, shownAtLast)).toBeInTheDocument();
      });
      collectMountedStageIds(observer.takeRecords(), mountedStageIds);
      return mountedStageIds;
    } finally {
      observer.disconnect();
      view.unmount();
      container.remove();
    }
  }

  it('never mounts a first stage that is unavailable when an interview starts', async () => {
    expect(
      await stagesMounted(
        <ControlledShell payload={skippedFirstPayload} opensAt={0} />,
        AVAILABLE,
      ),
    ).toEqual(new Set([AVAILABLE]));
  });

  it('never mounts an unavailable stage that the host moves to', async () => {
    const stages = [
      ...payload.protocol.stages,
      {
        ...payload.protocol.stages[0]!,
        id: testId('last-stage'),
        skipLogic: undefined,
      },
    ];
    const [first, skipped, last] = stages;
    const ids = await stagesMounted(
      <ControlledShell
        payload={{
          ...payload,
          protocol: {
            ...payload.protocol,
            stages: [
              first!,
              {
                ...skipped!,
                skipLogic: {
                  action: 'SKIP',
                  filter: { join: 'AND', rules: [] },
                  destination: { type: 'stage', stageId: last!.id },
                },
              },
              last!,
            ],
          },
        }}
        opensAt={0}
      />,
      testId('last-stage'),
      () =>
        userEvent.click(
          screen.getByRole('button', { name: 'Host moves to 1' }),
        ),
    );
    expect(ids).toEqual(new Set([AVAILABLE, testId('last-stage')]));
  });

  it('records one entry to a stage that the participant is sent back to at once', async () => {
    const capture = vi.fn();
    const onStepChange = vi.fn();
    render(
      <ControlledShell
        payload={payload}
        opensAt={0}
        onStepChange={onStepChange}
        posthogClient={{
          capture,
          captureException: vi.fn(),
          register: vi.fn(),
        }}
      />,
    );
    const recorded = () =>
      capture.mock.calls
        .map(([name]) => name)
        .filter((name) => String(name).startsWith('stage_'));
    await waitFor(() => expect(recorded()).toEqual(['stage_entered']));

    await userEvent.click(
      screen.getByRole('button', { name: 'Host moves to 1' }),
    );
    await waitFor(() => expect(onStepChange).toHaveBeenCalledWith(0));

    expect(recorded()).toEqual(['stage_entered']);
  });

  it.each([
    ['the host stored', 1],
    ['the host does not say it stored', undefined],
  ])(
    'opens again at an unavailable later stage that %s',
    async (_, storedStep) => {
      expect(
        await stagesMounted(
          <ControlledShell
            payload={payload}
            opensAt={1}
            storedStep={storedStep}
          />,
          UNAVAILABLE,
        ),
      ).toEqual(new Set([UNAVAILABLE]));
    },
  );

  it('moves on from an opening step that is not the one the host stored', async () => {
    expect(
      await stagesMounted(
        <ControlledShell payload={payload} opensAt={1} storedStep={0} />,
        AVAILABLE,
      ),
    ).toEqual(new Set([AVAILABLE]));
  });

  it('opens a review saved on finish at the last available authored stage', () => {
    const view = render(<ControlledReviewShell />);

    expect(
      view.container.querySelector(
        `[data-stage-interface="${testId('available-stage')}"]`,
      ),
    ).toBeInTheDocument();
    expect(
      view.container.querySelector(
        `[data-stage-interface="${testId('unavailable-stage')}"]`,
      ),
    ).not.toBeInTheDocument();
  });

  it('opens the route-controlling stage when no authored stage is active', () => {
    const view = render(<ControlledNoActiveStageReviewShell />);

    expect(
      view.container.querySelector(
        `[data-stage-interface="${testId('route-controlling-stage')}"]`,
      ),
    ).toBeInTheDocument();
  });
});
