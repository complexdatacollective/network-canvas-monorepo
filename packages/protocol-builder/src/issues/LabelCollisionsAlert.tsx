import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Alert, AlertDescription, AlertTitle } from '@codaco/fresco-ui/Alert';
import { getMarkdownLabelText } from '@codaco/fresco-ui/RenderMarkdown';
import { labelCollisionsOf } from '@codaco/protocol-builder-core/derived/issues';
import type {
  CurrentProtocol,
  LabelCollision,
  LocaleTag,
} from '@codaco/protocol-validation';

import { useLanguageName } from '../display/useLanguageName.ts';
import type { EditorPlace } from '../host/editorHost.ts';
import { useEditorProtocol } from '../host/EditorHostProvider.tsx';
import PlaceLink, { type IssueNoteProps } from './PlaceLink.tsx';

const messages = defineMessages({
  title: {
    id: 'protocolBuilder.labelCollisions.title',
    defaultMessage: 'Some labels are the same',
    description:
      'Title of the warning in the Issues panel of the toolbar, shown while two answer options of one attribute, or two diseases of a Narrative Pedigree stage, have the same label in one of the protocol’s languages: a participant would see the same text, perhaps differing only in capital letters or spaces at either end. Researcher-facing.',
  },
  description: {
    id: 'protocolBuilder.labelCollisions.description',
    defaultMessage:
      'Participants could not tell these apart. The protocol can’t be downloaded until each pair has different labels.',
    description:
      'Shown under the title of the warning about labels that are the same, above the list of pairs. “These” and “each pair” are the pairs of answer options or diseases listed below it. Researcher-facing.',
  },
  optionPair: {
    id: 'protocolBuilder.labelCollisions.optionPair',
    defaultMessage:
      'Options {first, number} and {second, number} of the attribute “{attribute}” have the same label in {language}: “{firstLabel}” and “{secondLabel}”.',
    description:
      'One item in the warning about labels that are the same: two answer options of one attribute (a question in the codebook with a fixed list of answers) whose labels a participant reading the language would see as the same text. first and second are the options’ positions in the attribute’s list, counting from 1. attribute is the attribute’s name. language is the name of the language, for example “Spanish”. firstLabel and secondLabel are the two labels as a participant reads them in that language; they may differ only in capital letters or spaces.',
  },
  diseasePair: {
    id: 'protocolBuilder.labelCollisions.diseasePair',
    defaultMessage:
      'Diseases {first, number} and {second, number} of the stage “{stage}” have the same label in {language}: “{firstLabel}” and “{secondLabel}”.',
    description:
      'One item in the warning about labels that are the same: two diseases (conditions a participant reports for their family members) of a Narrative Pedigree stage whose labels a participant reading the language would see as the same text. first and second are the diseases’ positions in the stage’s list, counting from 1. stage is the stage’s name. language is the name of the language, for example “Spanish”. firstLabel and secondLabel are the two labels as a participant reads them in that language; they may differ only in capital letters or spaces.',
  },
  editAttribute: {
    id: 'protocolBuilder.labelCollisions.editAttribute',
    defaultMessage: 'Edit the attribute “{attribute}”',
    description:
      'Link after an item in the warning about labels that are the same, when the two options have the same label in the protocol’s default language. It opens the codebook editor where the attribute’s options are edited. attribute is the attribute’s name.',
  },
  editStage: {
    id: 'protocolBuilder.labelCollisions.editStage',
    defaultMessage: 'Edit the stage “{stage}”',
    description:
      'Link after an item in the warning about labels that are the same, when the two diseases have the same label in the protocol’s default language. It opens the editor of the stage the diseases belong to. stage is the stage’s name.',
  },
  translate: {
    id: 'protocolBuilder.labelCollisions.translate',
    defaultMessage: 'Edit the translations into {language}',
    description:
      'Link after an item in the warning about labels that are the same, when the two labels are the same only in a language other than the protocol’s default language, often because one of them has no translation into it. It opens the translation table showing that language beside the default one. language is the name of that language, for example “Spanish”.',
  },
});

/** Where the pair is fixed: the editor that owns them, or the translations. */
const fixedAt = (
  defaultLocale: LocaleTag,
  collision: LabelCollision,
): EditorPlace => {
  const { locale } = collision.duplicate;
  if (locale !== defaultLocale) {
    return {
      page: 'translations',
      missing: { kind: 'all' },
      focusedLocale: locale,
    };
  }
  return collision.kind === 'disease'
    ? { page: 'stage', stageId: collision.stageId }
    : {
        page: 'codebook',
        link: { ...collision.subject, attribute: collision.variableId },
      };
};

const localizationOf = ({ localization }: CurrentProtocol) => localization;
const stagesOf = ({ stages }: CurrentProtocol) => stages;

export const useLabelCollisionsAlertShown = () =>
  useEditorProtocol(labelCollisionsOf).length > 0;

/**
 * Warning in the Issues panel naming each pair of labels a participant chooses between
 * that reads the same in some language, with a link to where it is fixed. A
 * change of the protocol's languages can leave such a pair through fallback;
 * the change is made, and this says what it left. The protocol can still be
 * edited and saved, but not downloaded, so the warning cannot be dismissed.
 * Renders nothing when there is no such pair.
 */
const LabelCollisionsAlert = ({ onNavigate }: IssueNoteProps) => {
  const intl = useAppIntl();
  const languageName = useLanguageName();
  const collisions = useEditorProtocol(labelCollisionsOf);
  const { defaultLocale } = useEditorProtocol(localizationOf);
  const stages = useEditorProtocol(stagesOf);

  if (collisions.length === 0) return null;

  return (
    <Alert variant="warning">
      <AlertTitle>{intl.formatMessage(messages.title)}</AlertTitle>
      <AlertDescription className="space-y-4 text-sm">
        <span className="block">
          {intl.formatMessage(messages.description)}
        </span>
        <ul className="list-disc space-y-2 ps-5">
          {collisions.map((collision) => {
            const { duplicate } = collision;
            const language = languageName(duplicate.locale);
            const isDefault = duplicate.locale === defaultLocale;
            const labels =
              collision.kind === 'option'
                ? {
                    firstLabel: getMarkdownLabelText(duplicate.firstText),
                    secondLabel: getMarkdownLabelText(duplicate.text),
                  }
                : {
                    firstLabel: duplicate.firstText,
                    secondLabel: duplicate.text,
                  };
            const pair = {
              first: duplicate.firstIndex + 1,
              second: duplicate.index + 1,
              language,
              ...labels,
            };
            const stage =
              collision.kind === 'disease'
                ? (stages[collision.stageIndex]?.label ?? '')
                : '';
            return (
              <li key={JSON.stringify([collision.paths, duplicate.locale])}>
                <span className="block">
                  {collision.kind === 'option'
                    ? intl.formatMessage(messages.optionPair, {
                        ...pair,
                        attribute: collision.variableName,
                      })
                    : intl.formatMessage(messages.diseasePair, {
                        ...pair,
                        stage,
                      })}
                </span>
                <PlaceLink
                  place={fixedAt(defaultLocale, collision)}
                  onNavigate={onNavigate}
                >
                  {!isDefault
                    ? intl.formatMessage(messages.translate, { language })
                    : collision.kind === 'option'
                      ? intl.formatMessage(messages.editAttribute, {
                          attribute: collision.variableName,
                        })
                      : intl.formatMessage(messages.editStage, { stage })}
                </PlaceLink>
              </li>
            );
          })}
        </ul>
      </AlertDescription>
    </Alert>
  );
};

export default LabelCollisionsAlert;
