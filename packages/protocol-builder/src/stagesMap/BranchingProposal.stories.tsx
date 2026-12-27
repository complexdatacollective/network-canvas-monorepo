import type { Meta, StoryObj } from '@storybook/react-vite';
import { type ComponentProps, useMemo } from 'react';
import { expect, fn, within } from 'storybook/test';

import { DndStoreProvider } from '@codaco/fresco-ui/dnd/dnd';
import { getIllustrationSettings } from '@codaco/interface-images/illustrationSettings';
import type { FinishOutcome } from '@codaco/protocol-validation';

import {
  isFar,
  MapItems,
  MapPiece,
  phoneControl,
  sampleProtocol,
  useItemParts,
  zoomControl,
} from '../testing/mapStories.tsx';
import {
  type MapItem,
  type MapLink,
  type MapStage,
  stagesOf,
} from './mapItems.ts';
import MapLines from './MapLines.tsx';

// The parts of the proposed schema that decide the structure of an interview.
// See sections 4 to 6 of the design in pull request 1694.
type RouteTarget =
  | Readonly<{ kind: 'next' }>
  | Readonly<{ kind: 'item'; itemId: string }>
  | Readonly<{ kind: 'exit' }>;

type TimelineItem =
  | Readonly<{
      kind: 'stage';
      id: string;
      type: MapStage['type'];
      label: string;
      outcome?: FinishOutcome;
    }>
  | Readonly<{
      kind: 'decision';
      id: string;
      label: string;
      outcomes: readonly Readonly<{ label: string; target: RouteTarget }>[];
      otherwise: RouteTarget;
    }>
  | Readonly<{
      kind: 'group';
      id: string;
      label: string;
      items: readonly TimelineItem[];
      exit: RouteTarget;
    }>;

const next: RouteTarget = { kind: 'next' };
const exit: RouteTarget = { kind: 'exit' };
const item = (itemId: string): RouteTarget => ({ kind: 'item', itemId });

const stage = (
  id: string,
  type: MapStage['type'],
  label: string,
): TimelineItem => ({ kind: 'stage', id, type, label });
const finish = (
  id: string,
  label: string,
  outcome: FinishOutcome,
): TimelineItem => ({
  kind: 'stage',
  id,
  type: 'FinishSession',
  label,
  outcome,
});

const drugModule = (after: RouteTarget): TimelineItem => ({
  kind: 'group',
  id: 'group-drugs',
  label: 'Drug use module',
  items: [
    stage('substances', 'CategoricalBin', 'Substances used'),
    stage('used-with', 'Sociogram', 'Used with'),
    stage('frequency', 'EgoForm', 'Frequency'),
  ],
  exit: after,
});
const alcoholModule: TimelineItem = {
  kind: 'group',
  id: 'group-alcohol',
  label: 'Alcohol module',
  items: [stage('drinking', 'EgoForm', 'Drinking patterns')],
  exit: next,
};

/** The protocol in section 16 of the design, and scenarios 3 to 7 of its
 * examples. */
const TIMELINES = {
  'two exclusive modules': [
    stage('intro', 'Information', 'Introduction'),
    stage('about-you', 'EgoForm', 'About you'),
    {
      kind: 'decision',
      id: 'eligibility',
      label: 'Eligibility check',
      outcomes: [{ label: 'Under 18', target: item('not-eligible') }],
      otherwise: next,
    },
    stage('people', 'NameGeneratorQuickAdd', 'People you know'),
    stage('relationships', 'Sociogram', 'Relationships'),
    {
      kind: 'decision',
      id: 'substance-use',
      label: 'Substance use',
      outcomes: [
        { label: 'Uses drugs', target: item('group-drugs') },
        { label: 'Drinks alcohol', target: item('group-alcohol') },
      ],
      otherwise: item('closing'),
    },
    drugModule(item('closing')),
    alcoholModule,
    stage('closing', 'EgoForm', 'Closing questions'),
    finish('thank-you', 'Thank you', 'completed'),
    finish('not-eligible', 'Not eligible', 'ineligible'),
  ],
  'one optional module': [
    stage('people', 'NameGenerator', 'People you know'),
    stage('about-drawing', 'EgoForm', 'Drawing your network'),
    {
      kind: 'decision',
      id: 'structure-gate',
      label: 'Draw the network?',
      outcomes: [{ label: 'Two or more people, not opted out', target: next }],
      otherwise: item('closing'),
    },
    {
      kind: 'group',
      id: 'group-structure',
      label: 'Network structure',
      items: [
        stage('sociogram', 'Sociogram', 'Sociogram'),
        stage('dyad-census', 'DyadCensus', 'Dyad census'),
      ],
      exit: next,
    },
    stage('closing', 'EgoForm', 'Closing questions'),
    finish('finish', 'Finish', 'completed'),
  ],
  'two independent modules': [
    stage('about-you', 'EgoForm', 'About you'),
    {
      kind: 'decision',
      id: 'drugs',
      label: 'Drug use?',
      outcomes: [{ label: 'Uses drugs', target: next }],
      otherwise: item('alcohol'),
    },
    drugModule(next),
    {
      kind: 'decision',
      id: 'alcohol',
      label: 'Alcohol use?',
      outcomes: [{ label: 'Drinks alcohol', target: next }],
      otherwise: item('closing'),
    },
    alcoholModule,
    stage('closing', 'EgoForm', 'Closing questions'),
    finish('finish', 'Finish', 'completed'),
  ],
  'several early endings': [
    {
      kind: 'decision',
      id: 'roster',
      label: 'Anything to review?',
      outcomes: [{ label: 'Roster is empty', target: item('nothing') }],
      otherwise: next,
    },
    stage('about-you', 'EgoForm', 'About you'),
    {
      kind: 'decision',
      id: 'eligibility',
      label: 'Eligibility',
      outcomes: [
        { label: 'Age not given', target: item('unscreened') },
        { label: 'Under 18', target: item('not-eligible') },
      ],
      otherwise: next,
    },
    stage('contacts', 'NameGeneratorRoster', 'Review contacts'),
    stage('closing', 'EgoForm', 'Closing questions'),
    finish('thank-you', 'Thank you', 'completed'),
    finish('nothing', 'Nothing to review', 'terminated'),
    finish('unscreened', 'Could not screen', 'terminated'),
    finish('not-eligible', 'Not eligible', 'ineligible'),
  ],
  'nested groups': [
    {
      kind: 'group',
      id: 'group-onboarding',
      label: 'Onboarding',
      items: [
        {
          kind: 'group',
          id: 'group-consent',
          label: 'Consent',
          items: [
            stage('study-info', 'Information', 'About this study'),
            stage('consent-form', 'EgoForm', 'Consent'),
            {
              kind: 'decision',
              id: 'consent',
              label: 'Consent given?',
              outcomes: [{ label: 'Declined', target: next }],
              otherwise: exit,
            },
            finish('declined', 'Declined', 'terminated'),
          ],
          exit: next,
        },
        stage('about-you', 'EgoForm', 'About you'),
        {
          kind: 'decision',
          id: 'eligibility',
          label: 'Eligibility',
          outcomes: [{ label: 'Under 18', target: next }],
          otherwise: exit,
        },
        finish('not-eligible', 'Not eligible', 'ineligible'),
      ],
      exit: next,
    },
    stage('people', 'NameGenerator', 'People you know'),
    finish('finish', 'Finish', 'completed'),
  ],
  'streams that rejoin at different places': [
    stage('role', 'EgoForm', 'Your role'),
    {
      kind: 'decision',
      id: 'role-decision',
      label: 'Role',
      outcomes: [
        { label: 'Clinician', target: item('group-clinician') },
        { label: 'Carer', target: item('group-carer') },
      ],
      otherwise: item('not-in-scope'),
    },
    {
      kind: 'group',
      id: 'group-clinician',
      label: 'Clinician questions',
      items: [
        stage('clinic-team', 'NameGenerator', 'Clinic team'),
        stage('clinic-ties', 'Sociogram', 'Clinic ties'),
      ],
      exit: item('closing'),
    },
    {
      kind: 'group',
      id: 'group-carer',
      label: 'Carer questions',
      items: [stage('care-network', 'NameGenerator', 'Care network')],
      exit: next,
    },
    stage('carer-support', 'EgoForm', 'Support for carers'),
    stage('closing', 'EgoForm', 'Closing questions'),
    finish('finish', 'Finish', 'completed'),
    finish('not-in-scope', 'Not in scope', 'ineligible'),
  ],
} satisfies Record<string, readonly TimelineItem[]>;

const linkTo = (target: RouteTarget): MapLink => ({
  to:
    target.kind === 'item'
      ? target.itemId
      : target.kind === 'exit'
        ? 'end'
        : 'next',
});

const toMapItems = (timeline: readonly TimelineItem[]): MapItem[] =>
  timeline.map((entry): MapItem => {
    switch (entry.kind) {
      case 'group':
        return {
          kind: 'group',
          id: entry.id,
          label: entry.label,
          items: toMapItems(entry.items),
          links: [linkTo(entry.exit)],
        };
      case 'decision':
        return {
          kind: 'decision',
          id: entry.id,
          label: entry.label,
          links: [
            ...entry.outcomes.map(({ label, target }) => ({
              ...linkTo(target),
              name: label,
            })),
            linkTo(entry.otherwise),
          ],
        };
      case 'stage':
      default:
        return {
          kind: 'stage',
          id: entry.id,
          type: entry.type,
          label: entry.label,
          picture: getIllustrationSettings(
            { type: entry.type },
            { codebook: sampleProtocol.codebook, stages: [] },
          ),
          hasFilter: false,
          finish: entry.outcome,
          links: entry.outcome === undefined ? [{ to: 'next' }] : [],
        };
    }
  });

type ExampleProps = Readonly<{
  timeline: keyof typeof TIMELINES;
  zoom: number;
  isPhone: boolean;
  handlers: ComponentProps<typeof MapItems>['handlers'];
}>;

const NO_LINES: ReadonlySet<string> = new Set();

const Example = ({ timeline, zoom, isPhone, handlers }: ExampleProps) => {
  const items = useMemo(() => toMapItems(TIMELINES[timeline]), [timeline]);
  const parts = useItemParts(sampleProtocol, items, isPhone);
  const { hasFonts, drawing } = parts;
  if (!hasFonts) return null;
  const { width, height } = drawing;
  return (
    <div className="p-10" data-stages={stagesOf(items).length}>
      <MapPiece width={width} height={height} scale={zoom}>
        <MapLines drawing={drawing} lit={null} open={NO_LINES} delays={null} />
        <MapItems parts={parts} handlers={handlers} />
      </MapPiece>
    </div>
  );
};

const meta = {
  title: 'Stages map/Branching proposal',
  component: Example,
  decorators: [
    (Story) => (
      <DndStoreProvider>
        <Story />
      </DndStoreProvider>
    ),
  ],
  args: {
    timeline: 'two exclusive modules',
    zoom: 1,
    isPhone: false,
    handlers: { open: fn(), openMenu: fn() },
  },
  argTypes: {
    timeline: {
      control: 'select',
      options: Object.keys(TIMELINES),
      description:
        'An example from the proposal for branching interviews. The layout and the items are the ones that the map uses.',
    },
    zoom: zoomControl,
    isPhone: phoneControl,
    handlers: { table: { disable: true } },
  },
} satisfies Meta<typeof Example>;

export default meta;
type Story = StoryObj<typeof meta>;

/** The name of a decision point is on it, and the names of its outcomes are on
 * the paths that leave it. */
export const Default: Story = {
  play: async ({ canvasElement, args: { timeline, zoom } }) => {
    if (timeline !== 'two exclusive modules' || isFar(zoom)) return;
    const canvas = within(canvasElement);
    await expect(
      await canvas.findByRole('button', {
        name: 'Substance use, decision point',
      }),
    ).toHaveAccessibleDescription(
      '“Uses drugs” leads to “Drug use module”. “Drinks alcohol” leads to “Alcohol module”. Otherwise, continues to “Closing questions”.',
    );
    await expect(
      canvas.getByRole('button', { name: 'Uses drugs' }),
    ).toBeVisible();
    await expect(canvas.getByText('3 stages')).toBeVisible();
  },
};
