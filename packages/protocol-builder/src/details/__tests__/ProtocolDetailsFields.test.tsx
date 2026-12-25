import { act, fireEvent, render, screen } from '@testing-library/react';
import { Redacted } from 'effect';
import { describe, expect, it, vi } from 'vitest';

import type { CurrentProtocol } from '@codaco/protocol-validation';

import type { EditorAccess } from '../../host/editorHost.ts';
import { EditorHostProvider } from '../../host/EditorHostProvider.tsx';
import { createNestedDraftRegistry } from '../../stagePage/nestedDrafts.ts';
import {
  createMemoryEditorHost,
  type MemoryEditorHost,
} from '../../testing/memoryEditorHost.tsx';
import { ProtocolDetailsFields } from '../ProtocolDetailsCard.tsx';

const FAMILY = '🧑‍🤝‍🧑';

const protocol: CurrentProtocol = {
  name: 'Original protocol',
  description: 'Original description',
  schemaVersion: 9,
  localization: { defaultLocale: 'en', locales: ['en'] },
  stages: [],
  codebook: { node: {}, edge: {}, ego: {} },
  assetManifest: {},
};

const open = ({
  name = protocol.name,
  access,
  edit,
}: {
  name?: string;
  access?: EditorAccess;
  edit?: MemoryEditorHost['edit'];
} = {}) => {
  const memory = createMemoryEditorHost({
    protocol: { ...protocol, name },
    access,
  });
  const host = edit === undefined ? memory : { ...memory, edit };
  const registry = createNestedDraftRegistry();
  render(
    <EditorHostProvider host={host} nestedDrafts={registry}>
      <ProtocolDetailsFields />
    </EditorHostProvider>,
  );
  return {
    host,
    isUnsaved: registry.hasDirty,
    discard: () => act(registry.discardAll),
  };
};

const nameField = () => screen.getByRole('textbox', { name: /Protocol name/ });
const descriptionField = () =>
  screen.getByRole('textbox', { name: /Description/ });
const type = (field: HTMLElement, value: string) =>
  fireEvent.change(field, { target: { value } });

describe('the fields for the name and description of a protocol', () => {
  it('save each value once, when its field loses the focus', () => {
    const { host } = open();

    type(nameField(), '  Renamed  ');
    expect(host.operations).toEqual([]);
    fireEvent.blur(nameField());
    fireEvent.blur(nameField());
    type(descriptionField(), 'Another description');
    fireEvent.blur(descriptionField());

    expect(nameField()).toHaveValue('Renamed');
    expect(host.operations).toEqual([
      { type: 'setDetails', name: 'Renamed' },
      { type: 'setDetails', description: 'Another description' },
    ]);
  });

  it('save nothing when a field is entered and left', () => {
    const { host } = open();
    fireEvent.blur(nameField());
    fireEvent.blur(descriptionField());
    expect(host.operations).toEqual([]);
  });

  it('save the name when Enter is pressed', () => {
    const { host } = open();
    nameField().focus();
    type(nameField(), 'Renamed');
    fireEvent.keyDown(nameField(), { key: 'Enter' });
    expect(host.operations).toEqual([{ type: 'setDetails', name: 'Renamed' }]);
  });

  it('accept a name of 100 characters as a person counts them, and refuse a longer one', () => {
    const { host } = open();

    type(nameField(), FAMILY.repeat(101));
    fireEvent.blur(nameField());
    expect(host.operations).toEqual([]);
    expect(nameField()).toHaveAccessibleDescription(
      /Protocol names are limited to 100 characters\./,
    );

    type(nameField(), FAMILY.repeat(100));
    fireEvent.blur(nameField());
    expect(host.operations).toEqual([
      { type: 'setDetails', name: FAMILY.repeat(100) },
    ]);
    expect(nameField()).not.toHaveAccessibleDescription(/limited/);
  });

  it('let a stored name that is too long become shorter', () => {
    const { host } = open({ name: 'A'.repeat(342) });
    type(nameField(), 'A'.repeat(200));
    fireEvent.blur(nameField());
    expect(host.operations).toEqual([
      { type: 'setDetails', name: 'A'.repeat(200) },
    ]);
  });

  it('refuse an empty name, and say so', () => {
    const { host, isUnsaved } = open();

    type(nameField(), '   ');
    fireEvent.blur(nameField());

    expect(host.operations).toEqual([]);
    expect(nameField()).toHaveAccessibleDescription(
      /Protocol name is required/,
    );
    expect(isUnsaved()).toBe(true);
  });

  it('report what is typed as unsaved until it is saved, and can discard it', () => {
    const { isUnsaved, discard } = open();
    expect(isUnsaved()).toBe(false);

    type(descriptionField(), 'Half a sent');
    expect(isUnsaved()).toBe(true);
    fireEvent.blur(descriptionField());
    expect(isUnsaved()).toBe(false);

    type(nameField(), '');
    fireEvent.blur(nameField());
    discard();
    expect(nameField()).toHaveValue('Original protocol');
    expect(nameField()).not.toHaveAccessibleDescription(/required/);
    expect(isUnsaved()).toBe(false);
  });

  it('keep what was typed when it could not be saved, and say why', async () => {
    const { isUnsaved } = open({
      edit: vi.fn(async () => ({ status: 'failed', retryable: true }) as const),
    });
    type(nameField(), 'Renamed');
    fireEvent.blur(nameField());

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Nothing was saved, because something went wrong. Try again.',
    );
    expect(nameField()).toHaveValue('Renamed');
    expect(isUnsaved()).toBe(true);
  });

  it('withdraw a failed save when the person changes the value or discards it', async () => {
    const withdraw = vi.fn();
    const { discard } = open({
      edit: vi.fn(
        async () => ({ status: 'failed', retryable: true, withdraw }) as const,
      ),
    });
    const fail = async (value: string) => {
      type(nameField(), value);
      fireEvent.blur(nameField());
      await screen.findByRole('alert');
      expect(withdraw).not.toHaveBeenCalled();
    };

    await fail('Renamed');
    type(nameField(), 'Original protocol');
    fireEvent.blur(nameField());
    expect(withdraw).toHaveBeenCalledOnce();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();

    withdraw.mockClear();
    await fail('Renamed');
    discard();
    expect(withdraw).toHaveBeenCalledOnce();
  });

  it('withdraw a save that fails after the person has discarded the value', async () => {
    const withdraw = vi.fn();
    let fail = () => {};
    const { discard } = open({
      edit: () =>
        new Promise((resolve) => {
          fail = () => resolve({ status: 'failed', retryable: true, withdraw });
        }),
    });
    type(nameField(), 'Renamed');
    fireEvent.blur(nameField());
    discard();
    await act(async () => fail());
    expect(withdraw).toHaveBeenCalledOnce();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(nameField()).toHaveValue('Original protocol');
  });

  it('withdraw a save that failed after the person had typed the stored value again', async () => {
    const withdraw = vi.fn();
    let fail = () => {};
    open({
      edit: () =>
        new Promise((resolve) => {
          fail = () => resolve({ status: 'failed', retryable: true, withdraw });
        }),
    });
    type(nameField(), 'Renamed');
    fireEvent.blur(nameField());
    type(nameField(), 'Original protocol');
    await act(async () => fail());
    fireEvent.blur(nameField());
    expect(withdraw).toHaveBeenCalledOnce();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('show a change that was made elsewhere, such as an undo', async () => {
    const { host } = open();
    type(nameField(), 'Renamed');
    fireEvent.blur(nameField());
    await act(async () => {
      await host.edit({ type: 'setDetails', name: 'Original protocol' });
    });
    expect(nameField()).toHaveValue('Original protocol');
  });

  it('can only be read while another person edits', () => {
    const { host, isUnsaved } = open({
      access: {
        state: 'readOnly',
        reason: { kind: 'person', displayName: Redacted.make('Ada') },
      },
    });
    expect(nameField()).toHaveAttribute('readonly');
    expect(descriptionField()).toHaveAttribute('readonly');
    type(nameField(), 'Renamed');
    fireEvent.blur(nameField());
    expect(nameField()).toHaveValue('Original protocol');
    expect(host.operations).toEqual([]);
    expect(isUnsaved()).toBe(false);
  });
});
