'use client';

import { RadioGroup } from '@base-ui/react/radio-group';
import { createSelector } from '@reduxjs/toolkit';
import { ChevronLeft, ChevronRight, Layers, Minus } from 'lucide-react';
import { AnimatePresence, LayoutGroup, motion } from 'motion/react';
import {
  type RefObject,
  useCallback,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';

import {
  Accordion,
  AccordionHeader,
  AccordionItem,
  AccordionPanel,
  AccordionTrigger,
} from '@codaco/fresco-ui/Accordion';
import { IconButton } from '@codaco/fresco-ui/Button';
import { RadioItem } from '@codaco/fresco-ui/form/fields/RadioGroup';
import { MotionSurface } from '@codaco/fresco-ui/layout/Surface';
import { reduced, springs } from '@codaco/fresco-ui/motion';
import { usePrefersReducedMotion } from '@codaco/fresco-ui/reducedMotion';
import { RenderMarkdown } from '@codaco/fresco-ui/RenderMarkdown';
import { ToolbarButton } from '@codaco/fresco-ui/SegmentedToolbar';
import Heading from '@codaco/fresco-ui/typography/Heading';
import type {
  LocalizedString,
  Stage,
  VariableOption,
  VariableOptionValue,
} from '@codaco/protocol-validation';
import { entityAttributesProperty } from '@codaco/shared-consts';

import { StageChrome } from '../../components/StageChrome';
import { useStageSelector } from '../../hooks/useStageSelector';
import { LocalizedText } from '../../localization/LocalizedText';
import {
  useProtocolLocale,
  useResolveLocalizedString,
} from '../../localization/ProtocolLocalizationProvider';
import { useContentFormat } from '../../localization/useContentFormat';
import {
  getNetworkNodes,
  getSingleStageNodeType,
} from '../../selectors/session';
import { getCodebook } from '../../store/modules/protocol';
import { compareAsText } from '../../utils/compareCodeUnits';

type NarrativeStage = Extract<Stage, { type: 'Narrative' }>;
type Preset = NarrativeStage['presets'][number];

type GroupLegendEntry = {
  label: string;
  colorIndex: number;
};

/**
 * Builds the convex-hull group legend. Known codebook options keep their
 * stable, 1-based colour index. Group values present on nodes but absent from
 * the option set (e.g. from external import) are appended after the known
 * options with distinct colours, so every rendered hull has a matching legend
 * entry instead of an uncoloured/unlabelled one. Out-of-codebook values are
 * sorted for a deterministic colour assignment that matches
 * `groupNodesByVariable` in ConvexHullLayer.
 */
export function buildGroupLegend(
  categoricalOptions: VariableOption[],
  groupValues: VariableOptionValue[],
  resolveText: (label: LocalizedString) => string,
  collator: Intl.Collator,
): GroupLegendEntry[] {
  const known = categoricalOptions.map((option, index) => ({
    label: resolveText(option.label),
    colorIndex: index + 1,
  }));

  const knownValues = new Set(categoricalOptions.map((option) => option.value));
  // Colours are handed out in a language-independent order (the one the hulls
  // use), so a value keeps its colour when the participant changes language.
  // The legend itself is read, so it is listed in the reader's alphabetical
  // order.
  const extraValues = [
    ...new Set(groupValues.filter((value) => !knownValues.has(value))),
  ].toSorted(compareAsText);

  const extra = extraValues
    .map((value, index) => ({
      label: String(value),
      colorIndex: categoricalOptions.length + 1 + index,
    }))
    .toSorted((a, b) => collator.compare(a.label, b.label));

  return [...known, ...extra];
}

const SECTION_ATTRIBUTES = 'attributes';
const SECTION_LINKS = 'links';
const SECTION_GROUPS = 'groups';
const SECTION_CLASS = 'border-t border-current/15';
// The card and its segment in the navigation are one surface, which morphs
// between the two. The segment is inside the toolbar's own layout group, so
// both name the same group to share the id.
const PANEL_LAYOUT_GROUP = 'narrative-presets';
const PANEL_LAYOUT_ID = 'panel';

type PresetSwitcherProps = {
  presets: Preset[];
  /** The stage's words for the headings of the panel's sections. */
  headings: Readonly<{
    attributes: string | undefined;
    links: string | undefined;
    groups: string | undefined;
  }>;
  activePreset: number;
  highlightIndex: number;
  showHighlighting: boolean;
  showEdges: boolean;
  showHulls: boolean;
  onChangePreset: (index: number) => void;
  onToggleHulls: () => void;
  onToggleEdges: () => void;
  onChangeHighlightIndex: (index: number) => void;
  onToggleHighlighting: () => void;
  /** The area the participant can drag the panel around in. */
  dragConstraints: RefObject<HTMLElement | null>;
};

/**
 * The preset and its key, in a card that floats over the canvas like the
 * prompt card on other canvases. The first line moves between presets and
 * minimises the card; below it, each section of the key expands to show what
 * it marks on the canvas and collapses to hide it. The participant can drag
 * the card by any part that is not a button.
 *
 * Minimised, the card morphs into a segment of the navigation cluster that
 * shows the current preset, and selecting it morphs it back into the card.
 */
export default function PresetSwitcher({
  presets,
  headings,
  activePreset,
  highlightIndex,
  showHighlighting,
  showEdges,
  showHulls,
  onChangePreset,
  onToggleHulls,
  onToggleEdges,
  onChangeHighlightIndex,
  onToggleHighlighting,
  dragConstraints,
}: PresetSwitcherProps) {
  const resolve = useResolveLocalizedString();
  const { collator } = useContentFormat();
  const { metadata: interviewLocale } = useProtocolLocale();
  const reduceMotion = usePrefersReducedMotion();
  const morph = reduced(springs.snap, reduceMotion);
  const restoreLabelId = useId();
  const restoreNameId = useId();
  const currentPreset = presets[activePreset];

  const selector = useMemo(
    () =>
      createSelector(
        getCodebook,
        getSingleStageNodeType,
        getNetworkNodes,
        (codebook, subjectType, nodes) => {
          const edges = (currentPreset?.edges?.display ?? []).map(
            ({ id, type, label }) => ({
              id,
              label,
              color: codebook?.edge?.[type]?.color ?? 'edge-color-seq-1',
            }),
          );

          const groupVariable = currentPreset?.groupVariable;
          let categoricalOptions: VariableOption[] | undefined;
          const groupValues: VariableOptionValue[] = [];
          if (subjectType && groupVariable) {
            const variable =
              codebook?.node?.[subjectType]?.variables?.[groupVariable];
            categoricalOptions =
              variable?.type === 'categorical' || variable?.type === 'ordinal'
                ? variable.options
                : undefined;

            for (const node of nodes) {
              const raw = node[entityAttributesProperty][groupVariable];
              if (raw == null) continue;
              for (const value of Array.isArray(raw) ? raw : [raw]) {
                if (typeof value === 'string' || typeof value === 'number') {
                  groupValues.push(value);
                }
              }
            }
          }

          return { categoricalOptions, groupValues, edges };
        },
      ),
    [currentPreset],
  );

  const { categoricalOptions, groupValues, edges } = useStageSelector(selector);
  const highlights = currentPreset?.highlight ?? [];

  const groupLegend = useMemo(
    () =>
      buildGroupLegend(
        categoricalOptions ?? [],
        groupValues,
        (label) => resolve(label).text,
        collator,
      ),
    [categoricalOptions, groupValues, resolve, collator],
  );

  const hasHighlights = highlights.length > 0;
  const hasEdges = edges.length > 0;
  const hasGroups = groupLegend.length > 0;
  const hasLegend =
    (hasHighlights && headings.attributes !== undefined) ||
    (hasEdges && headings.links !== undefined) ||
    (hasGroups && headings.groups !== undefined);

  // Controlled accordion: open sections correspond to enabled features
  const accordionValue = useMemo(() => {
    const value: string[] = [];
    if (showHighlighting) value.push(SECTION_ATTRIBUTES);
    if (showEdges) value.push(SECTION_LINKS);
    if (showHulls) value.push(SECTION_GROUPS);
    return value;
  }, [showHighlighting, showEdges, showHulls]);

  const handleAccordionValueChange = useCallback(
    (newValue: unknown[]) => {
      const next = new Set(newValue);
      const prev = new Set(accordionValue);

      // Toggle whichever section changed
      if (prev.has(SECTION_ATTRIBUTES) !== next.has(SECTION_ATTRIBUTES)) {
        onToggleHighlighting();
      }
      if (prev.has(SECTION_LINKS) !== next.has(SECTION_LINKS)) {
        onToggleEdges();
      }
      if (prev.has(SECTION_GROUPS) !== next.has(SECTION_GROUPS)) {
        onToggleHulls();
      }
    },
    [accordionValue, onToggleHighlighting, onToggleEdges, onToggleHulls],
  );

  const [minimised, setMinimised] = useState(false);

  // Minimising or restoring unmounts the button that was pressed, so focus
  // moves to the control that replaces it.
  const pendingFocusRef = useRef<'minimise' | 'restore' | null>(null);
  const focusOnMount =
    (control: 'minimise' | 'restore') =>
    (element: HTMLButtonElement | null) => {
      if (!element || pendingFocusRef.current !== control) return;
      pendingFocusRef.current = null;
      element.focus();
    };

  if (!currentPreset) return null;

  const isFirst = activePreset === 0;
  const isLast = activePreset + 1 === presets.length;
  const presetName = (
    <LocalizedText value={currentPreset.label} render={<span />} />
  );

  return (
    <>
      {minimised && (
        <StageChrome zone="cluster">
          <ToolbarButton
            key="narrative-presets"
            ref={focusOnMount('restore')}
            className="text-base"
            aria-labelledby={`${restoreLabelId} ${restoreNameId}`}
            aria-expanded={false}
            onClick={() => {
              pendingFocusRef.current = 'minimise';
              setMinimised(false);
            }}
            data-testid="narrative-presets-restore"
          >
            <LayoutGroup id={PANEL_LAYOUT_GROUP} inherit={false}>
              <motion.span
                layoutId={PANEL_LAYOUT_ID}
                transition={morph}
                style={{ borderRadius: 32 }}
                className="flex min-w-0 items-center gap-2"
              >
                <Layers aria-hidden className="size-[1.25em] shrink-0" />
                {/* The navigation's own labels are in English; the preset's
                  name is in the interview's language. */}
                <span
                  id={restoreNameId}
                  lang={interviewLocale.locale}
                  className="max-w-48 min-w-0 truncate"
                >
                  {presetName}
                </span>
              </motion.span>
            </LayoutGroup>
            <span id={restoreLabelId} className="sr-only" lang="en">
              {/* oxlint-disable-next-line formatjs/no-literal-string-in-jsx -- screen-reader text stays English */}
              {'Show presets:'}
            </span>
          </ToolbarButton>
        </StageChrome>
      )}
      <LayoutGroup id={PANEL_LAYOUT_GROUP} inherit={false}>
        <AnimatePresence initial={false}>
          {!minimised && (
            <MotionSurface
              key="panel"
              layoutId={PANEL_LAYOUT_ID}
              transition={morph}
              style={{ borderRadius: 24 }}
              data-testid="narrative-presets"
              data-motion-drag-container="preset-panel"
              className="bg-surface/80 pointer-events-auto flex max-h-full w-85 max-w-full cursor-move flex-col gap-2 self-start backdrop-blur-md"
              drag
              dragConstraints={dragConstraints}
              dragMomentum={false}
              noContainer
              spacing="sm"
              shadow="lg"
            >
              <div className="flex items-center gap-2">
                <IconButton
                  size="sm"
                  variant="text"
                  className="bg-current/10"
                  aria-label="Previous preset"
                  lang="en"
                  icon={<ChevronLeft className="rtl:rotate-180" />}
                  // Announced but still focusable, so reaching the first preset
                  // never drops keyboard focus.
                  aria-disabled={isFirst || undefined}
                  onClick={() => {
                    if (!isFirst) onChangePreset(activePreset - 1);
                  }}
                />
                <Heading
                  level="h4"
                  margin="none"
                  className="min-w-0 flex-1 text-center"
                >
                  {presetName}
                </Heading>
                <IconButton
                  size="sm"
                  variant="text"
                  className="bg-current/10"
                  aria-label="Next preset"
                  lang="en"
                  icon={<ChevronRight className="rtl:rotate-180" />}
                  aria-disabled={isLast || undefined}
                  onClick={() => {
                    if (!isLast) onChangePreset(activePreset + 1);
                  }}
                />
                <span
                  aria-hidden
                  className="mx-1 w-px self-stretch bg-current/20"
                />
                <IconButton
                  ref={focusOnMount('minimise')}
                  size="sm"
                  variant="text"
                  className="bg-current/10"
                  icon={<Minus />}
                  aria-label="Hide presets"
                  lang="en"
                  onClick={() => {
                    pendingFocusRef.current = 'restore';
                    setMinimised(true);
                  }}
                  data-testid="narrative-presets-minimise"
                />
              </div>
              {hasLegend && (
                <Accordion
                  multiple
                  value={accordionValue}
                  onValueChange={handleAccordionValueChange}
                  className="-mx-2 min-h-0 cursor-auto overflow-y-auto px-2"
                >
                  {hasHighlights && headings.attributes !== undefined && (
                    <AccordionItem
                      value={SECTION_ATTRIBUTES}
                      className={SECTION_CLASS}
                    >
                      <AccordionHeader>
                        <AccordionTrigger>
                          {headings.attributes}
                        </AccordionTrigger>
                      </AccordionHeader>
                      <AccordionPanel>
                        <RadioGroup
                          value={String(highlightIndex)}
                          onValueChange={(v) =>
                            onChangeHighlightIndex(Number(v))
                          }
                          className="flex flex-col gap-2"
                        >
                          {highlights.map((highlight, index) => (
                            <RadioItem
                              key={highlight.id}
                              id={`highlight-radio-${index}`}
                              value={String(index)}
                              label={resolve(highlight.label).text}
                            />
                          ))}
                        </RadioGroup>
                      </AccordionPanel>
                    </AccordionItem>
                  )}

                  {hasEdges && headings.links !== undefined && (
                    <AccordionItem
                      value={SECTION_LINKS}
                      className={SECTION_CLASS}
                    >
                      <AccordionHeader>
                        <AccordionTrigger>{headings.links}</AccordionTrigger>
                      </AccordionHeader>
                      <AccordionPanel>
                        <div className="flex flex-col gap-2">
                          {edges.map((edge) => (
                            <div
                              key={edge.id}
                              className="flex items-center gap-4 text-base"
                            >
                              <EdgeSwatch color={edge.color} />
                              <LocalizedText
                                value={edge.label}
                                render={<span />}
                              />
                            </div>
                          ))}
                        </div>
                      </AccordionPanel>
                    </AccordionItem>
                  )}

                  {hasGroups && headings.groups !== undefined && (
                    <AccordionItem
                      value={SECTION_GROUPS}
                      className={SECTION_CLASS}
                    >
                      <AccordionHeader>
                        <AccordionTrigger>{headings.groups}</AccordionTrigger>
                      </AccordionHeader>
                      <AccordionPanel>
                        <div className="flex flex-col gap-2">
                          {groupLegend.map((entry) => (
                            <div
                              key={entry.colorIndex}
                              className="flex items-center gap-4 text-base"
                            >
                              <span
                                className="inline-block size-3 rounded-full"
                                style={{
                                  backgroundColor: `var(--cat-${entry.colorIndex})`,
                                }}
                              />
                              <RenderMarkdown>{entry.label}</RenderMarkdown>
                            </div>
                          ))}
                        </div>
                      </AccordionPanel>
                    </AccordionItem>
                  )}
                </Accordion>
              )}
            </MotionSurface>
          )}
        </AnimatePresence>
      </LayoutGroup>
    </>
  );
}

function EdgeSwatch({ color }: { color: string }) {
  // Codebook stores 'edge-color-seq-N', CSS variable is '--edge-N'
  const n = /\d+$/.exec(color)?.[0] ?? '1';
  return (
    <span
      className="inline-block h-0.5 w-4 rounded-full"
      style={{ backgroundColor: `var(--edge-${n})` }}
    />
  );
}
