import { requireApiAuth } from '~/lib/auth/guards';
import { captureException, flushPostHog } from '~/lib/posthog-server';
import { protocolFileResponse } from '~/lib/protocol/protocolFileResponse';
import { readVersionFile } from '~/lib/protocol/versionFile';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ versionId: string }> },
) {
  try {
    await requireApiAuth();
  } catch {
    return Response.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { versionId } = await params;
  const withoutMissingFiles =
    new URL(request.url).searchParams.get('withoutMissingFiles') === 'true';

  try {
    const outcome = await readVersionFile(versionId, { withoutMissingFiles });
    if (outcome.status === 'missing') {
      return Response.json({ error: 'Protocol not found' }, { status: 404 });
    }
    if (outcome.status === 'missingFiles') {
      return Response.json(outcome, { status: 409 });
    }
    if (outcome.status === 'unreadable') {
      // Without the reason, which can name the protocol's resources: the report
      // leaves the deployment.
      throw new Error('The file of a protocol version could not be made');
    }

    return protocolFileResponse(outcome.file);
  } catch (error) {
    await captureException(error);
    await flushPostHog();
    return Response.json(
      { error: 'The protocol file could not be read' },
      { status: 500 },
    );
  }
}
