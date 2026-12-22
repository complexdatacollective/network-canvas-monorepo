import { useSyncExternalStore } from 'react';

import { useAppIntl } from '@codaco/app-i18n/react';
import type { RichTextInlineValueHandle } from '@codaco/fresco-ui/form/fields/RichTextEditor';
import { Popover } from '@codaco/fresco-ui/Popover';
import { parseDynamicValueName } from '@codaco/protocol-validation';

import type { ValuePopoverProps } from './codebookDefinitionSlot.ts';
import {
  type FunctionParameterSource,
  useDynamicTextEnvironment,
} from './editorEnvironment.ts';
import {
  type CatalogFunction,
  functionName,
  functionsOf,
  TODAY,
} from './functionCatalog.ts';
import { FunctionParameters } from './FunctionParameterField.tsx';
import { functionPillDataOf, readsPill } from './functionPill.ts';
import { PillPopoverContent } from './PillPopoverContent.tsx';
import { RemoveFromWordingButton } from './RemoveFromWordingButton.tsx';

type FunctionPopoverProps = ValuePopoverProps &
  Readonly<{
    /**
     * The pill in the text, whose data contains the function's parameters
     * (`FunctionPillData`): what the popover shows, and what its changes
     * change. Absent for Today's date, which has no parameters.
     */
    handle?: RichTextInlineValueHandle;
  }>;

/** For a value with no parameters, which has nothing to follow. */
const neverChanges = () => () => undefined;

/**
 * The popover that a function's pill opens, the second way to change its
 * parameters after the slots in the pill: the function's parameters, which
 * change the pill's data as they are chosen (so they are undone with the
 * text), and Remove from this wording. The editor writes the uses to the
 * owner once every parameter is valid. Today's date has no parameters. Read
 * inside a text's editor (`DynamicTextEnvironment`).
 */
export function FunctionPopover({
  anchor,
  open,
  onOpenChange,
  valueName,
  onRemove,
  handle,
}: FunctionPopoverProps) {
  const intl = useAppIntl();
  const environment = useDynamicTextEnvironment();
  const parsed = parseDynamicValueName(valueName);
  const rootId = parsed?.kind === 'function' ? parsed.id : undefined;
  // Follows every change of the text, undo and redo included.
  const stored = useSyncExternalStore(handle?.subscribe ?? neverChanges, () =>
    handle?.data(),
  );
  const data = rootId === undefined ? undefined : functionPillDataOf(stored);
  const kind: CatalogFunction | undefined =
    parsed?.kind === 'intrinsic' && parsed.name === 'now'
      ? TODAY
      : rootId === undefined
        ? undefined
        : data?.uses[rootId]?.function;
  if (kind === undefined) return null;

  const source: FunctionParameterSource = {
    naming: environment.naming,
    choices: environment.choices,
    entities: environment.entities,
    codebook: environment.codebook,
    readsDynamicAttributes: true,
  };
  const editable =
    environment.editable &&
    environment.writeDefinitions !== undefined &&
    handle !== undefined;

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PillPopoverContent
        anchor={anchor}
        aria-label={functionName(intl, kind)}
        className="w-[min(28rem,90vw)]"
      >
        <div data-function-popover={valueName}>
          <FunctionParameters
            kind={kind}
            {...(rootId !== undefined && { rootId })}
            {...(data !== undefined && { data })}
            onChange={(next) => handle?.update(next)}
            onFieldBlur={() => handle?.closeHistory()}
            source={source}
            {...(rootId !== undefined && {
              refuses: readsPill(
                rootId,
                functionsOf(environment.definitions.functions),
                environment.owner,
                environment.codebook,
              ),
            })}
            readOnly={!editable}
          />
          {onRemove !== undefined && environment.editable && (
            // Spaced here: the parameters' last field or note has no margin.
            <div className="border-outline mt-4 flex justify-end border-t pt-3">
              <RemoveFromWordingButton
                onRemove={() => {
                  onRemove();
                  onOpenChange(false);
                }}
              />
            </div>
          )}
        </div>
      </PillPopoverContent>
    </Popover>
  );
}
