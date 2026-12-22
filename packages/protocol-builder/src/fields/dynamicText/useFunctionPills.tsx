import { type RefObject, useEffect, useRef, useState } from 'react';

import { useAppIntl } from '@codaco/app-i18n/react';
import type {
  InlineValueMenuRequest,
  RichTextCommands,
  RichTextInlineValueSlots,
} from '@codaco/fresco-ui/form/fields/RichTextEditor';
import { Popover, PopoverContent } from '@codaco/fresco-ui/Popover';
import { presentationalTextValue } from '@codaco/fresco-ui/PresentationalText';
import { cx } from '@codaco/fresco-ui/utils/cva';
import {
  type Codebook,
  FUNCTION_DEFINITIONS,
  type Functions,
} from '@codaco/protocol-validation';
import { isRecord } from '@codaco/shared-consts';

import { useProtocolLocalization } from '../../localization/ProtocolLocalization.tsx';
import type { RichTextContent } from '../../markdown/markdownAdapter.ts';
import { nodeTypeColor } from '../attributeGroups.ts';
import {
  type VariablePillProps,
  variablePillFrameSpec,
  variablePillSpec,
} from '../VariablePill.tsx';
import type { DynamicTextEnvironment } from './editorEnvironment.ts';
import {
  type FunctionValueNames,
  functionParameters,
  functionsOf,
  functionUseText,
} from './functionCatalog.ts';
import { languagesNoteMessage } from './FunctionParameterField.tsx';
import { FunctionParameterMenu } from './FunctionParameterMenu.tsx';
import {
  chosenInSlot,
  clearedSlot,
  type FunctionPillData,
  functionIdOf,
  functionPillDataOf,
  functionValueName,
  parseSlotKey,
  pastedPill,
  type PillDrawing,
  pillDataFor,
  pillLeaving,
  pillParts,
  pillSlots,
  pillText,
  pillUses,
  readsPill,
  type SlotSpec,
  subjectRoleOf,
  typedIntoSlot,
} from './functionPill.ts';
import type { ValueNaming } from './valueNaming.ts';

/**
 * What a screen reader says of a selected function pill that has
 * parameters: English, as every name that only a screen reader reads is.
 */
const PILL_DESCRIPTION =
  'Press Enter to edit its parameters, or Shift+Enter to open its details.';

/** A function's pill: its own use's id, and its data. */
type Pill = Readonly<{ rootId: string; data: FunctionPillData }>;

/** The pill that `name` and `data` describe, if they describe one. */
const pillOf = (name: string, data: unknown): Pill | undefined => {
  const rootId = functionIdOf(name);
  const pill = functionPillDataOf(data);
  return rootId === undefined ||
    pill === undefined ||
    !Object.hasOwn(pill.uses, rootId)
    ? undefined
    : { rootId, data: pill };
};

/**
 * Every value in a document, as the editor holds it: its id and data, in the
 * text and in the versions of its inline logic.
 */
const inlineValuesIn = (
  content: unknown,
): readonly Readonly<{ id: string; data: unknown }>[] => {
  const found: Readonly<{ id: string; data: unknown }>[] = [];
  const visit = (node: unknown) => {
    if (Array.isArray(node)) {
      for (const each of node) visit(each);
      return;
    }
    if (!isRecord(node)) return;
    const attrs = isRecord(node.attrs) ? node.attrs : undefined;
    if (node.type === 'inlineValue') {
      if (typeof attrs?.id === 'string') {
        found.push({ id: attrs.id, data: attrs.data });
      }
      return;
    }
    if (Array.isArray(node.content)) visit(node.content);
    // The versions of inline logic, and the branches of a logic block.
    if (attrs !== undefined) {
      for (const value of Object.values(attrs)) {
        if (Array.isArray(value)) visit(value);
      }
    }
    if (Array.isArray(node.versions)) visit(node.versions);
  };
  visit(content);
  return found;
};

/** The uses of a pill, as they are compared with the owner's. */
const sameUses = (one: Functions, other: Functions): boolean =>
  JSON.stringify(one) === JSON.stringify(other);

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
 * A node type chosen for a function's parameter, inside the function's pill:
 * a small mark in the type's colour and shape, and its name. A custom shape,
 * too detailed for the size of a letter, is marked with a circle.
 */
const nodeTypeSpec = (
  codebook: Readonly<Codebook> | undefined,
  type: string,
  name: string,
): SlotSpec => {
  const color = nodeTypeColor(codebook, type);
  const shape = codebook?.node?.[type]?.shape.default ?? 'circle';
  const text = ['span', { dir: 'auto' }, name] as const;
  if (color === undefined) return ['span', { 'data-node-type': type }, text];
  return [
    'span',
    { 'data-node-type': type },
    [
      'span',
      {
        'aria-hidden': 'true',
        'class': cx(
          'me-[0.35em] inline-block size-[0.75em]',
          NODE_MARK_SHAPES[shape] ?? NODE_MARK_SHAPES.circle,
        ),
        'style': `background-color: ${color}`,
      },
    ],
    text,
  ];
};

/**
 * The parameters of the functions in one text's editor, written in the
 * slots of their pills (`RichTextInlineValueSlots`):
 * - `inlineValueData` gives each function's pill, as the text opens, its use
 *   and the uses nested in its parameters, read from the owner;
 * - `slots`, `spec` and `text` draw a pill's slots, or its words where it
 *   cannot be edited;
 * - `write` is given each document that the editor writes, and keeps the
 *   uses of each pill whose parameters are all valid and have changed;
 *   `flush` then writes them to the owner, after the text;
 * - pills that another editor changed (another language, a copy of the
 *   pill) are refreshed from the owner, unless one of their slots has the
 *   keyboard;
 * - `leaving` decides a pill whose slot is left, and also a pill that Undo
 *   or Redo restored while no slot of it has the keyboard: one whose
 *   parameters are not all valid goes back to the owner's use, so the text
 *   never shows a draft that the owner does not store;
 * - `skip` names the uses of the pill whose slot has the keyboard, which
 *   the text's problem line does not report while they are written;
 * - `controls` draws a slot's menu of values and its bubble, which says
 *   what is wrong with its value.
 */
export function useFunctionPills({
  environment,
  naming,
  commands,
}: Readonly<{
  environment: DynamicTextEnvironment;
  naming: ValueNaming;
  commands: RefObject<RichTextCommands | null>;
}>) {
  const intl = useAppIntl();
  const localization = useProtocolLocalization();
  const stored = functionsOf(environment.definitions.functions);
  const storedKey = JSON.stringify(stored);
  const { writeDefinitions } = environment;
  const editable = environment.editable && writeDefinitions !== undefined;
  const nodeTypes = Object.keys(environment.codebook?.node ?? {});
  const [menu, setMenu] = useState<InlineValueMenuRequest | null>(null);
  const [focused, setFocused] = useState<FocusedSlot | null>(null);
  const pending = useRef<Functions | null>(null);

  const names: FunctionValueNames = {
    valueName: (name) => naming.pillFor(name).name,
    nodeTypeName: naming.nodeTypeName,
  };
  const ofEntity: PillDrawing['ofEntity'] = (role, text) =>
    presentationalTextValue(naming.ofEntity(role, text));
  const multilingual = (localization?.locales.length ?? 0) > 1;
  const drawing: PillDrawing = {
    intl,
    names,
    valueSpec: (name) =>
      variablePillSpec({ ...naming.pillFor(name), size: 'inline' }),
    nodeTypeSpec: (type) =>
      nodeTypeSpec(environment.codebook, type, naming.nodeTypeName(type)),
    nestedFrame: () =>
      variablePillFrameSpec({ kind: 'function', size: 'inline' }),
    ofEntity,
    ...(multilingual && { note: intl.formatMessage(languagesNoteMessage) }),
  };
  const textOf = ({ rootId, data }: Pill) =>
    pillText(rootId, data, names, ofEntity, (use, useNames) =>
      functionUseText(intl, use, useNames),
    );
  /** The pill of `name` that `content` shows. */
  const currentPill = (
    content: RichTextContent | undefined,
    name: string,
  ): Pill | undefined => {
    const shown = inlineValuesIn(content).find((value) => value.id === name);
    return shown === undefined ? undefined : pillOf(name, shown.data);
  };

  /** How a value's pill is drawn without slots. */
  const pillProps = (name: string, data: unknown): VariablePillProps => {
    const props = naming.pillFor(name);
    const pill = pillOf(name, data);
    return pill === undefined
      ? props
      : { ...props, name: textOf(pill), kind: 'function', missing: false };
  };

  const slots: RichTextInlineValueSlots | undefined = editable
    ? {
        frame: (name, data) => {
          const pill = pillOf(name, data);
          const use = pill?.data.uses[pill.rootId];
          return use === undefined ||
            functionParameters(use.function).length === 0
            ? undefined
            : variablePillFrameSpec({ kind: 'function', size: 'inline' });
        },
        parts: (name, data) => {
          const pill = pillOf(name, data);
          return pill === undefined
            ? []
            : pillParts(pill.rootId, pill.data, drawing);
        },
        slots: (name, data) => {
          const pill = pillOf(name, data);
          return pill === undefined
            ? []
            : pillSlots(pill.rootId, pill.data, drawing);
        },
        typed: (name, data, key, text) => {
          const pill = pillOf(name, data);
          return pill === undefined
            ? data
            : typedIntoSlot(pill.rootId, pill.data, key, text);
        },
        cleared: (name, data, key) => {
          const pill = pillOf(name, data);
          return pill === undefined
            ? data
            : clearedSlot(pill.rootId, pill.data, key);
        },
        openMenu: setMenu,
        leaving: (name, data) => {
          const pill = pillOf(name, data);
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
      }
    : undefined;

  /**
   * Keeps the uses of each pill in `document` whose parameters are all valid
   * and differ from the owner's, for `flush` to write.
   */
  const write = (document: RichTextContent) => {
    if (!editable) return;
    const changed: Record<string, Functions[string]> = {};
    for (const { id, data } of inlineValuesIn(document)) {
      const pill = pillOf(id, data);
      if (pill === undefined) continue;
      const uses = pillUses(pill.rootId, pill.data);
      if (uses === undefined) continue;
      const before = pillDataFor(pill.rootId, stored);
      const storedUses =
        before === undefined ? undefined : pillUses(pill.rootId, before);
      if (storedUses !== undefined && sameUses(uses, storedUses)) continue;
      Object.assign(changed, uses);
    }
    pending.current =
      Object.keys(changed).length === 0
        ? null
        : { ...pending.current, ...changed };
  };

  /** Writes the uses that `write` kept to the owner, after the text. */
  const flush = () => {
    const uses = pending.current;
    pending.current = null;
    if (uses === null || writeDefinitions === undefined) return;
    writeDefinitions((current) => ({
      ...current,
      functions: { ...current.functions, ...uses },
    }));
  };

  // A pill whose uses another editor changed shows the owner's, unless a
  // slot of it has the keyboard or its own parameters are not yet valid.
  useEffect(() => {
    if (!editable) return;
    commands.current?.refreshInlineValueData((name, data) => {
      const pill = pillOf(name, data);
      if (pill === undefined) return data;
      const uses = pillUses(pill.rootId, pill.data);
      const owned = pillDataFor(pill.rootId, stored);
      const ownedUses =
        owned === undefined ? undefined : pillUses(pill.rootId, owned);
      if (uses === undefined || ownedUses === undefined) return data;
      return sameUses(uses, ownedUses) ? data : owned;
    });
    // Only a change of the owner's uses refreshes the pills.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [storedKey, editable]);

  const menuPill = menu === null ? undefined : pillOf(menu.id, menu.data);
  const menuSlot = menu === null ? undefined : parseSlotKey(menu.key);
  const menuUse =
    menuPill === undefined || menuSlot === undefined
      ? undefined
      : menuPill.data.uses[menuSlot.useId];
  const menuParameter =
    menuUse === undefined || menuSlot === undefined
      ? undefined
      : FUNCTION_DEFINITIONS[menuUse.function].parameters.find(
          (parameter) => parameter.key === menuSlot.key,
        );

  /** The pill whose slot has the keyboard, as `content` shows it. */
  const focusedPillIn = (content: RichTextContent | undefined) =>
    focused === null ? undefined : currentPill(content, focused.id);

  /** The uses of the pill whose slot has the keyboard, by name. */
  const skipIn = (
    content: RichTextContent | undefined,
  ): ReadonlySet<string> | undefined => {
    const pill = focusedPillIn(content);
    return pill === undefined
      ? undefined
      : new Set(Object.keys(pill.data.uses).map(functionValueName));
  };

  /** A slot's menu, and the bubble of the slot that has the keyboard. */
  const controlsFor = (content: RichTextContent | undefined) => {
    const focusedPill = focusedPillIn(content);
    const focusedSlot =
      focused === null || focusedPill === undefined
        ? undefined
        : pillSlots(focusedPill.rootId, focusedPill.data, drawing).find(
            (slot) => slot.key === focused.key,
          );
    const bubble = focusedSlot?.problem ?? focusedSlot?.note;
    return (
      <>
        {menu !== null &&
          menuPill !== undefined &&
          menuUse !== undefined &&
          menuParameter !== undefined && (
            <FunctionParameterMenu
              anchor={menu.anchor}
              kind={menuUse.function}
              parameter={menuParameter}
              value={menuUse.parameters[menuParameter.key]}
              role={subjectRoleOf(menuUse, menuPill.data)}
              source={{
                naming: environment.naming,
                choices: environment.choices,
                entities: environment.entities,
                codebook: environment.codebook,
                readsDynamicAttributes: true,
              }}
              {...(menu.typed !== '' && { initialQuery: menu.typed })}
              refuses={readsPill(
                menuPill.rootId,
                stored,
                environment.owner,
                environment.codebook,
              )}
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
    inlineValueData: (name: string): unknown => {
      const id = functionIdOf(name);
      return id === undefined ? undefined : pillDataFor(id, stored);
    },
    spec: (name: string, data?: unknown) =>
      variablePillSpec({
        ...pillProps(name, data),
        size: 'inline',
        describeKind: true,
      }),
    text: (name: string, data?: unknown) => pillProps(name, data).name,
    slots,
    editable,
    write,
    flush,
    skipIn,
    controlsFor,
  };
}
