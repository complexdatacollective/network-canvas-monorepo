# @codaco/protocol-utilities

Synthetic network generation and interview-payload builder for Network Canvas protocols.

## Exports

- `generateNetwork(params)` — pure function that produces an `NcNetwork` (plus stage metadata and step state) for a given protocol. Takes a single `GenerateNetworkParams` object: `codebook` and `stages` are required; `externalData`, `seed`, `simulateDropOut`, `respectSkipLogicAndFiltering`, `inProgressStageIndex`, `interviewId`, `protocolName`, and `config` are optional. Pass the `interviewId` and the `protocolName` that the interview will be saved with, so that rules that compare them give the same results as they do in the saved interview. Returns a `GenerateNetworkResult`.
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
  subject: { entity: 'node', types: [person.id] },
  label: { 'en-US': 'Friends', 'es': 'Amigos' },
});
friends.addPrompt({
  text: { 'en-US': 'Name your friends', 'es': 'Nombra a tus amigos' },
});

const protocol = synth.getProtocol(); // protocol.localization is the declaration above
```

## Dynamic attributes

`addDynamicAttribute(owner, definition)`, `addCondition(owner, condition)` and `addFunction(owner, use)` add a dynamic attribute, and the conditions and functions that it reads, to a node type, an edge type, the participant or the interview. The `owner` is `{ entity: 'node', type }`, `{ entity: 'edge', type }`, `{ entity: 'ego' }` or `{ entity: 'interview' }`. Each method returns the `id` of what it added. Rules name a dynamic attribute by this id. In a string, use the name that `dynamicValueNameFor` from `@codaco/protocol-validation` returns.

## Family pedigree stages

`generateNetwork` adds no people or relationships for a FamilyPedigree stage: the participant draws their own family in the interface. `SyntheticInterview.addStage('FamilyPedigree')` builds a valid stage, creating the person and family types and the variables the interface owns; the returned handle exposes their ids so a story can seed people and relationships.

## Roster stages

As happens during the interview, a roster stage gives each person that it adds only the attributes that its column mapping (`columnMapping`) names and the attribute values that its prompt sets. When `externalData` contains rows for the stage, each person has the values of one row, and has no value for a mapped attribute whose column is empty in that row. When `externalData` has no entry for the stage, `generateNetwork` makes up each person and draws a value for each mapped attribute. A later form compares its `unique` answers with these values, so `generateNetwork` counts them when it decides whether a protocol can be completed: without rows, it counts the people that the stage must add (its `minNodes`). A roster stage without a column mapping gives its people only the attribute values that its prompt sets. Pass the rows in the form in which they are created from the data file during the interview: `collectRosterExternalData` from `@codaco/interview/contract` keeps only the mapped columns, each under the attribute that it is mapped to.

## Values that stages write

A synthetic person, edge or ego has only the values that some stage writes, as happens during the interview. A variable that no stage writes has no value. For example, an edge that a Dyad Census creates has no values, and an edge that a Tie Strength Census creates has only the value of the census's edge variable. A person whom the participant adds from a data-file panel of a Name Generator has only the attributes that the panel's column mapping names and the attribute values that the prompt sets, because no form is shown for that person.

When the prompt of a Name Generator sets an attribute that the stage's form also asks about, the person keeps the form's answer, as happens during the interview. The person keeps the prompt's value only if the form hides that field or the field is left blank.

A panel of a Name Generator can list the people who are already in the network (`dataSource: 'existing'`). When a stage has such a panel, `generateNetwork` adds some of the people who are listed in the panel to each prompt, in the same way as a participant who drags them onto the prompt. The panel lists the same people as it does during the interview: the people of the stage's node type who are not on the prompt and who match the panel's filter. Each person who is added from the panel is given the attribute values that the prompt sets, which replace any values that the person already has for those attributes. As happens during the interview, once the stage has as many people as its `maxNodes` allows, nobody else is added from a panel, not even a person who is already on another of the stage's prompts. If a stage does not set `maxNodes`, there is no limit on the people who are added from a panel. The `networkPanelAddProbability` setting is the chance that each person listed in the panel is added.

## Refused protocols

A synthetic network contains only data that a participant could have entered. During the interview, the validation rules of a variable are checked only on a form that shows a field for it, so `generateNetwork` applies the rules of a variable only to the answers that such a form asks for:

- A value that a stage sets without a form, such as a prompt's attribute value, a roster row, a bin, a Sociogram highlight or a Tie Strength Census answer, is not checked against its own variable's rules. The rules of the answers that a form asks for are still compared with it.
- A form compares an answer only with the values that the person, edge or ego already has when the form is submitted. The form of a Name Generator, like the field of a Quick Add stage, also compares its answers with the attribute values that the prompt sets.
- A comparison or a `unique` rule ignores an answer that is blank.

`generateNetwork` throws `SyntheticDataConstraintError` only when no participant could complete the interview: for example, when two required answers that the same form always asks contradict each other, or when a required `unique` answer has fewer possible values than the number of people who must give it. It does not refuse a protocol only because some participants could not complete it.

To decide whether a required `unique` answer has enough values, `generateNetwork` counts the fewest people that each stage must add: the stage's `minNodes`, or none if it does not set one. With `respectSkipLogicAndFiltering`, a stage that has skip logic may be skipped, so it is counted as adding nobody. No stage requires an edge, so a `unique` answer on edges never causes a refusal. A prompt can also limit the values: when a `sameAs` rule requires the answer to match an attribute value that the prompt sets, and the form does not ask for that attribute, each person whom the prompt adds can only give the prompt's value, and only one of them can have it.

When `generateNetwork` adds people or edges, it adds no more of them than the remaining values allow. It keeps one value for each person whom a later stage must add, including a later stage that has skip logic, because that stage may run. It may therefore add fewer people than it would otherwise draw, but a stage that runs never adds fewer people than its `minNodes`. On a Name Generator with a data-file panel, this limit applies only to the people whom `generateNetwork` makes up, because they answer the stage's form. It still adds people from the panel, who answer nothing.

Every refusal is decided before anything is drawn, from the declared rules and the values that the protocol fixes, so it does not depend on the seed. While drawing, `generateNetwork` never refuses. Where it finds no value for an answer that meets every rule, given the other answers, it leaves that answer blank: the answer is not written, and it does not take a `unique` value.

The error's `conflicts` array carries one `ConstraintConflict` per problem, each naming the entity (`entity`, plus `entityType` and `entityTypeName` for nodes and edges), the `variableIds` and `variableNames` involved, the `rules` at issue, and a `reason`. A consumer can render these directly; the error's `message` is the same information as text.

## Consumers

- `apps/architect` — `generateNetwork` populates protocol previews.
- `apps/interviewer` — `generateNetwork` backs synthetic interview generation.
- `@codaco/interview` — `SyntheticInterview` builds Storybook and E2E fixtures. Dev-only consumer.
- Fresco — external consumer of `generateNetwork`.
