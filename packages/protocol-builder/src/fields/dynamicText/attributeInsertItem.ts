import { Braces } from 'lucide-react';
import { createElement } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import type { useAppIntl } from '@codaco/app-i18n/react';
import {
  INSERT_TRIGGER,
  type RichTextInsertAbility,
  type RichTextInsertItem,
  type RichTextVersionPlace,
} from '@codaco/fresco-ui/form/fields/RichTextEditor';
import {
  type MissingContextualValue,
  TRUE_CASE,
} from '@codaco/protocol-validation';

import {
  conditionalTextMetaOf,
  OTHERWISE_VERSION,
} from '../../localization/messageDocument.ts';

const messages = defineMessages({
  attribute: {
    id: 'protocolBuilder.attributeMenu.attribute',
    defaultMessage: 'Attribute',
    description:
      'Item in the Insert menu of a text editor. It opens the list of attributes that can be added to the text, such as the name of the node or today’s date.',
  },
  description: {
    id: 'protocolBuilder.attributeMenu.description',
    defaultMessage:
      'Show the value of an attribute or a function, such as a person’s name.',
    description:
      'What “Attribute” does, under its name in the Insert menu of a text editor.',
  },
  requiredMissing: {
    id: 'protocolBuilder.localizedMessage.requiredMissing',
    defaultMessage: 'This wording is missing something that it requires.',
    description:
      'Shown under “Attribute” in the Insert menu, above wording supplied by Network Canvas, while the version of the wording being written lacks something that it must include, such as the name of the person. Also read by a screen reader as the description of the Insert button, which shows a dot for sighted users.',
  },
});

/**
 * Whether the version of the wording that the caret is in (`place`, the
 * versions of conditional text around it, outermost first) is one that `where`
 * names: for each Boolean or categorical value that `where` lists, logic on
 * that value around the caret is in the version for its case. Logic on a
 * value that does not surround the caret stands for every case. The version
 * for any other answer stands for `false` of a Boolean value, and for any
 * case of a categorical value that the logic does not give a version.
 */
const isPlaceWhere = (
  place: readonly RichTextVersionPlace[],
  where: MissingContextualValue['where'],
): boolean =>
  Object.entries(where).every(([name, key]) =>
    place.every(({ meta, key: version }) => {
      const logic = conditionalTextMetaOf(meta);
      if (logic?.kind !== 'answers' || logic.value !== name) return true;
      return (
        version === key || (version === OTHERWISE_VERSION && key !== TRUE_CASE)
      );
    }),
  );

/**
 * The contextual attributes that the version at `place` must show and does
 * not, by name: judged where the text goes, which is the version that the
 * list was opened in, or the one that the toolbar acts on.
 */
export const requiredValuesAt = (
  place: readonly RichTextVersionPlace[],
  missing: readonly MissingContextualValue[],
): ReadonlySet<string> =>
  new Set(
    missing.flatMap(({ name, where }) =>
      isPlaceWhere(place, where) ? [name] : [],
    ),
  );

/**
 * The Insert menu's Attribute item, in every text editor, which opens the list
 * of values (`AttributeMenu`). It is marked while the version at the caret
 * lacks a value that it must show (`missing`).
 */
export const attributeInsertItem = (
  intl: ReturnType<typeof useAppIntl>,
  insert: RichTextInsertAbility,
  missing: readonly MissingContextualValue[] = [],
): RichTextInsertItem => ({
  key: 'attribute',
  group: 'content',
  place: 'sentence',
  icon: createElement(Braces),
  label: intl.formatMessage(messages.attribute),
  description: intl.formatMessage(messages.description),
  typed: INSERT_TRIGGER,
  ...(requiredValuesAt(insert.versionPlace, missing).size > 0 && {
    missing: intl.formatMessage(messages.requiredMissing),
  }),
  disabled: !insert.canInsertInline,
  onSelect: insert.openList,
});
