import { AnimatePresence, motion } from 'motion/react';
import { useId } from 'react';

import {
  defineMessages,
  type MessageDescriptor,
} from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Badge } from '@codaco/fresco-ui/Badge';
import Select from '@codaco/fresco-ui/form/fields/Select/Styled';
import { popupPresence, reduced, springs } from '@codaco/fresco-ui/motion';
import { usePrefersReducedMotion } from '@codaco/fresco-ui/reducedMotion';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';
import type { BundledTemplate } from '~/templates';

import { TEMPLATE_FEATURES, type TemplateFeature } from './templateFeatures';
import { templateHasFeature } from './templateHasFeature';

const messages = defineMessages({
  matchingTemplates: {
    id: 'architect.home.templates.matchingTemplates',
    defaultMessage:
      '{matching, number} of {total, plural, one {# template} other {# templates}}',
    description:
      'Badge beside the list “Filter by feature” on the start screen while the templates are filtered. matching is the number of templates that have the chosen feature; total is the number of all templates.',
  },
  filterByFeature: {
    id: 'architect.home.templates.filterByFeature',
    defaultMessage: 'Filter by feature',
    description:
      'Label of the list on the start screen that chooses a feature. The templates that have the feature are then emphasized.',
  },
  allFeatures: {
    id: 'architect.home.templates.allFeatures',
    defaultMessage: 'All features',
    description:
      'First option of the list “Filter by feature” on the start screen, which removes the filter.',
  },
});

const featureMessages = defineMessages({
  encryptedNames: {
    id: 'architect.home.templates.feature.encryptedNames',
    defaultMessage: 'Encrypted names',
    description:
      'Option of the list “Filter by feature” on the start screen: templates that encrypt the names of the people whom participants mention.',
  },
  worldMap: {
    id: 'architect.home.templates.feature.worldMap',
    defaultMessage: 'World map',
    description:
      'Option of the list “Filter by feature” on the start screen: templates in which participants place people on a world map.',
  },
  familyPedigree: {
    id: 'architect.home.templates.feature.familyPedigree',
    defaultMessage: 'Family pedigree',
    description:
      'Option of the list “Filter by feature” on the start screen: templates that record a family pedigree, which is a diagram of how the members of a family are related.',
  },
  consentForm: {
    id: 'architect.home.templates.feature.consentForm',
    defaultMessage: 'Consent form',
    description:
      'Option of the list “Filter by feature” on the start screen: templates that ask participants for their consent before the interview.',
  },
  typesOfSupport: {
    id: 'architect.home.templates.feature.typesOfSupport',
    defaultMessage: 'Types of support',
    description:
      'Option of the list “Filter by feature” on the start screen: templates that ask which kinds of help people give, such as emotional support or practical help.',
  },
  sociogram: {
    id: 'architect.home.templates.feature.sociogram',
    defaultMessage: 'Sociogram',
    description:
      'Option of the list “Filter by feature” on the start screen: templates with a Sociogram, a stage on which participants arrange people and draw the ties between them.',
  },
});

const FEATURE_LABELS: Record<TemplateFeature, MessageDescriptor> = {
  'encrypted-names': featureMessages.encryptedNames,
  'world-map': featureMessages.worldMap,
  'family-pedigree': featureMessages.familyPedigree,
  'consent-form': featureMessages.consentForm,
  'types-of-support': featureMessages.typesOfSupport,
  'sociogram': featureMessages.sociogram,
};

/** The value of the option that removes the filter. */
const ALL_FEATURES = 'all';

type TemplateFilterProps = {
  templates: BundledTemplate[];
  feature: TemplateFeature | null;
  onFeatureChange: (feature: TemplateFeature | null) => void;
};

/** Chooses a feature, and counts the templates that have it. */
const TemplateFilter = ({
  templates,
  feature,
  onFeatureChange,
}: TemplateFilterProps) => {
  const intl = useAppIntl();
  const labelId = useId();
  const reduceMotion = usePrefersReducedMotion() ?? false;

  return (
    // Where the line of the title is too short, the count goes below the label,
    // and only then does the title take two lines.
    <div className="tablet-portrait:shrink-99999 tablet-portrait:flex-nowrap flex flex-wrap items-center gap-y-1">
      <div className="flex flex-wrap-reverse items-center gap-y-1">
        <span aria-live="polite">
          <AnimatePresence initial={false}>
            {feature !== null && (
              <motion.span
                key="count"
                {...popupPresence}
                transition={reduced(springs.pop, reduceMotion)}
                className="me-3 inline-block"
              >
                <Badge color="platinum" className="whitespace-nowrap">
                  {intl.formatMessage(messages.matchingTemplates, {
                    matching: templates.filter((template) =>
                      templateHasFeature(template, feature),
                    ).length,
                    total: templates.length,
                  })}
                </Badge>
              </motion.span>
            )}
          </AnimatePresence>
        </span>
        <Paragraph
          id={labelId}
          intent="smallText"
          margin="none"
          render={<span />}
          className="tablet-portrait:whitespace-nowrap me-3"
        >
          {intl.formatMessage(messages.filterByFeature)}
        </Paragraph>
      </div>
      <div className="tablet-portrait:max-tablet-landscape:w-48 w-52 shrink-0">
        <Select
          size="sm"
          aria-labelledby={labelId}
          value={feature ?? ALL_FEATURES}
          onChange={(value) =>
            onFeatureChange(
              TEMPLATE_FEATURES.find((option) => option === value) ?? null,
            )
          }
          options={[
            {
              value: ALL_FEATURES,
              label: intl.formatMessage(messages.allFeatures),
            },
            ...TEMPLATE_FEATURES.map((option) => ({
              value: option,
              label: intl.formatMessage(FEATURE_LABELS[option]),
            })),
          ]}
        />
      </div>
    </div>
  );
};

export default TemplateFilter;
