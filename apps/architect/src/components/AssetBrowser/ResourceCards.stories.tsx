import type { Meta, StoryObj } from '@storybook/react-vite';
import { Redacted } from 'effect';
import { Plus } from 'lucide-react';
import { type ComponentProps, type ReactNode, useState } from 'react';

import { Button } from '@codaco/fresco-ui/Button';
import {
  controlVariants,
  groupSpacingVariants,
  inputControlVariants,
  stateVariants,
} from '@codaco/fresco-ui/styles/controlVariants';
import Heading from '@codaco/fresco-ui/typography/Heading';
import { ProtocolBuilder } from '@codaco/protocol-builder/ProtocolBuilder';
import { ResourceClientProvider } from '@codaco/protocol-builder/resources/client';
import InspectedResourceCard, {
  type InspectedResourceCardProps,
} from '@codaco/protocol-builder/resources/components/InspectedResourceCard';
import ResourceChoiceCard from '@codaco/protocol-builder/resources/components/ResourceChoiceCard';
import {
  createStoryHost,
  IMAGE_RESOURCE,
} from '@codaco/protocol-builder/resources/components/storyFixtures';
import { cx } from '~/utils/cva';

import AssetCard from './AssetCard';

type AssetCardProps = ComponentProps<typeof AssetCard>;
type Inspection = InspectedResourceCardProps['inspection'];

const noop = () => undefined;

/**
 * A card as the Resources page draws it. The sources are files of the
 * Development protocol, so that images and videos show real previews.
 */
const LIBRARY_CARDS: readonly Readonly<{
  state: string;
  card: Omit<AssetCardProps, 'id' | 'itemProps'>;
}>[] = [
  {
    state: 'Image, in use',
    card: {
      name: 'Rubber duck',
      type: 'image',
      source: 'rubberduck.jpg',
      isUsed: true,
    },
  },
  {
    state: 'Image with transparency, unused',
    card: { name: 'Quadrants', type: 'image', source: 'quadrant.svg' },
  },
  {
    state: 'Video, in use',
    card: {
      name: 'Instructions for the participant',
      type: 'video',
      source: 'withSound.mp4',
      isUsed: true,
    },
  },
  {
    state: 'Audio, in use',
    card: {
      name: 'Spoken prompt',
      type: 'audio',
      source: 'click_the_thing.mp3',
      isUsed: true,
    },
  },
  {
    state: 'Network data, in use',
    card: {
      name: 'class roster.csv',
      type: 'network',
      source: 'previousInterview.csv',
      isUsed: true,
    },
  },
  {
    state: 'Map layer, unused',
    card: {
      name: 'Regions of the city',
      type: 'geojson',
      source: 'regions.geojson',
    },
  },
  {
    state: 'API key, in use',
    card: {
      name: 'Mapbox token',
      type: 'apikey',
      isUsed: true,
      onDownload: null,
    },
  },
  {
    state: 'File missing',
    card: {
      name: 'Neighbourhood map',
      type: 'image',
      isUsed: true,
      isUnresolved: true,
    },
  },
  {
    state: 'Long name',
    card: {
      name: 'participants_from_the_second_wave_of_the_community_health_study_2026-11-30_final.csv',
      type: 'network',
      isUsed: true,
    },
  },
];

const inspectionOf = (
  descriptor: Readonly<{
    id: string;
    kind: Inspection['descriptor']['kind'];
    name: string;
    status?: Inspection['descriptor']['status'];
    source?: string;
    byteLength?: number;
  }>,
  details: Omit<Inspection, 'descriptor'> = {},
): Inspection => ({
  descriptor: {
    id: descriptor.id,
    kind: descriptor.kind,
    name: Redacted.make(descriptor.name),
    status: descriptor.status ?? 'committed',
    ...(descriptor.source !== undefined && {
      source: Redacted.make(descriptor.source),
    }),
    ...(descriptor.byteLength !== undefined && {
      byteLength: descriptor.byteLength,
    }),
  },
  ...details,
});

/** A card as the picker field of a stage draws it, with what it was told. */
const PICKER_CARDS: readonly Readonly<{
  state: string;
  change: string;
  card: InspectedResourceCardProps;
}>[] = [
  {
    state: 'Network data',
    change: 'Change the data file',
    card: {
      inspection: inspectionOf(
        { id: 'network-1', kind: 'network', name: 'class roster.csv' },
        {
          variableNames: Redacted.make([
            'name',
            'first_name',
            'last_name',
            'first_language',
          ]),
        },
      ),
    },
  },
  {
    state: 'Network data, with counts and many attributes',
    change: 'Change the data file',
    card: {
      inspection: inspectionOf(
        {
          id: 'network-1',
          kind: 'network',
          name: 'participants_from_the_second_wave_2026-11-30_final.csv',
          byteLength: 48_200,
        },
        {
          counts: { nodes: 312, edges: 48 },
          variableNames: Redacted.make([
            'name',
            'first_name',
            'last_name',
            'first_language',
            'age',
            'neighbourhood',
            'occupation',
            'year_of_arrival',
            'household_size',
            'preferred_contact',
          ]),
        },
      ),
    },
  },
  {
    state: 'Image',
    change: 'Change the image',
    card: {
      inspection: inspectionOf(
        {
          id: IMAGE_RESOURCE.id,
          kind: 'image',
          name: IMAGE_RESOURCE.name,
          byteLength: 512_000,
        },
        { dimensions: { width: 1920, height: 1280 } },
      ),
    },
  },
  {
    state: 'Image for the background of a canvas',
    change: 'Change the image',
    card: {
      previewShape: 'canvas',
      inspection: inspectionOf(
        { id: IMAGE_RESOURCE.id, kind: 'image', name: IMAGE_RESOURCE.name },
        { dimensions: { width: 1920, height: 1280 } },
      ),
    },
  },
  {
    state: 'Audio',
    change: 'Change the audio file',
    card: {
      inspection: inspectionOf(
        { id: 'audio-1', kind: 'audio', name: 'Spoken instructions' },
        { durationSeconds: 14 },
      ),
    },
  },
  {
    state: 'API key',
    change: 'Change the API key',
    card: {
      inspection: inspectionOf({
        id: 'apikey-1',
        kind: 'apikey',
        name: 'Mapbox token',
      }),
    },
  },
  {
    state: 'Imported since the stage was opened',
    change: 'Change the image',
    card: {
      inspection: inspectionOf(
        {
          id: IMAGE_RESOURCE.id,
          kind: 'image',
          name: 'Skyline',
          status: 'staged',
          source: 'skyline.svg',
          byteLength: 2_400,
        },
        { dimensions: { width: 240, height: 160 } },
      ),
      actions: (
        <Button size="sm" color="destructive">
          Discard this resource
        </Button>
      ),
    },
  },
];

const State = ({
  label,
  children,
}: Readonly<{ label: string; children: ReactNode }>) => (
  <div className="min-w-0">
    <p className="mb-2 text-sm text-current/70">{label}</p>
    {children}
  </div>
);

const LibraryCards = () => (
  <section>
    <Heading level="h2">Resources page</Heading>
    <div className="grid grid-cols-[repeat(auto-fill,minmax(280px,1fr))] gap-5">
      {LIBRARY_CARDS.map(({ state, card }) => (
        <State key={state} label={state}>
          <AssetCard
            id={state}
            itemProps={{ ref: noop, tabIndex: 0 }}
            onPreview={noop}
            onDownload={noop}
            onDelete={noop}
            onReplace={noop}
            {...card}
          />
        </State>
      ))}
    </div>
  </section>
);

const CHOICES: readonly Readonly<{
  state: string;
  current?: boolean;
  disabled?: boolean;
  descriptor: Inspection['descriptor'];
}>[] = [
  {
    state: 'Already chosen',
    current: true,
    descriptor: inspectionOf({
      id: IMAGE_RESOURCE.id,
      kind: 'image',
      name: IMAGE_RESOURCE.name,
      byteLength: 512_000,
    }).descriptor,
  },
  {
    state: 'Network data',
    descriptor: inspectionOf({
      id: 'network-1',
      kind: 'network',
      name: 'class roster.csv',
      byteLength: 48_200,
    }).descriptor,
  },
  {
    state: 'Imported since the stage was opened',
    descriptor: inspectionOf({
      id: IMAGE_RESOURCE.id,
      kind: 'image',
      name: 'Skyline',
      status: 'staged',
      source: 'skyline.svg',
      byteLength: 2_400,
    }).descriptor,
  },
  {
    state: 'Not available',
    disabled: true,
    descriptor: inspectionOf({
      id: 'audio-1',
      kind: 'audio',
      name: 'Spoken instructions',
    }).descriptor,
  },
];

const BrowserCards = () => {
  const [host] = useState(() => createStoryHost());
  return (
    <section>
      <Heading level="h2">Resource browser</Heading>
      <ProtocolBuilder adapter={host.adapter} protocolId={host.protocolId}>
        <ResourceClientProvider>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(280px,1fr))] gap-5">
            {CHOICES.map(({ state, current = false, disabled, descriptor }) => (
              <State key={state} label={state}>
                <ResourceChoiceCard
                  descriptor={descriptor}
                  current={current}
                  disabled={disabled}
                  onSelect={noop}
                />
              </State>
            ))}
          </div>
        </ResourceClientProvider>
      </ProtocolBuilder>
    </section>
  );
};

const PickerCards = () => {
  const [host] = useState(() => createStoryHost());
  return (
    <section>
      <Heading level="h2">Resource picker field</Heading>
      <ProtocolBuilder adapter={host.adapter} protocolId={host.protocolId}>
        <ResourceClientProvider>
          <div className="grid max-w-3xl gap-10">
            {PICKER_CARDS.map(({ state, change, card }) => (
              <State key={state} label={state}>
                <div className="flex w-full flex-col items-start gap-4">
                  {/* The frame that `AssetPickerField` draws its card in. */}
                  <div
                    className={cx(
                      controlVariants(),
                      inputControlVariants(),
                      groupSpacingVariants(),
                      stateVariants({ state: 'normal' }),
                      'flex w-full min-w-0 flex-col items-start overflow-visible whitespace-normal',
                    )}
                  >
                    <InspectedResourceCard {...card} />
                  </div>
                  <Button color="primary" icon={<Plus aria-hidden="true" />}>
                    {change}
                  </Button>
                </div>
              </State>
            ))}
          </div>
        </ResourceClientProvider>
      </ProtocolBuilder>
    </section>
  );
};

const ResourceCards = ({
  show,
}: Readonly<{ show: 'all' | 'library' | 'picker' | 'browser' }>) => (
  <div className="flex flex-col gap-16">
    {(show === 'all' || show === 'library') && <LibraryCards />}
    {(show === 'all' || show === 'picker') && <PickerCards />}
    {(show === 'all' || show === 'browser') && <BrowserCards />}
  </div>
);

/**
 * Every place that draws the shared resource card (`ResourceCard`, in
 * protocol-builder), for each type of resource and each state: the Resources
 * page, the picker field of a stage, and the dialog that the field opens.
 */
const meta = {
  title: 'Components/Resource cards',
  component: ResourceCards,
  parameters: { layout: 'padded' },
  args: { show: 'all' },
} satisfies Meta<typeof ResourceCards>;

export default meta;

type Story = StoryObj<typeof meta>;

export const AllCards: Story = {};

export const ResourcesPage: Story = { args: { show: 'library' } };

export const PickerField: Story = { args: { show: 'picker' } };

export const ResourceBrowser: Story = { args: { show: 'browser' } };
