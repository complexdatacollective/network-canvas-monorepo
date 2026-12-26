import { useMemo } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';
import { readNetwork } from '@codaco/protocol-builder-core/resources/assetTools';
import {
  getVariableNamesFromNetwork,
  type Network as NetworkType,
} from '@codaco/protocol-validation';
import {
  entityAttributesProperty,
  type VariableValue,
} from '@codaco/shared-consts';

import Table, { type TableColumn } from './Table.tsx';
import { useResourceContent } from './useResourceContent.ts';

const messages = defineMessages({
  showingOfRows: {
    id: 'protocolBuilder.assets.network.showingOfRows',
    defaultMessage: 'Showing {ROW_LIMIT} of {value2} rows',
    description:
      'Note above the table in the network data resource preview, shown when the file has more rows (nodes) than the table displays. ROW_LIMIT is the number of rows shown; value2 is the total number of rows in the file.',
  },
});

const ROW_LIMIT = 100;
const initialContent: NetworkType = {
  nodes: [],
  edges: [],
};
type NetworkNode = {
  [entityAttributesProperty]: Record<string, VariableValue>;
};
const getRows = (data: NetworkType): Record<string, VariableValue>[] =>
  (data.nodes ?? []).map(
    ({ [entityAttributesProperty]: attributes }: NetworkNode) => attributes,
  );
const getColumns = (data: NetworkType): TableColumn[] =>
  getVariableNamesFromNetwork(data).map((col) => ({
    Header: col,
    accessor: col,
  }));
const read = async (source: string, text: string): Promise<NetworkType> => {
  const network = await readNetwork(source, text);
  return { nodes: network?.nodes ?? [], edges: network?.edges ?? [] };
};

/** The nodes of a network data file, one in each row. */
export default function NetworkTable({ id }: Readonly<{ id: string }>) {
  const intl = useAppIntl();
  const content = useResourceContent(id, read) ?? initialContent;
  const allRows = useMemo(() => getRows(content), [content]);
  const columns = useMemo(() => getColumns(content), [content]);
  const data = useMemo(() => allRows.slice(0, ROW_LIMIT), [allRows]);
  const totalRows = allRows.length;
  const isTruncated = totalRows > ROW_LIMIT;
  return (
    <>
      {isTruncated && (
        <Paragraph intent="smallText" emphasis="muted" className="mb-2">
          {intl.formatMessage(messages.showingOfRows, {
            ROW_LIMIT: intl.formatNumber(ROW_LIMIT),
            value2: intl.formatNumber(totalRows),
          })}
        </Paragraph>
      )}
      <Table data={data} columns={columns} />
    </>
  );
}
