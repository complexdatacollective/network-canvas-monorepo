import { isEqual } from 'es-toolkit';

import {
  INLINE_VALUE_NODE,
  type RichTextVersion,
  type RichTextVersionsAttributes,
  type RichTextVersionsChange,
} from '@codaco/fresco-ui/form/fields/RichTextEditor';
import { presentationalTextValue } from '@codaco/fresco-ui/PresentationalText';
import {
  type LocaleTag,
  pluralCategoriesOf,
} from '@codaco/protocol-validation';

import {
  type InlineLogicLabels,
  type InlineLogicMeta,
  inlineLogicKeys,
  MISSING_VERSION,
  OTHERWISE_VERSION,
} from '../../localization/messageDocument.ts';
import type { LogicBlockState } from './logicBlockModel.ts';

type VersionContent = RichTextVersion['content'];

/**
 * The settings of inline logic (`LogicBlockState`, which a logic block's
 * settings edit too) from what its element records: its `meta` and the keys
 * of its versions.
 */
export const inlineLogicStateOf = (
  meta: InlineLogicMeta,
  keys: readonly string[],
): LogicBlockState => {
  switch (meta.kind) {
    case 'answers':
      return {
        kind: 'answers',
        conditionVersions: [],
        value: meta.value,
        answerKeys: keys.filter(
          (key) => key !== MISSING_VERSION && key !== OTHERWISE_VERSION,
        ),
      };
    case 'number':
      return {
        kind: 'number',
        conditionVersions: [],
        value: meta.value,
        answerKeys: [],
      };
    case 'conditions':
    default:
      return {
        kind: 'rules',
        conditionVersions: meta.conditionVersions,
        value: undefined,
        answerKeys: [],
      };
  }
};

/**
 * What inline logic with the settings `state` records (`meta`), and the keys
 * of its versions, in the order in which the editor shows them, in the
 * language `locale` (a number has a version for each of its plural forms).
 */
export const inlineLogicOf = (
  state: LogicBlockState,
  locale: LocaleTag,
): Readonly<{ meta: InlineLogicMeta; keys: string[] }> => {
  switch (state.kind) {
    case 'answers': {
      const meta: InlineLogicMeta = {
        kind: 'answers',
        value: state.value ?? '',
      };
      return { meta, keys: inlineLogicKeys(meta, state.answerKeys) };
    }
    case 'number': {
      const meta: InlineLogicMeta = {
        kind: 'number',
        value: state.value ?? '',
      };
      return {
        meta,
        keys: inlineLogicKeys(meta, [...pluralCategoriesOf(locale)]),
      };
    }
    case 'rules':
    default: {
      const meta: InlineLogicMeta = {
        kind: 'conditions',
        conditionVersions: state.conditionVersions,
      };
      return { meta, keys: inlineLogicKeys(meta) };
    }
  }
};

/**
 * The change to an element of inline logic (`RichTextVersionsChange`) that
 * gives it the settings `state`: its logic, what it is called, and its
 * versions, each named. A version is given what `content` says; without that,
 * one whose key the element already has keeps its wording, and any other starts
 * empty.
 */
export const inlineLogicChange = (
  state: LogicBlockState,
  locale: LocaleTag,
  labels: InlineLogicLabels,
  content?: (key: string) => VersionContent | undefined,
) => {
  const { meta, keys } = inlineLogicOf(state, locale);
  return {
    meta,
    label: labels.logicLabel(meta),
    versions: keys.map((key) => {
      const given = content?.(key);
      return {
        key,
        label: presentationalTextValue(labels.versionLabel(meta, key)),
        ...(given !== undefined && { content: given }),
      };
    }),
  };
};

/**
 * Whether nothing has been written in conditional text since it was put in:
 * its first case has the words that it wrapped (`wrapped`), and the others
 * are empty.
 */
export const isAsPutIn = (
  versions: readonly RichTextVersion[],
  wrapped: VersionContent,
): boolean =>
  versions.every(({ content }, index) =>
    isEqual(content, index === 0 ? wrapped : []),
  );

const withoutValue = (
  content: VersionContent,
  valueName: string,
): VersionContent =>
  content
    .filter(
      (node) =>
        !(node.type === INLINE_VALUE_NODE && node.attrs?.id === valueName),
    )
    .map((node) =>
      node.content === undefined
        ? node
        : { ...node, content: [...withoutValue(node.content, valueName)] },
    );

/**
 * The change to an element of inline logic (`RichTextVersionsChange`) that
 * takes every use of the value `valueName` out of its version `key`, and
 * leaves its other versions as they are: what “Remove from this wording”
 * does to a pill in that version's Show field.
 */
export const versionWithoutValue = (
  attributes: RichTextVersionsAttributes,
  key: string,
  valueName: string,
): RichTextVersionsChange => ({
  versions: attributes.versions.map((version) =>
    version.key === key
      ? { ...version, content: withoutValue(version.content, valueName) }
      : version,
  ),
});
