import { Pencil } from 'lucide-react';
import { type ReactNode, useId } from 'react';

import { useAppIntl } from '@codaco/app-i18n/react';
import { cx } from '@codaco/fresco-ui/utils/cva';
import type {
  Codebook,
  DynamicAttributeType,
} from '@codaco/protocol-validation';
import { readOwnProperty } from '@codaco/shared-consts';

import {
  VariablePill,
  VariablePillDescription,
  type VariablePillProps,
} from '../../fields/VariablePill.tsx';
import { useProtocolLocalization } from '../../localization/ProtocolLocalization.tsx';
import type { CodebookSubject } from '../../protocol-context.ts';
import { codebookOwnerOf } from '../codebookOwners.ts';
import { definitionSummary } from './describeDefinition.ts';

/** One of the dynamic attributes of a codebook owner, for a list of them. */
export type DynamicAttributeEntry = Readonly<{
  id: string;
  name: string;
  type: DynamicAttributeType;
  description?: string;
}>;

/**
 * A pill in a row, with what its value is (`summary`) beside it, and its
 * description under both. Each has an id from `id` (`<id>-name`,
 * `<id>-summary`, `<id>-description`), so that the row's button is named by the
 * first two and described by the last.
 */
export function PillWithDescription({
  id,
  summary,
  description,
  ...pill
}: Omit<VariablePillProps, 'descriptionId' | 'size'> &
  Readonly<{ id: string; summary?: string | undefined }>) {
  return (
    <span className="flex min-w-0 flex-1 flex-col gap-1">
      <span className="flex min-w-0 items-center gap-3">
        <span id={`${id}-name`} className="flex max-w-full min-w-0">
          <VariablePill {...pill} size="md" />
        </span>
        {summary !== undefined && (
          <span
            id={`${id}-summary`}
            title={summary}
            className="min-w-0 flex-1 truncate text-sm"
          >
            {summary}
          </span>
        )}
      </span>
      {description !== undefined && (
        <VariablePillDescription id={`${id}-description`}>
          {description}
        </VariablePillDescription>
      )}
    </span>
  );
}

type CodebookRowProps = Readonly<{
  /** What the button does, in English, for a screen reader. */
  action: string;
  /** The ids of parts of the row that the button's name reads after it. */
  namedBy?: string;
  /** The id of a description in the row, which the button's name omits. */
  describedBy?: string | undefined;
  /** Opens the row's editor; absent where nothing can be opened. */
  onEdit?: (() => void) | undefined;
  disabled?: boolean;
  children: ReactNode;
}>;

const barClassName =
  'bg-surface-2 text-surface-2-contrast flex w-full min-w-0 items-center gap-3 rounded px-4 py-3 text-start';

/**
 * One row of an owner's definitions in the codebook overview: a button that
 * opens the definition's editor, or, where nothing can be opened, the row on
 * its own.
 */
export function CodebookRow({
  action,
  namedBy,
  describedBy,
  onEdit,
  disabled = false,
  children,
}: CodebookRowProps) {
  const actionId = useId();
  if (onEdit === undefined) {
    return <div className={barClassName}>{children}</div>;
  }
  return (
    <button
      type="button"
      className={cx(
        barClassName,
        // Disabled as a Button is: dimmed, with the pencil, and no hover.
        'focusable ui-enabled:hover:bg-surface-3 ui-enabled:hover:text-surface-3-contrast ui-enabled:cursor-pointer ui-disabled:cursor-not-allowed ui-disabled:opacity-50',
      )}
      disabled={disabled}
      aria-labelledby={
        namedBy === undefined ? actionId : `${actionId} ${namedBy}`
      }
      aria-describedby={describedBy}
      onClick={onEdit}
    >
      <span id={actionId} lang="en" className="sr-only">
        {action}
      </span>
      {children}
      <Pencil aria-hidden className="size-4 shrink-0" />
    </button>
  );
}

/**
 * One dynamic attribute in a list: its pill, in the colour and mark of its
 * type, then what its value is, in one line (`definitionSummary`), which is
 * cut short on screen and read in full by a screen reader. Drawn alike in the
 * codebook overview, where the row opens the editor of its owner (`onEdit`),
 * and in that editor, where it has buttons of its own (`actions`).
 */
export function DynamicAttributeRow({
  attribute,
  owner,
  codebook,
  actions,
  onEdit,
  disabled = false,
}: Readonly<{
  attribute: DynamicAttributeEntry;
  owner: CodebookSubject;
  /** The codebook, with the owner as it is being edited. */
  codebook: Readonly<Codebook>;
  actions?: ReactNode;
  onEdit?: (() => void) | undefined;
  disabled?: boolean;
}>) {
  const intl = useAppIntl();
  const localization = useProtocolLocalization();
  const id = useId();
  const definition = readOwnProperty(
    codebookOwnerOf(codebook, owner)?.dynamicAttributes,
    attribute.id,
  );
  const summary =
    definition === undefined
      ? undefined
      : definitionSummary(intl, definition, { codebook, owner, localization });
  const content = (
    <PillWithDescription
      id={id}
      name={attribute.name}
      kind={attribute.type}
      dynamic
      describeKind
      summary={summary}
      description={attribute.description}
    />
  );
  if (actions !== undefined) {
    return (
      <div className="border-outline flex min-w-0 flex-wrap items-center gap-3 rounded border px-4 py-2">
        <div className="flex min-w-0 flex-1 basis-60">{content}</div>
        {actions}
      </div>
    );
  }
  return (
    <CodebookRow
      action="Edit"
      namedBy={
        summary === undefined ? `${id}-name` : `${id}-name ${id}-summary`
      }
      describedBy={
        attribute.description === undefined ? undefined : `${id}-description`
      }
      onEdit={onEdit}
      disabled={disabled}
    >
      {content}
    </CodebookRow>
  );
}
