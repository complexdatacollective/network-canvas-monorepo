import type { Meta, StoryObj } from '@storybook/react-vite';
import { Redacted } from 'effect';
import { useState } from 'react';
import { expect, waitFor, within } from 'storybook/test';

import DialogProvider from '@codaco/fresco-ui/dialogs/DialogProvider';

import type { EditorAccess } from '../host/editorHost.ts';
import { EditorHostProvider } from '../host/EditorHostProvider.tsx';
import { IMAGE_RESOURCE } from '../resources/components/storyFixtures.ts';
import { createMemoryEditorHost } from '../testing/memoryEditorHost.tsx';
import { fixtureProtocol } from '../testing/protocolFixture.ts';
import { testId } from '../testing/testId.ts';
import ResourcesPage from './ResourcesPage.tsx';

const createHost = (access: EditorAccess, unavailable: string | null) => {
  const host = createMemoryEditorHost({
    protocol: {
      ...fixtureProtocol(),
      stages: [
        {
          id: testId('information'),
          type: 'Information',
          label: 'Welcome',
          content: { en: '![](asset:photo)' },
        },
      ],
      assetManifest: {
        photo: {
          type: 'image',
          name: 'Neighbourhood photo',
          source: 'neighbourhood.svg',
        },
        roster: {
          type: 'network',
          name: 'Community roster',
          source: 'roster.csv',
        },
        prompt: { type: 'audio', name: 'Spoken prompt', source: 'prompt.mp3' },
        key: { type: 'apikey', name: 'Mapbox token', value: 'pk.example' },
      },
    },
    access,
    resources: {
      photo: new Blob([IMAGE_RESOURCE.bytes ?? ''], { type: 'image/svg+xml' }),
      roster: new Blob(
        ['name,neighbourhood\nAda,Riverside\nKatherine,Old Town\n'],
        {
          type: 'text/csv',
        },
      ),
    },
  });
  return {
    ...host,
    resources: {
      ...host.resources,
      importUnavailable: {
        subscribe: () => () => undefined,
        getSnapshot: () => unavailable,
      },
    },
  };
};

function ResourcesPageExample({
  access,
  unavailable = null,
}: Readonly<{ access: EditorAccess; unavailable?: string | null }>) {
  const [host] = useState(() => createHost(access, unavailable));
  return (
    <DialogProvider>
      <EditorHostProvider host={host}>
        <main className="p-6">
          <ResourcesPage undoScope="whileEditing" />
        </main>
      </EditorHostProvider>
    </DialogProvider>
  );
}

const meta = {
  title: 'Pages/Resources',
  component: ResourcesPageExample,
  parameters: {
    layout: 'fullscreen',
    a11y: {
      config: {
        rules: [
          {
            id: 'aria-hidden-focus',
            selector: '[aria-hidden="true"]:not([data-base-ui-focus-guard])',
          },
          /**
           * A known accessibility problem, as in Architect before the page
           * moved here: a card is an option of a `Collection`, and it
           * contains the button of its menu. The correction changes the roles
           * or the keyboard use of the list. The rule still reads everything
           * else on the page.
           */
          {
            id: 'nested-interactive',
            selector: ':not([data-collection-item])',
          },
        ],
      },
    },
  },
} satisfies Meta<typeof ResourcesPageExample>;

export default meta;

type Story = StoryObj<typeof meta>;

/** The content of a resource opens in a dialog. */
export const Editing: Story = {
  args: { access: { state: 'editing' } },
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(
      await canvas.findByRole('button', {
        name: 'Actions for Community roster',
      }),
    );
    const body = within(canvasElement.ownerDocument.body);
    await userEvent.click(
      await body.findByRole('menuitem', { name: 'Preview resource' }),
    );
    const dialog = await body.findByRole('dialog', {
      name: 'Community roster',
    });
    await expect(
      await within(dialog).findByRole('cell', { name: 'Katherine' }),
    ).toBeVisible();
    await userEvent.click(
      within(dialog).getByRole('button', { name: 'Close preview' }),
    );
    await waitFor(() => expect(body.queryByRole('dialog')).toBeNull());
  },
};

/** Another person is editing, so nothing can be changed. */
export const ReadOnly: Story = {
  args: {
    access: {
      state: 'readOnly',
      reason: { kind: 'person', displayName: Redacted.make('Ada') },
    },
  },
  play: async ({ canvas }) => {
    await expect(
      canvas.getByRole('button', { name: 'Upload file' }),
    ).toHaveAccessibleDescription(
      'Ada is editing this protocol, so you can read it but not change it.',
    );
  },
};

/** The host cannot store files for now, and says why. */
export const ImportUnavailable: Story = {
  args: {
    access: { state: 'editing' },
    unavailable:
      'Files cannot be added because file storage has not been set up.',
  },
  play: async ({ canvas }) => {
    await expect(
      canvas.getByRole('button', { name: 'Upload file' }),
    ).toHaveAttribute('aria-disabled', 'true');
  },
};
