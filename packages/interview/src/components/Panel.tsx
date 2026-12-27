'use client';

import type React from 'react';
import { type ReactNode, useCallback, useState } from 'react';

import Surface, {
  surfaceSpacingVariants,
} from '@codaco/fresco-ui/layout/Surface';
import Heading from '@codaco/fresco-ui/typography/Heading';
import { cva, cx } from '@codaco/fresco-ui/utils/cva';

type PanelProps = Omit<React.HTMLAttributes<HTMLDivElement>, 'title'> & {
  /**
   * The header text, and the button that collapses the panel. A node, so a
   * protocol title showing dynamic values keeps them marked out. Omit for a
   * panel with no header.
   */
  title?: ReactNode;
  minimize?: boolean;
  panelNumber: number;
  noCollapse?: boolean;
  testId?: string;
};

const panelHeadingOwnVariants = cva({
  base: 'border-background flex shrink-0 grow-0 flex-col justify-center border-b-3 text-center',
});

const headingClassNames = cva({
  composes: [surfaceSpacingVariants, panelHeadingOwnVariants],
});

/**
 * Renders a side panel, with a title and `props.children`.
 */

const Panel = ({
  title,
  children,
  minimize = false,
  panelNumber,
  noCollapse = false,
  testId,
  className,
}: PanelProps) => {
  const [collapsed, setCollapsed] = useState(false);

  const toggleCollapsed = useCallback(() => {
    if (noCollapse) {
      return;
    }
    setCollapsed((value) => !value);
  }, [setCollapsed, noCollapse]);

  const panelClasses = cx(
    'elevation-high',
    'flex min-h-0 grow basis-0 flex-col overflow-hidden rounded border-b-10',
    'transition-all duration-500 ease-in-out',
    // The margin takes back the gap that `Panels` puts beside every panel, so
    // the open ones reach both ends of the column.
    minimize && '-mt-6 mb-0 grow-0 basis-0 border-b-0 opacity-0',
    // Restore an auto basis while collapsed so the panel sizes to its title bar
    // instead of shrinking to the base `basis-0`; `shrink-0` keeps the title from
    // being compressed (and clipped by `overflow-hidden`) when the rail is short.
    collapsed && !minimize && 'shrink-0 grow-0 basis-auto',
    panelNumber === 0 && 'border-b-cat-1',
    panelNumber === 1 && 'border-b-cat-2',
    panelNumber === 2 && 'border-b-cat-3',
    panelNumber === 3 && 'border-b-cat-4',
    panelNumber === 4 && 'border-b-cat-5',
    panelNumber === 5 && 'border-b-cat-6',
    panelNumber === 6 && 'border-b-cat-7',
    panelNumber === 7 && 'border-b-cat-8',
    panelNumber === 8 && 'border-b-cat-9',
    panelNumber === 9 && 'border-b-cat-10',
    className,
  );

  const panelContentClasses = cx(
    'flex min-h-0 grow basis-auto flex-col overflow-hidden',
    collapsed && !minimize && 'h-0',
  );

  return (
    <Surface
      className={panelClasses}
      spacing="none"
      shadow="none"
      noContainer
      data-testid={testId}
    >
      {title !== undefined && (
        <button
          type="button"
          className={headingClassNames({ spacing: 'sm' })}
          onClick={toggleCollapsed}
        >
          <Heading level="h3" margin="none">
            {title}
          </Heading>
        </button>
      )}
      <div className={panelContentClasses}>{children}</div>
    </Surface>
  );
};

export default Panel;
