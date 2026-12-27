import { after, type NextRequest, NextResponse } from 'next/server';

import { ensureError } from '@codaco/shared-consts';
import {
  createCorsHeaders,
  requireApiTokenAuth,
} from '~/app/api/_helpers/auth';
import { createVersionedHandler } from '~/app/api/_helpers/versioning';
import { prisma } from '~/lib/db';
import { type Prisma } from '~/lib/db/generated/client';
import { captureException, flushPostHog } from '~/lib/posthog-server';
import {
  lineageIdOf,
  lineageWhere,
  versionNumberOf,
} from '~/lib/protocol/lineage';
import { resolveLiveVersion } from '~/lib/protocol/liveVersion';
import { getAppSetting } from '~/queries/appSettings';

const corsHeaders = createCorsHeaders('GET, OPTIONS');

export function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: corsHeaders,
  });
}

// At most nine digits, so that the column's integer type can always hold it.
const VERSION_NUMBER = /^[1-9]\d{0,8}$/;

async function v1(request: NextRequest) {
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
      { status: 401, headers: corsHeaders },
    );
  }

  try {
    const { searchParams } = request.nextUrl;
    const page = Math.max(1, Number(searchParams.get('page') ?? '1'));
    const perPage = Math.min(
      100,
      Math.max(1, Number(searchParams.get('perPage') ?? '10')),
    );
    const protocolId = searchParams.get('protocolId');
    const protocolVersion = searchParams.get('protocolVersion');
    const participantId = searchParams.get('participantId');
    const status = searchParams.get('status');

    const where: Prisma.InterviewWhereInput = {};

    if (protocolVersion !== null && !VERSION_NUMBER.test(protocolVersion)) {
      return NextResponse.json(
        { error: 'protocolVersion must be a positive integer' },
        { status: 400, headers: corsHeaders },
      );
    }

    const protocolConditions: Prisma.ProtocolWhereInput[] = [];

    if (protocolId) {
      // The id of any version selects the protocol with all its versions.
      const live = await resolveLiveVersion(protocolId);
      protocolConditions.push(lineageWhere(live?.lineageId ?? protocolId));
    }

    if (protocolVersion !== null) {
      const versionNumber = Number(protocolVersion);
      protocolConditions.push(
        versionNumber === 1
          ? { OR: [{ versionNumber }, { versionNumber: null }] }
          : { versionNumber },
      );
    }

    if (protocolConditions.length > 0) {
      where.protocol = { AND: protocolConditions };
    }

    if (participantId) {
      where.participantId = participantId;
    }

    if (status === 'completed') {
      where.finishTime = { not: null };
    } else if (status === 'in-progress') {
      where.finishTime = null;
    }

    const [interviews, total] = await Promise.all([
      prisma.interview.findMany({
        where,
        select: {
          id: true,
          startTime: true,
          finishTime: true,
          finishStageId: true,
          finishOutcome: true,
          lastUpdated: true,
          currentStep: true,
          participantId: true,
          participant: {
            select: {
              id: true,
              identifier: true,
              label: true,
            },
          },
          protocol: {
            select: {
              id: true,
              name: true,
              lineageId: true,
              versionNumber: true,
            },
          },
        },
        orderBy: { lastUpdated: 'desc' },
        skip: (page - 1) * perPage,
        take: perPage,
      }),
      prisma.interview.count({ where }),
    ]);

    return NextResponse.json(
      {
        data: interviews.map(({ protocol, ...interview }) => {
          const lineageId = lineageIdOf(protocol);
          return {
            ...interview,
            protocolId: lineageId,
            protocolVersion: versionNumberOf(protocol),
            protocol: { id: lineageId, name: protocol.name },
          };
        }),
        meta: {
          page,
          perPage,
          pageCount: Math.ceil(total / perPage),
          total,
        },
      },
      { headers: corsHeaders },
    );
  } catch (e) {
    const error = ensureError(e);
    await captureException(error);
    after(async () => {
      await flushPostHog();
    });

    return NextResponse.json(
      { error: 'Failed to fetch interviews' },
      { status: 500, headers: corsHeaders },
    );
  }
}

const handlers = {
  v1: { GET: v1 },
};

export const GET = createVersionedHandler(handlers, 'GET');
