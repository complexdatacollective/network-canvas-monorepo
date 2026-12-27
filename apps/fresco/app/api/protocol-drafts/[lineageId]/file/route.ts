import { requireApiAuth } from '~/lib/auth/guards';
import { captureException, flushPostHog } from '~/lib/posthog-server';
import { readDraftFile } from '~/lib/protocol-draft/draftFile';
import { protocolFileResponse } from '~/lib/protocol/protocolFileResponse';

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

    return protocolFileResponse(outcome.file);
  } catch (error) {
    await captureException(error);
    await flushPostHog();
    return Response.json(
      { error: 'The protocol file could not be made' },
      { status: 500 },
    );
  }
}
