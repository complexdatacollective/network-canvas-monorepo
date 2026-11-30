import {
  fieldIdsIn,
  readContentDocument,
} from '../../../localization/contentDocument.ts';
import { fieldBlockMarkdown } from '../../../localization/fieldBlock.ts';
import { collectLocalizedStrings } from '../../../utils/collectLocalizedStrings.ts';
import ProtocolSchemaV8 from '../../8/schema.ts';
import { defaultNodeLabelParts } from '../default-node-label.ts';

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const definitionsIn = (record: unknown): Record<string, unknown>[] =>
  isRecord(record) ? Object.values(record).filter(isRecord) : [];

/** Every node and edge type definition in a codebook. */
export const codebookTypes = (protocol: unknown): Record<string, unknown>[] => {
  const codebook = isRecord(protocol) ? protocol.codebook : undefined;
  if (!isRecord(codebook)) return [];
  return [...definitionsIn(codebook.node), ...definitionsIn(codebook.edge)];
};

/** Every attribute definition in a codebook. */
export const codebookVariables = (
  protocol: unknown,
): Record<string, unknown>[] => {
  const codebook = isRecord(protocol) ? protocol.codebook : undefined;
  if (!isRecord(codebook)) return [];
  const ego = isRecord(codebook.ego) ? codebook.ego : {};
  return [
    ...codebookTypes(protocol).flatMap((type) => definitionsIn(type.variables)),
    ...definitionsIn(ego.variables),
  ];
};

// A schema 8 Narrative preset named each highlighted attribute, and each edge
// type its legend showed, by its id.
const legendIds = (stage: unknown) => {
  if (!isRecord(stage) || !Array.isArray(stage.presets)) return;
  for (const preset of stage.presets) {
    if (!isRecord(preset)) continue;
    if (Array.isArray(preset.highlight)) {
      preset.highlight = preset.highlight.map((highlight: unknown) =>
        isRecord(highlight) ? highlight.variable : highlight,
      );
    }
    if (isRecord(preset.edges) && Array.isArray(preset.edges.display)) {
      preset.edges.display = preset.edges.display.map((edge: unknown) =>
        isRecord(edge) ? edge.type : edge,
      );
    }
  }
};

// A schema 8 Network Composer named each edge type in its toolbar by the
// type's name, so its edges carried no label.
const composerEdgeLabels = (stage: unknown) => {
  if (!isRecord(stage) || stage.type !== 'NetworkComposer') return;
  if (!Array.isArray(stage.edges)) return;
  for (const edge of stage.edges) {
    if (isRecord(edge)) delete edge.label;
  }
};

// A schema 8 Anonymisation stage held its heading as a title of its own,
// apart from the text below it.
const explanationTitle = (stage: unknown) => {
  if (!isRecord(stage) || stage.type !== 'Anonymisation') return;
  const { explanationText } = stage;
  if (typeof explanationText !== 'string') return;
  const match = /^# (.+)\n\n([\s\S]*)$/.exec(explanationText);
  stage.explanationText = match
    ? { title: match[1], body: match[2] }
    : { title: '', body: explanationText };
};

// A schema 8 Information stage held its heading as a title and the rest of
// its page as items: a text item for each paragraph, and an asset item for
// each block naming a file.
const informationItems = (
  stage: unknown,
  rewrite: (text: string) => string,
) => {
  if (!isRecord(stage) || stage.type !== 'Information') return;
  const { content: localizedContent } = stage;
  const content = isRecord(localizedContent) ? localizedContent.en : undefined;
  if (typeof content !== 'string') return;
  const blocks = content.split('\n\n');
  const heading = /^# (.+)$/.exec(blocks[0] ?? '');
  const items = (heading === null ? blocks : blocks.slice(1)).map(
    (block, index) => {
      const asset = /^!\[(.*)\]\(asset:([^?)]+)\)$/.exec(block);
      return asset === null
        ? { id: `item-${index}`, type: 'text', content: rewrite(block) }
        : {
            id: `item-${index}`,
            type: 'asset',
            content: asset[2],
            ...(asset[1] === ''
              ? {}
              : { description: rewrite(asset[1] ?? '') }),
          };
    },
  );
  delete stage.content;
  stage.title = heading === null ? '' : rewrite(heading[1] ?? '');
  stage.items = items;
};

// A schema 8 form was its list of fields, without a document placing them.
// An Ego Form showed its introduction panel above them: the heading and text
// at the top of its document.
const formLists = (stage: unknown, rewrite: (text: string) => string) => {
  if (!isRecord(stage) || !isRecord(stage.form)) return;
  const { content: localizedContent } = stage.form;
  delete stage.form.content;
  const content = isRecord(localizedContent) ? localizedContent.en : undefined;
  if (stage.type !== 'EgoForm' || typeof content !== 'string') return;
  const placed = new Set(
    fieldIdsIn(readContentDocument(content).nodes).map(fieldBlockMarkdown),
  );
  const blocks = content.split('\n\n').filter((block) => !placed.has(block));
  const heading = /^# (.+)$/.exec(blocks[0] ?? '');
  const text = (heading === null ? blocks : blocks.slice(1)).join('\n\n');
  stage.introductionPanel = {
    title: rewrite(heading?.[1] ?? ''),
    ...(text === '' ? {} : { text: rewrite(text) }),
  };
};

// A schema 8 node type had no Label: the migration gives each the default
// one, with the conditions and functions that it reads.
const withoutDefaultLabel = (protocol: Record<string, unknown>) => {
  const { conditions, functions } = defaultNodeLabelParts();
  const parts = { conditions, functions };
  const codebook = isRecord(protocol.codebook) ? protocol.codebook : {};
  for (const type of definitionsIn(codebook.node)) {
    delete type.label;
    for (const key of ['conditions', 'functions'] as const) {
      const record = type[key];
      if (!isRecord(record)) continue;
      for (const id of Object.keys(parts[key])) delete record[id];
      if (Object.keys(record).length === 0) delete type[key];
    }
  }
};

// A schema 8 stage named no columns of its data file: the interview kept
// every one on the nodes it created.
const withoutColumnMapping = (stage: unknown) => {
  if (!isRecord(stage)) return;
  delete stage.columnMapping;
  if (!Array.isArray(stage.panels)) return;
  for (const panel of stage.panels) {
    if (isRecord(panel)) delete panel.columnMapping;
  }
};

/**
 * A schema 9 protocol written in English, as schema 8 held it: each localized
 * string is its English text, put through `rewrite` (text with placeholders,
 * which schema 8 never held, stays localized), Narrative highlights and
 * legend edges are ids, Network Composer edges have no label, an Anonymisation
 * explanation's heading is a title of its own, an Information page is a title
 * and a list of items, a form is a list of fields (an Ego Form's heading and
 * text are its introduction panel), and the language
 * chooser and language settings, the node types' default Labels and the
 * stages' column mappings, which schema 8 did not have, are gone.
 */
export const asSchema8Protocol = (
  protocol: unknown,
  rewrite: (text: string) => string = (text) => text,
) => {
  const document: unknown = structuredClone(protocol);
  if (!isRecord(document) || !Array.isArray(document.stages)) {
    throw new Error('Not a protocol with stages');
  }
  for (const { path, value, arguments: declared } of collectLocalizedStrings(
    document,
  )) {
    // Text with placeholders is new in schema 9, as are the settings that
    // hold it, so the document keeps it as schema 9 holds it.
    if (declared !== undefined) continue;
    const text = value.en;
    const key = path.at(-1);
    // The page is rewritten a part at a time when it is split into a title
    // and items, below.
    const owner = path
      .slice(0, -1)
      .reduce<unknown>(
        (node, segment) =>
          isRecord(node) || Array.isArray(node)
            ? Reflect.get(node, segment)
            : undefined,
        document,
      );
    if (key === 'content' && isRecord(owner) && owner.type === 'Information') {
      continue;
    }
    // A form's document is its list of fields, below.
    if (key === 'content' && path.at(-2) === 'form') continue;
    const parent = path
      .slice(0, -1)
      .reduce<unknown>(
        (node, segment) =>
          isRecord(node) || Array.isArray(node)
            ? Reflect.get(node, segment)
            : undefined,
        document,
      );
    if (
      text === undefined ||
      key === undefined ||
      typeof parent !== 'object' ||
      parent === null
    ) {
      throw new Error(`No English text at ${path.join('.')}`);
    }
    Reflect.set(parent, key, rewrite(text));
  }
  for (const stage of document.stages) {
    legendIds(stage);
    composerEdgeLabels(stage);
    explanationTitle(stage);
    informationItems(stage, rewrite);
    formLists(stage, rewrite);
    withoutColumnMapping(stage);
  }
  withoutDefaultLabel(document);
  // Schema 8 has neither stage type: the interview chose no language, and
  // added its own finish screen.
  document.stages = document.stages.filter(
    (stage) =>
      isRecord(stage) &&
      stage.type !== 'LanguageChooser' &&
      stage.type !== 'FinishSession',
  );
  delete document.localization;
  // Schema 8 has no interface text: the interview showed its own words.
  delete document.interfaceText;
  document.schemaVersion = 8;
  return ProtocolSchemaV8.parse(document);
};
