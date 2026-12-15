'use client';

import { useDirection } from '@base-ui/react/direction-provider';
import type { Action } from '@reduxjs/toolkit';
import { skipToken, useQuery } from '@tanstack/react-query';
import {
  LocateFixed,
  MapPinOff,
  Search,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { AnimatePresence, motion, type Variants } from 'motion/react';
import {
  type ComponentProps,
  lazy,
  type Ref,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useDispatch } from 'react-redux';
import type { ThunkDispatch } from 'redux-thunk';

import { useAppIntl } from '@codaco/app-i18n/react';
import { Button, IconButton } from '@codaco/fresco-ui/Button';
import { reduced, springs } from '@codaco/fresco-ui/motion';
import { usePrefersReducedMotion } from '@codaco/fresco-ui/reducedMotion';
import {
  defineToolbarChild,
  SegmentedToolbar,
  ToolbarIconButton,
  ToolbarSeparator,
} from '@codaco/fresco-ui/SegmentedToolbar';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
} from '@codaco/shared-consts';

import { useTrack } from '../../analytics/useTrack';
import Node from '../../components/ConnectedNode';
import PromptCard from '../../components/PromptCard';
import { usePrompts } from '../../components/Prompts/usePrompts';
import { StageChrome, useStageToolbarZone } from '../../components/StageChrome';
import { useCurrentStep } from '../../contexts/CurrentStepContext';
import { useContractFlags } from '../../contract/context';
import { DynamicValueEntity } from '../../dynamicValues/DynamicValueScope';
import { useValuesUntilExit } from '../../dynamicValues/useValuesUntilExit';
import { writeFailureMessage } from '../../forms/writeSubmissionResult';
import { useAssetUrl } from '../../hooks/useAssetUrl';
import useBeforeNext from '../../hooks/useBeforeNext';
import useReadyForNextStage from '../../hooks/useReadyForNextStage';
import useSavesInOrder from '../../hooks/useSavesInOrder';
import { useStageSelector } from '../../hooks/useStageSelector';
import { useLocalizedString } from '../../localization/ProtocolLocalizationProvider';
import { useStageWording } from '../../localization/useStageWording';
import { getCodebookVariablesForSubjectType } from '../../selectors/protocol';
import { getNetworkNodesForType } from '../../selectors/session';
import type { AttributePatch } from '../../store/entityAttributePatch';
import { updateNode as updateNodeAction } from '../../store/modules/session';
import type { RootState } from '../../store/store';
import { useInterviewToast } from '../../toast/useInterviewToast';
import type {
  BeforeNextResult,
  Direction,
  NavigationIntent,
  StageProps,
} from '../../types';
import { useNodeLabel } from '../Anonymisation/useNodeLabel';
import { usePassphrase } from '../Anonymisation/usePassphrase';
import { useProtectedFormValues } from '../Anonymisation/useProtectedFormValues';
import { interfaceMessages } from '../messages';
import { isMapboxStubBrowser } from './isMapboxStubBrowser';
import { useMapbox } from './useMapbox';

// Lazy import: @mapbox/search-js-web accesses document at module load, so the
// chunk must only resolve in the browser. The package is "use client" throughout,
// so React.lazy effectively achieves the same deferred-load behaviour next/dynamic
// gave us — Suspense at the call site handles the loading boundary.
const GeospatialSearch = lazy(() => import('./GeospatialSearch'));

// Lazy import keeps the stub out of production bundles. The stub is only
// reachable when isE2E && isMapboxStubBrowser() — gated at the JSX level.
const GeospatialStubSearch = lazy(() => import('./GeospatialStubSearch'));

type MapSearchProps = ComponentProps<typeof GeospatialSearch> & {
  ref?: Ref<HTMLButtonElement>;
  useStub: boolean;
};

/**
 * The search, loaded when it is first shown, as a button in the map's
 * toolbar. Until it has loaded, the toolbar holds the button in its place,
 * unavailable.
 */
const MapSearch = defineToolbarChild(function MapSearch({
  ref,
  useStub,
  ...props
}: MapSearchProps) {
  return (
    <Suspense
      fallback={
        <ToolbarIconButton
          ref={ref}
          icon={<Search />}
          aria-label="Search location"
          disabled
          tooltip={false}
        />
      }
    >
      {useStub ? (
        <GeospatialStubSearch ref={ref} />
      ) : (
        <GeospatialSearch ref={ref} {...props} />
      )}
    </Suspense>
  );
});

const STUB_ZOOM_STEP = 1;

const fadeVariants: Variants = {
  initial: {
    opacity: 0,
  },
  animate: {
    opacity: 1,
    transition: { duration: 0.5, when: 'beforeChildren' },
  },
  exit: {
    opacity: 0,
    transition: { duration: 0.5, when: 'beforeChildren' },
  },
};

type NodeTransition = {
  direction: Direction | null;
  rtl: boolean;
  reduceMotion: boolean;
};

// A node moves along the reading direction: the next one comes in from the
// end as the last leaves by the start, and going back reverses it.
const nodeOffset = (
  { direction, rtl, reduceMotion }: NodeTransition,
  side: 'enter' | 'exit',
) => {
  if (!direction || reduceMotion) return 0;
  const towardsEnd = (direction === 'forwards') === (side === 'enter');
  return (towardsEnd !== rtl ? 1 : -1) * 48;
};

const nodeVariants: Variants = {
  initial: (transition: NodeTransition) => ({
    opacity: 0,
    x: nodeOffset(transition, 'enter'),
  }),
  animate: (transition: NodeTransition) => ({
    opacity: 1,
    x: 0,
    transition: reduced(springs.settle, transition.reduceMotion),
  }),
  exit: (transition: NodeTransition) => ({
    opacity: 0,
    x: nodeOffset(transition, 'exit'),
    transition: reduced(
      { duration: 0.15, ease: 'easeIn' },
      transition.reduceMotion,
    ),
  }),
};

function isUnknownRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function readFirstFeatureProperty(json: unknown, property: string): unknown {
  if (!isUnknownRecord(json)) return null;
  const features = json.features;
  if (!Array.isArray(features)) return null;
  const first = features[0];
  if (!isUnknownRecord(first)) return null;
  const properties = first.properties;
  if (!isUnknownRecord(properties)) return null;
  return properties[property];
}

const isStored = (stored: boolean) => stored;

type GeospatialInterfaceProps = StageProps<'Geospatial'>;

export function locationValueToAttributePatch(
  variable: string,
  value: string | null,
): AttributePatch {
  return value === null
    ? { set: {}, unset: [variable] }
    : { set: { [variable]: value }, unset: [] };
}

export default function GeospatialInterface({
  stage,
}: GeospatialInterfaceProps) {
  const intl = useAppIntl();
  const dispatch = useDispatch<ThunkDispatch<RootState, unknown, Action>>();
  const dragSafeRef = useRef(null);

  const { isE2E } = useContractFlags();
  const useStub = isE2E && isMapboxStubBrowser();
  const mapUnavailable = intl.formatMessage(interfaceMessages.mapUnavailable);
  const toolbarZone = useStageToolbarZone();
  const { text: outsideAreasLabel, locale: outsideAreasLocale } =
    useLocalizedString(useStageWording(stage).text('outsideAreasLabel'));

  const [navState, setNavState] = useState<{
    activeIndex: number;
    direction: Direction | null;
  }>({
    activeIndex: 0,
    direction: null,
  });

  const mapOptions = stage.mapOptions;
  const { promptIndex, prompt: currentPrompt } = usePrompts<{
    variable?: string;
  }>();

  const { currentStep } = useCurrentStep();
  const stageNodes = useStageSelector(getNetworkNodesForType);

  const { url: dataSourceUrl } = useAssetUrl(mapOptions.dataSourceAssetId);

  const updateNode = useCallback(
    ({
      nodeId,
      newModelData,
      attributePatch,
    }: {
      nodeId: string;
      newModelData?: Record<string, unknown>;
      attributePatch: AttributePatch;
    }) =>
      dispatch(
        updateNodeAction({
          nodeId,
          newModelData,
          attributePatch,
          currentStep,
        }),
      ),
    [dispatch, currentStep],
  );

  const track = useTrack();
  const { showToast } = useInterviewToast();
  const variables = useStageSelector(getCodebookVariablesForSubjectType);
  const { unlocked, requirePassphrase, lockedNotice } = usePassphrase();
  const promptVariable = currentPrompt.variable;
  // A location this prompt would encrypt is only taken once it could be saved.
  const locationLocked =
    !!promptVariable && !!variables[promptVariable]?.encrypted && !unlocked;

  const saveLocationValue = useCallback(
    async (value: string | null, selectionKind: 'search' | 'pin') => {
      const variable = currentPrompt.variable;
      if (!variable) return true;
      const activeNode = stageNodes[navState.activeIndex];
      if (!activeNode) return true;
      const nodeId = activeNode[entityPrimaryKeyProperty];

      if (value !== null && locationLocked) {
        requirePassphrase();
        showToast({
          description: intl.formatMessage(lockedNotice),
          variant: 'info',
          anchor: 'forward',
        });
        return false;
      }

      if (value !== null) {
        track('geospatial_location_selected', {
          node_id: nodeId,
          selection_kind: selectionKind,
        });
      }
      const result = await updateNode({
        nodeId,
        attributePatch: locationValueToAttributePatch(variable, value),
      });
      const failure = writeFailureMessage(result);
      if (failure) {
        showToast({
          description: intl.formatMessage(failure),
          variant: 'destructive',
          anchor: 'forward',
        });
      }
      return !failure;
    },
    [
      updateNode,
      stageNodes,
      navState.activeIndex,
      currentPrompt.variable,
      locationLocked,
      requirePassphrase,
      lockedNotice,
      showToast,
      intl,
      track,
    ],
  );

  // Every outcome of the save, including a refusal, is reported inside it.
  const saveLocationInOrder = useSavesInOrder(saveLocationValue, isStored);
  const setLocationValue = useCallback(
    (value: string | null, selectionKind: 'search' | 'pin' = 'pin') => {
      void saveLocationInOrder(value, selectionKind);
    },
    [saveLocationInOrder],
  );

  // A saved location that is encrypted is decrypted before it is shown.
  const locationFields = useMemo(
    () => (promptVariable ? [{ variable: promptVariable }] : []),
    [promptVariable],
  );
  const savedLocation = useProtectedFormValues(
    stageNodes[navState.activeIndex] ?? null,
    locationFields,
    variables,
  );
  // A location still locked, or still being decrypted, is left out of the
  // values, so none is shown until it can be.
  const initialSelection = promptVariable
    ? savedLocation.values[promptVariable]
    : undefined;
  const initialSelectionValue =
    typeof initialSelection === 'string' ? initialSelection : undefined;

  // In stub mode, mapContainerRef is never attached so the hook's main
  // useEffect early-returns (see useMapbox.ts) and the hook contributes
  // nothing observable. Calling unconditionally avoids conditional-hook
  // violations.
  const {
    mapContainerRef,
    map,
    accessToken,
    isStageReady,
    zoomLevel,
    mapError,
    handleResetMapZoom,
    handleZoomIn,
    handleZoomOut,
  } = useMapbox({
    mapOptions,
    dataSourceAssetId: mapOptions.dataSourceAssetId,
    dataSourceUrl,
    initialSelectionValue,
    onSelectionChange: (value: string) => {
      if (currentPrompt && stageNodes[navState.activeIndex]) {
        setLocationValue(value, 'search');
      }
    },
  });

  // Stub-mode state mirrors the observable map state: zoom level
  // (data-zoom-level), readiness flag (data-map-idle), and the feature ID
  // resolved from the GeoJSON for click-to-select. Real mode ignores all
  // of this.
  const [stubZoom, setStubZoom] = useState<number>(mapOptions.initialZoom);
  const { data: stubFeature } = useQuery({
    queryKey: [
      'geospatial-stub-feature',
      dataSourceUrl,
      mapOptions.targetFeatureProperty,
    ],
    queryFn:
      useStub && dataSourceUrl
        ? async ({ signal }) => {
            try {
              const response = await fetch(dataSourceUrl, { signal });
              const json: unknown = await response.json();
              const value = readFirstFeatureProperty(
                json,
                mapOptions.targetFeatureProperty,
              );
              return typeof value === 'string' ? value : 'stub-feature';
            } catch {
              return 'stub-feature';
            }
          }
        : skipToken,
  });
  const stubReady = stubFeature !== undefined;
  const stubFeatureId = stubFeature ?? null;

  // Stub toolbar handlers — synchronous state updates so the fixture's
  // expect.poll() on data-zoom-level resolves on the next render tick.
  const handleStubZoomIn = useCallback(
    () => setStubZoom((z) => z + STUB_ZOOM_STEP),
    [],
  );
  const handleStubZoomOut = useCallback(
    () => setStubZoom((z) => z - STUB_ZOOM_STEP),
    [],
  );
  const handleStubRecenter = useCallback(
    () => setStubZoom(mapOptions.initialZoom),
    [mapOptions.initialZoom],
  );

  const handleStubMapClick = useCallback(() => {
    if (!stubFeatureId) return;
    if (!currentPrompt) return;
    if (!stageNodes[navState.activeIndex]) return;
    setLocationValue(stubFeatureId);
  }, [
    stubFeatureId,
    currentPrompt,
    stageNodes,
    navState.activeIndex,
    setLocationValue,
  ]);

  // Pick handlers based on mode. The toolbar buttons render the same way in
  // both modes; only the wired callbacks differ.
  const onZoomIn = useStub ? handleStubZoomIn : handleZoomIn;
  const onZoomOut = useStub ? handleStubZoomOut : handleZoomOut;
  const onRecenter = useStub ? handleStubRecenter : handleResetMapZoom;
  const observedZoom = useStub ? stubZoom : zoomLevel;
  const observedIdle = useStub ? stubReady : isStageReady;

  const getNodeIndex = useCallback(
    () => navState.activeIndex - 1,
    [navState.activeIndex],
  );

  const isLastNode = useCallback(
    () => navState.activeIndex + 1 >= stageNodes.length,
    [navState.activeIndex, stageNodes.length],
  );

  // Restart at the first node when the prompt changes. Compared during render
  // rather than in an effect, so the new prompt is never painted alongside the
  // previous prompt's active node.
  const [navPromptIndex, setNavPromptIndex] = useState(promptIndex);
  if (navPromptIndex !== promptIndex) {
    setNavPromptIndex(promptIndex);
    setNavState({
      activeIndex: 0,
      direction: null,
    });
  }

  const { updateReady: setIsReadyForNext } = useReadyForNextStage();

  const handleOutsideSelectableAreas = () => {
    // set the value to 'outside-selectable-areas'
    if (currentPrompt && stageNodes[navState.activeIndex]) {
      setLocationValue('outside-selectable-areas');
    }
  };

  const previousNode = useCallback(() => {
    setNavState({
      activeIndex: getNodeIndex(),
      direction: 'backwards',
    });
  }, [getNodeIndex]);

  const nextNode = useCallback(() => {
    setNavState({
      activeIndex: navState.activeIndex + 1,
      direction: 'forwards',
    });
  }, [navState.activeIndex]);

  const beforeNext = (
    direction: Direction,
    intent: NavigationIntent,
  ): BeforeNextResult => {
    // Leave the stage if there are no nodes
    if (stageNodes.length === 0) {
      return true;
    }

    if (intent === 'jump') {
      return true;
    }

    // We are moving backwards.
    if (direction === 'backwards') {
      // If we are at the first node, leave the stage
      if (navState.activeIndex === 0) {
        return true;
      }

      previousNode();
      return 'MOVED_WITHIN_STAGE';
    }

    // We are moving forwards.
    if (isLastNode()) {
      return true;
    }
    nextNode();
    return 'MOVED_WITHIN_STAGE';
  };

  useBeforeNext(beforeNext);

  // Update navigation button based on selection
  useEffect(() => {
    const readyForNext =
      !!stageNodes[navState.activeIndex]?.[entityAttributesProperty]?.[
        currentPrompt.variable!
      ];
    setIsReadyForNext(readyForNext);
  }, [
    currentPrompt.variable,
    navState.activeIndex,
    setIsReadyForNext,
    stageNodes,
  ]);

  // The prompt keeps naming the person who is leaving until they have gone.
  const placing = stageNodes[navState.activeIndex];
  const placingLabel = useNodeLabel(placing);
  const placingOnScreen = useValuesUntilExit(
    placing?.[entityPrimaryKeyProperty],
    {
      attributes: { node: placing?.[entityAttributesProperty] },
      labels: { node: placingLabel },
      ids: { node: placing?.[entityPrimaryKeyProperty] },
      types: { node: placing?.type },
    },
  );
  const nodeTransition: NodeTransition = {
    direction: navState.direction,
    rtl: useDirection() === 'rtl',
    reduceMotion: usePrefersReducedMotion() === true,
  };

  return (
    <div className="relative flex size-full flex-col" ref={dragSafeRef}>
      <motion.div
        className="size-full min-h-0 min-w-0 overflow-hidden"
        ref={useStub ? undefined : mapContainerRef}
        variants={fadeVariants}
        data-testid="map-container"
        data-map-idle={observedIdle}
        data-zoom-level={observedZoom}
        data-geospatial-stub={useStub ? 'true' : undefined}
      >
        {/* Stub click area — fills the map region. Real mode renders nothing
            here; Mapbox owns the canvas inside the same container. */}
        {useStub && (
          <button
            type="button"
            aria-label="Stubbed map (click to select test feature)"
            lang="en"
            onClick={handleStubMapClick}
            disabled={!stubReady}
            data-testid="geospatial-stub-click-area"
            className="bg-accent/10 absolute inset-0 cursor-crosshair"
          />
        )}

        {/* The map failed to initialise (e.g. WebGL unavailable on this
            device/browser). Show a contained message rather than crashing the
            whole stage. Stub mode never constructs a real map, so skip it. */}
        {mapError && !useStub && (
          <div
            className="absolute inset-0 z-10 flex flex-col items-center justify-center"
            data-testid="map-error-overlay"
          >
            <div className="bg-background absolute inset-0 opacity-90" />
            <div className="relative z-20 flex w-2/3 max-w-xl flex-col items-center gap-4 text-center">
              <p>{mapUnavailable}</p>
            </div>
          </div>
        )}

        {/* if outside-selectable-areas, add an overlay */}
        {initialSelectionValue === 'outside-selectable-areas' && (
          <div
            className="absolute inset-0 z-10 flex flex-col items-center justify-center"
            data-testid="outside-selectable-overlay"
          >
            <div className="bg-background absolute inset-0 opacity-75" />
            <div className="relative z-20 flex w-1/3 flex-col items-center gap-6 text-center">
              <h2>{outsideAreasLabel}</h2>
              <IconButton
                onClick={() => {
                  setLocationValue(null);
                }}
                color="primary"
                aria-label="Deselect"
                lang="en"
                icon={<X />}
                data-testid="deselect-outside-area-button"
              />
            </div>
          </div>
        )}

        {/* Search, zoom and the answer that the person lives outside the
            areas on the map are the map's tools. */}
        <StageChrome zone={toolbarZone}>
          <SegmentedToolbar
            aria-label="Map controls"
            lang="en"
            size="lg"
            data-testid="map-toolbar"
          >
            {mapOptions.allowSearch && (
              <MapSearch
                key="search"
                useStub={useStub}
                accessToken={accessToken}
                map={map}
                proximity={mapOptions.center}
                resetKey={navState.activeIndex}
                onSearchPerformed={() => {
                  const node = stageNodes[navState.activeIndex];
                  if (!node) return;
                  track('geospatial_search_performed', {
                    node_id: node[entityPrimaryKeyProperty],
                  });
                }}
              />
            )}
            {mapOptions.allowSearch && (
              <ToolbarSeparator key="search-separator" />
            )}
            <ToolbarIconButton
              onClick={onZoomIn}
              icon={<ZoomIn />}
              aria-label="Zoom in"
              tooltip={false}
              data-testid="map-zoom-in"
            />
            <ToolbarIconButton
              onClick={onZoomOut}
              icon={<ZoomOut />}
              aria-label="Zoom out"
              tooltip={false}
              data-testid="map-zoom-out"
            />
            <ToolbarIconButton
              onClick={onRecenter}
              icon={<LocateFixed />}
              aria-label="Recenter Map"
              tooltip={false}
              data-testid="map-recenter"
            />
          </SegmentedToolbar>
        </StageChrome>

        {/* Like a census with no pairs, the prompt is not shown when there
            is nobody to place (a stage reached directly, such as a preview of
            it). The person being placed is beside it, and each person is
            answered in turn: by choosing an area on the map, or with the
            button below when they live outside every area. */}
        {stageNodes.length > 0 && (
          <DynamicValueEntity {...placingOnScreen.values}>
            <PromptCard
              dragConstraints={dragSafeRef}
              minimisable={false}
              subject={
                <AnimatePresence
                  mode="wait"
                  initial={false}
                  custom={nodeTransition}
                  onExitComplete={placingOnScreen.onExitComplete}
                >
                  {placing && (
                    <motion.div
                      key={placing[entityPrimaryKeyProperty]}
                      className="shrink-0"
                      variants={nodeVariants}
                      custom={nodeTransition}
                      initial="initial"
                      animate="animate"
                      exit="exit"
                      data-testid="geospatial-placing-node"
                    >
                      <Node
                        size="sm"
                        nodeId={placing[entityPrimaryKeyProperty]}
                        type={placing.type}
                      />
                    </motion.div>
                  )}
                </AnimatePresence>
              }
            >
              <Button
                className="w-full"
                icon={<MapPinOff />}
                onClick={handleOutsideSelectableAreas}
                disabled={initialSelectionValue === 'outside-selectable-areas'}
                lang={outsideAreasLocale}
                data-testid="outside-selectable-areas-button"
              >
                {outsideAreasLabel}
              </Button>
            </PromptCard>
          </DynamicValueEntity>
        )}
      </motion.div>
    </div>
  );
}
