import { type ReactNode, useState } from 'react';

import { useAppIntl } from '@codaco/app-i18n/react';
import type {
  InlineValueMenuRequest,
  RichTextInlineValueSlots,
} from '@codaco/fresco-ui/form/fields/RichTextEditor';
import { Popover, PopoverContent } from '@codaco/fresco-ui/Popover';
import { presentationalTextValue } from '@codaco/fresco-ui/PresentationalText';
import { cx } from '@codaco/fresco-ui/utils/cva';
import type { Codebook, Functions } from '@codaco/protocol-validation';

import { nodeTypeColor } from '../attributeGroups.ts';
import { edgeTypeColor } from '../EdgeTypeChip.tsx';
import {
  type VariablePillSize,
  variablePillFrameSpec,
  variablePillSpec,
} from '../VariablePill.tsx';
import type { FunctionParameterSource } from './editorEnvironment.ts';
import {
  type FunctionValueNames,
  functionParameters,
} from './functionCatalog.ts';
import {
  type FunctionPillData,
  functionIdOf,
  functionPillDataOf,
} from './functionDraft.ts';
import { FunctionParameterMenu } from './FunctionParameterMenu.tsx';
import {
  chosenInSlot,
  clearedSlot,
  pastedPill,
  type PillDrawing,
  pillParts,
  pillSlots,
  pillText,
  slotAt,
  type SlotSpec,
  subjectRoleOf,
  typedIntoSlot,
} from './functionPill.ts';
import { pillLeaving } from './functionProblems.ts';

/**
 * What a screen reader says of a selected function pill that has
 * parameters: English, as every name that only a screen reader reads is.
 */
const PILL_DESCRIPTION =
  'Press Enter to edit its parameters, or Shift+Enter to open its details.';

/** A function's pill: its own use's id, and its data. */
export type FunctionPill = Readonly<{ rootId: string; data: FunctionPillData }>;

/** The pill that `name` and `data` describe, if they describe one. */
export const functionPillOf = (
  name: string,
  data: unknown,
): FunctionPill | undefined => {
  const rootId = functionIdOf(name);
  const pill = functionPillDataOf(data);
  return rootId === undefined ||
    pill === undefined ||
    !Object.hasOwn(pill.uses, rootId)
    ? undefined
    : { rootId, data: pill };
};

/** The slot of a pill that has the keyboard, and where it is drawn. */
type FocusedSlot = Readonly<{
  id: string;
  key: string;
  element: HTMLElement;
}>;

/** The mark of a node type in a line of text, by the type's shape. */
const NODE_MARK_SHAPES: Readonly<Record<string, string>> = {
  circle: 'rounded-full',
  square: 'rounded-[25%]',
  diamond: 'scale-[0.85] rotate-45 rounded-[25%]',
};

/**
 * A type chosen for a function's parameter, inside the function's pill: a small
 * mark in the type's colour, and its name. `attributes` say which type it is.
 */
const typeSpec = (
  attributes: Readonly<Record<string, string>>,
  name: string,
  color: string | undefined,
  mark: string,
): SlotSpec => {
  const text = ['span', { dir: 'auto' }, name] as const;
  if (color === undefined) return ['span', attributes, text];
  return [
    'span',
    attributes,
    [
      'span',
      {
        'aria-hidden': 'true',
        'class': cx('me-[0.35em] inline-block', mark),
        'style': `background-color: ${color}`,
      },
    ],
    text,
  ];
};

/**
 * A node type in a pill (`typeSpec`), marked with its shape. A custom shape,
 * too detailed for the size of a letter, is marked with a circle.
 */
const nodeTypeSpec = (
  codebook: Readonly<Codebook> | undefined,
  type: string,
  name: string,
): SlotSpec => {
  const shape = codebook?.node?.[type]?.shape.default ?? 'circle';
  return typeSpec(
    { 'data-node-type': type },
    name,
    nodeTypeColor(codebook, type),
    cx('size-[0.75em]', NODE_MARK_SHAPES[shape] ?? NODE_MARK_SHAPES.circle),
  );
};

/** An edge type in a pill (`typeSpec`), marked with a short line. */
const edgeTypeSpec = (
  codebook: Readonly<Codebook> | undefined,
  type: string,
  name: string,
): SlotSpec =>
  typeSpec(
    { 'data-edge-type': type },
    name,
    edgeTypeColor(codebook, type),
    'h-[0.2em] w-[1em] rounded-full align-middle',
  );

/** Finds a pill by its name, with its data as it is shown now. */
type PillNamed = (name: string) => FunctionPill | undefined;

// Written out because declaration emit expands the inferred type of `slots`
// into prosemirror-model's `DOMOutputSpec`, which this package cannot name
// (TS2883).
type FunctionSlots = Readonly<{
  slots: RichTextInlineValueSlots;
  textOf: (pill: FunctionPill) => string;
  focusedPillIn: (pillNamed: PillNamed) => FunctionPill | undefined;
  controlsFor: (pillNamed: PillNamed) => ReactNode;
  menuOpen: boolean;
}>;

/**
 * The parameters of functions, written in the slots of their pills: in the
 * text of an editor (`useFunctionPills`), and in the rule editor
 * (`FunctionRuleField`).
 * - `slots` draws a pill's slots and changes its data (`FunctionPillData`);
 * - `textOf` gives the pill in words, where it cannot be edited;
 * - `controlsFor` draws a slot's menu of values and its bubble, which says
 *   what is wrong with its value. It is given what finds a pill by its name,
 *   with its data as it is shown now;
 * - `focusedPillIn` gives the pill whose slot has the keyboard;
 * - `menuOpen` says whether a slot's menu has it.
 */
export function useFunctionSlots({
  source,
  stored,
  refusesFor,
  note,
  size = 'inline',
}: Readonly<{
  /** What the parameters can choose from. */
  source: FunctionParameterSource;
  /** The owner's uses of functions. */
  stored: Functions;
  /** For a pill, the values that none of its parameters may read. */
  refusesFor?: (rootId: string) => (name: string) => boolean;
  /** Said while a slot has the keyboard and nothing is wrong with it. */
  note?: string;
  /** The size of the pill: `inline` in a line of text. */
  size?: VariablePillSize;
}>): FunctionSlots {
  const intl = useAppIntl();
  const { naming, codebook } = source;
  const nodeTypes = Object.keys(codebook?.node ?? {});
  const [menu, setMenu] = useState<InlineValueMenuRequest | null>(null);
  const [focused, setFocused] = useState<FocusedSlot | null>(null);

  const names: FunctionValueNames = {
    valueName: (name) => naming.pillFor(name).name,
    nodeTypeName: naming.nodeTypeName,
    edgeTypeName: naming.edgeTypeName,
  };
  const ofEntity: PillDrawing['ofEntity'] = (role, text) =>
    presentationalTextValue(naming.ofEntity(role, text));
  const drawing: PillDrawing = {
    intl,
    names,
    valueSpec: (name) =>
      variablePillSpec({ ...naming.pillFor(name), size: 'inline' }),
    entityTypeSpec: (entity, type) =>
      entity === 'node'
        ? nodeTypeSpec(codebook, type, naming.nodeTypeName(type))
        : edgeTypeSpec(codebook, type, naming.edgeTypeName(type)),
    nestedFrame: () =>
      variablePillFrameSpec({ kind: 'function', size: 'inline' }),
    ofEntity,
    ...(note !== undefined && { note }),
  };
  const textOf = ({ rootId, data }: FunctionPill) =>
    pillText(intl, rootId, data, names, ofEntity);

  const slots: RichTextInlineValueSlots = {
    frame: (name, data) => {
      const pill = functionPillOf(name, data);
      const use = pill?.data.uses[pill.rootId];
      return use === undefined || functionParameters(use.function).length === 0
        ? undefined
        : variablePillFrameSpec({ kind: 'function', size });
    },
    parts: (name, data) => {
      const pill = functionPillOf(name, data);
      return pill === undefined
        ? []
        : pillParts(pill.rootId, pill.data, drawing);
    },
    slots: (name, data) => {
      const pill = functionPillOf(name, data);
      return pill === undefined
        ? []
        : pillSlots(pill.rootId, pill.data, drawing);
    },
    typed: (name, data, key, text) => {
      const pill = functionPillOf(name, data);
      return pill === undefined
        ? data
        : typedIntoSlot(pill.rootId, pill.data, key, text);
    },
    cleared: (name, data, key) => {
      const pill = functionPillOf(name, data);
      return pill === undefined
        ? data
        : clearedSlot(pill.rootId, pill.data, key);
    },
    openMenu: setMenu,
    leaving: (name, data) => {
      const pill = functionPillOf(name, data);
      return pill === undefined
        ? { outcome: 'keep' }
        : pillLeaving(pill.rootId, pill.data, stored);
    },
    pasted: (name, data) => pastedPill(name, data, stored),
    onFocusChange: (next) =>
      setFocused(
        next === null
          ? null
          : { id: next.id, key: next.key, element: next.element },
      ),
    description: PILL_DESCRIPTION,
  };

  const menuPill =
    menu === null ? undefined : functionPillOf(menu.id, menu.data);
  const menuSlot =
    menu === null || menuPill === undefined
      ? undefined
      : slotAt(menuPill.data, menu.key);

  /** The pill whose slot has the keyboard, found by its name. */
  const focusedPillIn = (pillNamed: PillNamed) =>
    focused === null ? undefined : pillNamed(focused.id);

  /** A slot's menu, and the bubble of the slot that has the keyboard. */
  const controlsFor = (pillNamed: PillNamed) => {
    const focusedPill = focusedPillIn(pillNamed);
    const focusedSlot =
      focused === null || focusedPill === undefined
        ? undefined
        : pillSlots(focusedPill.rootId, focusedPill.data, drawing).find(
            (slot) => slot.key === focused.key,
          );
    const bubble = focusedSlot?.problem ?? focusedSlot?.note;
    const refuses =
      menuPill === undefined ? undefined : refusesFor?.(menuPill.rootId);
    return (
      <>
        {menu !== null && menuPill !== undefined && menuSlot !== undefined && (
          <FunctionParameterMenu
            anchor={menu.anchor}
            kind={menuSlot.use.function}
            parameter={menuSlot.parameter}
            value={menuSlot.value}
            role={subjectRoleOf(menuSlot.use, menuPill.data)}
            source={source}
            {...(menu.typed !== '' && { initialQuery: menu.typed })}
            {...(refuses !== undefined && { refuses })}
            onChoose={(choice) => {
              const chosen = chosenInSlot(
                menuPill.rootId,
                menuPill.data,
                menu.key,
                choice,
                nodeTypes,
              );
              setMenu(null);
              menu.choose(chosen.data, chosen.focus);
            }}
            onDismiss={() => {
              setMenu(null);
              menu.dismiss();
            }}
          />
        )}
        {focused !== null && menu === null && bubble !== undefined && (
          // What is wrong with the slot's value, beside it while it has the
          // keyboard. A screen reader reads it from the slot's description,
          // so the bubble is drawn for the eye alone and never takes focus.
          <Popover open modal={false}>
            <PopoverContent
              anchor={focused.element}
              side="bottom"
              align="start"
              spacing="sm"
              initialFocus={false}
              finalFocus={false}
              aria-hidden
              className="max-w-80 text-sm"
              data-function-slot-bubble={focused.key}
            >
              {bubble}
            </PopoverContent>
          </Popover>
        )}
      </>
    );
  };

  return {
    slots,
    textOf,
    focusedPillIn,
    controlsFor,
    menuOpen: menu !== null,
  };
}
