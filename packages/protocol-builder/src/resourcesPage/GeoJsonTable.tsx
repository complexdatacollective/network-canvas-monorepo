import { useMemo } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';
import { readGeoJsonFeatureProperties } from '@codaco/protocol-builder-core/resources/assetTools';

import Table, { type TableColumn } from './Table.tsx';
import { useResourceContent } from './useResourceContent.ts';

const messages = defineMessages({
  showingOfFeatures: {
    id: 'protocolBuilder.assets.geoJSON.showingOfFeatures',
    defaultMessage: 'Showing {ROW_LIMIT} of {value2} features',
    description:
      'Note above the table in the GeoJSON resource preview, shown when the file has more features (map shapes or points) than the table displays. ROW_LIMIT is the number of features shown; value2 is the total number of features in the file.',
  },
});

const ROW_LIMIT = 100;
type GeoJSONRows = Record<string, unknown>[];
const EMPTY_ROWS: GeoJSONRows = [];
const getColumns = (rows: GeoJSONRows): TableColumn[] => {
  const columnNames = Array.from(new Set(rows.flatMap(Object.keys)));
  return columnNames.map((col) => ({
    Header: col,
    accessor: col,
  }));
};
const read = (_source: string, text: string) =>
  readGeoJsonFeatureProperties(text);

/** The properties of the features of a GeoJSON file, one feature in each row. */
export default function GeoJsonTable({ id }: Readonly<{ id: string }>) {
  const intl = useAppIntl();
  const allRows = useResourceContent(id, read) ?? EMPTY_ROWS;
  const columns = useMemo(() => getColumns(allRows), [allRows]);
  const data = useMemo(() => allRows.slice(0, ROW_LIMIT), [allRows]);
  const totalRows = allRows.length;
  const isTruncated = totalRows > ROW_LIMIT;
  return (
    <>
      {isTruncated && (
        <Paragraph intent="smallText" emphasis="muted" className="mb-2">
          {intl.formatMessage(messages.showingOfFeatures, {
            ROW_LIMIT: intl.formatNumber(ROW_LIMIT),
            value2: intl.formatNumber(totalRows),
          })}
        </Paragraph>
      )}
      <Table data={data} columns={columns} />
    </>
  );
}
