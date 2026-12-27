import type { Route } from 'next';
import { useRouter } from 'next/navigation';
import type { ComponentProps } from 'react';

/** In place of `next/link`: a press navigates with the router of the test. */
export default function NextLinkStub({
  children,
  href,
  onNavigate,
  replace,
  scroll: _scroll,
  ...props
}: ComponentProps<'a'> & {
  href: Route;
  replace?: boolean;
  scroll?: boolean;
  onNavigate?: (event: { preventDefault: () => void }) => void;
}) {
  const router = useRouter();
  return (
    <a
      href={href}
      {...props}
      onClick={(event) => {
        event.preventDefault();
        if (event.metaKey) return;
        let prevented = false;
        onNavigate?.({
          preventDefault: () => {
            prevented = true;
          },
        });
        if (!prevented) router[replace ? 'replace' : 'push'](href);
      }}
    >
      {children}
    </a>
  );
}
