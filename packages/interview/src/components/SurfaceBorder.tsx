import { floatingBorderVariants } from '@codaco/fresco-ui/styles/controlVariants';
import { cx } from '@codaco/fresco-ui/utils/cva';

/**
 * The border of a surface that floats over a stage and changes shape. It is
 * drawn over the surface's contents, so that it takes no room from them, and
 * follows the surface's corners. Render it last inside the surface.
 */
export default function SurfaceBorder() {
  return (
    <div
      aria-hidden
      className={cx(
        'pointer-events-none absolute inset-0 rounded-[inherit]',
        floatingBorderVariants(),
      )}
    />
  );
}
