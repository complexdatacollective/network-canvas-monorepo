import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createProtocolLinks } from '../protocolLinks';

const at = (page: string) =>
  window.history.replaceState(null, '', `/dashboard/protocols/a/draft/${page}`);

describe('createProtocolLinks', () => {
  const router = { push: vi.fn(), replace: vi.fn() };
  const start = () =>
    createProtocolLinks({ lineageId: 'a', source: 'draft', router });

  beforeEach(() => {
    router.push.mockClear();
    router.replace.mockClear();
  });

  it('knows the place of an address that the router changed', () => {
    at('stages?stage=one');
    const { links, refresh } = start();
    const listener = vi.fn();
    links.current.subscribe(listener);
    const place = links.current.getSnapshot();
    expect(place).toEqual({ page: 'stages', stageId: 'one' });
    expect(links.current.getSnapshot()).toBe(place);

    at('codebook');
    refresh();
    expect(listener).toHaveBeenCalledOnce();
    expect(links.current.getSnapshot()).toEqual({ page: 'codebook' });
  });

  it('goes back from the table only when Languages opened it', () => {
    const back = vi.spyOn(window.history, 'back').mockReturnValue(undefined);
    at('languages');
    const { links, refresh } = start();
    links.navigate({ page: 'translations', missing: { kind: 'all' } });
    at('languages?table=open');
    refresh();
    links.leaveTranslations();
    expect(back).toHaveBeenCalledOnce();

    at('stages');
    refresh();
    links.navigate({ page: 'translations', missing: { kind: 'all' } });
    at('languages?table=open');
    refresh();
    links.leaveTranslations();
    expect(back).toHaveBeenCalledOnce();
    expect(router.replace).toHaveBeenCalledWith(
      '/dashboard/protocols/a/draft/languages',
    );
  });
});
