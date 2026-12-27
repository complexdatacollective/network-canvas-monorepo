import type { LucideIcon } from 'lucide-react';
import { type ReactNode, useId } from 'react';

import Heading from '@codaco/fresco-ui/typography/Heading';

type ChangeListProps = Readonly<{
  title: string;
  icon: LucideIcon;
  /** The icon warns about something that a person must correct. */
  isProblem?: boolean;
  items: readonly Readonly<{
    key: string;
    /** The part of the protocol that the content is about. */
    name?: ReactNode;
    content: ReactNode;
  }>[];
}>;

/** A list of parts of a protocol, with what happens to each of them. */
export default function ChangeList({
  title,
  icon: Icon,
  isProblem = false,
  items,
}: ChangeListProps) {
  const id = useId();
  return (
    <>
      <Heading
        id={id}
        level="h3"
        className="mt-6 flex items-center gap-2 text-base"
      >
        <Icon
          aria-hidden
          className={
            isProblem
              ? 'text-destructive size-5 shrink-0'
              : 'text-primary-ink size-5 shrink-0'
          }
        />
        {title}
      </Heading>
      <ul
        aria-labelledby={id}
        className="border-outline divide-outline mb-6 divide-y rounded-sm border text-sm"
      >
        {items.map(({ key, name, content }) => (
          <li
            key={key}
            className="flex flex-wrap gap-x-6 gap-y-1 px-5 py-3 wrap-anywhere"
          >
            {name !== undefined && (
              <span dir="auto" className="text-match-parent basis-52 font-bold">
                {name}
              </span>
            )}
            <span className="min-w-0 flex-1 basis-60">{content}</span>
          </li>
        ))}
      </ul>
    </>
  );
}
