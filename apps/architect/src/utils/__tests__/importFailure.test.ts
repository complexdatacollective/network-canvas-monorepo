import { describe, expect, it } from 'vitest';

import { MalformedNetcanvasError } from '@codaco/protocol-validation';

import { describeImportFailure, getImportFailureKind } from '../importFailure';

const quota = new DOMException('exceeded', 'QuotaExceededError');
const damaged = new MalformedNetcanvasError('not-an-archive', 'unreadable', {
  cause: quota,
});

describe('describeImportFailure', () => {
  it('names storage, not the file, when the device cannot keep the protocol', () => {
    expect(describeImportFailure(quota, 'protocol').message).toBe(
      'Architect could not save this protocol on this device. Your device may be out of space, or your browser may be blocking storage — which is common in a private window.',
    );
  });

  it('names the file when the file is at fault', () => {
    expect(describeImportFailure(damaged, 'protocol').message).toContain(
      'Network Canvas protocol',
    );
  });

  it('names Architect when nothing more specific is known', () => {
    const boom = new Error('boom');
    expect(describeImportFailure(boom, 'protocol').message).toBe(
      'Architect could not open this protocol.',
    );
    expect(describeImportFailure(boom, 'template').message).toBe(
      'Architect could not open this template.',
    );
  });
});

describe('getImportFailureKind', () => {
  it('tells the device, the file and a fault of Architect apart', () => {
    expect(getImportFailureKind(quota)).toBe('storageUnavailable');
    expect(getImportFailureKind(damaged)).toBe('notArchive');
    expect(getImportFailureKind(new Error('boom'))).toBeNull();
  });
});
