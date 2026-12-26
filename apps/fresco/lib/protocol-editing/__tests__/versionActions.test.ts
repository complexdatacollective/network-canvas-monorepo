import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createAppIntl } from '@codaco/app-i18n/messages';
import { createEmptyProtocol } from '@codaco/protocol-builder-core/empty-protocol';
import { protocolSections } from '@codaco/protocol-builder-core/sections/protocol-sections';

import { createVersionActions } from '../versionActions';

const {
  readVersionForEditor,
  makeVersionLive,
  discardProtocolDraft,
  duplicateProtocol,
  editProtocolFromVersion,
} = vi.hoisted(() => ({
  readVersionForEditor: vi.fn(),
  makeVersionLive: vi.fn(),
  discardProtocolDraft: vi.fn(),
  duplicateProtocol: vi.fn(),
  editProtocolFromVersion: vi.fn(),
}));
vi.mock('~/actions/protocolEditing', () => ({ readVersionForEditor }));
vi.mock('~/actions/protocolVersions', () => ({ makeVersionLive }));
vi.mock('~/actions/createProtocol', () => ({ duplicateProtocol }));
vi.mock('~/actions/protocolDrafts', () => ({
  discardProtocolDraft,
  editProtocolFromVersion,
}));

const intl = createAppIntl({ locale: 'en' });
const fence = vi.fn<() => bigint | null>();
const settled = vi.fn<() => Promise<boolean>>();
const replaced = vi.fn(() => Promise.resolve());
const reportError = vi.fn();

const connect = () =>
  createVersionActions({
    lineageId: 'study',
    tabId: () => Promise.resolve('tab'),
    fence,
    settled,
    replaced,
    intl: () => intl,
    reportError,
  });

beforeEach(() => {
  vi.resetAllMocks();
  replaced.mockResolvedValue(undefined);
  fence.mockReturnValue(7n);
  settled.mockResolvedValue(true);
});

describe('reading a version', () => {
  it('reads it once, and again after a failure', async () => {
    const { read } = connect();
    readVersionForEditor.mockRejectedValueOnce(new Error('offline'));
    expect((await read('row-1')).error).toMatch(/did not answer/u);

    readVersionForEditor.mockResolvedValue({
      sections: Object.fromEntries(
        protocolSections(createEmptyProtocol({ name: 'Friends' })),
      ),
      apiKeyOrigins: [],
    });
    expect((await read('row-1')).data?.name).toBe('Friends');
    await read('row-1');
    expect(readVersionForEditor).toHaveBeenCalledTimes(2);
  });

  it('has nothing to show for an older schema', async () => {
    readVersionForEditor.mockResolvedValue({ sections: null });
    expect(await connect().read('row-1')).toEqual({ data: null, error: null });
  });
});

describe('editing from a version', () => {
  const edit = () =>
    connect().editFrom({ rowId: 'row-1', replaceChanges: false });

  it('shows the new draft before it answers', async () => {
    editProtocolFromVersion.mockResolvedValue({
      status: 'open',
      namesLost: true,
    });
    expect(await edit()).toEqual({
      data: { status: 'open', namesLost: true },
      error: null,
    });
    expect(replaced).toHaveBeenCalledOnce();
    expect(editProtocolFromVersion).toHaveBeenCalledWith(
      expect.objectContaining({
        lineageId: 'study',
        versionId: 'row-1',
        tabId: 'tab',
        replaceChanges: false,
      }),
    );
  });

  it('leaves a draft with changes', async () => {
    editProtocolFromVersion.mockResolvedValue({ status: 'hasChanges' });
    expect(await edit()).toEqual({
      data: { status: 'hasChanges' },
      error: null,
    });
    expect(replaced).not.toHaveBeenCalled();
  });

  it('waits until the last change is saved', async () => {
    settled.mockResolvedValue(false);
    expect((await edit()).error).toMatch(/not saved yet/u);
    expect(editProtocolFromVersion).not.toHaveBeenCalled();
  });

  it.each([
    [{ status: 'held', username: 'Ana Ruiz', isYou: false }, /^Ana Ruiz is/u],
    [{ status: 'held', username: 'Ana Ruiz', isYou: true }, /another tab/u],
    [{ status: 'unavailable' }, /could not be used/u],
  ])('says why it is not possible: %o', async (outcome, sentence) => {
    editProtocolFromVersion.mockResolvedValue(outcome);
    expect((await edit()).error).toMatch(sentence);
  });
});

describe('discarding the draft', () => {
  it('needs the lease', async () => {
    fence.mockReturnValue(null);
    expect((await connect().discard()).error).toMatch(/no longer editing/u);
    expect(discardProtocolDraft).not.toHaveBeenCalled();
  });

  it('waits until the last change is saved', async () => {
    settled.mockResolvedValue(false);
    expect((await connect().discard()).error).toMatch(/not saved yet/u);
    expect(discardProtocolDraft).not.toHaveBeenCalled();
  });

  it('shows the live version in its place', async () => {
    discardProtocolDraft.mockResolvedValue({ status: 'discarded' });
    expect((await connect().discard()).data).toBe('discarded');
    expect(discardProtocolDraft).toHaveBeenCalledWith(
      expect.objectContaining({ lineageId: 'study', tabId: 'tab', fence: 7n }),
    );
    expect(replaced).toHaveBeenCalledOnce();
  });

  it('has nothing to show when the protocol is deleted', async () => {
    discardProtocolDraft.mockResolvedValue({ status: 'deleted' });
    expect((await connect().discard()).data).toBe('deleted');
    expect(replaced).not.toHaveBeenCalled();
  });
});

it('says that a protocol of an older schema cannot be duplicated', async () => {
  duplicateProtocol.mockResolvedValue({ status: 'needsUpgrade' });
  expect((await connect().duplicate()).error).toMatch(/older schema/u);
});

it('gives the copy, and says that names are lost', async () => {
  duplicateProtocol.mockResolvedValue({
    status: 'created',
    lineageId: 'copy',
    name: 'Study (copy)',
    namesLost: true,
  });
  expect(await connect().duplicate()).toEqual({
    data: { lineageId: 'copy', namesLost: true },
    error: null,
  });
});

it('makes a version live', async () => {
  makeVersionLive.mockResolvedValue({ status: 'live', versionNumber: 2 });
  expect((await connect().makeLive('row-2')).error).toBeNull();
  expect(makeVersionLive).toHaveBeenCalledExactlyOnceWith({
    lineageId: 'study',
    versionId: 'row-2',
  });
});
