import { cx } from '@codaco/fresco-ui/utils/cva';

import GuardedLink from './navigation/GuardedLink';

const groupClasses =
  'group text-link focusable rounded-sm font-semibold transition-all duration-300 ease-in-out';
const spanClasses =
  'from-link to-link bg-linear-to-r bg-size-[0%_2px] bg-bottom-left bg-no-repeat rtl:bg-bottom-right pb-[2px] transition-all duration-200 ease-out group-hover:bg-size-[100%_2px]';

export default function Link({
  className,
  ...props
}: React.ComponentProps<typeof GuardedLink>) {
  return (
    <GuardedLink className={cx(groupClasses, className)} {...props}>
      <span className={spanClasses}>{props.children}</span>
    </GuardedLink>
  );
}
