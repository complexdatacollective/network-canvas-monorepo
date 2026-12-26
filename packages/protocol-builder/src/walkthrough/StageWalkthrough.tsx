import { Minus } from 'lucide-react';
import { AnimatePresence, motion, useIsPresent } from 'motion/react';
import {
  Suspense,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  type CSSProperties,
  type KeyboardEvent,
} from 'react';
import { createPortal } from 'react-dom';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Button, IconButton } from '@codaco/fresco-ui/Button';
import CloseButton from '@codaco/fresco-ui/CloseButton';
import { ContainerButtonSize } from '@codaco/fresco-ui/ContainerButtonSize';
import { MotionSurface } from '@codaco/fresco-ui/layout/Surface';
import { springs } from '@codaco/fresco-ui/motion';
import { usePortalContainer } from '@codaco/fresco-ui/PortalContainer';
import { usePrefersReducedMotion } from '@codaco/fresco-ui/reducedMotion';
import {
  ALLOWED_MARKDOWN_SECTION_TAGS,
  applicationTextUrlTransform,
  RenderMarkdown,
} from '@codaco/fresco-ui/RenderMarkdown';
import { ScrollArea } from '@codaco/fresco-ui/ScrollArea';
import Eyebrow from '@codaco/fresco-ui/typography/Eyebrow';
import Heading from '@codaco/fresco-ui/typography/Heading';
import { cx } from '@codaco/fresco-ui/utils/cva';

import { useEditorHost } from '../host/EditorHostProvider.tsx';
import { useStageEdit } from '../stageEdit.tsx';
import type { WalkthroughBlock, WalkthroughStep } from './parseWalkthrough.ts';
import Practices from './Practices.tsx';
import SceneBoundary from './SceneBoundary.tsx';
import { SCENES } from './scenes/sceneRegistry.ts';
import { STEP_SECONDS, usePanel } from './usePanel.ts';
import { useShownSteps } from './useShownSteps.ts';
import { useStepTarget } from './useStepTarget.ts';
import { useWalkthrough } from './useWalkthrough.ts';
import {
  closeWalkthrough,
  goToWalkthroughStep,
  setWalkthroughCollapsed,
  setWalkthroughSection,
  placeAmong,
  takeWalkthroughFocus,
  useWalkthroughState,
} from './walkthroughStore.ts';

const messages = defineMessages({
  back: {
    id: 'protocolBuilder.walkthrough.back',
    defaultMessage: 'Back',
    description: 'Button that returns to the previous walkthrough step.',
  },
  next: {
    id: 'protocolBuilder.walkthrough.next',
    defaultMessage: 'Next',
    description: 'Button that moves to the next walkthrough step.',
  },
  finish: {
    id: 'protocolBuilder.walkthrough.finish',
    defaultMessage: 'Finish',
    description: 'Button on the last walkthrough step that closes it.',
  },
  walkthrough: {
    id: 'protocolBuilder.walkthrough.eyebrow',
    defaultMessage: 'Walkthrough',
    description:
      'Small label at the top of the walkthrough panel, above the name of the stage type it is about.',
  },
  collapse: {
    id: 'protocolBuilder.walkthrough.collapse',
    defaultMessage: 'Hide the walkthrough for now',
    description:
      'Button that minimises the walkthrough panel to the “Resume walkthrough” button beside the name of the stage, so the researcher can work on the page behind it. That button opens it again at the same step.',
  },
});

const MARKDOWN_TAGS = [...ALLOWED_MARKDOWN_SECTION_TAGS, 'img', 'code'];

/** The old step's text fades out over the first half of a step change… */
const TEXT_OUT = { duration: STEP_SECONDS / 2, ease: 'easeIn' } as const;
/** …and the new step's over the second half. */
const TEXT_IN = {
  duration: STEP_SECONDS / 2,
  delay: STEP_SECONDS / 2,
  ease: 'easeOut',
} as const;
const NO_MOTION = { duration: 0 } as const;

/**
 * The room the panel keeps to: below the navigation bar (and any notice
 * above the editor), above the editor's toolbar, and after whatever the host
 * keeps at the start of the page, such as a menu. A viewport too short to
 * leave a usable panel between the two (a small window, or a page zoomed to
 * 400%) gives the panel the whole viewport instead, over both bars.
 */
const ROOM =
  'start-[calc(var(--walkthrough-covered-start)+0.75rem)] end-3 top-[calc(100dvh-var(--protocol-builder-page-height)+var(--walkthrough-covered-top)+0.75rem)] bottom-24 [@media(max-height:30rem)]:top-3 [@media(max-height:30rem)]:bottom-3';

/** How much of the page the host's own bars and menus cover: CSS lengths. */
type Covered = Readonly<{ top: string; start: string }>;

const roomStyle = (
  covered: Covered,
): CSSProperties &
  Record<
    '--walkthrough-covered-top' | '--walkthrough-covered-start',
    string
  > => ({
  'pointerEvents': 'none',
  '--walkthrough-covered-top': covered.top,
  '--walkthrough-covered-start': covered.start,
});

/** A guide to the stage being edited, in a panel floating over the editor. */
export default function StageWalkthrough({
  coveredTop,
  coveredStart = '0px',
}: Readonly<{
  /**
   * How much of the top of the page the host's bars cover: a CSS length,
   * which may use any custom property that the page declares.
   */
  coveredTop: string;
  /** The same for a menu at the start of the page, if the host has one. */
  coveredStart?: string;
}>) {
  const { identity, formId } = useStageEdit();
  const walkthrough = useWalkthrough(identity?.type);
  const open = useWalkthroughState((state) => state.open);
  const collapsed = useWalkthroughState((state) => state.collapsed);

  useEffect(() => () => closeWalkthrough({ restoreFocus: false }), []);

  // Minimised, the walkthrough is the button beside the stage's name instead.
  if (!open || collapsed || walkthrough === undefined) return null;
  if (walkthrough.steps.length === 0) return null;

  return (
    <WalkthroughPanel
      title={walkthrough.title}
      steps={walkthrough.steps}
      covered={{ top: coveredTop, start: coveredStart }}
      formId={formId}
    />
  );
}

function WalkthroughPanel({
  title,
  steps,
  covered,
  formId,
}: Readonly<{
  title: string;
  steps: readonly WalkthroughStep[];
  covered: Covered;
  formId: string;
}>) {
  const current = useWalkthroughState((state) => state.step);
  const shown = useShownSteps(steps, formId);
  const index = placeAmong(current, shown);
  const place = shown[index];
  const step = place === undefined ? undefined : steps[place];
  const section = step?.section;

  useEffect(() => {
    setWalkthroughSection(section);
    return () => setWalkthroughSection(undefined);
  }, [section]);

  const target = useStepTarget(section, step?.field, step?.control, formId);
  if (step === undefined) return null;

  const back = shown[index - 1];
  const next = shown[index + 1];
  return (
    <WalkthroughCard
      title={title}
      step={step}
      index={index}
      total={shown.length}
      target={target}
      onBack={back === undefined ? undefined : () => goToWalkthroughStep(back)}
      onNext={
        next === undefined
          ? () => closeWalkthrough()
          : () => goToWalkthroughStep(next)
      }
      isLast={next === undefined}
      covered={covered}
      formId={formId}
    />
  );
}

/**
 * One segment per step, filled up to the step the researcher is on. Hidden
 * from assistive technology, which is told the same position in words.
 */
function StepSegments({
  index,
  total,
}: Readonly<{ index: number; total: number }>) {
  return (
    <div aria-hidden className="flex min-w-0 gap-1">
      {Array.from({ length: total }, (_, i) => (
        <span
          key={i}
          className={cx(
            'h-1 flex-1 rounded-full transition-colors duration-200 ease-out',
            i <= index ? 'bg-primary' : 'bg-current/10',
          )}
        />
      ))}
    </div>
  );
}

/**
 * The walkthrough as a card floating over the editor, beside the section its
 * step is about, or in the corner above the toolbar; as tall as its step,
 * with the footer pinned and long copy scrolling in the body. `usePanel`
 * places and sizes it.
 */
function WalkthroughCard({
  title,
  step,
  index,
  total,
  target,
  onBack,
  onNext,
  isLast,
  covered,
  formId,
}: Readonly<{
  title: string;
  step: WalkthroughStep;
  index: number;
  total: number;
  target: HTMLElement | null;
  onBack: (() => void) | undefined;
  onNext: () => void;
  isLast: boolean;
  covered: Covered;
  formId: string;
}>) {
  const intl = useAppIntl();
  const headingId = useId();
  const nextRef = useRef<HTMLButtonElement>(null);
  const reducedMotion = usePrefersReducedMotion() === true;
  const focusRequest = useWalkthroughState((state) => state.focusRequest);
  const portalContainer = usePortalContainer();

  // On mount, and whenever the researcher asks for the panel again.
  const focusedFor = useRef<number | null>(null);
  useEffect(() => {
    if (focusedFor.current === focusRequest) return;
    focusedFor.current = focusRequest;
    if (takeWalkthroughFocus()) nextRef.current?.focus({ preventScroll: true });
  }, [focusRequest]);

  const {
    origin,
    card,
    bounds,
    surface,
    header,
    viewport,
    content,
    footer,
    dragControls,
    x,
    y,
    height,
    width,
    sized,
    ring,
    startDrag,
    settle,
    showStep,
  } = usePanel(target, reducedMotion, formId);

  return (
    <>
      {/*
        The room and the ring are rendered in place rather than in the overlay
        layer. The room inherits what the page declares about the host's bars,
        and the ring stacks with the editor: above the page, below the
        navigation bar and the toolbar.
      */}
      <div
        ref={bounds}
        aria-hidden
        className={cx('fixed', ROOM)}
        style={roomStyle(covered)}
      />
      <motion.div
        aria-hidden
        data-walkthrough-ring
        className={cx(
          'ring-warning pointer-events-none fixed rounded ring-4',
          // A control in a toolbar or a menu is ringed over it.
          step.control === undefined ? 'z-10' : 'z-50',
        )}
        style={{
          top: ring.top,
          left: ring.left,
          width: ring.width,
          height: ring.height,
          opacity: ring.opacity,
        }}
      />
      {createPortal(
        // The panel's offset is measured from this box, which never moves.
        // oxlint-disable-next-line tailwindcss/enforce-logical -- the panel is placed from measured viewport coordinates, which start at the left
        <div ref={origin} className="pointer-events-none fixed top-0 left-0">
          <motion.div
            ref={card}
            drag
            dragListener={false}
            dragControls={dragControls}
            dragMomentum={false}
            onDragEnd={settle}
            style={{ x, y, width: sized ? width : undefined }}
            // oxlint-disable-next-line tailwindcss/enforce-logical -- placed from measured viewport coordinates, which start at the left
            className="pointer-events-auto absolute top-0 left-0 flex w-[min(30rem,calc(100vw-3rem))] flex-col"
          >
            <MotionSurface
              ref={surface}
              as="section"
              aria-labelledby={headingId}
              floating
              shadow="none"
              spacing="none"
              noContainer
              onKeyDown={closeOnEscape}
              className="effect-shadow-lg flex min-h-0 w-full flex-col overflow-hidden"
              style={{ height: sized ? height : undefined }}
              initial={
                reducedMotion ? false : { opacity: 0, y: 16, scale: 0.98 }
              }
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={springs.snap}
            >
              {/* It floats over the page as a popover does. */}
              <ContainerButtonSize size="sm">
                <header
                  ref={header}
                  onPointerDown={startDrag}
                  className="flex shrink-0 cursor-grab touch-none flex-col px-5 pt-4 select-none active:cursor-grabbing"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 flex-col">
                      <Eyebrow className="text-current/70">
                        {intl.formatMessage(messages.walkthrough)}
                      </Eyebrow>
                      {/* Walkthrough content is English in every interface language. */}
                      <span
                        lang="en"
                        dir="ltr"
                        className="font-heading text-match-parent truncate text-sm font-bold"
                      >
                        {title}
                      </span>
                    </div>
                    <div className="-me-2 flex shrink-0 items-center">
                      <IconButton
                        variant="text"
                        icon={<Minus />}
                        title={intl.formatMessage(messages.collapse)}
                        aria-label={intl.formatMessage(messages.collapse)}
                        onClick={() => setWalkthroughCollapsed(true)}
                      />
                      <CloseButton onClick={() => closeWalkthrough()} />
                    </div>
                  </div>
                </header>
                <ScrollArea
                  ref={viewport}
                  viewportClassName="flex flex-col gap-4 px-5 pt-6 pb-4"
                >
                  {/* The step's text, read out as it changes. */}
                  <div ref={content} aria-live="polite" className="relative">
                    <AnimatePresence
                      mode="popLayout"
                      initial={false}
                      // A new step starts at its top, not where the last one was
                      // scrolled to.
                      onExitComplete={() =>
                        viewport.current?.scrollTo({ top: 0 })
                      }
                    >
                      <StepBody
                        key={index}
                        step={step}
                        headingId={headingId}
                        reducedMotion={reducedMotion}
                        target={target}
                        showStep={showStep}
                      />
                    </AnimatePresence>
                  </div>
                </ScrollArea>
                <footer
                  ref={footer}
                  className="grid shrink-0 grid-cols-[auto_1fr_auto] items-center gap-4 px-5 py-3"
                >
                  <div>
                    <Button
                      variant="text"
                      disabled={onBack === undefined}
                      onClick={() => {
                        // Back disables itself on the first step, and a disabled
                        // button drops focus to the page: hand it to Next first.
                        if (index === 1) nextRef.current?.focus();
                        onBack?.();
                      }}
                    >
                      {intl.formatMessage(messages.back)}
                    </Button>
                  </div>
                  <StepSegments index={index} total={total} />
                  <span className="sr-only" lang="en">
                    {/* oxlint-disable-next-line formatjs/no-literal-string-in-jsx -- screen-reader text */}
                    {`Step ${index + 1} of ${total}`}
                  </span>
                  <div className="flex justify-end">
                    <Button ref={nextRef} color="primary" onClick={onNext}>
                      {intl.formatMessage(
                        isLast ? messages.finish : messages.next,
                      )}
                    </Button>
                  </div>
                </footer>
              </ContainerButtonSize>
            </MotionSurface>
          </motion.div>
        </div>,
        portalContainer ?? document.body,
      )}
    </>
  );
}

/**
 * One step's scene and text. Leaving, it fades out over the new step and is
 * hidden from assistive technology and the keyboard. Arriving, and whenever
 * the element it points at appears or changes, it has the panel take it on
 * screen: everything a step change moves is planned from its height.
 */
function StepBody({
  step,
  headingId,
  reducedMotion,
  target,
  showStep,
}: Readonly<{
  step: WalkthroughStep;
  headingId: string;
  reducedMotion: boolean;
  target: HTMLElement | null;
  showStep: (target: HTMLElement | null) => void;
}>) {
  const { recordEvent, reportError } = useEditorHost();
  const isPresent = useIsPresent();
  useLayoutEffect(() => {
    if (isPresent) showStep(target);
  }, [isPresent, showStep, target]);

  const { scene } = step;
  const Scene = scene === undefined ? undefined : SCENES[scene];
  return (
    <motion.div
      aria-hidden={isPresent ? undefined : true}
      inert={!isPresent}
      className="flex flex-col gap-4"
      initial={reducedMotion ? false : { opacity: 0, x: 12 }}
      animate={{
        opacity: 1,
        x: 0,
        transition: reducedMotion ? NO_MOTION : TEXT_IN,
      }}
      exit={{
        opacity: 0,
        x: reducedMotion ? 0 : -12,
        transition: reducedMotion ? NO_MOTION : TEXT_OUT,
      }}
    >
      {scene !== undefined && Scene !== undefined && (
        <div dir="ltr" className="w-full shrink-0">
          {/* Holds the scene's place while its code loads. */}
          <SceneBoundary
            onError={(error) => {
              reportError(error, 'walkthroughScene');
              recordEvent({ name: 'walkthrough_scene_failed', scene });
            }}
          >
            <Suspense fallback={<div className="aspect-720/412 w-full" />}>
              <Scene />
            </Suspense>
          </SceneBoundary>
        </div>
      )}
      <div className="flex flex-col gap-3">
        {/* Walkthrough content is English in every interface language. */}
        <Heading
          id={isPresent ? headingId : undefined}
          level="h4"
          margin="none"
          lang="en"
          dir="ltr"
        >
          {step.title}
        </Heading>
        {step.blocks.map((block, i) => (
          <Block key={i} block={block} />
        ))}
      </div>
    </motion.div>
  );
}

function Block({ block }: Readonly<{ block: WalkthroughBlock }>) {
  if (block.kind === 'practices') return <Practices items={block.items} />;
  return (
    <RenderMarkdown
      allowedElements={MARKDOWN_TAGS}
      urlTransform={applicationTextUrlTransform}
      render={<div lang="en" dir="ltr" />}
    >
      {block.text}
    </RenderMarkdown>
  );
}

function closeOnEscape(event: KeyboardEvent) {
  if (event.key !== 'Escape') return;
  event.stopPropagation();
  closeWalkthrough();
}
