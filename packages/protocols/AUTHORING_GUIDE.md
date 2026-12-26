# Network Canvas Protocol Authoring Guide (schema v9)

A precise, self-contained reference for hand-authoring a **valid** `protocol.json`. Everything
here was derived directly from the Zod schema in
`packages/protocol-validation/src/schemas/9/`.
Follow it exactly.

## 0. Success criterion & how to validate

Your protocol is "done" only when this command (run from the **repo root**) exits **0**:

```bash
node packages/protocol-validation/scripts/cli.js <path-to-your-protocol.json>; echo "EXIT=$?"
```

- `EXIT=0` → valid. `EXIT=1` → invalid; the **ZodError is printed to stderr** with a `path`
  array pointing at the offending field. Read it, fix that field, re-run. Iterate to green.
- The CLI runs the built validator (`dist/index.js`). If `dist/` is missing, or older than the
  schema in `src/`, build it once with `pnpm --filter @codaco/protocol-validation build`. Do
  **NOT** run `pnpm install` or `turbo`.
- The known-good reference `packages/protocols/development/protocol.json` validates with EXIT=0
  and contains a working example of **every** stage type and variable type, in two languages
  (`en-US` and `es`). When unsure of a stage's exact shape, open it and mirror it.

## 1. Top-level structure (strict object)

```jsonc
{
  "name": "My Protocol",          // REQUIRED, non-empty string
  "description": "…",             // optional
  "schemaVersion": 9,              // REQUIRED, literal 9 (discriminator — omitting it fails)
  "localization": { "defaultLocale": "en-US", "locales": ["en-US"] }, // REQUIRED (see §2.1)
  "lastModified": "2026-06-15T00:00:00.000Z", // optional ISO datetime
  "codebook": { … },              // REQUIRED (see §3)
  "stages": [ … ],                // REQUIRED array; the last stage must be a FinishSession (see §5)
  "experiments": {},              // optional; schema 9 defines no experiments yet
  "assetManifest": { … }          // optional — OMIT IT (see §6)
}
```

## 2. Global rules (these cause most failures)

1. **Every object is a Zod `strictObject`** — unknown/extra keys fail. Do not add keys that
   aren't defined for that object. No comment keys.
2. **Valid JSON only** — no comments, no trailing commas.
3. **Object ids are UUIDs, unique across the whole protocol.** These objects need an `id`:
   stages, prompts, panels, Information `items`, form `fields`, filter `rules`, roster sort
   rules (`sortOptions.sortOrder`), `additionalAttributes` rows, roster card and sort properties
   (`cardOptions.additionalProperties`, `sortOptions.sortableProperties`), Narrative `presets`
   and the rows of their `edges.display` and `highlight` lists and of each highlight entry's
   `attributes` list, the rows of a Sociogram
   highlight prompt's `highlight` list, FamilyPedigree diseases,
   NetworkComposer edge settings, and the `options` of categorical and ordinal variables. Each
   id must be a UUID (for example
   `"3f2c8a91-6b4d-4e2f-9a17-5c0d8e6b2a43"`), and no two of these objects anywhere in the
   protocol may share one, even when they are of different kinds or on different stages.
   Generate a fresh one for each object (`crypto.randomUUID()`, or `uuidgen`). Find a finish
   stage by its `type` (`"FinishSession"`), never by its id.
4. **Codebook keys are UUIDs.** Every key of `codebook.node`, `codebook.edge` and every
   `variables` record (node, edge and ego) must be a UUID. A readable key such as `person` or
   `alter_age` fails. No two variables anywhere in the codebook may share an id, even when they
   belong to different entities. Generate a fresh one for each type and variable, as for object ids. A variable's `name` is
   what researchers see in exports: it may use letters from any language, digits, spaces and
   punctuation, but must not be empty, start or end with a space, or contain control characters
   (tabs, line breaks). Use snake_case names such as `alter_age` and `close_feeling`.
5. **Variable `name` values must be unique within an entity** (within a node type / edge type /
   ego). **Entity display names** (`node.name`, `edge.name`) must be unique across the whole
   codebook (a node and an edge can't both be named "Person").
6. **References use record KEYS, not `name`s.** A form field's `variable`, a bin prompt's
   `variable`, each entry of a node stage's `subject.types` or of a census prompt's `nodeTypes`, etc. must equal the UUID under which the variable or
   type is registered in the codebook. A roster data file's columns are named by their
   headings, in the stage's `columnMapping` (§5), which maps each column to a variable key; a
   roster's card, sort and search properties name those variable keys.
7. **Participant-facing text is never a plain string.** It is a localized string (§2.1):
   `"text": { "en-US": "Who do you spend time with?" }`. A bare `"text": "…"` fails.

### 2.1 Languages and localized strings

`localization` declares the languages the protocol is written in:

```jsonc
"localization": {
  "defaultLocale": "en-US",       // REQUIRED, must also appear in `locales`
  "locales": ["en-US", "es"]      // REQUIRED, ≥1 canonical BCP 47 tag, no duplicates
}
```

- Tags must be canonical (`en-US`, `es`, `ar`, `pt-BR`). `en_us` or `EN-us` fail, and the error
  names the canonical spelling.
- The order of `locales` means nothing: languages have no order, and nothing reads it. Tools list
  them alphabetically by name, and the hash of a protocol ignores the order.
- `defaultLocale` is the language an interview starts in when the participant's browser lists none
  of the protocol's languages, and the first fallback after the participant's own languages (see
  below).

Every participant-facing field holds an object keyed by those tags, one entry per translation:

```jsonc
"label": { "en-US": "Close friends", "es": "Amigos cercanos" }
```

- Every key must be one of `localization.locales`, and at least one translation is required.
- A string may leave a declared language out, including the default language, as long as it has a
  translation in at least one language. A missing translation is a warning, not a validation error.
  The participant sees the best available translation instead: first in their own language (or a
  closely related one, such as `pt-BR` for `pt-PT`), then in each other language their browser
  lists, then in the default language, then in any language of the protocol that has the text. The
  CLI does not report missing translations; call `analyzeProtocolLocalization` from
  `@codaco/protocol-validation` to list them.
- **Each value is an ICU MessageFormat message.** Write literal text: a placeholder such as
  `{name}` is refused. To show a literal brace, quote it: `"Pick one '{'or more'}'"` displays
  `Pick one {or more}`. An apostrophe directly before `{`, `}`, `<`, `>` or another apostrophe
  must be doubled (`''`). Any other apostrophe is literal, so `"Don't"` needs no change.
  `escapeMessageText` from `@codaco/protocol-validation` converts plain text for you.
- **Text on a stage can show values.** A prompt, a form field's `prompt` or `hint`, the text of a
  form, Information `content` and similar text may show a value, but only with these argument
  names. Each id in a name is written with its hyphens as underscores
  (`3377af3f_3c79_41da_9b0b_6570fb519b93`).
  - `<role>_<variable id>`: an attribute of `ego`, or of the `node`, `edge`, `dyadSource`,
    `dyadTarget` or `focal` entity that the stage asks about, where the stage has one.
  - `<role>_label`: the label of one of those nodes, such as `node_label`, or of one of the two
    nodes that an edge form's edge joins (`edgeFrom_label`, `edgeTo_label`).
  - `<role>_dynamic_<dynamic attribute id>`: one of the `dynamicAttributes` of that entity's
    type in the codebook (§3), such as `ego_dynamic_<id>`.
  - `interview_dynamic_<dynamic attribute id>`: one of the `dynamicAttributes` of the interview.
  - `function_<function id>`: a use of a function, declared in the stage's `functions` (below).
  - `condition_<condition id>`: whether one of the stage's `conditions` is met.
  - `<role>_type` and `<role>_number`: the node type and the node number of one of the nodes, such
    as `node_type` or `edgeFrom_number`. These are contextual attributes, which Network Canvas
    supplies, so a protocol never declares them.
  - `interviewId`, `protocolName`, `interviewLanguage` and `today` (today's date): the contextual
    attributes of the interview.

  A value that is missing shows nothing, so write the sentence so that it still reads well
  without the value.

  A translatable string shows different words in different cases with a `select` in one of the
  shapes below. The rules of a condition are shared by every
  language, but each language's string has its own cases.
  - **Conditional text** chooses the wording of part of one line, or of part of a paragraph. Write
    the whole sentence in each case where you can, so that each language can arrange its own
    sentence: `{condition_<id>, select, true {Are you living or deceased?} other {{condition_<id2>, select, true {Is {node_<name id>} living or deceased?} other {Is this person living or deceased?}}}}`.
    No case of conditional text can contain a line break.
  - **A conditional section** chooses whole paragraphs of multi-line text, such as Information `content`
    or the text of a form. It is a `select` that stands alone, separated from the text around it
    by blank lines.

  Both use these shapes:
  - `{condition_<id>, select, true {…} other {…}}`, or `false {…}` for a condition that is not
    met; an `other` case that is one further such `select` is an "else if";
  - `{<role>_<variable id>, select, missing {…} <answer> {…} other {…}}`, for a categorical,
    ordinal or Boolean attribute. An answer is named by the option's `id`, with its hyphens as
    underscores; an answer of a Boolean attribute is `true` or `false`;
  - `{<role>_<variable id>, select, missing {…} other {{<role>_<variable id>, plural, one {…} other {…}}}}`,
    for a number or scalar attribute, or the same with `function_<id>` for a function that gives
    a number.

  Each case is written in Markdown and may be empty. In the text of a form, a case of a
  conditional section may contain fields. A conditional section cannot depend on a field inside
  it: neither the attribute that it chooses by nor the rules of its condition can read the
  attribute of a field in one of its cases, because that field is shown only when the
  conditional section shows it. Nor can they read the attribute of a field in another case of a
  conditional section that contains it: the participant sees only one case of each conditional
  section, so that field is never shown together with it.

  A condition is a set of rules in the stage's `conditions`, keyed by a UUID:
  `{"<uuid>": {"rules": [{"id": "<uuid>", "type": "ego", "options": {"attribute": "<variable id>", "operator": "EXISTS"}}]}}`.
  A condition with a node or edge rule also needs `about` (for example `"about": "node"`), and a
  condition with more than one rule needs `join` (`"AND"` or `"OR"`). The `attribute` of a rule can
  be a variable id or the id of a dynamic attribute of the same entity. Besides rules about the
  ego, a node or an edge, a condition's rules can be:
  - `{"id", "type": "interview", "options": {"attribute": "<dynamic attribute id>", "operator", "value"?}}`:
    compares a dynamic attribute of the interview.
  - `{"id", "type": "contextual", "options": {"attribute": "<name>", "operator", "value"?}}`:
    compares a contextual attribute, which is named as in text (`"today"` or `"node_number"`). The
    operators for a node type and for `interviewLanguage` are only `EXACTLY`, `NOT`, `INCLUDES`
    and `EXCLUDES`.
  - `{"id", "type": "function", "options": {"function": "<function id>", "operator": "EXISTS", "value"?}}`:
    compares the result of one of the stage's `functions`. For the function `numberOfEdges`, the
    operator can also be `MOST` or `FEWEST`, with no `value`: the node has the highest, or the
    lowest, number of edges among all the nodes of its type in the interview. Nodes that tie for
    the highest, or for the lowest, all match. No node matches when every node of the type has the
    same number. No other function has these operators.

  Skip logic, filters and the filters of side panels use the same rules, with these limits:

  | Place                                            | `ego` and `interview` rules | Dynamic attributes | What a function in a rule can read                                | Contextual attributes                 |
  | ------------------------------------------------ | --------------------------- | ------------------ | ----------------------------------------------------------------- | ------------------------------------- |
  | Skip logic                                       | yes                         | yes                | the ego and the interview                                         | those of the interview                |
  | The filter of a stage or a Narrative preset      | no                          | yes                | the node or the edge that is filtered (one of them, and not both) | `node_number`                         |
  | The filter of a panel that shows existing people | yes                         | yes                | the node, the ego and the interview                               | `node_number`, those of the interview |
  | The filter of a panel that shows a data file     | no                          | no                 | function rules are not allowed                                    | none                                  |

  A use of a function is declared in the stage's `functions`, keyed by a UUID, with its
  parameters: `{"function": "findAttribute", "about": "node", "search": {"text": "name"}}`,
  `{"function": "numberOfNodes", "nodeType": "<node key>"}`,
  `{"function": "numberOfEdges", "about": "node", "edgeType"?: "<edge key>"}` (without `edgeType`,
  it counts the node's edges of every type),
  `{"function": "firstLetters", "from": {"value": "<value name, such as node_<id>>"}, "count": {"number": 1}}`,
  `{"function": "initials", "from": {"value": "<value name>"}}`,
  `{"function": "add", "values": [{"value": "function_<id>"}, {"number": 1}]}` (`multiply` and
  `average` have the same shape, and each needs at least two values),
  `{"function": "subtract", "from": {…}, "subtract": {…}}`,
  `{"function": "divide", "dividend": {…}, "divisor": {…}}` or
  `{"function": "yearsSince", "date": {…}}`. Every parameter except
  `about`, `nodeType` and `edgeType` is an object with one key: `{"text": …}`, `{"pattern": …}` (a
  regular expression in JavaScript syntax, always matched with the flags `iu`), `{"number": …}`,
  `{"date": "YYYY-MM-DD"}` or `{"value": "<value name>"}`. `search` takes text or a pattern, of at
  most 100 characters, and not a value; `from` of `firstLetters` and `initials` takes a text
  value; `count` takes a whole number from 1 to 100 or a number value; the parameters of the
  arithmetic functions take a number or a number value; `date` takes a date or a date value.
  `divisor` cannot be the number 0. No function can read a node's label or its node type. The
  result of one use can be a parameter of only one other use.

  The validator refuses a name, an answer or a shape that the stage cannot use.

Localized fields include: stage `label`; prompt `text`; form `title` and `content`; form field
`prompt` and `hint`; a node type's own `label` (§3); panel `title`; Information `content`; Narrative preset `label`, each `highlight[].label` and each `edges.display[].label`; the
`options[].label` of variables and of categorical dynamic attributes, and scalar `minLabel` / `maxLabel`; TieStrengthCensus `negativeLabel`;
CategoricalBin `otherVariablePrompt` and `otherOptionLabel`; Anonymisation
`explanationText`; and FamilyPedigree `censusPrompt`. The validator reports any participant-facing field left as a
plain string.

Researcher-facing fields stay plain strings: the protocol `name` and `description`, codebook
`name`s, `interviewScript`, ids, and asset references.

## 3. Codebook (strict: `{ node?, edge?, ego?, interview?, layouts? }`)

All five are optional, but you must define any type or layout a stage references.

```jsonc
"codebook": {
  "node": {
    "6f1c2b7e-4d3a-4e8b-9c51-2a7d0e9f8b14": { // key = node-type id (UUID, used in a stage's subject.types)
      "name": "Person",               // REQUIRED name (spaces allowed here); participants never see it
      "color": "node-color-seq-1",    // REQUIRED: node-color-seq-1 … node-color-seq-8
      "shape": { "default": "circle" }, // REQUIRED: default ∈ circle|square|diamond|custom:<id>
      "customShapes": { /* optional, see §3.1 */ },
      "icon": "add-a-person",          // optional
      "label": { "en-US": "…" },       // REQUIRED: the label, see below
      "variables": { /* see §4 */ }
    }
  },
  "edge": {
    "b2e94d10-7c6f-4a35-8e2d-91f3c5a06d78": { // key = edge-type id (UUID, used in createEdge / subject)
      "name": "Knows",                 // REQUIRED, unique across codebook; participants never see it
      "color": "edge-color-seq-1",     // optional: edge-color-seq-1 … edge-color-seq-8
      "directed": true,                // optional: only `true` is allowed; leave it out for an undirected type
      "endpointRules": [               // optional, ≥1 rule; leave it out to let any two nodes connect
        { "sourceType": "<node key>", "targetType": "<node key>" }
      ],
      "variables": { /* see §4 */ }
    }
  },
  "ego": { "variables": { /* see §4 — but ego vars may NOT use 'unique' validation */ } },
  "interview": { "dynamicAttributes": { /* see below */ }, "conditions": {}, "functions": {} },
  "layouts": {
    "b4a09d73-6e2f-4c18-8d5b-f9c1e7a3204d": { // key = layout id (UUID, used in a stage's layout)
      "name": "layout_person"          // REQUIRED, unique among layouts, and not the name of any node variable
    }
  }
}
```

- **Every node type needs a `label`.** The label is a localized string of one line, written like
  any other text (§2.1), that decides the text shown on each node of the type. It can show the
  node's own attributes and dynamic attributes, the interview's dynamic attributes, and functions,
  and can contain conditional text. It is not an attribute, so no rule or function can read it.
  A new node type is given a label that shows the answer to the node's first text attribute whose
  name contains "name" (an attribute called just `name` first), or else one whose name contains
  "label", or otherwise "Node" followed by the node's number. It names no attribute, so it never needs updating. A script
  that builds a node type writes it with `withDefaultNodeLabel` from
  `@codaco/protocol-validation`, which also adds the conditions and functions that it reads to
  the node type's own. Never remove the label.
- **Dynamic attributes.** A node type, an edge type, `ego` and `interview` may have
  `dynamicAttributes`, keyed by a UUID. Each is a typed value that is worked out during the
  interview, is the same in every language, can be tested by rules, and is exported in the same way
  as a variable of its type. The `interview` is for values about the whole interview, such as a
  count of nodes, and it has no `variables`.

  Each has a `name`, an optional `description` (one plain string), a `type`, and the keys of its
  type:
  - `text`: `"value": {"value": "<value name>"}`. It cannot contain words that you write; write
    those in the label, in stage text or in the option labels of a `categorical` one.
  - `number`: `"value"` is `{"value": "<value name>"}` or `{"number": 18}`.
  - `datetime`: `"value"` is `{"value": "<value name>"}` or `{"date": "2026-01-31"}`.
  - `boolean`: `"conditionId": "<condition id>"`. It is true when the condition is met.
  - `categorical`: `"options"`, in the shape of a variable's options (at least two), and a `"value"`
    written as cases, in which each value is `{"option": "<option id>"}`.

  The `value` of a `text`, `number` or `datetime` one may also be written as cases:
  `{"cases": [{"conditionId": "<condition id>", "when": "met", "value": {…}}], "otherwise": {…}}`.
  `when` is `"met"` or `"notMet"`. The first case that applies gives the value. Without
  `otherwise`, there is no value when no case applies.

  `name` is unique among the names of the entity's variables and dynamic attributes, without regard
  to case, and a node type's cannot be "label". The ego and the interview are exported in one file,
  so the names of both must differ from each other. For example, how many years ago a node's date
  of birth was:

  ```jsonc
  "dynamicAttributes": {
    "<uuid>": { "name": "age", "type": "number", "value": { "value": "function_<function id>" } }
  },
  "functions": {
    "<function id>": { "function": "yearsSince", "date": { "value": "node_<date of birth id>" } }
  }
  ```

- **Definitions of the codebook entity.** The conditions and functions of the label or a dynamic
  attribute are declared in the entity's own `conditions` and `functions`, in the same shapes as a
  stage's (§2.1), with `"about": "node"` for a node type. They can read that entity, the dynamic
  attributes of the interview, `today`, `interviewId`, `protocolName`, and `numberOfNodes`, which
  counts the nodes of a type. The definitions of a node type can also read `node_number`, and use
  `numberOfEdges`, which counts the edges of the node. None of them can read `interviewLanguage`. A
  dynamic attribute cannot read its own value, either directly or through another dynamic attribute.

An edge of a **directed** type goes from a source node to a target node, so the edge from A to B
and the edge from B to A are different edges. An edge of an undirected type joins two nodes in no
particular order. Each rule in `endpointRules` names a pair of node types that edges of the type
may join: the source type and the target type for a directed type, or either order for an
undirected one. A rule that names the same type twice allows two different nodes of that type.
When `endpointRules` is left out, an edge of the type may join any two nodes. No edge may join a
node to itself.

A layout is a named set of node positions. A Sociogram, a NetworkComposer or a Narrative preset
names the layout it uses, and each node stores its position under the layout's id. A layout id
must not also be the key of a variable.

### 3.1 Custom node shapes

A node type can define its own shapes, each drawn by an SVG file, and use them wherever a shape is
chosen: `shape.default`, `shape.dynamic.map[].shape` and `shape.dynamic.thresholds[].shape`. Refer
to one as `"custom:<id>"`, where `<id>` is a key of the same node type's `customShapes`; a
reference to a missing id, or to another node type's shape, fails validation.

```jsonc
"customShapes": {                      // key = shape id: letters, digits, '-' and '_' only
  "home": {
    "name": "Home",                    // REQUIRED, not blank, unique (ignoring case) in this node type
    "asset": "shape-home"              // REQUIRED: an assetManifest id of type "image"
  }
},
"shape": { "default": "custom:home" }
```

The SVG file is an ordinary `image` asset: an `assetManifest` entry whose `source` names a file in
the protocol's `assets/` folder (see §6). Validation checks that the asset exists and is an
image. It does not read the file. Architect checks the SVG when the file is added, and only an
SVG of at most 50 000 characters that follows the rules below is drawn as intended:

- **Root**: one `<svg>` with a `viewBox` of four numbers and a positive width and height (or numeric
  `width` and `height`). The picture is centred in the node's square, keeping its aspect ratio.
- **Elements**: `g`, `path`, `rect`, `circle`, `ellipse`, `line`, `polyline`, `polygon`, `text`,
  `tspan`, `defs`, `linearGradient`, `radialGradient`, `stop`, `clipPath`, `mask`, `symbol`, `use`.
  `title`, `desc`, `metadata` and comments are ignored. Anything else (`script`, `style`, `image`,
  `foreignObject`, `a`, filters, animations, editor elements such as `sodipodi:*`) is rejected.
- **Attributes**: geometry, transforms, fill/stroke/opacity, gradient, clip/mask and font
  presentation attributes, plus `id`. `href` (or `xlink:href`) only on `use` and gradients, and
  only as `#<id>`. `url(...)` only as `url(#<id>)` in `fill`, `stroke`, `clip-path` and `mask`.
  A `style` attribute may hold only those same properties. Event handlers, editor attributes
  (`inkscape:*`) and external references are rejected.
- **Colours**: `fill`, `stroke`, `stop-color` and `color` may use theme tokens as
  `var(--<token>)` or `var(--<token>, <fallback>)`. Tokens: `node-color`, `node-color-dark`,
  `node-color-seq-1` … `node-color-seq-8`, `text`, `background`, `surface`, `primary`, `accent`,
  `selected`. `currentColor` means `node-color`.
- **Label area**: an optional `<rect id="label-area" x y width height>` (viewBox units, no
  `transform` on it or any ancestor, not inside `defs`/`clipPath`/`mask`/`symbol`, at most one)
  marks where the node's label goes. It is never drawn; its `fill` sets the label colour. Without
  one, the label sits in the central 80% × 60% of the node in the theme's `text` colour.
- **Label plate**: an optional `<rect id="label-plate">` (numeric `height`, no `transform` on it
  or any ancestor, at most one, and only with a label area) is the drawn backing behind the label.
  When a label needs more lines than the label area holds, the plate is drawn taller, downwards,
  and the label fills it, up to four lines. Put the plate and label area at the bottom of the
  picture. Without a plate, a long label ends in an ellipsis at the last whole line that fits.

## 4. Variable definitions (strict per type)

A variable is `{ "name": <slug>, "type": <type>, "component"?: <component>, … }`. Codebook types
and variables have no `label`: text participants see belongs to the stage that shows it.
`component` is optional but include it. The component
MUST match the type:

| type          | allowed `component`                    | extra keys                                                 | notes                                                                |
| ------------- | -------------------------------------- | ---------------------------------------------------------- | -------------------------------------------------------------------- |
| `text`        | `Text` or `TextArea`                   | —                                                          | validation: required,minLength,maxLength,sameAs,unique,differentFrom |
| `number`      | `Number`                               | —                                                          | validation: required,minValue,maxValue,…Variable comparisons         |
| `boolean`     | `Boolean` or `Toggle`                  | `Boolean` may add `options:[{label,value:bool,negative?}]` |                                                                      |
| `ordinal`     | `RadioGroup` or `LikertScale`          | **`options` REQUIRED**                                     | validation: required,minSelected,maxSelected                         |
| `categorical` | `CheckboxGroup` or `ToggleButtonGroup` | **`options` REQUIRED**                                     | validation: required,minSelected,maxSelected                         |
| `scalar`      | `VisualAnalogScale`                    | `parameters:{minLabel?,maxLabel?}`                         |                                                                      |
| `datetime`    | `DatePicker`                           | `parameters:{type?:full\|month\|year, min?, max?}`         |                                                                      |
| `datetime`    | `RelativeDatePicker`                   | `parameters:{anchor?, before?:int, after?:int}`            |                                                                      |
| `location`    | —                                      | —                                                          | needed for Geospatial prompt `variable`                              |

`options` (ordinal/categorical) = `[{ "id": "<uuid>", "label": { "en-US": "…" }, "value": <int|string> }]`.
Each option needs its own `id` (a UUID, as for every object id in §2). Answers are stored and
exported by `value`; text names an option by its `id` (§2.1). (Ordinal: use integer `value`s that encode the response — normally ascending, except for a
variable used on an OrdinalBin stage, which lists its highest value first (§ OrdinalBin below); an
instrument's official scoring may be encoded directly (e.g. reverse-scored EPDS items), so
non-ascending integer values are allowed.) Option `label`s, and a scalar's `minLabel` /
`maxLabel`, are localized strings. Examples:

```jsonc
"0c8f3a52-1d6e-4b7a-9f20-6e4b8d1c3a97": { "name": "alter_name", "type": "text", "component": "Text",
  "validation": { "required": true } },
"5a2d7e19-8b3c-4f61-a0d4-c7e9f2b13658": { "name": "close_feeling", "type": "ordinal", "component": "LikertScale",
  "options": [ {"id":"8e1d4c27-5a93-4f60-b2c8-3d7a9e05f164","label":{"en-US":"Not close"},"value":1},
               {"id":"c49a0b6e-12f7-4d85-9e3c-a6b81f2d7530","label":{"en-US":"Somewhat close"},"value":2},
               {"id":"1f7b3e95-c8a2-4064-8d1f-e52c9a07b6d3","label":{"en-US":"Very close"},"value":3} ],
  "validation": { "required": true } },
"e71b4c08-3f9a-4d26-b5e1-0a8c6d2f9b43": { "name": "relationship", "type": "categorical", "component": "CheckboxGroup",
  "options": [ {"id":"6b0e9f3a-4d71-48c2-a5e6-0c8d2b7f1949","label":{"en-US":"Family"},"value":"family"},
               {"id":"d2a85c61-7e3b-4f09-b1d4-98f6e0a3c257","label":{"en-US":"Friend"},"value":"friend"} ] },
"9d36f2a1-c04b-4e87-8a5f-b1d7e3c96024": { "name": "lives_with", "type": "boolean", "component": "Boolean",
  "options": [ {"label":{"en-US":"Yes"},"value":true}, {"label":{"en-US":"No"},"value":false} ] },
"2f8e5b6c-a71d-4390-9c4e-d3b0a8f71e25": { "name": "start_date", "type": "datetime", "component": "DatePicker",
  "parameters": { "type": "month" } },
"73c1e8f4-2b5a-4d09-b6e3-a8f0d4c95712": { "name": "alter_loc", "type": "location" }
```

**Avoiding duplicate alters.** When the same person may be named under more than one prompt, or
across more than one NameGenerator of the same node type, mark the name variable `"unique": true`
and give each such generator an `existing` side panel
(`"panels": [{ "id": "…", "title": { "en-US": "Already mentioned" }, "dataSource": "existing" }]`). The panel
lets the interviewer re-select an alter named earlier — keeping them one node that accumulates flags
across prompts — instead of re-typing the name and creating a duplicate node.

## 5. Stages

Base (all stages): `{ "id", "label", "type", "interviewScript"?, "skipLogic"? }` + the
type-specific keys below. `label` is a localized string; every `text`, `title`, `prompt` and
`content` below is one too (§2.1). `subject` (where present) is `{ "entity":"node", "types":["<node key>", …] }`
on a node stage, or `{ "entity":"edge", "type":"<edge key>" }` on an AlterEdgeForm stage.
Sociogram and Narrative stages may list several node types, each one once. Every other node
stage with a `subject` lists exactly one. A NetworkComposer has no `subject`: each of its `nodes`
entries names one node type. DyadCensus, OneToManyDyadCensus and TieStrengthCensus stages have no
`subject` either: each prompt names its own node types, and the stage's node types are those of
its prompts together. Cross-references that MUST resolve in the codebook: each entry of
`subject.types`, or `subject.type` on an edge stage; each entry of a census prompt's `nodeTypes`,
`focalTypes` and `listedTypes`; form field `variable`; bin/geospatial prompt `variable`; `otherVariable`; `createEdge` (→ an edge
key); TieStrength `edgeVariable` (must be an **ordinal edge** variable); sociogram/composer/narrative
`layout` (→ a key of `codebook.layouts`), `groupVariable`, `highlight`, `edges.create/display`.

Required keys per stage type used by these templates:

- **Information**: `content`, the whole page as one Markdown text. A `# Heading` that opens it is the page's heading.
- **Forms.** The form of an EgoForm, AlterForm, AlterEdgeForm, NameGenerator or FamilyPedigree
  stage is `{"content": {…}, "fields": [{id, variable, prompt, hint?}]}` (≥1 field). `content` is
  the text of the form in each language, written in Markdown. It places each field as a block of
  its own, `![](field:<field id>)`, alone in its paragraph and separated from the text around it by blank
  lines, in the order in which the participant sees the fields. Text, headings and conditional
  sections may come between the fields. Each language's `content` must contain at least one field, and each
  field must be in the `content` of at least one language. Languages may contain different
  fields.
- **EgoForm**: `form` with ego-variable fields (no `title`). Put any introduction for the
  participant at the top of `content`, as a `# Heading` and paragraphs. No stage has an
  `introductionPanel` in schema 9: to explain another stage to the participant, put an
  **Information** stage just before it (give it the same `skipLogic` so the two are skipped
  together).
- **NameGenerator**: `subject`(node) + `form:{title, content, fields}` (`title` is the heading of
  the dialog that shows the form; include a name field) + `prompts:[{id,text, additionalAttributes?:[{id,variable,value}]}]` (≥1) + `behaviours?:{minNodes?,maxNodes?}`.
- **NameGeneratorQuickAdd**: `subject`(node) + `quickAdd:"<a text node-variable key>"` + `prompts:[{id,text}]` (≥1). (No `form`.)
- **NameGeneratorRoster**: `subject`(node) + `dataSource:"<asset id of a network data file>"` +
  `columnMapping:[{column:"<heading in the file>", variable:"<node-variable key>"}]` +
  `prompts:[{id,text}]` (≥1) + `cardOptions?`, `sortOptions?`, `searchOptions?`, which name
  mapped variable keys. `columnMapping` says which variable of the node type stores each column
  of the file: a column maps to one variable, a variable stores one column, and a column that is
  not listed is not stored on the nodes. Map the column of each entry's name to a text variable
  such as `name`, so that the label of a new node type shows names. A side panel whose `dataSource` is a
  data file needs a `columnMapping` too. `sortOptions` is `{sortOrder:[…], sortableProperties:[…]}`.
  Each rule of `sortOrder` is `{id, property:"<mapped variable key>", direction}`, or
  `{id, contextual:"existingOrder", direction}`, which is the order of the rows in the file. A
  dynamic attribute or a function cannot be used there.
- **AlterForm**: `subject`(node) + `form:{content, fields}` (node-variable fields) + `filter?`.
- **AlterEdgeForm**: `subject:{entity:"edge",type:"<edge key>"}` + `form:{content, fields}` (edge-variable fields).
- **OrdinalBin**: `subject`(node) + `prompts:[{id,text, variable:"<ordinal node key>", color?, bucketSortOrder?, binSortOrder?}]` (≥1). The bins appear in the order of the variable's `options`, and the first bin has the strongest color. List the options from the highest value to the lowest (for example, "Very close" = 4 first and "Not close" = 1 last), and put any missing-value option (a negative `value`) at the end. `bucketSortOrder` sorts the nodes that have not been placed, and `binSortOrder` sorts the nodes in each bin. Each has the shape of a Sociogram prompt's `sortOrder` (below), but its rules have no `type` and cannot sort by `"nodeType"`.
- **CategoricalBin**: `subject`(node) + `prompts:[{id,text, variable:"<categorical node key>", otherVariable?, otherVariablePrompt?, otherOptionLabel?, bucketSortOrder?, binSortOrder?}]` (≥1). The two sort orders are those of an OrdinalBin prompt.
- **Sociogram**: `subject`(node) + `layout:"<layout key>"` + `prompts:[{id,text, highlight?, edges?:{create?:"<edge key>", display?:["<edge key>"]}, allowPositioning?:bool, sortOrder?}]` (≥1) + `background?:{concentricCircles?:int, skewedTowardCenter?:bool, image?}` + `behaviours?:{automaticLayout?:bool}`. Each prompt sets one task. The task has no field of its own and follows from the prompt's keys: a prompt with `edges.create` is a connect task, in which the participant taps two nodes to create or remove an edge of that type; otherwise, a prompt with `highlight:[{id, type:"<node key>", variable:"<boolean node key of that type>"}]` (≥1) is a highlight task, in which tapping a node toggles that attribute; any other prompt is a position task. A prompt cannot have both `highlight` and `edges.create`, and an `edges` object must create edges or list at least one edge type in `display`. During a position task the participant can place nodes on the canvas, move them and take them off it. During a highlight or connect task the participant can do the same, unless the prompt sets `allowPositioning:false`. Leave `allowPositioning` out when it is true, and write `false` only on a highlight or connect prompt: validation refuses it on a position task. Only placed nodes can be tapped, so if the first prompt sets `allowPositioning:false`, turn `automaticLayout` on or make sure that an earlier stage sets the layout. On a stage with several node types, a highlight prompt has at most one entry per node type, and a connect prompt's edge type must allow at least one pair of the stage's node types. A prompt's `sortOrder` sorts the nodes waiting to be placed. It is one list of rules, applied in order, and each rule is one of these:
  - `{id, type:"<node key>", property:"<variable key of that type>", direction:"asc"|"desc"}` sorts the nodes of that type by the attribute. `property` can also be the id of a dynamic attribute of that type, here and in the next rule.
  - `{id, type:"<node key>", property:"<categorical or ordinal variable key of that type>", order:[<option values>]}` puts the nodes of that type in the order of the listed values. Nodes whose value is not listed come after them.
  - `{id, function:"<function id>", direction:"asc"|"desc"}` sorts every node by the result of one of the stage's `functions`. It has no `type`. The function must read a value of the node, and can otherwise read only the ego and the interview.
  - `{id, contextual:"existingOrder"|"nodeNumber", direction:"asc"|"desc"}` sorts every node by the order in which the nodes were added. `existingOrder` counts the nodes of every type together, and `nodeNumber` counts the nodes of each type separately. The rule has no `type`.
  - `{id, contextual:"nodeType", order:["<node key>", …]}` sorts every node by its node type, in the listed order. It has no `type`, lists only the stage's node types, each at most once, and a list has at most one such rule.

  A rule about an attribute or a dynamic attribute orders only the nodes of its type, and puts them before the nodes of other types. No sort rule can use a dynamic attribute or a function that reads the answer to an encrypted attribute. After all the rules, nodes are grouped by node type in the order of the stage's `subject.types`.

  A Sociogram that has `automaticLayout` on, or that has a prompt without `allowPositioning:false`, sets positions in its layout. A Sociogram whose prompts all set `allowPositioning:false` under a manual layout, and every Narrative preset, only shows positions that were set earlier. Architect warns when a stage shows a layout in which no stage sets positions for one of its node types, so make sure that a Sociogram or a NetworkComposer places every node type that a layout's readers show.

- **Narrative**: `subject`(node) + `presets:[{id, label, layout:"<layout key>", groupVariable?:"<node key>", edges?:{display?:[{id, type:"<edge key>", label:{"en-US":"…"}}]}, highlight?:[{id, label:{"en-US":"…"}, attributes:[{id, type:"<node key>", variable:"<boolean node key of that type>"}]}]}]` (≥1) + `background?` + `behaviours?:{freeDraw?,allowRepositioning?}`. A highlight entry has at least one attribute and at most one per node type of the stage. `groupVariable` is allowed only on a stage with one node type.
- **DyadCensus**: no `subject`. `filter?` + `prompts:[{id,text, createEdge:"<edge key>", nodeTypes:["<node key>", …]}]` (≥1). `nodeTypes` lists at least one node type, each at most once, and each prompt can list different node types. The participant is asked about every pair of nodes of the prompt's node types that the edge type's `endpointRules` allow, and the edge type must allow at least one pair of them. For a directed type, each pair is asked about twice, once in each order, and a "Yes" creates an edge from `dyadSource` to `dyadTarget`, so write the prompt as a question about one direction ("Does {dyadSource_label} ask {dyadTarget_label} for advice?").
- **OneToManyDyadCensus**: no `subject`. `filter?` + `prompts:[{id,text, createEdge:"<edge key>", focalTypes:["<node key>", …], listedTypes:["<node key>", …], focalRole?:"target", removeAfterConsideration?:true, bucketSortOrder?, binSortOrder?}]` (≥1). Each prompt asks about one connection. Each node whose type is in `focalTypes` takes a turn as the `focal` node, and the participant selects the nodes that it connects to from the nodes whose types are in `listedTypes`. Both lists are required, and each contains node types of the codebook, each at most once. For a directed type, every focal node is the source of the edges, unless the prompt sets `focalRole:"target"`, which makes every focal node the target. A prompt whose edge type is undirected must not set `focalRole`. With the focal node at that end, the edge type's `endpointRules` must connect each focal node type to at least one listed node type, and each listed node type to at least one focal node type. A focal node is shown only the listed nodes that the rules connect it to. `removeAfterConsideration:true` removes a node from the list once it has been the focal node. It matters only on an undirected type, when two node types that the edge type connects, or one type that it connects to itself, are both focal and listed. Without it, a node stays in the list. `bucketSortOrder` sorts the focal nodes, and its rules may name only focal node types. `binSortOrder` sorts the nodes listed below the focal node, and its rules may name only listed node types. Each has the same shape as a Sociogram prompt's `sortOrder`.
- **TieStrengthCensus**: no `subject`. `filter?` + `prompts:[{id,text, createEdge:"<edge key>", nodeTypes:["<node key>", …], edgeVariable:"<ordinal edge key>", negativeLabel:"…"}]` (≥1). `nodeTypes` works as on a DyadCensus prompt. It asks about pairs in the same way as a DyadCensus, including both orders of each pair for a directed type.
- **NetworkComposer**: no `subject`. `nodes:[{id, subject:{entity:"node", type:"<node key>"}, label, quickAdd:"<text variable key of that type>", form?:{fields}}]` (≥1, each node type once) + `layout:"<layout key>"` + `background` + `behaviours?:{automaticLayout?:bool}` + `convexHullVariable?` + `edges?:[{id, subject:{entity:"edge", type:"<edge key>"}, label, form?:{fields}}]` (each edge type once). Each node entry is a kind of node that the participant can add, and its `label` names that kind on the screen. Each edge entry's type must allow at least one pair of the node entries' types. A NetworkComposer always sets positions in its layout.
- **Geospatial**: `subject`(node) + `prompts:[{id,text, variable:"<location node key>"}]` (≥1) + `mapOptions` (all REQUIRED):
  ```jsonc
  "mapOptions": {
    "tokenAssetId": "mapbox-token",          // free string at validation time (see §6)
    "style": "mapbox://styles/mapbox/light-v11", // must be one of the Mapbox style URLs in geospatial.ts
    "center": [-0.1278, 51.5074],            // [longitude, latitude]
    "initialZoom": 2,                         // 0–22
    "dataSourceAssetId": "boundaries-geojson",// free string at validation time
    "color": "node-color-seq-1",
    "targetFeatureProperty": "name"          // a property of the GeoJSON features
  }
  ```
- **Anonymisation**: `explanationText` (markdown, usually opening with a `# ` heading as the screen's title) + `validation?:{minLength?,maxLength?}`.
- **LanguageChooser**: one field beyond the base stage (no `subject`): `title` (required,
  non-empty localized plain string), the heading over the languages, which Architect starts as
  "Choose a language". Lets the participant pick one of the protocol's `locales`, so add it only
  when there is more than one. Put it before any stage the participant should read in their
  chosen language, normally first:
  ```jsonc
  {
    "id": "02cabc1c-467a-5870-ab97-abd472fb3fed",
    "type": "LanguageChooser",
    "label": { "en-US": "Language", "es": "Idioma" },
    "title": { "en-US": "Choose a language", "es": "Elige un idioma" }
  }
  ```
- **FinishSession** (REQUIRED): every protocol must end with exactly one, as its **last** stage.
  Validation refuses a protocol with no stages, one whose last stage is not a `FinishSession`,
  and any stage placed after one. No `subject`, no `skipLogic` (it is refused), and no prompts.
  Fields: `title` and `content` (both required, non-empty localized markdown strings; `title` allows
  only inline emphasis and strong) and `outcome`, one of `"completed"` (the participant reached the
  normal end), `"ineligible"` (did not qualify for the study) or `"terminated"` (the interview ended
  early for another reason, such as a distress or safety stop). The outcome is never shown to
  participants; it is recorded with the interview and exported. A skip-logic destination of
  `"finish"` goes to the first finish stage after the stage that owns the rule, which is this one.
  ```jsonc
  {
    "id": "3bd853b4-3534-519b-9681-73e8d9d338fb",
    "type": "FinishSession",
    "label": { "en-US": "Finish Interview" },
    "title": { "en-US": "Finish Interview" },
    "content": {
      "en-US": "You have reached the end of the interview. If you are satisfied with the information you have entered, you may finish the interview now.",
    },
    "outcome": "completed"
  }
  ```

## 6. Assets — keep it simple

The validator does **not** cross-check asset references, and a malformed `assetManifest`
**will** fail. Therefore:

- **Omit `assetManifest` entirely** for most templates.
- For `Information`, write text only. `content` can show an image, audio recording or video as a
  block (a Markdown image in a paragraph of its own, `![description](asset:<assetId>)`), and the
  validator **does** check that the asset it names is an image, audio or video in the
  `assetManifest`. Do **not** embed images, banners, or other media — keep these screens text-only.
- For custom node shapes (§3.1), add one `type:"image"` asset per SVG file, with the file bundled
  under the protocol's `assets/` folder. `packages/protocols/examples/custom-node-shapes` is a
  working example, generated by `scripts/build-custom-node-shapes-example.mjs`.
- For `Geospatial`, embed a working `assetManifest` so the map renders out of the box:
  - A `type:"apikey"` asset holding the **shared Mapbox testing token** as its `value` (the
    same literal as `TESTING_MAPBOX_TOKEN` in
    `packages/shared-consts/src/mapbox.ts`), referenced by `tokenAssetId`.
    The token is rate-limited and for evaluation only; its presence is detected by value and
    surfaces a "replace before deploying" warning on the protocol timeline in Architect. Tell
    the researcher to swap in their own token in the stage's `interviewScript` and in the
    researcher-notes screen below.
  - A `type:"geojson"` boundary asset whose `source` is a file bundled under
    `packages/protocols/templates/<id>/assets/` (loaded into the library by `apps/architect/src/templates/template-assets.ts`),
    referenced by `dataSourceAssetId`. Each feature must expose the property named in
    `targetFeatureProperty` (e.g. `name`).
- After you add, rename or remove a bundled file, or change the template's entry in
  `manifest.json`, run `node packages/protocols/scripts/generate-catalogue.mjs` from the
  repository root. It writes `packages/protocols/catalogue.generated.ts`, from which the apps read
  the list of templates and their files.

## 7. Researcher-facing notes — keep them in the protocol

Setup steps, instrument sources, and caveats belong **in the protocol** so they reach whoever
opens it in Architect. Put them in a dedicated `Information` stage as the **first** stage of the
protocol, with a label that flags it for removal, e.g.:

```jsonc
{
  "id": "9835d7d2-8c69-5651-a594-de77a870b0e0",
  "type": "Information",
  "label": { "en-US": "Template notes (delete before fielding)" },
  "content": {
    "en-US": "# Template notes\n\n## For researchers\n\n_Delete this screen before you field the study._\n\n…sources, setup, and caveats…",
  },
}
```

Participant-facing `Information` screens hold everything they show the same way: one Markdown
text in `content`, opening with the page's heading.

## 7. Workflow

1. Draft `protocol.json`. 2. Run the §0 command. 3. If EXIT=1, read the ZodError `path`/`message`,
   fix exactly that, re-run. 4. Repeat until EXIT=0. 5. Spot-check that your codebook keys referenced
   by stages all exist and types match (ordinal-where-ordinal-required, etc.).
