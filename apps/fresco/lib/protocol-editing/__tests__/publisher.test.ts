import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createAppIntl } from '@codaco/app-i18n/messages';
import { createEmptyProtocol } from '@codaco/protocol-builder-core/empty-protocol';
import { reviewPublication } from '~/actions/protocolVersions';

import { createPublisher } from '../publisher';

vi.mock('~/actions/protocolVersions', () => ({
  publishProtocol: vi.fn(),
  reviewPublication: vi.fn(),
}));

const publisher = createPublisher({
  lineageId: 'study',
  tabId: () => Promise.resolve('tab'),
  fence: () => 1n,
  protocol: () => createEmptyProtocol({ name: 'Study' }),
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

beforeEach(() => vi.clearAllMocks());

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
});
