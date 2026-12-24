import { NativeLink } from '@codaco/fresco-ui/NativeLink';
import { cx } from '@codaco/fresco-ui/utils/cva';

import type { UsageMeta } from '../display/codebookUsage.ts';
import { useEditorHost } from '../host/EditorHostProvider.tsx';

/**
 * The places that use something in the codebook, one under another, or beside
 * each other where there is room (`inline`). A stage links to its editor; a
 * place within the codebook, such as a validation rule, has no page of its
 * own.
 */
export const UsageLinks = ({
  usage,
  inline = false,
}: Readonly<{ usage: readonly UsageMeta[]; inline?: boolean }>) => {
  const { Link } = useEditorHost().links;
  return (
    <ul
      className={cx(
        'flex gap-x-4 gap-y-1',
        inline ? 'flex-wrap' : 'flex-col items-start',
      )}
    >
      {usage.map(({ id, label }, index) => (
        // Two places in the codebook can be described with the same words.
        <li
          key={id ?? `${index}-${label}`}
          className="max-w-full wrap-anywhere"
        >
          {id === undefined ? (
            <bdi>{label}</bdi>
          ) : (
            <NativeLink
              render={({ className, children }) => (
                <Link
                  place={{ page: 'stage', stageId: id }}
                  className={className}
                >
                  {children}
                </Link>
              )}
            >
              <bdi>{label}</bdi>
            </NativeLink>
          )}
        </li>
      ))}
    </ul>
  );
};
