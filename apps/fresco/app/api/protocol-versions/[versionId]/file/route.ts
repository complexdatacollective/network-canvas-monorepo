import { requireApiAuth } from '~/lib/auth/guards';
import { captureException, flushPostHog } from '~/lib/posthog-server';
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
    const file = await readVersionFile(versionId, {
      withoutMissingFiles,
    });
    if (file.status === 'missing') {
      return Response.json({ error: 'Protocol not found' }, { status: 404 });
    }
    if (file.status === 'missingFiles') {
      return Response.json(file, { status: 409 });
    }
    if (file.status === 'unreadable') {
      // Without the reason, which can name the protocol's resources: the report
      // leaves the deployment.
      throw new Error('The file of a protocol version could not be made');
    }

    // Streamed, because a serverless host limits the size of a response that
    // is not.
    return new Response(new Blob([file.bytes]).stream(), {
      headers: {
        'Content-Type': 'application/octet-stream',
        'Content-Disposition': 'attachment',
        'Cache-Control': 'no-store',
      },
    });
  } catch (error) {
    await captureException(error);
    await flushPostHog();
    return Response.json(
      { error: 'The protocol file could not be read' },
      { status: 500 },
    );
  }
}
