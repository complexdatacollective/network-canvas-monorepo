import { after, NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod/mini';

import { createInterview } from '~/actions/interviews';
import { env } from '~/env';
import { getLimitedInterviewId } from '~/lib/limitInterviewsCookie';
import { captureEvent, flushPostHog } from '~/lib/posthog-server';
import { resolveLiveVersion } from '~/lib/protocol/liveVersion';
import { interviewPath } from '~/lib/schema-8/version';
import { getAppSetting } from '~/queries/appSettings';

// The body may be empty (`null`), but a participant identifier that is present
// must be text.
const postBodySchema = z.nullish(
  z.object({ participantIdentifier: z.optional(z.string()) }),
);

const handler = async (
  req: NextRequest,
  { params }: { params: Promise<{ protocolId: string }> },
) => {
  const { protocolId } = await params;

  // when deployed via docker `req.url` and `req.nextUrl`
  // shows Docker Container ID instead of real host
  // issue: https://github.com/vercel/next.js/issues/65568
  // workaround: use `env.PUBLIC_URL` to get the correct url
  const url = new URL(env.PUBLIC_URL ?? req.nextUrl.clone());

  // If no protocol ID is provided, redirect to the error page.
  if (!protocolId || protocolId === 'undefined') {
    url.pathname = '/onboard/error';
    return NextResponse.redirect(url);
  }

  const limitInterviews = await getAppSetting('limitInterviews');

  // When limitInterviews is enabled, a browser that has already finished an
  // interview of this protocol is sent back to that interview, which shows its
  // completed state, instead of starting another.
  if (limitInterviews) {
    const live = await resolveLiveVersion(protocolId);
    const limitedInterviewId =
      live && (await getLimitedInterviewId(live.lineageId));

    if (limitedInterviewId) {
      url.pathname = `/interview/${limitedInterviewId}`;
      return NextResponse.redirect(url, {
        headers: {
          'Cache-Control': 'no-cache, no-store, must-revalidate',
        },
      });
    }
  }

  let participantIdentifier: string | undefined;

  // If the request is a POST, check the request body for a participant identifier.
  // Otherwise, check the searchParams for a participant identifier.
  if (req.method === 'POST') {
    const postData = postBodySchema.safeParse(await req.json());
    if (!postData.success) {
      url.pathname = '/onboard/error';
      return NextResponse.redirect(url);
    }
    participantIdentifier = postData.data?.participantIdentifier;
  } else {
    const searchParams = req.nextUrl.searchParams;
    participantIdentifier =
      searchParams.get('participantIdentifier') ?? undefined;
  }

  // Create a new interview given the protocolId and participantId
  const result = await createInterview({
    participantIdentifier,
    protocolId,
  });

  if (result.errorType) {
    // The protocol id comes from the URL, so a link to a protocol that has been
    // deleted (or was never valid) is a routine outcome rather than a fault in
    // this deployment. Explain it to the participant without reporting an error.
    if (result.errorType === 'no-protocol') {
      url.pathname = '/onboard/invalid-link';
      return NextResponse.redirect(url);
    }

    after(async () => {
      await captureEvent('Error', {
        name: result.error,
        message: 'Failed to create interview',
        path: '/onboard/[protocolId]/route.ts',
      });
      await flushPostHog();
    });

    if (result.errorType === 'no-anonymous-recruitment') {
      url.pathname = '/onboard/no-anonymous-recruitment';
      return NextResponse.redirect(url);
    }

    url.pathname = '/onboard/error';
    return NextResponse.redirect(url);
  }

  // Note: the interview id is the unauthenticated access capability for the
  // participant flow, so it must never be written to logs (where it could leak
  // and let a third party read or tamper with the interview).
  //
  // The start is reported to analytics by `createInterview`, through the
  // activity feed, so nothing is captured here.

  // Redirect to the interview
  // Explicitly disable caching to prevent Netlify from caching this redirect
  // (Netlify adds max-age=86400 by default, causing all users to get the same interview)
  // See: https://github.com/opennextjs/opennextjs-netlify/issues/3460
  url.pathname = interviewPath(result.createdInterviewId, result.schemaVersion);
  return NextResponse.redirect(url, {
    headers: {
      'Cache-Control': 'no-cache, no-store, must-revalidate',
    },
  });
};

export { handler as GET, handler as POST };
