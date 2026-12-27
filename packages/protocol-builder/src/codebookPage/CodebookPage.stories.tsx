import type { Meta, StoryObj } from '@storybook/react-vite';
import { Redacted } from 'effect';
import { type ComponentProps, useState } from 'react';
import { expect, waitFor, within } from 'storybook/test';

import DialogProvider from '@codaco/fresco-ui/dialogs/DialogProvider';
import { testId } from '@codaco/protocol-builder-core/testing/testId';

import type { EditorAccess } from '../host/editorHost.ts';
import { EditorHostProvider } from '../host/EditorHostProvider.tsx';
import { createMemoryEditorHost } from '../testing/memoryEditorHost.tsx';
import { fixtureProtocol } from '../testing/protocolFixture.ts';
import CodebookPage from './CodebookPage.tsx';

/** The fixture with many more node types, more than a menu has room for. */
const withManyTypes = () => {
  const protocol = fixtureProtocol();
  const [type] = Object.values(protocol.codebook.node ?? {});
  if (type === undefined) throw new Error('The fixture has no node type.');
  protocol.codebook.node = {
    ...protocol.codebook.node,
    ...Object.fromEntries(
      Array.from({ length: 18 }, (_, index) => [
        testId(`many types/${index}`),
        { ...type, name: `Type ${index + 1}` },
      ]),
    ),
  };
  return protocol;
};

type ExampleProps = Readonly<{
  access: EditorAccess;
  layout?: ComponentProps<typeof CodebookPage>['layout'];
  manyTypes?: boolean;
}>;

function CodebookPageExample({
  access,
  layout,
  manyTypes = false,
}: ExampleProps) {
  const [host] = useState(() =>
    createMemoryEditorHost({
      protocol: manyTypes ? withManyTypes() : fixtureProtocol(),
      access,
    }),
  );
  return (
    <DialogProvider>
      <EditorHostProvider host={host}>
        <main className="p-6">
          <CodebookPage undoScope="whileEditing" layout={layout} />
        </main>
      </EditorHostProvider>
    </DialogProvider>
  );
}

const meta = {
  title: 'Pages/Codebook',
  component: CodebookPageExample,
  parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof CodebookPageExample>;

export default meta;

type Story = StoryObj<typeof meta>;

/** An attribute opens in its row, and is saved there. */
export const Editing: Story = {
  args: { access: { state: 'editing' } },
  play: async ({ canvas, userEvent }) => {
    const [row] = canvas.getAllByRole('button', { name: /^Edit attribute / });
    if (row === undefined) throw new Error('The page has no attributes.');
    await userEvent.click(row);
    const name = await canvas.findByRole('textbox', { name: 'Attribute name' });
    await userEvent.clear(name);
    await userEvent.type(name, 'renamed_here');
    await userEvent.click(canvas.getByRole('button', { name: 'Save changes' }));
    await expect(
      await canvas.findByRole('button', {
        name: 'Edit attribute renamed_here',
      }),
    ).toBeVisible();
  },
};

/** What uses a type is listed, and each stage in the list is a link. */
export const Usage: Story = {
  args: { access: { state: 'editing' } },
  play: async ({ canvas, canvasElement, userEvent }) => {
    const [uses] = canvas.getAllByRole('button', { name: /^used in / });
    if (uses === undefined) throw new Error('Nothing is used.');
    await userEvent.click(uses);
    const list = within(
      await within(canvasElement.ownerDocument.body).findByRole('dialog', {
        name: 'Used in',
      }),
    );
    await waitFor(() => expect(list.getAllByRole('link')[0]).toBeVisible());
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
  play: async ({ canvas, canvasElement }) => {
    const create = canvas.getByRole('button', { name: 'Create node type' });
    create.focus();
    await expect(create).toHaveFocus();
    await expect(create).toHaveAttribute('aria-disabled', 'true');
    await expect(create).toHaveAccessibleDescription(
      'Ada is editing this protocol, so you can read it but not change it.',
    );
    await expect(
      await within(canvasElement.ownerDocument.body).findByRole('tooltip'),
    ).toHaveTextContent('Ada is editing this protocol');
  },
};

/**
 * For a host with a sidebar of its own: the filters are in a bar on top of the
 * table, and a menu moves to a section, however many there are.
 */
export const Toolbar: Story = {
  args: { access: { state: 'editing' }, layout: 'toolbar', manyTypes: true },
  play: async ({ canvas, canvasElement, userEvent }) => {
    await expect(
      canvas.queryByRole('navigation', { name: 'Codebook sections' }),
    ).not.toBeInTheDocument();
    await userEvent.click(
      canvas.getByRole('button', { name: 'Go to section' }),
    );
    const menu = within(
      await within(canvasElement.ownerDocument.body).findByRole('menu'),
    );
    await userEvent.click(menu.getByRole('menuitem', { name: /^Type 12\b/ }));
    const section = canvas.getByRole('button', { name: 'Type 12' });
    await waitFor(() => expect(section).toHaveFocus());
    // Under the toolbar and the column headings, which do not cover it.
    await waitFor(() => {
      const heading = canvas
        .getByRole('columnheader', { name: 'Attribute' })
        .getBoundingClientRect();
      const bar = canvas.getByRole('searchbox').getBoundingClientRect();
      const { top } = section.getBoundingClientRect();
      expect(heading.top).toBeGreaterThanOrEqual(bar.bottom);
      expect(top).toBeGreaterThanOrEqual(heading.bottom);
      expect(top).toBeLessThan(heading.bottom + 60);
    });
    // The rows are scrolled clear of the name line of the section being read.
    await waitFor(() => {
      const nameLine = section.closest('td')?.getBoundingClientRect().height;
      const published = section
        .closest('table')
        ?.style.getPropertyValue('--codebook-name-line-height');
      expect(Number.parseFloat(published ?? '')).toBeCloseTo(nameLine ?? 0, 0);
    });
  },
};
