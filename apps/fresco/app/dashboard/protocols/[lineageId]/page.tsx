import { redirect } from 'next/navigation';
import { Suspense } from 'react';

import { homeOf } from '~/lib/protocol-editing/paths';

import { readProtocol } from './_shell/openProtocol';
import ProtocolLoading from './_shell/ProtocolLoading';

type Props = Readonly<{ params: Promise<{ lineageId: string }> }>;

export default function ProtocolPage({ params }: Props) {
  return (
    <Suspense fallback={<ProtocolLoading />}>
      <OpenProtocol params={params} />
    </Suspense>
  );
}

async function OpenProtocol({ params }: Props) {
  const { lineageId } = await params;
  return redirect(homeOf(await readProtocol(lineageId)));
}
