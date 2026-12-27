import { render, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

import { protocolPath } from '~/lib/protocol-editing/paths';

import DraftGone from '../DraftGone';

const { replace } = vi.hoisted(() => ({ replace: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace }) }));
vi.mock('../ProtocolLoading', () => ({ default: () => null }));

it('leads to the protocol without the redirect that Next would repeat', async () => {
  const home = protocolPath('study', 'v2', { page: 'overview' });
  render(<DraftGone home={home} />);
  await waitFor(() => expect(replace).toHaveBeenCalledWith(home));
});
