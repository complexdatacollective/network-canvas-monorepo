import { after, type NextRequest, NextResponse } from 'next/server';

import { ensureError } from '@codaco/shared-consts';
import {
  createCorsHeaders,
  requireApiTokenAuth,
} from '~/app/api/_helpers/auth';
import { createVersionedHandler } from '~/app/api/_helpers/versioning';
import { prisma } from '~/lib/db';
import { captureException, flushPostHog } from '~/lib/posthog-server';
import { groupByLineage, versionNumberOf } from '~/lib/protocol/lineage';
import { getAppSetting } from '~/queries/appSettings';

const corsHeaders = createCorsHeaders('GET, OPTIONS');

export function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: corsHeaders,
  });
}

async function v1(request: NextRequest) {
  try {
    const enabled = await getAppSetting('enableInterviewDataApi');
    if (!enabled) {
      return NextResponse.json(
        { error: 'Interview Data API is not enabled' },
        { status: 403, headers: corsHeaders },
      );
    }

    const authResult = await requireApiTokenAuth(request);
    if ('error' in authResult) {
      return NextResponse.json(
        { error: 'Authentication required. Provide a Bearer token.' },
        {
          status: 401,
          headers: { ...corsHeaders, 'WWW-Authenticate': 'Bearer' },
        },
      );
    }

    const rows = await prisma.protocol.findMany({
      select: {
        id: true,
        name: true,
        importedAt: true,
        lastModified: true,
        lineageId: true,
        versionNumber: true,
        liveSince: true,
        publishedAt: true,
      },
    });

    const protocols = groupByLineage(rows)
      .toSorted(
        (a, b) => b.live.importedAt.getTime() - a.live.importedAt.getTime(),
      )
      .map(({ lineageId, live, versions }) => ({
        id: lineageId,
        name: live.name,
        importedAt: live.importedAt,
        lastModified: live.lastModified,
        protocolVersion: versionNumberOf(live),
        versions: versions.map((version) => ({
          protocolVersion: versionNumberOf(version),
          // An imported protocol has been in use since its import.
          publishedAt: version.publishedAt ?? version.importedAt,
        })),
      }));

    return NextResponse.json(protocols, { headers: corsHeaders });
  } catch (e) {
    const error = ensureError(e);
    await captureException(error);
    after(async () => {
      await flushPostHog();
    });

    return NextResponse.json(
      { error: 'Failed to fetch protocols' },
      { status: 500, headers: corsHeaders },
    );
  }
}

const handlers = {
  v1: { GET: v1 },
};

export const GET = createVersionedHandler(handlers, 'GET');
