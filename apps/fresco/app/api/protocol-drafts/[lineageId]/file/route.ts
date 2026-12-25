import { requireApiAuth } from '~/lib/auth/guards';
import { captureException, flushPostHog } from '~/lib/posthog-server';
import { readDraftFile } from '~/lib/protocol-draft/draftFile';

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ lineageId: string }> },
) {
  try {
    await requireApiAuth();
  } catch {
    return Response.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { lineageId } = await params;

  try {
    const outcome = await readDraftFile(lineageId);
    if (outcome.status === 'missing') {
      return Response.json({ error: 'Protocol not found' }, { status: 404 });
    }
    if (outcome.status !== 'ok') {
      return Response.json(outcome, { status: 409 });
    }

    // Streamed, because a serverless host limits the size of a response that
    // is not.
    return new Response(outcome.file.stream(), {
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
      { error: 'The protocol file could not be made' },
      { status: 500 },
    );
  }
}
