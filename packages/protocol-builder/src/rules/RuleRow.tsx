import { Pencil, Trash2 } from 'lucide-react';
import { motion } from 'motion/react';
import { type ReactNode, type Ref, useId, useRef } from 'react';

import { IconButton } from '@codaco/fresco-ui/Button';
import useTokenRadius from '@codaco/fresco-ui/hooks/useTokenRadius';
import { cx } from '@codaco/fresco-ui/utils/cva';

import RulePreview, { type RulePreviewProps } from './RulePreview.tsx';

type RuleRowProps = Readonly<{
  /** The rule, and how it is read (`RulePreview`). */
  rule: Pick<
    RulePreviewProps,
    'description' | 'codebook' | 'brief' | 'aboutEdge'
  >;
  /** Drawn before the rule: the handle that moves it. */
  handle?: ReactNode;
  /** The place of the rule in its list, by which an error refers to it. */
  position?: string;
  /** Draws both buttons disabled, whether or not they have something to do. */
  disabled?: boolean;
  /** Absent for a rule that can only be read, which then has no button. */
  onEdit?: (() => void) | undefined;
  /** Absent for a rule that cannot be deleted. */
  onDelete?: (() => void) | undefined;
  editRef?: Ref<HTMLButtonElement> | undefined;
  deleteRef?: Ref<HTMLButtonElement> | undefined;
  /** The place of the rule in its case, by which its Edit button is found. */
  caseRule?: number;
  /**
   * What the row and the dialog that edits the rule share, so that the dialog
   * grows out of the row and shrinks back to it. Absent in a rule list, whose
   * own rows do so.
   */
  layoutId?: string;
  /** Whether that dialog is open. */
  isBeingEdited?: boolean;
}>;

/**
 * One rule among others, with the buttons that edit and delete it beside it,
 * however narrow the row is: the rule then takes more lines. A row of a rule
 * list, laid out as every other compact list is (`Options`), and a rule of a
 * case, are the same row.
 *
 * Both buttons act on this one rule, so both are named from the rule's sentence
 * instead of repeating one generic name down the list. The words for the
 * actions are read only by a screen reader, so they are English.
 */
export default function RuleRow({
  rule,
  handle,
  position,
  disabled = false,
  onEdit,
  onDelete,
  editRef,
  deleteRef,
  caseRule,
  layoutId,
  isBeingEdited = false,
}: RuleRowProps) {
  const id = useId();
  const canEdit = disabled || onEdit !== undefined;
  const canDelete = disabled || onDelete !== undefined;
  const row = useRef<HTMLDivElement>(null);
  const borderRadius = useTokenRadius(row);
  return (
    <motion.div
      ref={row}
      className={cx(
        'flex w-full min-w-0 gap-2 rounded',
        // In an outline, everything is on the first line of the rule.
        position === undefined ? 'items-center' : 'items-start',
      )}
      {...(layoutId !== undefined && {
        layoutId,
        // Measured only as the dialog opens and closes, so that no other
        // change moves the row.
        layoutDependency: isBeingEdited,
        style: { borderRadius },
      })}
    >
      {position === undefined ? (
        handle
      ) : (
        <span className="flex h-10 shrink-0 items-center gap-2">
          {handle}
          <span className="font-heading min-w-4 text-center font-bold tabular-nums">
            {position}
          </span>
        </span>
      )}
      <div className={cx('min-w-0 grow', position !== undefined && 'py-1')}>
        <RulePreview {...rule} id={`${id}-rule`} />
      </div>
      {(canEdit || canDelete) && (
        <div className="flex shrink-0 items-center gap-1">
          <span id={`${id}-edit`} hidden lang="en">
            Edit rule:
          </span>
          <span id={`${id}-delete`} hidden lang="en">
            Delete rule:
          </span>
          {canEdit && (
            <IconButton
              ref={editRef}
              icon={<Pencil />}
              aria-labelledby={`${id}-edit ${id}-rule`}
              data-case-rule={caseRule}
              variant="text"
              size="sm"
              className="focus:outline-current"
              disabled={disabled}
              onClick={onEdit}
            />
          )}
          {canDelete && (
            <IconButton
              ref={deleteRef}
              icon={<Trash2 />}
              aria-labelledby={`${id}-delete ${id}-rule`}
              variant="text"
              size="sm"
              className="focus:outline-current"
              disabled={disabled}
              onClick={onDelete}
            />
          )}
        </div>
      )}
    </motion.div>
  );
}
