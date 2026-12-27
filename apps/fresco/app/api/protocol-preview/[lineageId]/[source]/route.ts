import { requireApiAuth } from '~/lib/auth/guards';
import { captureException, flushPostHog } from '~/lib/posthog-server';
import { parseSource } from '~/lib/protocol-editing/paths';
import { readPreviewResources } from '~/lib/protocol/previewResources';

type Context = {
  params: Promise<{ lineageId: string; source: string }>;
};

/** What a preview window reads. The answer has the values of the API keys. */
export async function GET(_request: Request, { params }: Context) {
  let userId: string;
  try {
    ({
      user: { userId },
    } = await requireApiAuth());
  } catch {
    return Response.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { lineageId, source: value } = await params;
  const source = parseSource(value);

  try {
    const resources =
      source && (await readPreviewResources(lineageId, source, userId));
    if (resources === null) {
      return Response.json({ error: 'Protocol not found' }, { status: 404 });
    }
    return Response.json(resources, {
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (error) {
    await captureException(error);
    await flushPostHog();
    return Response.json(
      { error: 'The resources of the protocol could not be read' },
      { status: 500 },
    );
  }
}
