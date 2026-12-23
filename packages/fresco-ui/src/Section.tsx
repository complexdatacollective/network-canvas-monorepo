'use client';

import { Collapsible } from '@base-ui/react/collapsible';
import type { ReactNode } from 'react';
import {
  createElement,
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';

import { ContainerButtonSize } from './ContainerButtonSize';
import { FieldUnmountPolicyProvider } from './form/FieldUnmountPolicy';
import { FormStoreContext } from './form/store/formStoreProvider';
import Surface, { useSurfaceDepth } from './layout/Surface';
import Toggle from './Toggle';
import {
  EnclosingHeadingLevel,
  headingTagBelow,
  type HeadingTag,
  useEnclosingHeadingLevel,
} from './typography/EnclosingHeadingLevel';
import Heading from './typography/Heading';
import Paragraph from './typography/Paragraph';
import { pictureOf } from './utils/pictureOf';

type SectionBaseProps = {
  title: ReactNode;
  /**
   * Text shown beneath the title, which also describes the section. A string
   * is one paragraph; elements, such as paragraphs and a list, are laid out as
   * given.
   */
  description?: ReactNode;
  disabled?: boolean;
  /**
   * DOM id for the section element, so an outline elsewhere on the page can
   * link to it. Supplying one also makes the section programmatically
   * focusable: the outline moves focus here, and because the element is a
   * region named by its own heading, arriving announces the section's title.
   */
  id?: string;
  /** A small control shown beside the title, such as a link to help. */
  headerAction?: ReactNode;
  /**
   * The section's accessible name, for a section whose title would repeat the
   * name of another region on the same screen. A section is a `region`
   * landmark named by its title, and a screen reader's list of landmarks
   * cannot tell two regions with the same name apart. The title is still the
   * section's heading. Without this, the title names the section.
   */
  accessibleName?: string;
  children?: ReactNode;
};

type SectionToggleProps =
  | {
      toggleable: true;
      defaultOpen?: boolean;
      /** Return false to block the requested open-state change. */
      onOpenChange?: (open: boolean) => boolean | Promise<boolean>;
    }
  | {
      toggleable?: false;
      defaultOpen?: never;
      onOpenChange?: never;
    };

export type SectionProps = SectionBaseProps & SectionToggleProps;

const subscribeToNothing = () => () => {};

/**
 * The tag a section's title carries: one level below the nearest heading
 * above it.
 *
 * Nearest, not outermost. A dialog says it encloses an `h2`, but a section in
 * that dialog then writes an `h3` of its own, and everything inside THAT
 * section belongs under the `h3` — the section it is in, not the dialog the
 * section is in. So a section states its own level for its subtree, and the
 * next heading down counts from there. That is what makes a nested section an
 * `h4` and an alert raised inside it an `h4` too, rather than both of them
 * being peers of the section that contains them.
 *
 * Absent any enclosing heading — an ordinary page — the level Surface depth
 * gives is the one to state, because on a page that is the inference that
 * works.
 */
const sectionHeadingTag = (
  enclosingLevel: HeadingTag | null,
  surfaceLevel: HeadingTag,
): HeadingTag =>
  enclosingLevel === null ? surfaceLevel : headingTagBelow(enclosingLevel);

/** The picture of a closing section's contents, for as long as it shrinks. */
function ClosingContents({ picture }: { picture: Node | null }) {
  const place = useRef<HTMLDivElement>(null);
  // A layout effect, so that it is in place before the panel around it
  // measures how tall it is as it starts to close.
  useLayoutEffect(() => {
    place.current?.replaceChildren(...(picture === null ? [] : [picture]));
  }, [picture]);
  return <div ref={place} inert aria-hidden="true" />;
}

/**
 * A single-panel form section. Closing a toggleable section takes its contents
 * off the page at once and clears descendant Fresco field values, while a
 * picture of the contents shrinks away in their place. The cleared values
 * remain absent when the section is reopened during the same form session.
 */
export default function Section({
  title,
  description,
  toggleable = false,
  defaultOpen = true,
  onOpenChange,
  disabled = false,
  id,
  headerAction,
  accessibleName,
  children,
}: SectionProps) {
  const titleId = useId();
  const descriptionId = useId();
  const surfaceDepth = useSurfaceDepth();
  const headingLevel = surfaceDepth === 0 ? 'h3' : 'h4';
  const enclosingHeadingLevel = useEnclosingHeadingLevel();
  const headingTag = sectionHeadingTag(enclosingHeadingLevel, headingLevel);
  const [open, setOpen] = useState(toggleable ? defaultOpen : true);
  const [isChangePending, setIsChangePending] = useState(false);
  const changePending = useRef(false);
  const discardOnUnmountRef = useRef(false);
  const contents = useRef<HTMLFieldSetElement>(null);
  const [closingPicture, setClosingPicture] = useState<Node | null>(null);
  const formStore = useContext(FormStoreContext);
  const formRestoreVersion = useSyncExternalStore(
    formStore?.subscribe ?? subscribeToNothing,
    () => formStore?.getState().formRestoreVersion ?? 0,
    () => 0,
  );
  const previousFormRestoreVersion = useRef(formRestoreVersion);

  // A form host can restore configuration while this Section remains mounted.
  // Reapply the caller's default for that explicit restore only; ordinary
  // defaultOpen prop changes keep the conventional initial-value semantics
  // and cannot reopen a Section the user deliberately closed.
  useEffect(() => {
    if (
      !toggleable ||
      previousFormRestoreVersion.current === formRestoreVersion
    )
      return;
    previousFormRestoreVersion.current = formRestoreVersion;
    discardOnUnmountRef.current = false;
    setOpen(defaultOpen);
  }, [defaultOpen, formRestoreVersion, toggleable]);

  const requestOpenChange = useCallback(
    async (nextOpen: boolean) => {
      if (!toggleable || disabled || changePending.current) return;

      changePending.current = true;
      setIsChangePending(true);
      // Taken before the host is asked, as it may clear the values as it
      // answers.
      const picture =
        nextOpen || contents.current === null
          ? null
          : pictureOf(contents.current);
      try {
        const requestedChange = onOpenChange?.(nextOpen);
        const permitted =
          requestedChange === undefined || typeof requestedChange === 'boolean'
            ? (requestedChange ?? true)
            : await requestedChange;
        if (!permitted) return;

        discardOnUnmountRef.current = !nextOpen;
        setClosingPicture(picture);
        setOpen(nextOpen);
      } finally {
        changePending.current = false;
        setIsChangePending(false);
      }
    },
    // oxlint-disable-next-line react/memo-dependencies -- all three are read above; the rule cannot follow a try/finally and reports every dependency of one as unused
    [disabled, onOpenChange, toggleable],
  );

  const heading = (
    <Heading
      id={titleId}
      level={headingLevel}
      margin="none"
      // The element only — `level` still carries the type treatment.
      {...(headingTag === headingLevel
        ? {}
        : { render: createElement(headingTag) })}
    >
      {title}
    </Heading>
  );

  return (
    <Collapsible.Root
      open={toggleable ? open : true}
      onOpenChange={(nextOpen) => void requestOpenChange(nextOpen)}
      disabled={disabled}
      className="mb-10 w-full last:mb-0"
    >
      <Surface
        as="section"
        noContainer
        spacing="none"
        shadow="sm"
        id={id}
        // Only a section an outline can address needs to receive focus, and
        // -1 keeps it out of the tab sequence either way.
        tabIndex={id === undefined ? undefined : -1}
        aria-label={accessibleName}
        aria-labelledby={accessibleName === undefined ? titleId : undefined}
        aria-describedby={description ? descriptionId : undefined}
        aria-disabled={disabled || undefined}
        className="group w-full overflow-visible!"
      >
        <ContainerButtonSize size="sm">
          <header className="flex items-start justify-between gap-6 px-8 py-6">
            <div className="min-w-0 group-aria-disabled:opacity-50">
              {headerAction === undefined ? (
                heading
              ) : (
                // As tall as the small icon button that a header action usually
                // is, so the header keeps its height while an action that its
                // host loads later is not drawn yet.
                <div className="flex min-h-10 items-center gap-2">
                  {heading}
                  {headerAction}
                </div>
              )}
              {description && (
                <Paragraph
                  id={descriptionId}
                  emphasis="muted"
                  className="mt-2 mb-0!"
                  // A description made of elements can hold paragraphs and
                  // lists, which a <p> cannot contain.
                  render={typeof description === 'string' ? undefined : <div />}
                >
                  {description}
                </Paragraph>
              )}
            </div>

            {toggleable && (
              <Collapsible.Trigger
                aria-busy={isChangePending || undefined}
                aria-labelledby={titleId}
                aria-describedby={description ? descriptionId : undefined}
                disabled={isChangePending}
                render={(triggerProps, state) => (
                  <Toggle
                    {...triggerProps}
                    checked={state.open}
                    disabled={state.disabled || isChangePending}
                    size="md"
                    className="shrink-0"
                  />
                )}
              />
            )}
          </header>

          {/*
          Clipped as it opens and closes, without being a box that scrolls:
          one that could scroll would hold what sticks inside it (a block's
          tab in a rich text) to itself rather than to the page.
        */}
          <Collapsible.Panel className="h-(--collapsible-panel-height) overflow-clip border-t border-current/10 opacity-100 transition-[height,opacity] duration-200 data-ending-style:h-0 data-ending-style:opacity-0 data-starting-style:h-0 data-starting-style:opacity-0 motion-reduce:transition-none">
            {open ? (
              <FieldUnmountPolicyProvider
                discardOnUnmountRef={discardOnUnmountRef}
              >
                <fieldset
                  ref={contents}
                  disabled={disabled}
                  className="m-0 min-w-0 border-0 px-8 py-6 disabled:opacity-60"
                >
                  {/* The title above is the nearest heading to everything in
                    here, so this is where the ladder continues from. Without
                    it a nested section counted from the dialog rather than
                    from the section it sits in, and an alert's title landed
                    beside its own section's heading instead of under it. */}
                  <EnclosingHeadingLevel level={headingTag}>
                    {children}
                  </EnclosingHeadingLevel>
                </fieldset>
              </FieldUnmountPolicyProvider>
            ) : (
              <ClosingContents picture={closingPicture} />
            )}
          </Collapsible.Panel>
        </ContainerButtonSize>
      </Surface>
    </Collapsible.Root>
  );
}
