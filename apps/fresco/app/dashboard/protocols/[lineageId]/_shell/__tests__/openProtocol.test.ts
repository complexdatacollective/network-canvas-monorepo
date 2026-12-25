import { beforeEach, describe, expect, it, vi } from 'vitest';

import type {
  ProtocolSummary,
  VersionSummary,
} from '~/lib/protocol-editing/viewModels';

import { homeOf, readProtocol, requireSource } from '../openProtocol';

const { getProtocolSummary, order } = vi.hoisted(() => ({
  getProtocolSummary: vi.fn(),
  order: { calls: Array<string>() },
}));
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NOT_FOUND');
  },
  redirect: (to: string) => {
    throw new Error(`REDIRECT ${to}`);
  },
}));
vi.mock('~/lib/auth/guards', () => ({
  requirePageAuth: () => {
    order.calls.push('auth');
    return Promise.resolve();
  },
}));
vi.mock('~/queries/appSettings', () => ({
  requireAppNotExpired: () => {
    order.calls.push('expiry');
    return Promise.resolve();
  },
}));
vi.mock('~/queries/protocolSummary', () => ({ getProtocolSummary }));

const none = { total: 0, completed: 0, inProgress: 0, notExported: 0 };
const version = (versionNumber: number, isLive: boolean): VersionSummary => ({
  rowId: `row-${versionNumber}`,
  versionNumber,
  schemaVersion: 9,
  publishedAt: null,
  publishedBy: null,
  note: null,
  isLive,
  stageCount: 0,
  interviews: none,
});
const published: ProtocolSummary = {
  lineageId: 'a',
  name: 'Study',
  description: null,
  live: version(2, true),
  versionCount: 3,
  versions: [version(3, false), version(2, true), version(1, false)],
  draft: null,
  interviews: none,
  lastInterviewAt: null,
};
const drafted: ProtocolSummary = {
  ...published,
  draft: {
    basedOnVersion: 3,
    sequence: 1,
    changedSincePublish: 1,
    lastEditedAt: '2026-01-01T00:00:00.000Z',
    lastEditedBy: null,
    editor: null,
  },
};

beforeEach(() => {
  order.calls = [];
  getProtocolSummary.mockReset();
});

describe('readProtocol', () => {
  it('reads nothing before it knows that the person may read it', async () => {
    getProtocolSummary.mockImplementation(() => {
      order.calls.push('read');
      return Promise.resolve(published);
    });
    await expect(readProtocol('a')).resolves.toBe(published);
    expect(order.calls).toEqual(['expiry', 'auth', 'read']);
  });

  it('is not found for an unknown id', async () => {
    getProtocolSummary.mockResolvedValue(null);
    await expect(readProtocol('other')).rejects.toThrow('NOT_FOUND');
  });
});

describe('requireSource', () => {
  it('accepts the draft and the versions that exist', () => {
    expect(requireSource(drafted, 'draft')).toBe('draft');
    expect(requireSource(drafted, 'v1')).toBe('v1');
  });

  it('leads to the live version when the draft was discarded', () => {
    expect(() => requireSource(published, 'draft')).toThrow(
      'REDIRECT /dashboard/protocols/a/v2/overview',
    );
  });

  it.each([
    ['a version that does not exist', drafted, 'v4'],
    ['anything else', drafted, 'latest'],
  ])('is not found for %s', (_, summary, source) => {
    expect(() => requireSource(summary, source)).toThrow('NOT_FOUND');
  });
});

describe('homeOf', () => {
  it('is the draft when there is one', () => {
    expect(homeOf(drafted)).toBe('/dashboard/protocols/a/draft/stages');
  });

  it('is the live version, not the newest one, without a draft', () => {
    expect(homeOf(published)).toBe('/dashboard/protocols/a/v2/stages');
  });
});
