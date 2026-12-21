import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('~/lib/auth/AuthContext', () => ({
  useAuth: () => ({ mode: 'none', lock: vi.fn() }),
}));

vi.mock('~/components/ViewSwitcher', () => ({ ViewSwitcher: () => null }));

vi.mock('~/i18n/InterviewerLocaleSwitcher', () => ({ default: () => null }));

// The dialog has its own tests; these cover where its post goes. The
// stand-in sends what is typed.
vi.mock('@codaco/fresco-ui/navigation/FeedbackDialog', async () => {
  const { useState } = await import('react');
  return {
    default: function FeedbackDialog({
      onSubmit,
    }: {
      onSubmit: (feedback: { title: string; body: string }) => unknown;
    }) {
      const [text, setText] = useState('');
      return (
        <>
          <textarea
            aria-label="Your feedback"
            value={text}
            onChange={(event) => setText(event.target.value)}
          />
          <button
            type="button"
            onClick={() => void onSubmit({ title: 'Resume pill', body: text })}
          >
            Post anonymously
          </button>
        </>
      );
    },
  };
});

import { TopActionBar } from '../TopActionBar';

const fetchMock = vi.fn<typeof fetch>(() =>
  Promise.resolve(Response.json({ url: null }, { status: 201 })),
);

describe('TopActionBar feedback', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('posts feedback through the community feedback Worker', async () => {
    const user = userEvent.setup();
    render(<TopActionBar onOpenSettings={vi.fn()} />);
    await user.type(
      screen.getByRole('textbox', { name: 'Your feedback' }),
      'Show the case ID on the resume pill.',
    );
    await user.click(screen.getByRole('button', { name: 'Post anonymously' }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledOnce());
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe('https://feedback.networkcanvas.com');
    expect(init?.method).toBe('POST');
    expect(init?.body).toBe(
      JSON.stringify({
        title: 'Resume pill',
        body: 'Show the case ID on the resume pill.',
      }),
    );
  });
});
