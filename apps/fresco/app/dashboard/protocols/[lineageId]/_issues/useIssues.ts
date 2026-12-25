'use client';

import { useCallback, useMemo, useSyncExternalStore } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import {
  defaultLanguageTextProblemOf,
  fallbackLanguageMissingOf,
  labelCollisionsOf,
  lacksLanguageChooser,
  unreachableLayoutReadsOf,
  unusedAssetsOf,
  variableRoleConflictsOf,
} from '@codaco/protocol-builder-core/derived/issues';
import { localizationCoverageOf } from '@codaco/protocol-builder-core/derived/translationRows';
import { isBuiltInWordingSummary } from '@codaco/protocol-builder-core/download/defaultLanguageText';
import type { EditorPlace } from '@codaco/protocol-builder/host/editorHost';
import { useEditorHost } from '@codaco/protocol-builder/host/EditorHostProvider';
import type { Issue } from '~/lib/protocol-editing/viewModels';

import { useProtocol } from '../_shell/ProtocolContext';

const messages = defineMessages({
  fallbackLanguage: {
    id: 'fresco.useIssues.fallbackLanguage',
    defaultMessage: 'The protocol needs a fallback language.',
    description:
      'An issue of the draft of a protocol. Network Canvas has no wording of its own in the default language of the protocol, so the person has to choose another language in which that wording is shown.',
  },
  builtInWording: {
    id: 'fresco.useIssues.builtInWording',
    defaultMessage:
      'Some wording of Network Canvas is not translated into the default language of the protocol.',
    description:
      'An issue of the draft of a protocol. Built-in wording, such as the labels of buttons, has no translation into the default language of the protocol.',
  },
  finishText: {
    id: 'fresco.useIssues.finishText',
    defaultMessage:
      'The stage that ends the interview has no text in the default language of the protocol.',
    description:
      'An issue of the draft of a protocol. The heading or the text of the last stage is missing in the default language of the protocol.',
  },
  labels: {
    id: 'fresco.useIssues.labels',
    defaultMessage:
      '{count, plural, one {Two labels that participants choose between are the same.} other {In # places, two labels that participants choose between are the same.}}',
    description:
      'An issue of the draft of a protocol. Two answer options of one variable, or two diseases of one stage, have the same label in one of the languages. count is the number of pairs.',
  },
  retiredToken: {
    id: 'fresco.useIssues.retiredToken',
    defaultMessage:
      'The Mapbox key of the protocol was revoked, so maps do not load.',
    description:
      'An issue of the draft of a protocol. It uses an old Mapbox key of Network Canvas that no longer works. Mapbox is the service that draws the maps.',
  },
  testingToken: {
    id: 'fresco.useIssues.testingToken',
    defaultMessage:
      'The protocol uses the Mapbox key of Network Canvas, which is only for tests.',
    description:
      'An issue of the draft of a protocol. The person has to replace the shared key with a key of their own before the study starts. Mapbox is the service that draws the maps.',
  },
  roles: {
    id: 'fresco.useIssues.roles',
    defaultMessage:
      '{count, plural, one {# variable is written both with and without validation.} other {# variables are written both with and without validation.}}',
    description:
      'An issue of the draft of a protocol. A form checks the value of a variable, and another stage writes the same variable without that check. count is the number of variables.',
  },
  layouts: {
    id: 'fresco.useIssues.layouts',
    defaultMessage:
      '{count, plural, one {# stage shows a layout in which no stage places some of its nodes.} other {# stages show a layout in which no stage places some of their nodes.}}',
    description:
      'An issue of the draft of a protocol. A stage shows nodes at stored positions, but participants never place nodes of some types there. count is the number of stages.',
  },
  unusedResources: {
    id: 'fresco.useIssues.unusedResources',
    defaultMessage:
      '{count, plural, one {# resource is not used by any stage.} other {# resources are not used by any stage.}}',
    description:
      'An issue of the draft of a protocol. Resources are images, videos, sounds, rosters and API keys. count is the number of resources that nothing uses.',
  },
  translations: {
    id: 'fresco.useIssues.translations',
    defaultMessage:
      '{count, plural, one {# translation is missing.} other {# translations are missing.}}',
    description:
      'An issue of the draft of a protocol. Some of its wording is not translated into all its languages. count is the number of missing translations.',
  },
  languageChooser: {
    id: 'fresco.useIssues.languageChooser',
    defaultMessage: 'Participants cannot choose a language.',
    description:
      'An issue of the draft of a protocol. It has several languages but no Language Chooser stage.',
  },
});

const isLanguageProblem = (kind: string) =>
  kind === 'missingTranslations' || kind === 'languageChooser';

type LabelCollision = ReturnType<typeof labelCollisionsOf>[number];

const placeOfCollision = (
  collision: LabelCollision,
  defaultLocale: string,
): EditorPlace => {
  if (collision.duplicate.locale !== defaultLocale) {
    return {
      page: 'translations',
      missing: { kind: 'all' },
      focusedLocale: collision.duplicate.locale,
    };
  }
  return collision.kind === 'disease'
    ? { page: 'stage', stageId: collision.stageId }
    : {
        page: 'codebook',
        link: { ...collision.subject, attribute: collision.variableId },
      };
};

const none: readonly Issue[] = [];

/**
 * The issues of the draft as short sentences, each with its place. The list
 * that opens from the menu explains the same issues at length. A published
 * version has none, because nobody can correct it.
 */
export function useIssues(): Readonly<{
  issues: readonly Issue[];
  dismiss: (id: string) => void;
}> {
  const intl = useAppIntl();
  const { protocol, source } = useProtocol();
  const { preferences, resources } = useEditorHost();
  const { dismissedMissingTranslations, languageChooserNoteDismissed } =
    preferences;
  const dismissedAt = useSyncExternalStore(
    dismissedMissingTranslations.subscribe,
    dismissedMissingTranslations.getSnapshot,
    dismissedMissingTranslations.getSnapshot,
  );
  const isChooserDismissed = useSyncExternalStore(
    languageChooserNoteDismissed.subscribe,
    languageChooserNoteDismissed.getSnapshot,
    languageChooserNoteDismissed.getSnapshot,
  );
  const { apiKeyOrigins } = resources;
  const origins = useSyncExternalStore(
    apiKeyOrigins.subscribe,
    apiKeyOrigins.getSnapshot,
    apiKeyOrigins.getSnapshot,
  );

  const issues = useMemo((): readonly Issue[] => {
    if (source !== 'draft' || protocol === null) return none;
    const found: Issue[] = [];
    const add = (
      id: string,
      severity: Issue['severity'],
      message: string,
      place: EditorPlace | null,
    ) =>
      found.push({
        id,
        severity,
        message,
        place,
        dismissible: isLanguageProblem(id),
      });

    const textProblem = defaultLanguageTextProblemOf(protocol);
    if (fallbackLanguageMissingOf(protocol)) {
      add(
        'defaultLanguage',
        'blocks-publishing',
        intl.formatMessage(messages.fallbackLanguage),
        { page: 'languages' },
      );
    } else if (textProblem && isBuiltInWordingSummary(textProblem)) {
      add(
        'defaultLanguage',
        'blocks-publishing',
        intl.formatMessage(messages.builtInWording),
        {
          page: 'translations',
          missing: { kind: 'language', locale: textProblem.locale },
        },
      );
    } else if (textProblem) {
      add(
        'defaultLanguage',
        'blocks-publishing',
        intl.formatMessage(messages.finishText),
        { page: 'stage', stageId: textProblem.stageId },
      );
    }

    const collisions = labelCollisionsOf(protocol);
    const [collision] = collisions;
    if (collision) {
      add(
        'labels',
        'blocks-publishing',
        intl.formatMessage(messages.labels, { count: collisions.length }),
        placeOfCollision(collision, protocol.localization.defaultLocale),
      );
    }

    const keys = [...origins.values()];
    if (keys.includes('retired') || keys.includes('testing')) {
      add(
        'mapboxKey',
        'advice',
        intl.formatMessage(
          keys.includes('retired')
            ? messages.retiredToken
            : messages.testingToken,
        ),
        { page: 'resources' },
      );
    }

    const conflicts = variableRoleConflictsOf(protocol).length;
    if (conflicts > 0) {
      add(
        'variableRoles',
        'advice',
        intl.formatMessage(messages.roles, { count: conflicts }),
        { page: 'codebook' },
      );
    }

    const reads = unreachableLayoutReadsOf(protocol);
    const [read] = reads;
    if (read) {
      add(
        'layouts',
        'advice',
        intl.formatMessage(messages.layouts, {
          count: new Set(reads.map(({ stageId }) => stageId)).size,
        }),
        { page: 'stage', stageId: read.stageId },
      );
    }

    const unused = unusedAssetsOf(protocol).count;
    if (unused > 0) {
      add(
        'unusedResources',
        'advice',
        intl.formatMessage(messages.unusedResources, { count: unused }),
        { page: 'resources' },
      );
    }

    const missing = localizationCoverageOf(protocol).warnings.length;
    if (missing > (dismissedAt ?? 0)) {
      add(
        'missingTranslations',
        'advice',
        intl.formatMessage(messages.translations, { count: missing }),
        { page: 'translations', missing: { kind: 'any' } },
      );
    }
    if (lacksLanguageChooser(protocol) && !isChooserDismissed) {
      add(
        'languageChooser',
        'advice',
        intl.formatMessage(messages.languageChooser),
        { page: 'languages' },
      );
    }
    return found;
  }, [dismissedAt, intl, isChooserDismissed, origins, protocol, source]);

  const dismiss = useCallback(
    (id: string) => {
      if (id === 'languageChooser') preferences.dismissLanguageChooserNote();
      if (id === 'missingTranslations' && protocol !== null) {
        preferences.dismissMissingTranslations(
          localizationCoverageOf(protocol).warnings.length,
        );
      }
    },
    [preferences, protocol],
  );
  return { issues, dismiss };
}
