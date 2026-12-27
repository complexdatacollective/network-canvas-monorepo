import { fireEvent, render, screen, within } from '@testing-library/react';
import { useRef } from 'react';
import { describe, expect, test, vi } from 'vitest';

import { usePanZoom } from '@codaco/fresco-ui/canvas/usePanZoom';
import { SegmentedToolbar } from '@codaco/fresco-ui/SegmentedToolbar';

import { PedigreeViewport, usePedigreeZoomButtons } from '../PedigreeCanvas';

const Pedigree = ({ onShowWholeFamily }: { onShowWholeFamily: () => void }) => {
  const viewportRef = useRef<HTMLElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const panZoom = usePanZoom({ viewportRef, contentRef });
  const buttons = usePedigreeZoomButtons({ panZoom, onShowWholeFamily });
  return (
    <>
      <PedigreeViewport
        viewportRef={viewportRef}
        contentRef={contentRef}
        panZoom={panZoom}
      >
        <div>Mother</div>
      </PedigreeViewport>
      <SegmentedToolbar aria-label="View controls">{buttons}</SegmentedToolbar>
    </>
  );
};

describe('the pedigree canvas', () => {
  test('is a region named for the family, with its padding and test ids', () => {
    render(<Pedigree onShowWholeFamily={vi.fn()} />);

    const canvas = screen.getByRole('region', { name: 'Your family' });
    expect(canvas).toBe(screen.getByTestId('pedigree-canvas'));
    const content = within(canvas).getByTestId('pedigree-canvas-content');
    expect(content).toHaveClass('p-40');
    expect(content).toHaveTextContent('Mother');
  });

  test('has the zoom controls, by name and test id', () => {
    const onShowWholeFamily = vi.fn();
    render(<Pedigree onShowWholeFamily={onShowWholeFamily} />);

    for (const [name, testId] of [
      ['Zoom out', 'pedigree-zoom-out'],
      ['Zoom in', 'pedigree-zoom-in'],
      ['Show the whole family', 'pedigree-zoom-fit'],
    ] as const) {
      expect(screen.getByRole('button', { name })).toBe(
        screen.getByTestId(testId),
      );
    }
    fireEvent.click(screen.getByTestId('pedigree-zoom-fit'));
    expect(onShowWholeFamily).toHaveBeenCalledOnce();
  });
});
