import { describe, expect, it } from 'vitest';

import { CSP_DIRECTIVES } from '../../vite.renderer.config';

describe('production content security policy', () => {
  it('only permits scripts bundled with the app', () => {
    expect(CSP_DIRECTIVES).toContain("script-src 'self'");
  });

  it('permits fetching protocol asset object URLs', () => {
    expect(CSP_DIRECTIVES).toContain(
      "connect-src 'self' https://api.github.com https://api.mapbox.com https://events.mapbox.com https://ph-relay.networkcanvas.com https://community.networkcanvas.com https://feedback.networkcanvas.com blob:",
    );
  });

  it('permits framing this origin only, for the hosted Interviewer 8', () => {
    expect(
      CSP_DIRECTIVES.filter((directive) => directive.startsWith('frame-src')),
    ).toEqual(["frame-src 'self'"]);
  });
});
