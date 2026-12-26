import { useDirection } from '@base-ui/react/direction-provider';
import { Toast } from '@base-ui/react/toast';
import { type CSSProperties, type ReactNode, useMemo } from 'react';

import DialogProvider from '@codaco/fresco-ui/dialogs/DialogProvider';
import { DndStoreProvider } from '@codaco/fresco-ui/dnd/dnd';
import { Toaster } from '@codaco/fresco-ui/Toast';
import {
  type CurrentProtocol,
  CurrentProtocolSchema,
} from '@codaco/protocol-validation';
import sample from '@codaco/protocols/sample';

import type { EditorAccess, ProtocolEditorHost } from '../host/editorHost.ts';
import { EditorHostProvider } from '../host/EditorHostProvider.tsx';
import type { ItemHandlers } from '../stagesMap/itemHandlers.ts';
import { layOut } from '../stagesMap/layout.ts';
import {
  type MapItem,
  mapItems,
  type MapSkipLogic,
  type MapStage,
} from '../stagesMap/mapItems.ts';
import { useCardMetrics } from '../stagesMap/mapMetrics.ts';
import SkipDecision, { PathLabel } from '../stagesMap/SkipDecision.tsx';
import StageCard from '../stagesMap/StageCard.tsx';
import StageGroup from '../stagesMap/StageGroup.tsx';
import { useMapText } from '../stagesMap/useMapText.ts';

export const sampleProtocol = CurrentProtocolSchema.parse(sample);

/** Whether all items of a map have appeared, and are at their full size. */
export const isRevealed = (map: HTMLElement) => {
  const items = [...map.querySelectorAll<HTMLElement>('li')];
  return (
    items.length > 0 &&
    items.every(
      ({ style }) =>
        ['', '1'].includes(style.opacity) &&
        ['', 'none'].includes(style.transform),
    )
  );
};

/** The access of a person who is looking at a published version. */
export const READ_ONLY_ACCESS: EditorAccess = {
  state: 'readOnly',
  reason: { kind: 'publishedVersion', versionNumber: 2 },
};

/** The sample protocol with only these stages. */
export const protocolOf = (...names: readonly string[]): CurrentProtocol => ({
  ...sampleProtocol,
  stages: names.map((name) => {
    const stage = sampleProtocol.stages.find(({ label }) => label === name);
    if (stage === undefined) throw new Error(`There is no stage “${name}”`);
    return stage;
  }),
});

/** What the map works out for these items before it draws anything. */
export const useItemParts = (
  protocol: CurrentProtocol,
  items: readonly MapItem[],
  isPhone = false,
) => {
  const direction = useDirection();
  const text = useMapText(protocol, items);
  const { metrics, hasFonts } = useCardMetrics(items, text, isPhone, direction);
  const drawing = useMemo(() => layOut(items, metrics), [items, metrics]);
  return { items, text, metrics, hasFonts, drawing };
};

/** The same for the items that the map draws for a protocol. */
export const useMapParts = (protocol: CurrentProtocol, isPhone = false) => {
  const items = useMemo(() => mapItems(protocol), [protocol]);
  return useItemParts(protocol, items, isPhone);
};

export type MapParts = ReturnType<typeof useMapParts>;

export const stageIn = ({ items }: MapParts, name: string): MapStage => {
  const stage = items.find(
    (item) => item.kind === 'stage' && item.label === name,
  );
  if (stage?.kind !== 'stage') throw new Error(`There is no stage “${name}”`);
  return stage;
};

/** The skip logic of the stage with this name. */
export const decisionIn = (parts: MapParts, name: string): MapSkipLogic => {
  const { id } = stageIn(parts, name);
  const decision = parts.items.find(
    (item) => item.kind === 'decision' && item.guards === id,
  );
  if (decision?.kind !== 'decision' || decision.guards === undefined) {
    throw new Error(`“${name}” has no skip logic`);
  }
  return decision;
};

/** Below this zoom, a card shows only its icon and its name. */
const FAR_ZOOM = 0.65;
export const isFar = (zoom: number) => zoom < FAR_ZOOM;

export const zoomControl = {
  control: { type: 'range', min: 0.2, max: 1, step: 0.05 },
  description:
    'The zoom of the map. Below 0.65, a card shows only its icon and its name.',
} as const;

export const phoneControl = {
  control: 'boolean',
  description: 'Whether the item has the smaller size of a narrow screen',
} as const;

/** The stage of the sample protocol that has each kind of skip logic. */
export const SKIP_LOGIC_STAGES = {
  skip: 'Ego Form',
  show: 'Relationship Type',
} as const;

export const skipLogicControl = {
  control: 'inline-radio',
  options: Object.keys(SKIP_LOGIC_STAGES),
  description: 'Whether the skip logic skips its stage or shows it',
} as const;

type PieceStyle = CSSProperties & Readonly<{ '--map-scale': number }>;

/** A part of the map at a zoom, with the size that it has on the screen. */
export const MapPiece = ({
  width,
  height,
  scale = 1,
  children,
}: Readonly<{
  width: number;
  height: number;
  scale?: number;
  children: ReactNode;
}>) => {
  const style: PieceStyle = {
    'position': 'absolute',
    'left': 0,
    'top': 0,
    width,
    height,
    'transform': `scale(${scale})`,
    'transformOrigin': '0 0',
    '--map-scale': scale,
  };
  return (
    <div
      className="relative shrink-0"
      style={{ width: width * scale, height: height * scale }}
    >
      <div
        className="group/map"
        data-far={isFar(scale) ? '' : undefined}
        style={style}
      >
        {children}
      </div>
    </div>
  );
};

/** The stages, the groups, the decision points and the names of the paths. */
export const MapItems = ({
  parts: { drawing, metrics, text },
  handlers,
  movingId,
}: Readonly<{
  parts: MapParts;
  handlers: ItemHandlers;
  /** The stage that is being moved. */
  movingId?: string;
}>) => (
  <>
    {drawing.nodes.map((node) => {
      const { item } = node;
      if (item.kind === 'group') {
        return (
          <StageGroup
            key={node.id}
            node={node}
            group={item}
            metrics={metrics}
            text={text}
          />
        );
      }
      return item.kind === 'stage' ? (
        <StageCard
          key={node.id}
          node={node}
          stage={item}
          metrics={metrics}
          text={text}
          isTabStop={false}
          isMenuOpen={false}
          isMoving={item.id === movingId}
          handlers={handlers}
        />
      ) : (
        <SkipDecision
          key={node.id}
          node={node}
          decision={item}
          metrics={metrics}
          text={text}
          isTabStop={false}
          isMenuOpen={false}
          isMoving={item.guards !== undefined && item.guards === movingId}
          handlers={handlers}
        />
      );
    })}
    {drawing.edges.map(({ id, label }) =>
      label === undefined ? null : (
        <PathLabel
          key={id}
          label={label}
          text={text}
          isTabStop={false}
          isLit={false}
          handlers={handlers}
        />
      ),
    )}
  </>
);

/** What an app has around the map. */
export const MapStoryHost = ({
  host,
  children,
}: Readonly<{ host: ProtocolEditorHost; children: ReactNode }>) => (
  <EditorHostProvider host={host}>
    <Toast.Provider limit={7}>
      <DndStoreProvider>
        <DialogProvider>{children}</DialogProvider>
      </DndStoreProvider>
      <Toaster />
    </Toast.Provider>
  </EditorHostProvider>
);

export const mapViewports = {
  options: {
    wide: { name: 'Wide', styles: { width: '1440px', height: '900px' } },
    phone: { name: 'Phone', styles: { width: '390px', height: '844px' } },
  },
};

/** For a story with a stage that is being dragged. The card is see-through, to
 * show the places under it, and is solid again when it is let go. */
export const SEE_THROUGH_A11Y = {
  config: {
    rules: [
      // As every story has (`.storybook/preview.tsx`).
      {
        id: 'aria-hidden-focus',
        selector: '[aria-hidden="true"]:not([data-base-ui-focus-guard])',
      },
      { id: 'color-contrast', enabled: false },
    ],
  },
};
