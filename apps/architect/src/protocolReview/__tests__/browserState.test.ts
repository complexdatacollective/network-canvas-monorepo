import { afterEach, describe, expect, it, vi } from 'vitest';

import { effectiveQuota } from '@codaco/protocol-builder-core/review/contract';
import { OWN_MODEL } from '@codaco/protocol-builder-core/review/ownModel';
import {
  PROTOCOL_REVIEW_INSTALLATION_ID_KEY,
  PROTOCOL_REVIEW_OWN_MODEL_KEY,
  PROTOCOL_REVIEW_PROVIDER_KEY,
  PROTOCOL_REVIEW_QUOTA_KEY,
} from '~/utils/storageNames';

import {
  getReviewInstallationId,
  readStoredOwnModel,
  readStoredProvider,
  readStoredQuota,
  writeStoredOwnModel,
  writeStoredProvider,
  writeStoredQuota,
} from '../browserState';

const ANALYTICS_ID_KEY = 'network-canvas-architect-installation-id';

afterEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
});

describe('installation id', () => {
  it('mints a random UUID once and keeps it', () => {
    const id = getReviewInstallationId();
    expect(id).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u,
    );
    expect(getReviewInstallationId()).toBe(id);
    expect(localStorage.getItem(PROTOCOL_REVIEW_INSTALLATION_ID_KEY)).toBe(id);
  });

  it('is never the analytics installation id', () => {
    localStorage.setItem(
      ANALYTICS_ID_KEY,
      '11111111-1111-4111-8111-111111111111',
    );
    expect(getReviewInstallationId()).not.toBe(
      '11111111-1111-4111-8111-111111111111',
    );
  });

  it('still answers, for the session, when localStorage refuses', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('denied', 'SecurityError');
    });
    const id = getReviewInstallationId();
    expect(getReviewInstallationId()).toBe(id);
  });
});

describe('quota', () => {
  const quota = {
    limit: 5,
    remaining: 0,
    resetsAt: '2026-11-11T12:00:00.000Z',
  };

  it('is remembered per browser', () => {
    expect(readStoredQuota()).toBeNull();
    writeStoredQuota(quota);
    expect(readStoredQuota()).toEqual(quota);
  });

  it('ignores a stored value that is not a quota', () => {
    localStorage.setItem(PROTOCOL_REVIEW_QUOTA_KEY, '{"limit":"many"}');
    expect(readStoredQuota()).toBeNull();
    localStorage.setItem(PROTOCOL_REVIEW_QUOTA_KEY, 'not json');
    expect(readStoredQuota()).toBeNull();
  });

  it('reads as full once its reset has passed', () => {
    const before = Date.parse(quota.resetsAt) - 1;
    expect(effectiveQuota(quota, before)).toEqual(quota);
    expect(effectiveQuota(quota, Date.parse(quota.resetsAt))).toEqual({
      ...quota,
      remaining: 5,
    });
    expect(effectiveQuota(null, before)).toBeNull();
  });
});

describe('provider', () => {
  it('is Anthropic until this browser chooses, and remembered once it has', () => {
    expect(readStoredProvider()).toBe('anthropic');
    writeStoredProvider('openai');
    expect(localStorage.getItem(PROTOCOL_REVIEW_PROVIDER_KEY)).toBe('openai');
    expect(readStoredProvider()).toBe('openai');
  });

  it('ignores a stored value that is not a provider', () => {
    localStorage.setItem(PROTOCOL_REVIEW_PROVIDER_KEY, 'someone-else');
    expect(readStoredProvider()).toBe('anthropic');
  });

  it('keeps the choice for this session when localStorage refuses', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('denied', 'SecurityError');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('denied', 'SecurityError');
    });
    expect(() => writeStoredProvider('openai')).not.toThrow();
    expect(readStoredProvider()).toBe('openai');

    vi.restoreAllMocks();
    writeStoredProvider('anthropic');
    expect(readStoredProvider()).toBe('anthropic');
  });
});

describe('the researcher’s own model', () => {
  it('keeps no endpoint until one is saved, then the one saved', () => {
    expect(readStoredOwnModel()).toBeNull();
    const settings = {
      address: 'https://models.example.edu/v1',
      model: 'llama',
      apiKey: 'secret',
    };
    writeStoredOwnModel(settings);
    expect(readStoredOwnModel()).toEqual(settings);
  });

  it.each(['not json', '{"address":"http://example.com","model":"m"}', '[]'])(
    'reads %s as no endpoint',
    (stored) => {
      localStorage.setItem(PROTOCOL_REVIEW_OWN_MODEL_KEY, stored);
      expect(readStoredOwnModel()).toBeNull();
    },
  );

  it('remembers the researcher’s own model as the choice', () => {
    writeStoredProvider(OWN_MODEL);
    expect(readStoredProvider()).toBe(OWN_MODEL);
  });

  it('keeps what was saved for this session when storage refuses', () => {
    const stored = {
      address: 'https://old.example.edu/v1',
      model: 'old',
      apiKey: 'old-secret',
    };
    writeStoredOwnModel(stored);
    writeStoredProvider(OWN_MODEL);
    const setItem = vi
      .spyOn(Storage.prototype, 'setItem')
      .mockImplementation(() => {
        throw new Error('refused');
      });
    const settings = {
      address: 'http://localhost:11434/v1',
      model: 'llama',
      apiKey: '',
    };
    expect(() => writeStoredOwnModel(settings)).not.toThrow();
    expect(() => writeStoredProvider('anthropic')).not.toThrow();
    expect(readStoredOwnModel()).toEqual(settings);
    expect(readStoredProvider()).toBe('anthropic');

    setItem.mockRestore();
    writeStoredOwnModel(stored);
    writeStoredProvider(OWN_MODEL);
    expect(readStoredOwnModel()).toEqual(stored);
    expect(readStoredProvider()).toBe(OWN_MODEL);
  });
});
