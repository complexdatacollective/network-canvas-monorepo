import type { Status } from './actions.ts';
import { call, parentHost } from './parentFrame.ts';

export async function enterDraftMode(): Promise<Status> {
  const { ctx } = parentHost();
  await fetch(ctx.urls.enterDraft, {
    method: 'POST',
    credentials: 'same-origin',
    body: new URLSearchParams({ redcap_csrf_token: ctx.csrf }),
  });
  const res = await call<{ status: Status }>('architect-apply');
  return res.status;
}
