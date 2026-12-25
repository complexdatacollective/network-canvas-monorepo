import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import JSZip from 'jszip';
import { useState } from 'react';
import {
  expect,
  fn,
  mocked,
  screen,
  userEvent,
  waitFor,
  within,
} from 'storybook/test';

import { createMessageError, defineMessages } from '@codaco/app-i18n/messages';
import { Button } from '@codaco/fresco-ui/Button';
import { importNextVersion, inspectImport } from '~/actions/importProtocol';
import {
  checkDataFile,
  createUpgradedDraft,
  listDataFiles,
  previewUpgrade,
} from '~/actions/upgradeProtocol';
import { withFrescoLocale } from '~/i18n/withFrescoLocale';
import type { MigrationRefusal } from '~/lib/protocol-draft/migrateForEditing';

import { storyParameters } from '../testing/storyParameters';
import UpgradeDialog from './UpgradeDialog';

const example = defineMessages({
  file: {
    id: 'fresco.UpgradeDialog.story.file',
    defaultMessage:
      'A file that the protocol uses is missing. Add the file in Architect, then export the protocol again.',
    description: 'Example of a problem, used only in Storybook.',
  },
  other: {
    id: 'fresco.UpgradeDialog.story.other',
    defaultMessage:
      'Two attributes on “Person” are both named “support”. Rename one of them, then try again.',
    description: 'Example of a problem, used only in Storybook.',
  },
});

const longName =
  'Transnational support networks of families between Valparaíso, Marseille and Ho-Chi-Minh-Stadt (second wave, community sample)';

function WithButton({
  onCreated,
  name,
  isLive,
}: {
  onCreated: () => void;
  name: string;
  isLive: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <main className="p-8">
      <Button onClick={() => setOpen(true)}>Edit from this version</Button>
      <UpgradeDialog
        lineageId="health"
        name={name}
        fromVersion={{
          rowId: 'row-1',
          versionNumber: 1,
          isLive,
          interviews: { total: 126 },
        }}
        open={open}
        onOpenChange={setOpen}
        onCreated={onCreated}
      />
    </main>
  );
}

const openDialog = async (name: RegExp) => {
  await userEvent.click(
    screen.getByRole('button', { name: 'Edit from this version' }),
  );
  // The dialog first loads the messages of the protocol editor.
  return screen.findByRole('dialog', { name }, { timeout: 10_000 });
};

const meta = {
  title: 'Dashboard/Protocols/Upgrade dialog',
  component: WithButton,
  decorators: [withFrescoLocale],
  parameters: storyParameters,
  globals: { viewport: { value: 'wide' } },
  args: { onCreated: fn(), name: 'Health Study 2024', isLive: true },
  beforeEach: () => {
    mocked(listDataFiles).mockResolvedValue({
      status: 'ok',
      files: [
        { assetId: 'places', name: 'Neighbourhoods' },
        { assetId: 'people', name: 'People in the clinic' },
      ],
      storageReady: true,
    });
    mocked(checkDataFile).mockResolvedValue({ status: 'ok' });
    mocked(previewUpgrade).mockResolvedValue({
      status: 'needsMigration',
      preview: {
        stageChanges: [
          { kind: 'introduction', stage: 'People you know' },
          { kind: 'layouts', stage: 'Closeness and support', count: 2 },
          { kind: 'familyPedigree', stage: 'Your family' },
        ],
        optionValueChanges: [
          {
            owner: 'Person',
            attribute: 'contact_frequency',
            from: 'Weekly ',
            to: 'Weekly',
          },
          { owner: null, attribute: 'region', from: ' North', to: 'North' },
        ],
        dataFileAttributes: [
          {
            file: 'Neighbourhoods',
            type: 'Place',
            columns: ['district'],
          },
          {
            file: 'People in the clinic',
            type: 'Person',
            columns: ['site', 'age', 'preferred language at home'],
          },
        ],
      },
    });
    mocked(createUpgradedDraft).mockResolvedValue({ status: 'open' });
  },
} satisfies Meta<typeof WithButton>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Confirmation: Story = {
  play: async () => {
    const dialog = await openDialog(/^Upgrade/);
    await expect(
      within(dialog).getByRole('list', {
        name: 'Changes to the data that you collect',
      }),
    ).toBeVisible();
    await expect(createUpgradedDraft).not.toHaveBeenCalled();
  },
};

export const ConfirmationOnPhone: Story = {
  ...Confirmation,
  args: { name: longName, isLive: false },
  globals: { viewport: { value: 'phone' } },
};

export const NamesAreLost: Story = {
  beforeEach: () => {
    mocked(previewUpgrade).mockResolvedValue({
      status: 'needsMigration',
      preview: {
        stageChanges: [],
        optionValueChanges: [],
        dataFileAttributes: [],
      },
      namesLost: true,
    });
  },
  play: async () => {
    const dialog = await openDialog(/^Upgrade/);
    await expect(
      within(dialog).getByText(
        'The names of the resources could not be recovered',
      ),
    ).toBeVisible();
  },
};

export const LanguageIsRequired: Story = {
  play: async ({ args }) => {
    const dialog = await openDialog(/^Upgrade/);
    const language = within(dialog).getByRole('combobox', {
      name: 'Language of the protocol',
    });
    await expect(language).toHaveTextContent('Choose a language');
    await userEvent.click(
      within(dialog).getByRole('button', { name: 'Create the draft' }),
    );
    await waitFor(() => expect(language).toBeInvalid());
    await expect(createUpgradedDraft).not.toHaveBeenCalled();
    await expect(args.onCreated).not.toHaveBeenCalled();
  },
};

export const FocusReturns: Story = {
  play: async () => {
    const dialog = await openDialog(/^Upgrade/);
    await userEvent.click(
      within(dialog).getByRole('button', { name: 'Cancel' }),
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: 'Edit from this version' }),
      ).toHaveFocus(),
    );
  },
};

export const ReadingFiles: Story = {
  beforeEach: () => {
    mocked(checkDataFile).mockImplementation(({ assetId }) =>
      assetId === 'places'
        ? Promise.resolve({ status: 'ok' })
        : new Promise(() => {}),
    );
  },
  play: async () => {
    const dialog = await openDialog(/^Checking/);
    await within(dialog).findByText('1 of 2 data files read');
    await expect(within(dialog).getByText('Reading…')).toBeVisible();
  },
};

export const FileFailed: Story = {
  beforeEach: () => {
    mocked(checkDataFile).mockImplementation(async ({ assetId }) => ({
      status: assetId === 'people' ? 'failed' : 'ok',
    }));
  },
  play: async () => {
    const dialog = await openDialog(/^Checking/);
    await expect(
      await within(dialog).findByRole('button', {
        name: 'Try again: People in the clinic',
      }),
    ).toBeVisible();
    await expect(previewUpgrade).not.toHaveBeenCalled();
  },
};

export const FileFailedOnPhone: Story = {
  ...FileFailed,
  args: { name: longName },
  globals: { viewport: { value: 'phone' } },
};

export const CheckStopped: Story = {
  beforeEach: () => {
    mocked(listDataFiles).mockRejectedValue(new Error('offline'));
  },
  play: async () => {
    const dialog = await openDialog(/^Checking/);
    await expect(
      await within(dialog).findByRole('button', { name: 'Try again' }),
    ).toBeVisible();
  },
};

const refuse = (refusal: MigrationRefusal) => {
  mocked(previewUpgrade).mockResolvedValue({ status: 'refused', refusal });
};

const refused = (refusal: MigrationRefusal): Story => ({
  beforeEach: () => refuse(refusal),
  play: async () => {
    const dialog = await openDialog(/cannot be upgraded yet$/);
    await expect(
      within(dialog).getByRole('list', { name: 'What needs to be corrected' }),
    ).toBeVisible();
    for (const name of ['Download this version', 'Load a corrected file']) {
      await expect(within(dialog).getByRole('button', { name })).toBeEnabled();
    }
  },
});

export const RefusedForContent = refused({
  kind: 'content',
  problems: [
    {
      path: ['stages', 2, 'prompts', 0, 'text'],
      place: 'Stage “Closeness and support”, prompt 1',
      message: 'The prompt is empty.',
    },
    {
      path: ['stages', 5, 'items', 0, 'content'],
      place: 'Stage “Welcome”, item 1',
      message: 'The item has no content.',
    },
  ],
});

export const RefusedForContentOnPhone: Story = {
  ...RefusedForContent,
  args: { name: longName, isLive: false },
  globals: { viewport: { value: 'phone' } },
};

export const RefusedForFile = refused({
  kind: 'file',
  problem: {
    kind: 'missing',
    file: 'places.csv',
    place: { kind: 'stage', stage: 'People you know' },
  },
  message: createMessageError(example.file),
});

const otherReason: MigrationRefusal = {
  kind: 'other',
  message: createMessageError(example.other),
  reason: 'Duplicate attribute name "support" at codebook.node.person',
};

export const RefusedForOtherReason = refused(otherReason);

const correctedProtocol = {
  schemaVersion: 8,
  name: 'Health Study 2024',
  lastModified: '2026-09-05T00:00:00.000Z',
  assetManifest: {},
  codebook: { node: {}, edge: {}, ego: {} },
  stages: [
    {
      id: 'welcome',
      type: 'Information',
      label: 'Welcome',
      title: 'Welcome',
      items: [{ id: 'item', type: 'text', content: 'Hello' }],
    },
  ],
};

/** The question of the import replaces the refusal until it is answered. */
export const CorrectedFileNeedsLanguage: Story = {
  beforeEach: () => {
    refuse(otherReason);
    mocked(inspectImport).mockResolvedValue({
      status: 'new',
      filesToUpload: [],
    });
    mocked(importNextVersion).mockResolvedValue({
      status: 'needsMigration',
      preview: {
        stageChanges: [],
        optionValueChanges: [],
        dataFileAttributes: [],
      },
    });
  },
  play: async () => {
    const refusal = await openDialog(/cannot be upgraded yet$/);
    const chooser = refusal.querySelector<HTMLInputElement>('[type="file"]');
    if (!chooser) throw new Error('No input');
    const zip = new JSZip();
    zip.file('protocol.json', JSON.stringify(correctedProtocol));
    await userEvent.upload(
      chooser,
      new File(
        [await zip.generateAsync({ type: 'arraybuffer' })],
        'health-study-corrected.netcanvas',
      ),
    );
    const question = await screen.findByRole(
      'dialog',
      { name: 'Upgrade “health-study-corrected.netcanvas”' },
      { timeout: 10_000 },
    );
    await waitFor(() => expect(refusal).not.toBeInTheDocument());
    await waitFor(() =>
      expect(question).toContainElement(
        document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null,
      ),
    );
  },
};

export const CorrectedFileCancelled: Story = {
  ...CorrectedFileNeedsLanguage,
  play: async (context) => {
    await CorrectedFileNeedsLanguage.play?.(context);
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    const refusal = await screen.findByRole('dialog', {
      name: /cannot be upgraded yet$/,
    });
    const [close] = within(refusal).getAllByRole('button', { name: 'Close' });
    if (!close) throw new Error('No button');
    await userEvent.click(close);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: 'Edit from this version' }),
      ).toHaveFocus(),
    );
  },
};
