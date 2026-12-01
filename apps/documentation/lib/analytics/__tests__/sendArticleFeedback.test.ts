import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { POSTHOG_API_KEY, POSTHOG_HOST } from '@codaco/shared-consts';

import pkg from '../../../package.json' with { type: 'json' };
import { sendArticleFeedback } from '../sendArticleFeedback';

const { production } = vi.hoisted(() => ({ production: { value: true } }));

vi.mock('../isProductionHost', () => ({
  isProductionHost: () => production.value,
}));

const fetchMock = vi.fn<typeof fetch>();

describe('sendArticleFeedback', () => {
  beforeEach(() => {
    production.value = true;
    fetchMock.mockReset();
    fetchMock.mockResolvedValue(new Response(null, { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('sends the response to the relay as an anonymous event, without an installation id', async () => {
    await sendArticleFeedback({ $survey_id: 'survey', doc_path: '/a' });

    expect(fetchMock).toHaveBeenCalledOnce();
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe(`${POSTHOG_HOST}/i/v0/e/`);
    expect(JSON.parse(init?.body as string)).toEqual({
      api_key: POSTHOG_API_KEY,
      event: 'survey sent',
      distinct_id: expect.any(String),
      properties: {
        app: 'Documentation',
        $app_name: 'Documentation',
        $app_version: pkg.version,
        host_version: pkg.version,
        $process_person_profile: false,
        $geoip_disable: true,
        $ip: '0.0.0.0',
        $survey_id: 'survey',
        doc_path: '/a',
      },
    });
  });

  it('rejects when the relay refuses the event', async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 500 }));

    await expect(sendArticleFeedback({})).rejects.toThrow();
  });

  it('sends nothing off the production site', async () => {
    production.value = false;

    await sendArticleFeedback({ $survey_id: 'survey' });

    expect(fetchMock).not.toHaveBeenCalled();
  });
});
