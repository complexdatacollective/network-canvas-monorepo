import {
  type RefObject,
  useCallback,
  useId,
  useMemo,
  useState,
  useSyncExternalStore,
} from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Collection } from '@codaco/fresco-ui/collection/components/Collection';
import { GridLayout } from '@codaco/fresco-ui/collection/layout/GridLayout';
import type { ItemProps, Key } from '@codaco/fresco-ui/collection/types';
import SegmentedSwitcher, {
  type SegmentedOption,
} from '@codaco/fresco-ui/SegmentedSwitcher';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';
import { displayAssetManifestOf } from '@codaco/protocol-builder-core/derived/assets';
import {
  assetIndexOf,
  buildSearch,
} from '@codaco/protocol-builder-core/derived/indexes';
import { memoizeByProtocol } from '@codaco/protocol-builder-core/derived/memoizeByProtocol';

import {
  useEditorHost,
  useEditorProtocol,
  useEditorReadOnly,
} from '../host/EditorHostProvider.tsx';
import { resourceKindLabel } from '../resources/components/resourceKinds.ts';
import type { ResourceKind } from '../resources/types.ts';
import LibraryCard, { type LibraryCardProps } from './LibraryCard.tsx';
import { useImportUnavailable } from './useImportUnavailable.ts';

const messages = defineMessages({
  all: {
    id: 'protocolBuilder.assetBrowser.assets.config.all',
    defaultMessage: 'All',
    description:
      'Option in the filter switcher above the resource library that shows resources of every kind.',
  },
  noResourcesToDisplay: {
    id: 'protocolBuilder.assetBrowser.assets.noResourcesToDisplay',
    defaultMessage: 'No resources to display.',
    description:
      'Message shown in place of the resource cards when no resources match the selected filter or the protocol has none.',
  },
});

type KindFilter = 'all' | ResourceKind;

const RESOURCE_KINDS: readonly ResourceKind[] = [
  'image',
  'video',
  'audio',
  'network',
  'geojson',
  'apikey',
];

type LibraryResource = Readonly<{
  id: string;
  name: string;
  kind: ResourceKind;
  used: boolean;
}>;

const resourceName = ({ name }: LibraryResource) => name;

// With the names that tell two resources of one file name apart, so that the
// cards, their actions and typing to find one all agree.
const libraryResourcesOf = memoizeByProtocol((protocol) => {
  const used = buildSearch([assetIndexOf(protocol)]);
  return Object.entries(displayAssetManifestOf(protocol)).map(
    ([id, { name, type }]): LibraryResource => ({
      id,
      name,
      kind: type,
      used: used.has(id),
    }),
  );
});

type ResourceListProps = Pick<
  LibraryCardProps,
  'onPreview' | 'onDownload' | 'onDelete' | 'onReplace'
> &
  Readonly<{ rootRef: RefObject<HTMLDivElement | null> }>;

/** The resources of the protocol, as cards that can be filtered by kind. */
export default function ResourceList({
  onPreview,
  onDownload,
  onDelete,
  onReplace,
  rootRef,
}: ResourceListProps) {
  const intl = useAppIntl();
  const { missing: missingFiles } = useEditorHost().resources;
  const missing = useSyncExternalStore(
    missingFiles.subscribe,
    missingFiles.getSnapshot,
    missingFiles.getSnapshot,
  );
  const readOnly = useEditorReadOnly();
  const unavailable = useImportUnavailable();
  const unavailableId = useId();
  const allResources = useEditorProtocol(libraryResourcesOf);
  const [filter, setFilter] = useState<KindFilter>('all');
  const resources = useMemo(
    () =>
      allResources.filter(({ kind }) => filter === 'all' || kind === filter),
    [allResources, filter],
  );

  // Named as the badges of the cards name them.
  const filterOptions: SegmentedOption<KindFilter>[] = [
    { label: intl.formatMessage(messages.all), value: 'all' },
    ...RESOURCE_KINDS.map((value) => ({
      label: resourceKindLabel(value, intl),
      value,
    })),
  ];

  const layout = useMemo(
    () => new GridLayout<LibraryResource>({ minItemWidth: 280, gap: 5 }),
    [],
  );

  const handleSelectionChange = useCallback(
    (keys: Set<Key>) => {
      const [id] = [...keys];
      if (typeof id !== 'string') return;
      // There is nothing to preview without a file, so the card leads to the
      // one action that resolves it, unless that is unavailable too.
      if (!missing.has(id)) onPreview(id);
      else if (!readOnly && unavailable === null) onReplace(id);
    },
    [missing, onPreview, onReplace, readOnly, unavailable],
  );

  const renderItem = useCallback(
    (resource: LibraryResource, itemProps: ItemProps) => (
      <LibraryCard
        {...resource}
        missing={missing.has(resource.id)}
        itemProps={itemProps}
        onPreview={onPreview}
        onDownload={onDownload}
        onDelete={onDelete}
        onReplace={onReplace}
        replaceUnavailableId={unavailable === null ? undefined : unavailableId}
      />
    ),
    [
      missing,
      onDelete,
      onDownload,
      onPreview,
      onReplace,
      unavailable,
      unavailableId,
    ],
  );

  return (
    <div ref={rootRef} className="flex min-h-0 flex-col gap-5">
      {unavailable !== null && (
        <span id={unavailableId} hidden>
          {unavailable}
        </span>
      )}
      <div className="-m-1 overflow-x-auto p-1">
        <SegmentedSwitcher
          aria-label="Filter resources by type"
          options={filterOptions}
          value={filter}
          onValueChange={setFilter}
          size="md"
          className="w-fit"
        />
      </div>
      <Collection
        aria-label="Resource library"
        items={resources}
        keyExtractor={({ id }) => id}
        textValueExtractor={resourceName}
        layout={layout}
        renderItem={renderItem}
        itemsContainControls
        selectionMode="single"
        selectedKeys={[]}
        onSelectionChange={handleSelectionChange}
        animate
        animationKey={filter}
        className="!flex-none"
        viewportClassName="pe-3"
        emptyState={
          <Paragraph emphasis="muted" margin="none" className="py-10">
            {intl.formatMessage(messages.noResourcesToDisplay)}
          </Paragraph>
        }
        fade
      >
        {(CollectionElements) => CollectionElements}
      </Collection>
    </div>
  );
}
