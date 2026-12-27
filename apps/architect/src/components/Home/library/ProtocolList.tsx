import { useMemo } from 'react';

import { Collection } from '@codaco/fresco-ui/collection/components/Collection';
import { ListLayout } from '@codaco/fresco-ui/collection/layout/ListLayout';
import type { ItemProps } from '@codaco/fresco-ui/collection/types';

import ProtocolRow from './ProtocolRow';
import type { ProtocolRowItem } from './useProtocolRows';

type ListItem = ProtocolRowItem & {
  divided: boolean;
  showDescription: boolean;
};

const getKey = (item: ListItem) => item.id;
const getTextValue = (item: ListItem) => item.textValue;
const renderRow = (item: ListItem, itemProps: ItemProps) => (
  <ProtocolRow
    itemProps={itemProps}
    name={item.name}
    description={item.description}
    meta={item.meta}
    badges={item.badges}
    divided={item.divided}
    showDescription={item.showDescription}
    downloading={item.downloading}
    onOpen={item.onOpen}
    openItem={item.openItem}
    upgradeItem={item.upgradeItem}
    onDownload={item.onDownload}
    onDelete={item.onDelete}
    onShowInfo={item.onShowInfo}
  />
);

type ProtocolListProps = {
  /** The list's id in the document, which differs between the two lists. */
  'id': string;
  'rows': ProtocolRowItem[];
  'aria-labelledby': string;
  'showDescriptions'?: boolean;
};

/** Saved protocols as a list that the arrow keys move through. */
const ProtocolList = ({
  id,
  rows,
  'aria-labelledby': labelledBy,
  showDescriptions = false,
}: ProtocolListProps) => {
  const layout = useMemo(() => new ListLayout<ListItem>({ gap: 0 }), []);
  const items = useMemo(
    () =>
      rows.map((row, index) => ({
        ...row,
        divided: index > 0,
        showDescription: showDescriptions,
      })),
    [rows, showDescriptions],
  );

  return (
    <Collection
      id={id}
      items={items}
      keyExtractor={getKey}
      textValueExtractor={getTextValue}
      layout={layout}
      renderItem={renderRow}
      // Each row has a menu button, which a screen reader could not reach in a
      // listbox: an option contains nothing but text.
      itemsContainControls
      selectionMode="none"
      animate={false}
      scrollable={false}
      aria-labelledby={labelledBy}
    >
      {(list) => list}
    </Collection>
  );
};

export default ProtocolList;
