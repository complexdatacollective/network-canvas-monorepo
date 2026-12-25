import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { makeProtocol } from '@codaco/protocol-builder-core/testing/reviewFixtures';

import {
  createMemoryEditorHost,
  type MemoryEditorHostOptions,
} from '../../testing/memoryEditorHost.tsx';
import type { ReviewOutcome } from '../reviewServices.ts';
import { createReviewSession, type ReviewSession } from '../reviewSession.ts';
import { useReviewControl } from '../useReviewControl.ts';
import { FINDINGS, hostedService, recordOf } from './reviewHost.ts';

const wizard = vi.hoisted(() => ({ open: vi.fn() }));
vi.mock('../StartReviewWizard.tsx', () => ({
  useStartReviewWizard: () => wizard.open,
}));

const { service } = hostedService();
const request = vi.fn(service.request);

const sessions: ReviewSession[] = [];

const openControl = async (
  options: Partial<MemoryEditorHostOptions> = {},
  mayStart?: () => boolean,
) => {
  const session = createReviewSession(
    createMemoryEditorHost({
      protocol: makeProtocol(),
      review: {
        hosted: { ...service, request },
        settings: { writer: 'anthropic', ownModel: null },
      },
      ...options,
    }),
    { locale: () => 'en' },
  );
  sessions.push(session);
  await vi.waitFor(() => expect(session.getSnapshot().recordRead).toBe(true));
  const told = {
    onFailed: vi.fn(),
    onFinished: vi.fn(),
    onStartResult: vi.fn(),
  };
  const { result } = renderHook(() =>
    useReviewControl(session, { ...told, mayStart }),
  );
  return { session, control: result, ...told };
};

/** Leaves the next review running until its answer is given. */
const answerLater = () => {
  const answer = Promise.withResolvers<ReviewOutcome>();
  request.mockImplementationOnce(() => answer.promise);
  return answer.resolve;
};

beforeEach(() => {
  request.mockClear();
  wizard.open.mockReset().mockResolvedValue(true);
});

afterEach(() => {
  for (const session of sessions.splice(0)) session.dispose();
});

describe('the end of a run', () => {
  it('is told once, with the number of problems, when a new review was saved', async () => {
    const { session, onFinished, onFailed } = await openControl();

    await act(async () => {
      await session.start();
    });

    expect(onFinished.mock.calls).toEqual([[1]]);
    expect(onFailed).not.toHaveBeenCalled();
  });

  it('is told as a failure when no review was written', async () => {
    const { session, onFinished, onFailed } = await openControl();
    request.mockResolvedValueOnce({
      kind: 'error',
      code: 'service_unavailable',
      retryAt: null,
    });

    await act(async () => {
      await session.start();
    });

    expect(onFailed).toHaveBeenCalledTimes(1);
    expect(onFinished).not.toHaveBeenCalled();
  });

  it('is not told as finished when the earlier review was dismissed and the run cancelled', async () => {
    const protocol = makeProtocol();
    const { session, onFinished, onFailed } = await openControl({
      protocol,
      review: {
        hosted: { ...service, request },
        settings: { writer: 'anthropic', ownModel: null },
        record: recordOf(protocol, FINDINGS),
      },
    });
    expect(session.getSnapshot().summary).not.toBeNull();
    const answer = answerLater();

    let run: Promise<unknown> = Promise.resolve();
    act(() => {
      run = session.start();
    });
    await waitFor(() =>
      expect(session.getSnapshot().run.status).toBe('running'),
    );
    await act(async () => {
      expect(await session.dismiss()).toBe(true);
    });
    await act(async () => {
      session.cancel();
      answer({ kind: 'aborted' });
      await run;
    });

    expect(session.getSnapshot().run.status).toBe('idle');
    expect(onFinished).not.toHaveBeenCalled();
    expect(onFailed).not.toHaveBeenCalled();
  });
});

describe('asking for a review', () => {
  it('closes the panel without returning focus while the dialog is open, then opens it and starts', async () => {
    const { control, onStartResult } = await openControl();
    const completed = Promise.withResolvers<boolean>();
    wizard.open.mockReturnValueOnce(completed.promise);
    act(() => control.current.setOpen(true));

    let asked: Promise<void> = Promise.resolve();
    act(() => {
      asked = control.current.request({ preferOwnModel: true });
    });
    expect(control.current.open).toBe(false);
    expect(control.current.finalFocus()).toBe(false);
    expect(wizard.open).toHaveBeenCalledWith(expect.any(Function), {
      preferOwnModel: true,
    });
    expect(request).not.toHaveBeenCalled();

    await act(async () => {
      completed.resolve(true);
      await asked;
    });
    expect(control.current.open).toBe(true);
    expect(control.current.finalFocus()).toBe(true);
    expect(request).toHaveBeenCalledTimes(1);
    expect(onStartResult).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'completed' }),
    );
  });

  it('leaves the panel closed when the dialog was cancelled', async () => {
    const { control } = await openControl();
    wizard.open.mockResolvedValueOnce(false);

    await act(() => control.current.request());

    expect(control.current.open).toBe(false);
    expect(control.current.finalFocus()).toBe(true);
    expect(request).not.toHaveBeenCalled();
  });

  it('opens the panel and starts nothing when the app says that nothing can be sent', async () => {
    const { control } = await openControl({}, () => false);

    await act(() => control.current.request());

    expect(control.current.open).toBe(true);
    expect(request).not.toHaveBeenCalled();
  });

  it('returns focus to the button again once the panel was opened over an open dialog', async () => {
    const { control } = await openControl();
    wizard.open.mockReturnValueOnce(new Promise(() => {}));
    act(() => void control.current.request());

    act(() => control.current.setOpen(true));

    expect(control.current.finalFocus()).toBe(true);
  });
});
