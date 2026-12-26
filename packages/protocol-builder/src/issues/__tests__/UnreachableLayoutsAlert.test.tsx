import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { ecosystemLocales } from '@codaco/app-i18n/locales';
import { AppI18nProvider } from '@codaco/app-i18n/react';
import { testId } from '@codaco/protocol-builder-core/testing/testId';
import type { CurrentProtocol } from '@codaco/protocol-validation';

import {
  PERSON,
  REACHABLE_LAYOUTS_PROTOCOL,
  SEATING_LAYOUT,
  UNPLACED_NODES_PROTOCOL,
} from '../../testing/issueProtocols.ts';
import { renderWithEditorHost } from '../../testing/renderWithEditorHost.tsx';
import UnreachableLayoutsAlert from '../UnreachableLayoutsAlert.tsx';

type Stage = CurrentProtocol['stages'][number];
type Narrative = Extract<Stage, { type: 'Narrative' }>;

const renderAlert = (protocol: CurrentProtocol, locale = 'en') =>
  renderWithEditorHost(
    <AppI18nProvider
      locale={locale}
      locales={ecosystemLocales}
      manageDocument={false}
    >
      <UnreachableLayoutsAlert />
    </AppI18nProvider>,
    { protocol },
  );

/** The unplaced protocol with its Narrative replaced by what `change` returns. */
const withNarrative = (
  change: (narrative: Narrative) => Stage[],
): CurrentProtocol => ({
  ...UNPLACED_NODES_PROTOCOL,
  stages: UNPLACED_NODES_PROTOCOL.stages.flatMap((stage) =>
    stage.type === 'Narrative' ? change(stage) : [stage],
  ),
});

const CLOSENESS_SENTENCE =
  'Tell us about them shows the layout “Closeness”, in which no stage places Venue nodes.';
const SEATING_SENTENCE =
  'Tell us about them shows the layout “Seating”, in which no stage places nodes of the types Person and Venue.';

describe('the warning about layouts with no positions for some nodes', () => {
  it('names the stage, each layout that it shows and the node types', () => {
    renderAlert(UNPLACED_NODES_PROTOCOL);

    expect(
      screen.getByText('No stage places some nodes in a layout'),
    ).toBeInTheDocument();
    const items = screen.getAllByRole('listitem');
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent(CLOSENESS_SENTENCE);
    expect(items[1]).toHaveTextContent(SEATING_SENTENCE);
  });

  it('lists a stage and layout once when several presets show the layout', () => {
    renderAlert(
      withNarrative((narrative) => [
        {
          ...narrative,
          presets: narrative.presets.map((preset) => ({
            ...preset,
            layout: SEATING_LAYOUT,
          })),
        },
      ]),
    );

    expect(screen.getAllByRole('listitem')).toHaveLength(1);
    expect(screen.getByRole('listitem')).toHaveTextContent(SEATING_SENTENCE);
  });

  it('lists each stage that shows a layout', () => {
    renderAlert(
      withNarrative((narrative) => {
        const seating = narrative.presets.filter(
          ({ layout }) => layout === SEATING_LAYOUT,
        );
        return [
          { ...narrative, presets: seating },
          {
            ...narrative,
            id: testId('second-narrative'),
            label: 'Second Narrative',
            presets: seating.map((preset) => ({
              ...preset,
              id: testId('second-seating-preset'),
            })),
          },
        ];
      }),
    );

    const items = screen.getAllByRole('listitem');
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent(SEATING_SENTENCE);
    expect(items[1]).toHaveTextContent(
      'Second Narrative shows the layout “Seating”, in which no stage places nodes of the types Person and Venue.',
    );
  });

  it('shows nothing when a stage places those nodes in every layout shown', () => {
    const { container } = renderAlert(REACHABLE_LAYOUTS_PROTOCOL);

    expect(container).toBeEmptyDOMElement();
  });

  it('shows nothing once a stage places those nodes in the layout', () => {
    const shown = withNarrative((narrative) => [
      {
        ...narrative,
        subject: { entity: 'node', types: [PERSON] },
        presets: narrative.presets.filter(
          ({ layout }) => layout === SEATING_LAYOUT,
        ),
      },
    ]);
    const { container, unmount } = renderAlert(shown);
    expect(screen.getAllByRole('listitem')).toHaveLength(1);
    unmount();

    renderAlert({
      ...shown,
      stages: shown.stages.map((stage) =>
        stage.type === 'Sociogram'
          ? { ...stage, layout: SEATING_LAYOUT }
          : stage,
      ),
    });

    expect(container).toBeEmptyDOMElement();
    expect(screen.queryByRole('listitem')).not.toBeInTheDocument();
  });

  // A name with no direction of its own, such as "2024", is isolated in the
  // direction of the sentence around it, as the message isolates it as text.
  it('isolates each name in the direction that the sentence isolates it in', () => {
    const { codebook } = UNPLACED_NODES_PROTOCOL;
    renderAlert(
      {
        ...withNarrative((narrative) => [
          {
            ...narrative,
            presets: narrative.presets.filter(
              ({ layout }) => layout === SEATING_LAYOUT,
            ),
          },
        ]),
        codebook: {
          ...codebook,
          layouts: { ...codebook.layouts, [SEATING_LAYOUT]: { name: '2024' } },
        },
      },
      'ar',
    );

    expect(
      Array.from(
        screen.getByRole('listitem').querySelectorAll('bdi'),
        (name) => [name.textContent, name.getAttribute('dir')],
      ),
    ).toStrictEqual([
      ['Tell us about them', 'auto'],
      ['2024', 'rtl'],
    ]);
  });
});
