import { defineMessages, type IntlShape } from '@codaco/app-i18n/messages';

const messages = defineMessages({
  trueValue: {
    id: 'protocolBuilder.booleanValue.true',
    defaultMessage: 'true',
    description:
      'One of the two values of a Boolean attribute, wherever the researcher reads or chooses one in Architect: in a rule, such as “employed is true”, as the name of a case of conditional text, and in the printable protocol summary. Participants do not see it.',
  },
  falseValue: {
    id: 'protocolBuilder.booleanValue.false',
    defaultMessage: 'false',
    description:
      'The other of the two values of a Boolean attribute, wherever the researcher reads or chooses one in Architect: in a rule, such as “employed is false”, as the name of a case of conditional text, and in the printable protocol summary. Participants do not see it.',
  },
});

/**
 * What a Boolean value is called wherever the researcher reads one. Never the
 * labels that the researcher gives the two answers, which are for participants
 * (`VariableBooleanAnswerFields`).
 */
export const booleanValueText = (intl: IntlShape, value: boolean): string =>
  intl.formatMessage(value ? messages.trueValue : messages.falseValue);

/** The two values, for a control where the researcher chooses one. */
export const booleanValueOptions = (intl: IntlShape) =>
  [true, false].map((value) => ({
    value,
    label: booleanValueText(intl, value),
  }));
