import type { Meta, StoryObj } from '@storybook/react-vite';
import { type ComponentProps, useState } from 'react';
import { expect, userEvent, within } from 'storybook/test';

import { Badge } from '@codaco/fresco-ui/Badge';
import Surface from '@codaco/fresco-ui/layout/Surface';
import { NativeLink } from '@codaco/fresco-ui/NativeLink';
import { testId } from '@codaco/protocol-builder-core/testing/testId';
import type { CurrentProtocol } from '@codaco/protocol-validation';

import { EditorHostProvider } from '../host/EditorHostProvider.tsx';
import { createMemoryEditorHost } from '../testing/memoryEditorHost.tsx';
import ProtocolDetailsCard, {
  ProtocolDetailsFields,
} from './ProtocolDetailsCard.tsx';

const protocolNamed = (name: string): CurrentProtocol => ({
  name,
  description: '',
  schemaVersion: 9,
  localization: { defaultLocale: 'en', locales: ['en'] },
  stages: [],
  codebook: { node: {}, edge: {}, ego: {} },
  assetManifest: {},
});

// Each card has a host of its own, so the cards can sit side by side.
const CardFor = ({
  protocol,
  offline = false,
  ...parts
}: Readonly<
  { protocol: CurrentProtocol; offline?: boolean } & Pick<
    ComponentProps<typeof ProtocolDetailsCard>,
    'status' | 'pages'
  >
>) => {
  const [host] = useState(() => {
    const memory = createMemoryEditorHost({ protocol });
    return offline
      ? {
          ...memory,
          edit: () =>
            Promise.resolve({ status: 'failed', retryable: true } as const),
        }
      : memory;
  });
  return (
    <EditorHostProvider host={host}>
      <ProtocolDetailsCard
        {...parts}
        background={
          <div
            aria-hidden
            className="from-sea-green to-slate-blue absolute inset-0 size-full bg-linear-to-br"
          />
        }
      />
    </EditorHostProvider>
  );
};

const meta = {
  title: 'Details/ProtocolDetailsCard',
  component: CardFor,
  parameters: { layout: 'padded' },
} satisfies Meta<typeof CardFor>;

export default meta;

type Story = StoryObj<typeof meta>;

/** A protocol with a map stage, which cannot be used without the internet. */
export const Default: Story = {
  args: {
    protocol: {
      ...protocolNamed('Support networks'),
      description: 'Who people turn to, and where those people live.',
      stages: [
        {
          id: testId('welcome'),
          type: 'Information',
          label: 'Welcome',
          content: { en: 'Thank you for taking part in this study.' },
        },
        {
          id: testId('map'),
          type: 'Geospatial',
          label: 'Map',
          subject: { entity: 'node', types: [testId('person')] },
          mapOptions: {
            tokenAssetId: testId('token'),
            style: 'mapbox://styles/mapbox/standard',
            center: [0, 0],
            initialZoom: 1,
            dataSourceAssetId: testId('areas'),
            color: 'ord-color-seq-1',
            targetFeatureProperty: 'name',
          },
          prompts: [],
        },
      ],
    },
  },
};

/**
 * With what the app adds: something about the protocol above its name, and the
 * links to its other pages at the foot of the card.
 */
export const WithStatusAndPages: Story = {
  args: {
    ...Default.args,
    status: <Badge appearance="outline">Read only</Badge>,
    pages: (
      <nav aria-label="Protocol pages" className="flex flex-wrap gap-8">
        {['Stages', 'Resources', 'Codebook'].map((page) => (
          <NativeLink key={page} href="#">
            {page}
          </NativeLink>
        ))}
      </nav>
    ),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText('Read only')).toBeVisible();
    const pages = canvas.getByRole('navigation', { name: 'Protocol pages' });
    const description = canvas.getByRole('textbox', {
      name: 'Protocol description',
    });
    await expect(pages.getBoundingClientRect().top).toBeGreaterThan(
      description.getBoundingClientRect().bottom,
    );
  },
};

/** What was typed stays in the field when it cannot be saved. */
export const NotSaved: Story = {
  args: { ...Default.args, offline: true },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const name = canvas.getByRole('textbox', { name: 'Protocol name' });
    await userEvent.type(name, ' 2');
    await userEvent.tab();
    await expect(await canvas.findByRole('alert')).toBeVisible();
    await expect(name).toHaveValue('Support networks 2');
  },
};

// The name either side of each step in the heading size, counted in
// graphemes, and a legacy name far over the cap.
const NAMES = [
  'A'.repeat(32),
  'A'.repeat(33),
  'A'.repeat(64),
  'A'.repeat(65),
  'م'.repeat(342),
];

/** The name steps down in size as it grows, so a long name stays bounded. */
export const NameSizeSteps: Story = {
  args: { protocol: protocolNamed('') },
  render: () => (
    <div className="flex flex-col gap-8">
      {NAMES.map((name) => (
        <CardFor key={name} protocol={protocolNamed(name)} />
      ))}
    </div>
  ),
  play: async ({ canvasElement }) => {
    await document.fonts.ready;
    const sizes = within(canvasElement)
      .getAllByRole('textbox', { name: 'Protocol name' })
      .map((control) => Number.parseFloat(getComputedStyle(control).fontSize));
    const [upTo32, from33, upTo64, from65, legacy] = sizes;

    await expect(sizes).toHaveLength(NAMES.length);
    await expect(upTo32).toBeGreaterThan(from33 ?? Infinity);
    await expect(from33).toBe(upTo64);
    await expect(upTo64).toBeGreaterThan(from65 ?? Infinity);
    await expect(legacy).toBe(from65);
  },
};

/** The size follows the name as it is typed, not only once it is saved. */
export const NameSizeStepsWhileTyping: Story = {
  args: { protocol: protocolNamed('A'.repeat(32)) },
  play: async ({ canvasElement }) => {
    await document.fonts.ready;
    const control = within(canvasElement).getByRole('textbox', {
      name: 'Protocol name',
    });
    const fontSize = () =>
      Number.parseFloat(getComputedStyle(control).fontSize);
    const before = fontSize();

    await userEvent.type(control, 'A', {
      initialSelectionStart: 32,
      initialSelectionEnd: 32,
    });

    await expect(control).toHaveValue('A'.repeat(33));
    await expect(fontSize()).toBeLessThan(before);
  },
};

const FieldsFor = ({ protocol }: Readonly<{ protocol: CurrentProtocol }>) => {
  const [host] = useState(() => createMemoryEditorHost({ protocol }));
  return (
    <EditorHostProvider host={host}>
      <Surface>
        <ProtocolDetailsFields />
      </Surface>
    </EditorHostProvider>
  );
};

/** The same values as fields with labels, for a page of settings. */
export const Fields: Story = {
  args: Default.args,
  parameters: { a11y: { test: 'error' } },
  render: ({ protocol }) => <FieldsFor protocol={protocol} />,
};

/** An empty name is not saved. The field stays empty, and says why. */
export const FieldsWithoutAName: Story = {
  ...Fields,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const name = canvas.getByRole('textbox', { name: /Protocol name/ });
    await userEvent.clear(name);
    await userEvent.tab();
    await expect(
      await canvas.findByText('Protocol name is required'),
    ).toBeVisible();
    await expect(name).toHaveValue('');
  },
};
