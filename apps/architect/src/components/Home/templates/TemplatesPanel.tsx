import { useId, useState } from 'react';

import {
  defineMessages,
  type MessageDescriptor,
} from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Badge } from '@codaco/fresco-ui/Badge';
import Select from '@codaco/fresco-ui/form/fields/Select/Styled';
import Surface from '@codaco/fresco-ui/layout/Surface';
import Heading from '@codaco/fresco-ui/typography/Heading';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';
import type { BundledTemplate } from '~/templates';

import { TEMPLATE_FEATURES, type TemplateFeature } from './templateFeatures';
import { templateHasFeature } from './templateHasFeature';
import TemplateWall from './TemplateWall';

const messages = defineMessages({
  templates: {
    id: 'architect.home.templates.title',
    defaultMessage: 'Templates',
    description:
      'Heading on the start screen above the cards of the protocol templates that a researcher can start from.',
  },
  matchingTemplates: {
    id: 'architect.home.templates.matchingTemplates',
    defaultMessage:
      '{matching, number} of {total, plural, one {# template} other {# templates}}',
    description:
      'Badge beside the heading “Templates” on the start screen while the templates are filtered. matching is the number of templates that have the chosen feature; total is the number of all templates.',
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

type TemplatesPanelProps = {
  templates: BundledTemplate[];
  onUseTemplate: (template: BundledTemplate) => void;
};

/** The bundled templates, in a container with a heading and a filter. */
const TemplatesPanel = ({ templates, onUseTemplate }: TemplatesPanelProps) => {
  const intl = useAppIntl();
  const headingId = useId();
  const filterId = useId();
  const [feature, setFeature] = useState<TemplateFeature | null>(null);
  const matching =
    feature === null
      ? null
      : templates.filter((template) => templateHasFeature(template, feature))
          .length;

  return (
    <Surface
      as="section"
      aria-labelledby={headingId}
      spacing="none"
      noContainer
      className="laptop:h-full flex flex-col gap-4 p-4"
    >
      <div className="flex min-h-10 shrink-0 flex-wrap items-center justify-between gap-x-5 gap-y-2.5 ps-2.5 pe-0.5">
        <div className="flex items-center gap-3">
          <Heading
            id={headingId}
            level="h3"
            // oxlint-disable-next-line jsx-a11y/heading-has-content -- Heading renders its children into this element
            render={<h2 />}
            margin="none"
          >
            {intl.formatMessage(messages.templates)}
          </Heading>
          <span aria-live="polite">
            {matching !== null && (
              <Badge color="platinum">
                {intl.formatMessage(messages.matchingTemplates, {
                  matching,
                  total: templates.length,
                })}
              </Badge>
            )}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <Paragraph
            id={filterId}
            intent="smallText"
            margin="none"
            render={<span />}
          >
            {intl.formatMessage(messages.filterByFeature)}
          </Paragraph>
          <div className="w-52">
            <Select
              size="sm"
              aria-labelledby={filterId}
              value={feature ?? ALL_FEATURES}
              onChange={(value) =>
                setFeature(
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
      </div>
      <TemplateWall
        templates={templates}
        feature={feature}
        onUseTemplate={onUseTemplate}
      />
    </Surface>
  );
};

export default TemplatesPanel;
