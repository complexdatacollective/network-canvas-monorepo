# @codaco/protocol-utilities

Synthetic network generation and interview-payload builder for Network Canvas protocols.

## Exports

- `generateNetwork(params)` — pure function that produces an `NcNetwork` (plus stage metadata and step state) for a given protocol. Takes a single `GenerateNetworkParams` object: `codebook` and `stages` are required; `externalData`, `seed`, `simulateDropOut`, `respectSkipLogicAndFiltering`, `inProgressStageIndex`, and `config` are optional. Returns a `GenerateNetworkResult`.
- `GenerateNetworkParams`, `GenerateNetworkResult` — the parameter and result types.
- `GenerationConfig` — tuning constants (node counts, edge probabilities, drop-out factor, and the date relative date bounds resolve against). `params.config` takes a `Partial` of it.
- `SyntheticDataConstraintError`, `ConstraintConflict` — the refusal `generateNetwork` throws, and the shape it carries. See below.
- `SyntheticInterview` — fluent builder that constructs codebooks, stages, prompts, forms, and full interview payloads.

Both share a `ValueGenerator` (`@faker-js/faker` wrapper) for deterministic value synthesis: pass a `seed` for reproducible output.

## Localization

`SyntheticInterview` builds schema-9 protocols, so every protocol it emits carries a `localization` declaration. The default is `en-US` as both the default and the only language. `setLocalization({ defaultLocale, locales })` replaces it, and may be called before or after the stages are added.

Participant-facing text accepts either a plain string or a locale map:

- A plain string is written in `defaultLocale` and escaped as an ICU literal message, so `{` and `'` appear to the participant exactly as typed.
- A locale map (`{ en: '...', es: '...' }`) passes through as written. Its values must already be ICU literal messages, and a language missing from the map has no translation for that string.

This covers stage labels, prompts, form fields, panels, options, and node and edge types. Every node type, edge type, and variable (ego variables included) gets a `label`, which is the entry's `name` unless you pass one. A variable's label is not translated, so it takes a plain string only. Each attribute a Narrative preset highlights is labelled with the attribute's name, as text in the default language. A Network Composer field is captioned the same way, with its attribute's name, unless you pass a `label`.

`addStage('LanguageChooser')` adds a language chooser stage. It has no subject and adds nothing to the generated network.

```ts
import { SyntheticInterview } from '@codaco/protocol-utilities';

const synth = new SyntheticInterview();
synth.setLocalization({ defaultLocale: 'en-US', locales: ['en-US', 'es'] });

const person = synth.addNodeType({
  name: 'Person',
  label: { 'en-US': 'Person', 'es': 'Persona' },
});

synth.addStage('LanguageChooser');

const friends = synth.addStage('NameGenerator', {
  subject: { entity: 'node', type: person.id },
  label: { 'en-US': 'Friends', 'es': 'Amigos' },
});
friends.addPrompt({
  text: { 'en-US': 'Name your friends', 'es': 'Nombra a tus amigos' },
});

const protocol = synth.getProtocol(); // protocol.localization is the declaration above
```

## Family pedigree stages

`generateNetwork` adds no people or relationships for a FamilyPedigree stage: the participant draws their own family in the interface. `SyntheticInterview.addStage('FamilyPedigree')` builds a valid stage, creating the person and family types and the variables the interface owns; the returned handle exposes their ids so a story can seed people and relationships.

## Roster stages

As in the interview, a roster stage gives each person that it adds only the attributes that its column mapping (`columnMapping`) names and the attributes that its prompt gives. When `externalData` contains rows for the stage, each person has the values of one row, and has no value for a mapped attribute whose column is empty in that row. When `externalData` has no entry for the stage, `generateNetwork` makes up each person and draws a value for each mapped attribute. A later form compares its `unique` answers with these values, so `generateNetwork` counts them when it decides whether a protocol can be completed: without rows, it reads the stage as adding its maximum number of people. A roster stage without a column mapping gives its people only the attributes that its prompt gives. Pass the rows as the interview creates them from the data file: `collectRosterExternalData` from `@codaco/interview/contract` keeps only the mapped columns, each under the attribute that it is mapped to.

## Refused protocols

A synthetic network contains only data that a participant could have entered. The interview checks the validation rules of a variable only on a form that shows a field for it, so `generateNetwork` applies the rules of a variable only to the answers that such a form asks for:

- A value that a stage gives without a form, such as a prompt's attribute, a roster row, a bin, a Sociogram highlight or a Tie Strength Census answer, is not checked against its own variable's rules. The rules of the answers that a form asks for are still compared with it.
- A form compares an answer only with the values that the person, edge or ego already has when the form is submitted. A Name Generator gives a prompt's attributes after its form is submitted, so its form does not compare answers with them.
- A comparison or a `unique` rule ignores an answer that is blank.

`generateNetwork` throws `SyntheticDataConstraintError` only when no participant could complete the interview: for example, when two required answers that the same form always asks contradict each other, or when a required `unique` answer has fewer possible values than the number of people who must give it. It does not refuse a protocol only because some participants could not complete it.

Every refusal is decided before anything is drawn, from the declared rules and the values that the protocol fixes, so it does not depend on the seed. While drawing, `generateNetwork` never refuses. Where it finds no value for an answer that meets every rule, given the other answers, it leaves that answer blank: the answer is not written, and it does not take a `unique` value.

The error's `conflicts` array carries one `ConstraintConflict` per problem, each naming the entity (`entity`, plus `entityType` and `entityTypeName` for nodes and edges), the `variableIds` and `variableNames` involved, the `rules` at issue, and a `reason`. A consumer can render these directly; the error's `message` is the same information as text.

## Consumers

- `apps/architect` — `generateNetwork` populates protocol previews.
- `apps/interviewer` — `generateNetwork` backs synthetic interview generation.
- `@codaco/interview` — `SyntheticInterview` builds Storybook and E2E fixtures. Dev-only consumer.
- Fresco — external consumer of `generateNetwork`.
