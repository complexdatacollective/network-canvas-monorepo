import { Pattern } from '@codaco/art';
import { cx } from '@codaco/fresco-ui/utils/cva';

/** The pattern that belongs to the name of a protocol. */
export default function ProtocolArt({
  name,
  className,
}: Readonly<{ name: string; className?: string }>) {
  return (
    <div
      aria-hidden
      className={cx('relative shrink-0 overflow-clip rounded-xs', className)}
    >
      <Pattern seed={name} className="absolute inset-0 size-full" />
    </div>
  );
}
