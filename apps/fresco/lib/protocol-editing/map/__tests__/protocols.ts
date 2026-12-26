import {
  type CurrentProtocol,
  CurrentProtocolSchema,
} from '@codaco/protocol-validation';
import sample from '@codaco/protocols/sample';
import behaviouralInfluence from '@codaco/protocols/templates/behavioural-influence-networks';
import careSupport from '@codaco/protocols/templates/care-support-networks';
import ecoGenetic from '@codaco/protocols/templates/eco-genetic-relationship-maps';
import ipvHelpSeeking from '@codaco/protocols/templates/ipv-help-seeking-networks';
import lifeTransition from '@codaco/protocols/templates/life-transition-networks';
import mentalHealth from '@codaco/protocols/templates/mental-health-networks';
import sexualInjectionRisk from '@codaco/protocols/templates/sexual-injection-risk-networks';
import socialConnection from '@codaco/protocols/templates/social-connection-isolation';
import transnational from '@codaco/protocols/templates/transnational-networks';

/** The nine templates and the sample protocol, by name. */
export const exampleProtocols: readonly (readonly [string, CurrentProtocol])[] =
  Object.entries({
    behaviouralInfluence,
    careSupport,
    ecoGenetic,
    ipvHelpSeeking,
    lifeTransition,
    mentalHealth,
    sexualInjectionRisk,
    socialConnection,
    transnational,
    sample,
  }).map(([name, protocol]) => [name, CurrentProtocolSchema.parse(protocol)]);
