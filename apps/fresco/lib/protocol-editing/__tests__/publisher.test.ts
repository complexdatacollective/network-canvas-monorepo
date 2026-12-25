import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createAppIntl } from '@codaco/app-i18n/messages';
import { createEmptyProtocol } from '@codaco/protocol-builder-core/empty-protocol';
import { publishProtocol, reviewPublication } from '~/actions/protocolVersions';

import { createPublisher } from '../publisher';

vi.mock('~/actions/protocolVersions', () => ({
  publishProtocol: vi.fn(),
  reviewPublication: vi.fn(),
}));

const readVersion = vi.fn();
const fence = vi.fn<() => bigint | null>();
const publisher = createPublisher({
  lineageId: 'study',
  tabId: () => Promise.resolve('tab'),
  fence,
  protocol: () => createEmptyProtocol({ name: 'Study' }),
  readVersion,
  intl: () => createAppIntl({ locale: 'en' }),
  reportError: vi.fn(),
});

const review = {
  sequence: 3n,
  nextVersion: 2,
  live: null,
  based: null,
  basedOnOlderThanLive: false,
  unchanged: false,
  issues: [],
  missingFiles: [],
  dataChanges: [],
  staying: [],
};

beforeEach(() => {
  vi.clearAllMocks();
  fence.mockReturnValue(1n);
});

describe('the data changes of a publication', () => {
  it('are nothing when the versions collect the same data', async () => {
    vi.mocked(reviewPublication).mockResolvedValue(review);
    expect(await publisher.review()).toMatchObject({
      data: { dataChanges: [] },
    });
  });

  it('are a warning when they are not known', async () => {
    vi.mocked(reviewPublication).mockResolvedValue({
      ...review,
      dataChanges: null,
    });
    expect(await publisher.review()).toMatchObject({
      data: {
        dataChanges: [expect.stringContaining('Fresco could not read')],
      },
    });
  });

  it('name a layout that the draft does not have', async () => {
    vi.mocked(reviewPublication).mockResolvedValue({
      ...review,
      dataChanges: [
        { kind: 'layoutRemoved', layoutId: 'circle', layoutName: 'Circle' },
      ],
    });
    expect(await publisher.review()).toMatchObject({
      data: { dataChanges: [expect.stringContaining('layout “Circle”')] },
    });
  });

  it('name the interview as the owner of its dynamic attributes', async () => {
    const attribute = {
      entity: 'interview',
      attributeId: 'season',
      attributeName: 'season',
    } as const;
    vi.mocked(reviewPublication).mockResolvedValue({
      ...review,
      dataChanges: [
        { kind: 'attributeRemoved', ...attribute },
        {
          kind: 'attributeTypeChanged',
          ...attribute,
          from: 'text',
          to: 'number',
        },
        { kind: 'optionRemoved', ...attribute, value: 'winter' },
      ],
    });
    expect((await publisher.review()).data?.dataChanges).toEqual([
      'New interviews will not include the attribute “season” of the interview.',
      'The attribute “season” of the interview will have a different attribute type in new interviews.',
      'The attribute “season” of the interview will not have the option “winter” in new interviews.',
    ]);
  });
});

describe('the changes of a publication', () => {
  const live = { versionId: 'row-1', versionNumber: 1 };

  it('are counted from the live version', async () => {
    readVersion.mockResolvedValue({
      data: createEmptyProtocol({ name: 'Friends' }),
      error: null,
    });
    vi.mocked(reviewPublication).mockResolvedValue({ ...review, live });

    const { data } = await publisher.review();

    expect(readVersion).toHaveBeenCalledExactlyOnceWith('row-1');
    expect(data?.liveVersion).toBe(1);
    expect(data?.changes).toContainEqual(
      expect.objectContaining({ before: 'Friends', after: 'Study' }),
    );
  });

  it('are not listed when the live version has an older schema', async () => {
    readVersion.mockResolvedValue({ data: null, error: null });
    vi.mocked(reviewPublication).mockResolvedValue({ ...review, live });
    expect((await publisher.review()).data?.changes).toBeNull();
  });
});

describe('a problem that blocks a publication', () => {
  it('leads to the page of the languages when it is in the interface text', async () => {
    vi.mocked(reviewPublication).mockResolvedValue({
      ...review,
      issues: [
        {
          code: 'custom',
          path: ['interfaceText', 'navigation', 'back', 'en'],
          message: 'A problem',
        },
      ],
    });
    expect((await publisher.review()).data?.issues).toEqual([
      expect.objectContaining({ place: { page: 'languages' } }),
    ]);
  });
});

describe('an answer to a publication that is lost', () => {
  it('is asked for again with the same request, and names the version that exists', async () => {
    vi.mocked(publishProtocol)
      .mockRejectedValueOnce(new Error('No answer'))
      .mockResolvedValueOnce({
        status: 'repeated',
        versionId: 'row-2',
        versionNumber: 2,
      });
    const input = { reviewedSequence: 3, note: 'A note', requestId: 'one' };

    expect((await publisher.confirm(input)).error).toBeTypeOf('string');
    expect(await publisher.confirm(input)).toEqual({
      data: { versionNumber: 2 },
      error: null,
    });

    const [first, second] = vi.mocked(publishProtocol).mock.calls;
    expect(second).toEqual(first);
    expect(first?.[0]).toMatchObject({ requestId: 'one', note: 'A note' });
  });
  it('is asked for again after the lease is lost', async () => {
    vi.mocked(publishProtocol)
      .mockRejectedValueOnce(new Error('No answer'))
      .mockResolvedValueOnce({
        status: 'repeated',
        versionId: 'row-2',
        versionNumber: 2,
      });
    const input = { reviewedSequence: 3, note: '', requestId: 'one' };
    await publisher.confirm(input);
    fence.mockReturnValue(null);

    expect(await publisher.confirm(input)).toEqual({
      data: { versionNumber: 2 },
      error: null,
    });
    const [first, second] = vi.mocked(publishProtocol).mock.calls;
    expect(second).toEqual(first);

    // Another request needs a lease.
    expect(await publisher.confirm({ ...input, requestId: 'two' })).toEqual({
      data: null,
      error: 'not-editor',
    });
    expect(publishProtocol).toHaveBeenCalledTimes(2);
  });
});

describe('a draft that is the same as a published version', () => {
  it('is reviewed again', async () => {
    vi.mocked(publishProtocol).mockResolvedValue({ status: 'unchanged' });
    expect(
      await publisher.confirm({
        reviewedSequence: 3,
        note: '',
        requestId: 'three',
      }),
    ).toEqual({ data: null, error: 'draft-changed' });
  });
});
