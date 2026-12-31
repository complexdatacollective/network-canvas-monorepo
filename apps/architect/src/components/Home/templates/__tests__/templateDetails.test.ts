import { describe, expect, it } from 'vitest';

import { BUNDLED_TEMPLATES } from '~/templates';

import { exampleQuestion } from '../exampleQuestion';
import { templateDetails } from '../templateDetails';
import { TEMPLATE_FEATURES } from '../templateFeatures';
import { templateHasFeature } from '../templateHasFeature';

const ids = BUNDLED_TEMPLATES.map(({ id }) => id);

const questionOf = (id: string, locale: string) => {
  const template = BUNDLED_TEMPLATES.find((candidate) => candidate.id === id);
  const details = templateDetails[id];
  if (!template || !details) throw new Error(`Unknown template: ${id}`);
  return exampleQuestion(template.protocol, details.question, locale);
};

describe('templateDetails', () => {
  it('has an entry for each bundled template, and for nothing else', () => {
    expect(Object.keys(templateDetails).toSorted()).toEqual(ids.toSorted());
  });

  it('quotes a question from each template', () => {
    expect(
      Object.fromEntries(ids.map((id) => [id, questionOf(id, 'en')?.text])),
    ).toMatchInlineSnapshot(`
      {
        "behavioural-influence-networks": "Who are the people you usually eat meals with?",
        "care-support-networks": "Who gives you emotional support — the people you can talk to, who listen and make you feel cared for?",
        "eco-genetic-relationship-maps": "Who do you share health or genetic information with?",
        "ipv-help-seeking-networks": "Did any of these people help you find, or get in touch with, a service?",
        "life-transition-networks": "Think of a time in the last few years when your life changed in an important way.",
        "mental-health-networks": "Thinking about the people in your life, who do you sometimes find demanding or difficult, or who are a source of stress or conflict for you?",
        "sexual-injection-risk-networks": "Thinking about the past 6 months, who are the people you have had any kind of sexual contact with?",
        "social-connection-isolation": "Looking back over the last six months, who are the people with whom you discussed matters important to you?",
        "transnational-networks": "Who are the people there who are still important in your life — people you stay in touch with, rely on, or feel close to?",
      }
    `);
  });

  it('quotes it in every language that the template has', () => {
    const template = BUNDLED_TEMPLATES.find(
      ({ id }) => id === 'transnational-networks',
    );
    const locales = template?.protocol.localization.locales ?? [];
    expect(locales).toEqual(expect.arrayContaining(['en', 'es', 'hu']));
    const questions = locales.map((locale) =>
      questionOf('transnational-networks', locale),
    );
    expect(questions.map((question) => question?.lang)).toEqual(locales);
    expect(questions.map((question) => question?.dir)).toEqual(
      locales.map(() => 'ltr'),
    );
    for (const question of questions) {
      expect(question?.text).toMatch(/\?$/);
    }
    expect(new Set(questions.map((question) => question?.text)).size).toBe(
      locales.length,
    );
  });

  it('falls back to the language that the template was written in', () => {
    expect(questionOf('care-support-networks', 'de')).toMatchObject({
      lang: 'en',
      text: questionOf('care-support-networks', 'en')?.text,
    });
  });

  it('knows which templates have each feature', () => {
    expect(
      Object.fromEntries(
        TEMPLATE_FEATURES.map((feature) => [
          feature,
          BUNDLED_TEMPLATES.filter((template) =>
            templateHasFeature(template, feature),
          ).map(({ id }) => id),
        ]),
      ),
    ).toMatchInlineSnapshot(`
      {
        "consent-form": [
          "transnational-networks",
          "mental-health-networks",
          "ipv-help-seeking-networks",
          "life-transition-networks",
          "eco-genetic-relationship-maps",
        ],
        "encrypted-names": [
          "sexual-injection-risk-networks",
          "ipv-help-seeking-networks",
        ],
        "family-pedigree": [
          "eco-genetic-relationship-maps",
        ],
        "sociogram": [
          "transnational-networks",
          "mental-health-networks",
          "behavioural-influence-networks",
          "care-support-networks",
          "sexual-injection-risk-networks",
          "ipv-help-seeking-networks",
          "eco-genetic-relationship-maps",
        ],
        "types-of-support": [
          "transnational-networks",
          "mental-health-networks",
          "social-connection-isolation",
          "care-support-networks",
          "ipv-help-seeking-networks",
          "eco-genetic-relationship-maps",
        ],
        "world-map": [
          "transnational-networks",
        ],
      }
    `);
  });
});
