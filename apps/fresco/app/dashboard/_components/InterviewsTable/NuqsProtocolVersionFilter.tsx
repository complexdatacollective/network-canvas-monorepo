import { parseAsInteger, useQueryStates } from 'nuqs';

import { useNuqsTable } from '~/components/DataTable/nuqs/NuqsTableProvider';
import type { ProtocolVersionOption } from '~/queries/interviews';

import ProtocolVersionFilter from '../ProtocolVersionFilter';
import { parseAsProtocolVersions, searchParamsUrlKeys } from './searchParams';

/** The protocol filter of the interviews, which the address keeps. */
export default function NuqsProtocolVersionFilter({
  protocols,
}: Readonly<{ protocols: readonly ProtocolVersionOption[] }>) {
  const { startTransition } = useNuqsTable();
  const [{ protocol }, setParams] = useQueryStates(
    { protocol: parseAsProtocolVersions, page: parseAsInteger },
    {
      urlKeys: {
        protocol: searchParamsUrlKeys.protocol,
        page: searchParamsUrlKeys.page,
      },
      shallow: false,
      startTransition,
    },
  );
  return (
    <ProtocolVersionFilter
      protocols={protocols}
      value={protocol ?? []}
      onChange={(next) =>
        void setParams({
          protocol: next.length === 0 ? null : next,
          page: null,
        })
      }
    />
  );
}
