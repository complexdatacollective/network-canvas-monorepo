import { afterEach, describe, expect, it, vi } from 'vitest';

import { getInterfaceTypes } from '../../stageChooser/interfaceOptions.ts';
import { GUIDES, SHARED_GUIDES } from '../guides.generated.ts';

/** The text of each file from its first heading, by the name of the file. */
const markdown = (sources: Record<string, string>) =>
  Object.fromEntries(
    Object.entries(sources).map(([path, source]) => [
      path.slice(path.lastIndexOf('/') + 1, -'.md'.length),
      source.replace(/^[^]*?(?=^##? )/m, ''),
    ]),
  );

const loadEach = async (
  guides: Readonly<Record<string, () => Promise<{ default: string }>>>,
) =>
  Object.fromEntries(
    await Promise.all(
      Object.entries(guides).map(
        async ([name, load]) => [name, (await load()).default] as const,
      ),
    ),
  );

// Run `node scripts/generate-walkthroughs.mjs` when one of these fails.
describe('the generated guides', () => {
  it('match the Markdown of every stage type’s guide', async () => {
    const sources = import.meta.glob<string>('../content/*.md', {
      query: '?raw',
      import: 'default',
      eager: true,
    });
    expect(await loadEach(GUIDES)).toEqual(markdown(sources));
  });

  it('match the Markdown of every shared file', async () => {
    const sources = import.meta.glob<string>('../content/shared/*.md', {
      query: '?raw',
      import: 'default',
      eager: true,
    });
    expect(await loadEach(SHARED_GUIDES)).toEqual(markdown(sources));
  });

  it('cover every stage type', () => {
    expect(Object.keys(GUIDES).toSorted()).toEqual(
      getInterfaceTypes()
        .map(({ type }): string => type)
        .toSorted(),
    );
  });
});

describe('loading a guide', () => {
  afterEach(() => {
    vi.doUnmock('../guides.generated.ts');
    vi.resetModules();
  });

  it('loads nothing until a guide is asked for, and then only that guide', async () => {
    const calls: string[] = [];
    const loader = (name: string, source: string) => () => {
      calls.push(name);
      return Promise.resolve({ default: source });
    };
    vi.doMock('../guides.generated.ts', () => ({
      GUIDES: {
        Information: loader(
          'Information',
          '# Information\n\n<!-- include: preview -->\n',
        ),
        EgoForm: loader('EgoForm', '# Ego Form\n\n## Step\n\nText\n'),
      },
      SHARED_GUIDES: {
        'preview': loader('preview', '## Try it\n\nText\n'),
        'skip-logic': loader('skip-logic', '## Skip\n\nText\n'),
      },
    }));
    vi.resetModules();
    const { hasWalkthrough, loadWalkthrough } =
      await import('../parseWalkthrough.ts');

    expect(hasWalkthrough('Information')).toBe(true);
    expect(calls).toEqual([]);

    const guide = await loadWalkthrough('Information');
    expect(guide?.steps.map(({ title }) => title)).toEqual(['Try it']);
    expect(calls).toEqual(['Information', 'preview']);
  });
});
