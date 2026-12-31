import { type ReactNode, type RefObject, useEffect, useRef } from 'react';

import { useAppIntl } from '@codaco/app-i18n/react';
import type {
  RichTextCommands,
  RichTextInlineValueSlots,
} from '@codaco/fresco-ui/form/fields/RichTextEditor';
import type { Functions } from '@codaco/protocol-validation';
import { isRecord } from '@codaco/shared-consts';

import { useProtocolLocalization } from '../../localization/ProtocolLocalization.tsx';
import type { RichTextContent } from '../../markdown/markdownAdapter.ts';
import { type VariablePillProps, variablePillSpec } from '../VariablePill.tsx';
import {
  type DynamicTextEnvironment,
  parameterSourceOf,
} from './editorEnvironment.ts';
import { functionsOf } from './functionCatalog.ts';
import {
  functionIdOf,
  functionValueName,
  pillDataFor,
  pillUses,
} from './functionDraft.ts';
import { languagesNoteMessage } from './FunctionParameterField.tsx';
import { readsPill } from './functionPill.ts';
import {
  type FunctionPill,
  functionPillOf,
  useFunctionSlots,
} from './useFunctionSlots.tsx';
import type { ValueNaming } from './valueNaming.ts';

/**
 * Every value in a document, as the editor holds it: its id and data, in the
 * text and in the versions of its conditional text.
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
    // The versions of conditional text, and the cases of a conditional section.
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

/** The pill of `name` that `content` shows. */
const currentPill = (
  content: RichTextContent | undefined,
  name: string,
): FunctionPill | undefined => {
  const shown = inlineValuesIn(content).find((value) => value.id === name);
  return shown === undefined ? undefined : functionPillOf(name, shown.data);
};

/** The uses of a pill, as they are compared with the owner's. */
const sameUses = (one: Functions, other: Functions): boolean =>
  JSON.stringify(one) === JSON.stringify(other);

// Written out because declaration emit expands the inferred type of `slots`
// into prosemirror-model's `DOMOutputSpec`, which this package cannot name
// (TS2883).
type FunctionPills = Readonly<{
  inlineValueData: (name: string) => unknown;
  spec: (name: string, data?: unknown) => ReturnType<typeof variablePillSpec>;
  text: (name: string, data?: unknown) => string;
  slots: RichTextInlineValueSlots | undefined;
  editable: boolean;
  write: (document: RichTextContent) => void;
  flush: () => void;
  skipIn: (
    content: RichTextContent | undefined,
  ) => ReadonlySet<string> | undefined;
  controlsFor: (content: RichTextContent | undefined) => ReactNode;
}>;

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
}>): FunctionPills {
  const intl = useAppIntl();
  const localization = useProtocolLocalization();
  const stored = functionsOf(environment.definitions.functions);
  const storedKey = JSON.stringify(stored);
  const { writeDefinitions } = environment;
  const editable = environment.editable && writeDefinitions !== undefined;
  const pending = useRef<Functions | null>(null);

  const {
    slots: ownSlots,
    textOf,
    focusedPillIn,
    controlsFor,
  } = useFunctionSlots({
    source: parameterSourceOf(environment),
    stored,
    refusesFor: (rootId) =>
      readsPill(rootId, stored, environment.owner, environment.codebook),
    ...((localization?.locales.length ?? 0) > 1 && {
      note: intl.formatMessage(languagesNoteMessage),
    }),
  });
  const slots = editable ? ownSlots : undefined;

  /** How a value's pill is drawn without slots. */
  const pillProps = (name: string, data: unknown): VariablePillProps => {
    const props = naming.pillFor(name);
    const pill = functionPillOf(name, data);
    return pill === undefined
      ? props
      : { ...props, name: textOf(pill), kind: 'function', missing: false };
  };

  /**
   * Keeps the uses of each pill in `document` whose parameters are all valid
   * and differ from the owner's, for `flush` to write.
   */
  const write = (document: RichTextContent) => {
    if (!editable) return;
    const changed: Record<string, Functions[string]> = {};
    for (const { id, data } of inlineValuesIn(document)) {
      const pill = functionPillOf(id, data);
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
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- `storedKey` stands for `stored`, which is a new object on every render
    commands.current?.refreshInlineValueData((name, data) => {
      const pill = functionPillOf(name, data);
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

  /** The uses of the pill whose slot has the keyboard, by name. */
  const skipIn = (
    content: RichTextContent | undefined,
  ): ReadonlySet<string> | undefined => {
    const pill = focusedPillIn((name) => currentPill(content, name));
    return pill === undefined
      ? undefined
      : new Set(Object.keys(pill.data.uses).map(functionValueName));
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
    /** A slot's menu, and the bubble of the slot that has the keyboard. */
    controlsFor: (content: RichTextContent | undefined) =>
      controlsFor((name) => currentPill(content, name)),
  };
}
