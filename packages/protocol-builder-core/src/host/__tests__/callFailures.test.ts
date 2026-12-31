import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { ProtocolNotFound } from '../../contract/errors.ts';
import {
  createCallFailureReporter,
  createReportLimit,
  errorTypeOf,
} from '../callFailures.ts';

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

it('names the kind of an error, and never repeats its message', () => {
  const named = new Error('the text of a question');
  named.name = 'PrismaClientKnownRequestError';
  expect(errorTypeOf(named)).toBe('PrismaClientKnownRequestError');
  expect(errorTypeOf(new TypeError('x'))).toBe('TypeError');
  expect(errorTypeOf(new ProtocolNotFound({ protocolId: 'p' }))).toBe(
    'ProtocolNotFound',
  );

  const quoting = new Error('x');
  quoting.name = 'the text of a question';
  for (const error of [quoting, 'the text of a question', null, undefined, {}])
    expect(errorTypeOf(error)).toBe('Error');
});

it('sends the procedure, the kind of the error and the duration, and nothing else', () => {
  const capture = vi.fn();
  createCallFailureReporter({ capture })('Submit', new Error('secret'), 12.6);
  expect(capture.mock.calls).toEqual([
    [
      'protocol_editor_call_failed',
      { procedure: 'Submit', error_type: 'Error', duration_ms: 13 },
    ],
  ]);
});

it('reports one error once, though two parts of a host see it', () => {
  const capture = vi.fn();
  const report = createCallFailureReporter({ capture });
  const error = new Error('x');
  report('Submit', error, 1);
  vi.advanceTimersByTime(120_000);
  report('Submit', error, 1);
  expect(capture).toHaveBeenCalledTimes(1);
});

it('reports a procedure that keeps failing in one way once a minute', () => {
  const capture = vi.fn();
  const report = createCallFailureReporter({ capture });
  report('WatchProtocol', new Error('x'), 1);
  report('WatchProtocol', new Error('x'), 1);
  report('WatchProtocol', new TypeError('x'), 1);
  report('Submit', new Error('x'), 1);
  expect(capture).toHaveBeenCalledTimes(3);
  vi.advanceTimersByTime(60_000);
  report('WatchProtocol', new Error('x'), 1);
  expect(capture).toHaveBeenCalledTimes(4);
});

it('limits the reports of reporters that share a limit', () => {
  const capture = vi.fn();
  const mayReport = createReportLimit();
  for (const report of [
    createCallFailureReporter({ capture, mayReport }),
    createCallFailureReporter({ capture, mayReport }),
  ])
    report('Submit', new Error('x'), 1);
  expect(capture).toHaveBeenCalledTimes(1);
});

it('leaves out an error that the host expects', () => {
  const capture = vi.fn();
  createCallFailureReporter({
    capture,
    isExpected: (error) => error instanceof TypeError,
  })('Submit', new TypeError('offline'), 1);
  expect(capture).not.toHaveBeenCalled();
});
