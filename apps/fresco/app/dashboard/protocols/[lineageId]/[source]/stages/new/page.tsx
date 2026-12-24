import { notFound, redirect } from 'next/navigation';

import { parseSource, protocolPath } from '~/lib/protocol-editing/paths';

import StageEditorLoader from '../../../_stage/StageEditorLoader';

type Props = Readonly<{
  params: Promise<{ lineageId: string; source: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}>;

export default async function NewStagePage({ params, searchParams }: Props) {
  const { lineageId, source: value } = await params;
  const source = parseSource(value) ?? notFound();
  // A published version never changes.
  if (source !== 'draft') {
    redirect(protocolPath(lineageId, source, { page: 'stages' }));
  }
  const { type, at } = await searchParams;
  return (
    <StageEditorLoader
      address={{
        type: typeof type === 'string' ? type : '',
        at: typeof at === 'string' && /^\d+$/u.test(at) ? Number(at) : null,
      }}
    />
  );
}
