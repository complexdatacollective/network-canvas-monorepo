import type { CurrentProtocol } from '@codaco/protocol-validation';

/** What the templates can be filtered by, in the order of the filter's list. */
export const TEMPLATE_FEATURES = [
  'encrypted-names',
  'world-map',
  'family-pedigree',
  'consent-form',
  'types-of-support',
  'sociogram',
] as const;

export type TemplateFeature = (typeof TEMPLATE_FEATURES)[number];

/**
 * A feature that nothing in a protocol's structure shows, so that a template
 * has to be tagged with it by hand (see `templateDetails`).
 */
export type TaggedFeature = Extract<TemplateFeature, 'types-of-support'>;

// The attribute that every template with a consent form stores the answer in.
const CONSENT_ATTRIBUTE = 'participant_consent';

const hasStage = (
  { stages }: CurrentProtocol,
  type: CurrentProtocol['stages'][number]['type'],
) => stages.some((stage) => stage.type === type);

const encryptsAttributes = ({ codebook }: CurrentProtocol) =>
  Object.values(codebook.node ?? {}).some(({ variables }) =>
    Object.values(variables ?? {}).some(
      (variable) => 'encrypted' in variable && variable.encrypted === true,
    ),
  );

const asksForConsent = ({ codebook, stages }: CurrentProtocol) => {
  const consentIds = Object.entries(codebook.ego?.variables ?? {})
    .filter(([, { name }]) => name === CONSENT_ATTRIBUTE)
    .map(([id]) => id);
  return stages.some(
    (stage) =>
      stage.type === 'EgoForm' &&
      stage.form.fields.some(({ variable }) => consentIds.includes(variable)),
  );
};

/** The features that a protocol has, read from the protocol itself. */
export const derivedFeatures = (
  protocol: CurrentProtocol,
): Set<TemplateFeature> => {
  const features = new Set<TemplateFeature>();
  if (encryptsAttributes(protocol)) features.add('encrypted-names');
  if (hasStage(protocol, 'Geospatial')) features.add('world-map');
  if (hasStage(protocol, 'FamilyPedigree')) features.add('family-pedigree');
  if (asksForConsent(protocol)) features.add('consent-form');
  if (hasStage(protocol, 'Sociogram')) features.add('sociogram');
  return features;
};
