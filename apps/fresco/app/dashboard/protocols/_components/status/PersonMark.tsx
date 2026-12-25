import { cx } from '@codaco/fresco-ui/utils/cva';
import type { Person } from '~/lib/protocol-editing/viewModels';

const initialsOf = (username: string) => {
  const words = username.split(/\s+/u).filter((word) => word !== '');
  const [first] = words;
  if (first === undefined) return '?';
  const last = words.length > 1 ? words.at(-1) : undefined;
  return [first, last]
    .flatMap((word) => Array.from(word ?? '').slice(0, 1))
    .join('')
    .toLocaleUpperCase();
};

/** The initials of a person, beside the person's whole name. */
export default function PersonMark({
  person,
  className,
}: Readonly<{ person: Pick<Person, 'username'>; className?: string }>) {
  return (
    <span
      aria-hidden
      className={cx(
        'font-heading bg-info/20 text-text inline-flex size-6 shrink-0 items-center justify-center rounded-xs text-xs font-bold',
        className,
      )}
    >
      {initialsOf(person.username)}
    </span>
  );
}
