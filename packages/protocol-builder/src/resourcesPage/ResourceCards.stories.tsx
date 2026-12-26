import type { Meta, StoryObj } from '@storybook/react-vite';
import { Redacted } from 'effect';
import { Plus } from 'lucide-react';
import { type ReactNode, useState } from 'react';

import { Button } from '@codaco/fresco-ui/Button';
import Surface from '@codaco/fresco-ui/layout/Surface';
import {
  controlVariants,
  groupSpacingVariants,
  inputControlVariants,
  stateVariants,
} from '@codaco/fresco-ui/styles/controlVariants';
import Heading from '@codaco/fresco-ui/typography/Heading';
import { cx } from '@codaco/fresco-ui/utils/cva';

import { EditorHostProvider } from '../host/EditorHostProvider.tsx';
import { ProtocolBuilder } from '../ProtocolBuilder.tsx';
import { ResourceClientProvider } from '../resources/client.tsx';
import ChosenResourceCard, {
  type ChosenResourceCardProps,
} from '../resources/components/ChosenResourceCard.tsx';
import ResourceChoiceCard from '../resources/components/ResourceChoiceCard.tsx';
import {
  createStoryHost,
  IMAGE_RESOURCE,
} from '../resources/components/storyFixtures.ts';
import { createMemoryEditorHost } from '../testing/memoryEditorHost.tsx';
import { fixtureProtocol } from '../testing/protocolFixture.ts';
import LibraryCard, { type LibraryCardProps } from './LibraryCard.tsx';

type Descriptor = ChosenResourceCardProps['descriptor'];

const noop = () => undefined;

/** A card as the Resources page draws it. */
const LIBRARY_CARDS: readonly Readonly<{
  state: string;
  card: Pick<LibraryCardProps, 'name' | 'kind'> &
    Partial<Pick<LibraryCardProps, 'used' | 'missing'>>;
}>[] = [
  {
    state: 'Image, in use',
    card: { name: 'Neighbourhood photo', kind: 'image', used: true },
  },
  { state: 'Image, unused', card: { name: 'Study logo', kind: 'image' } },
  {
    state: 'Video, in use',
    card: {
      name: 'Instructions for the participant',
      kind: 'video',
      used: true,
    },
  },
  {
    state: 'Audio, in use',
    card: { name: 'Spoken prompt', kind: 'audio', used: true },
  },
  {
    state: 'Network data, in use',
    card: { name: 'class roster.csv', kind: 'network', used: true },
  },
  {
    state: 'Map layer, unused',
    card: { name: 'Regions of the city', kind: 'geojson' },
  },
  {
    state: 'API key, in use',
    card: { name: 'Mapbox token', kind: 'apikey', used: true },
  },
  {
    state: 'File missing',
    card: {
      name: 'Neighbourhood map',
      kind: 'network',
      used: true,
      missing: true,
    },
  },
  {
    state: 'Long name',
    card: {
      name: 'participants_from_the_second_wave_of_the_community_health_study_2026-11-30_final.csv',
      kind: 'network',
      used: true,
    },
  },
];

/** A host with the picture of the story for each card that shows an image. */
const createCardHost = () => {
  const images = LIBRARY_CARDS.filter(({ card }) => card.kind === 'image');
  return createMemoryEditorHost({
    protocol: {
      ...fixtureProtocol(),
      assetManifest: Object.fromEntries(
        images.map(({ state, card }) => [
          state,
          { type: 'image' as const, name: card.name, source: `${state}.svg` },
        ]),
      ),
    },
    resources: Object.fromEntries(
      images.map(({ state }) => [
        state,
        new Blob([IMAGE_RESOURCE.bytes ?? ''], { type: 'image/svg+xml' }),
      ]),
    ),
  });
};

const descriptorOf = (kind: Descriptor['kind'], name: string): Descriptor => ({
  // Images show the one picture that the story's host stores.
  id: kind === 'image' ? IMAGE_RESOURCE.id : `${kind}-1`,
  kind,
  name: Redacted.make(name),
  status: 'committed',
});

/** A card as the picker field of a stage draws it. */
const PICKER_CARDS: readonly Readonly<{
  state: string;
  change: string;
  card: ChosenResourceCardProps;
}>[] = [
  {
    state: 'Image',
    change: 'Change the image',
    card: { descriptor: descriptorOf('image', IMAGE_RESOURCE.name) },
  },
  {
    state: 'Network data',
    change: 'Change the data file',
    card: { descriptor: descriptorOf('network', 'class roster.csv') },
  },
  {
    state: 'Audio, with a long name',
    change: 'Change the audio file',
    card: {
      descriptor: descriptorOf(
        'audio',
        'spoken_instructions_for_the_second_wave_2026-11-30_final.mp3',
      ),
    },
  },
  {
    state: 'API key',
    change: 'Change the API key',
    card: { descriptor: descriptorOf('apikey', 'Mapbox token') },
  },
];

const State = ({
  label,
  children,
}: Readonly<{ label: string; children: ReactNode }>) => (
  <div className="min-w-0">
    <h3 className="mb-2 text-sm text-current/70">{label}</h3>
    {children}
  </div>
);

// Each group stands on a surface, as it does in the app: the shade of a card
// depends on the surface under it.
const LibraryCards = () => {
  const [host] = useState(createCardHost);
  return (
    <Surface as="section" noContainer spacing="lg" shadow="sm">
      <Heading level="h2">Resources page</Heading>
      <EditorHostProvider host={host}>
        <div className="grid grid-cols-[repeat(auto-fill,minmax(280px,1fr))] gap-5">
          {LIBRARY_CARDS.map(({ state, card }) => (
            <State key={state} label={state}>
              <LibraryCard
                id={state}
                used={false}
                missing={false}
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
      </EditorHostProvider>
    </Surface>
  );
};

const CHOICES: readonly Readonly<{
  state: string;
  current?: boolean;
  disabled?: boolean;
  descriptor: Descriptor;
}>[] = [
  {
    state: 'Already chosen',
    current: true,
    descriptor: descriptorOf('image', IMAGE_RESOURCE.name),
  },
  {
    state: 'Network data',
    descriptor: descriptorOf('network', 'class roster.csv'),
  },
  {
    state: 'Not available',
    disabled: true,
    descriptor: descriptorOf('image', 'Study logo'),
  },
];

const BrowserCards = () => {
  const [host] = useState(() => createStoryHost());
  return (
    <Surface as="section" noContainer spacing="lg" shadow="sm">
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
    </Surface>
  );
};

const PickerCards = () => {
  const [host] = useState(() => createStoryHost());
  return (
    <Surface as="section" noContainer spacing="lg" shadow="sm">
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
                    <ChosenResourceCard {...card} />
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
    </Surface>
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
 * Every place that draws the shared resource card (`ResourceCard`), for each
 * type of resource and each state: the Resources page, the picker field of a
 * stage, and the dialog that the field opens.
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
