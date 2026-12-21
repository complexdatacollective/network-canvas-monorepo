import { describe, expect, it, vi } from 'vitest';

import {
  UNSUPPORTED_BROWSER_ELEMENT_ID,
  UNSUPPORTED_BROWSER_MESSAGES,
  UNSUPPORTED_BROWSER_PAGE_LANGUAGE_ATTRIBUTE,
  UNSUPPORTED_BROWSER_SCRIPT,
} from '../unsupported-browser.ts';

type FakeNode = {
  tagName: string;
  lang?: string;
  id: string;
  text: string;
  attributes: Map<string, string>;
  childNodes: FakeNode[];
  parentNode: FakeNode | null;
  appendChild: (child: FakeNode) => FakeNode;
  removeChild: (child: FakeNode) => FakeNode;
  setAttribute: (name: string, value: string) => void;
  removeAttribute: (name: string) => void;
};

function createNode(tagName: string, text = ''): FakeNode {
  const node: FakeNode = {
    tagName,
    id: '',
    text,
    attributes: new Map(),
    childNodes: [],
    parentNode: null,
    appendChild(child) {
      child.parentNode?.removeChild(child);
      node.childNodes.push(child);
      child.parentNode = node;
      return child;
    },
    removeChild(child) {
      node.childNodes = node.childNodes.filter((each) => each !== child);
      child.parentNode = null;
      return child;
    },
    setAttribute(name, value) {
      node.attributes.set(name, value);
    },
    removeAttribute(name) {
      node.attributes.delete(name);
    },
  };
  return node;
}

const textOf = (node: FakeNode): string =>
  node.text + node.childNodes.map(textOf).join('');

type Features = {
  toSorted: boolean;
  isWellFormed: boolean;
  css: boolean;
  registerProperty: boolean;
  relativeColor: boolean;
};

const ALL_FEATURES: Features = {
  toSorted: true,
  isWellFormed: true,
  css: true,
  registerProperty: true,
  relativeColor: true,
};

function run({
  features = ALL_FEATURES,
  languages = ['en-US'],
  readyState = 'loading',
  pageLanguage = 'en',
  pageLanguageFirst = false,
}: {
  features?: Features;
  languages?: string[];
  readyState?: string;
  pageLanguage?: string;
  pageLanguageFirst?: boolean;
} = {}) {
  const documentElement = createNode('html');
  documentElement.setAttribute('class', 'app');
  documentElement.lang = pageLanguage;
  const currentScript = {
    hasAttribute: (name: string) =>
      pageLanguageFirst && name === UNSUPPORTED_BROWSER_PAGE_LANGUAGE_ATTRIBUTE,
  };
  const head = createNode('head');
  const body = createNode('body');
  const appRoot = createNode('div', 'app markup');
  body.appendChild(appRoot);
  documentElement.appendChild(head);
  documentElement.appendChild(body);
  const listeners = new Map<string, () => void>();
  const document = {
    documentElement,
    head,
    body,
    readyState,
    currentScript,
    createElement: (tag: string) => createNode(tag),
    createTextNode: (text: string) => createNode('#text', text),
    addEventListener: (type: string, listener: () => void) =>
      listeners.set(type, listener),
  };
  const stop = vi.fn();
  const observed: { callback?: () => void; target?: FakeNode } = {};
  class FakeMutationObserver {
    constructor(callback: () => void) {
      observed.callback = callback;
    }
    observe(target: FakeNode) {
      observed.target = target;
    }
  }
  const fakeArray = {
    prototype: features.toSorted ? { toSorted: () => [] } : {},
  };
  const fakeString = {
    prototype: features.isWellFormed ? { isWellFormed: () => true } : {},
  };
  const css = features.css
    ? {
        ...(features.registerProperty ? { registerProperty: () => {} } : {}),
        supports: (property: string, value: string) =>
          property === 'color' &&
          value.startsWith('oklch(from ') &&
          features.relativeColor,
      }
    : undefined;
  const window = { stop, CSS: css };
  const navigator = { languages, language: languages[0] };

  // oxlint-disable-next-line typescript/no-implied-eval -- runs the script text exactly as an app's page would, with the browser's globals stubbed
  const script = new Function(
    'window',
    'document',
    'navigator',
    'CSS',
    'Array',
    'String',
    'MutationObserver',
    UNSUPPORTED_BROWSER_SCRIPT,
  );
  script(
    window,
    document,
    navigator,
    css,
    fakeArray,
    fakeString,
    FakeMutationObserver,
  );

  const message = body.childNodes.find(
    (node) => node.id === UNSUPPORTED_BROWSER_ELEMENT_ID,
  );
  return {
    documentElement,
    head,
    body,
    appRoot,
    stop,
    listeners,
    message,
    observed,
  };
}

describe('UNSUPPORTED_BROWSER_SCRIPT', () => {
  it('leaves a supported browser alone', () => {
    const { stop, message, body, head, documentElement } = run();
    expect(stop).not.toHaveBeenCalled();
    expect(message).toBeUndefined();
    expect(body.childNodes).toHaveLength(1);
    expect(head.childNodes).toHaveLength(0);
    expect(documentElement.attributes.get('class')).toBe('app');
  });

  it.each<[string, Partial<Features>]>([
    ['Array.prototype.toSorted', { toSorted: false }],
    ['String.prototype.isWellFormed', { isWellFormed: false }],
    ['window.CSS', { css: false }],
    ['CSS.registerProperty', { registerProperty: false }],
    ['relative colour syntax', { relativeColor: false }],
  ])('stops the page and shows the message without %s', (_name, missing) => {
    const { stop, message, body, appRoot, head } = run({
      features: { ...ALL_FEATURES, ...missing },
    });
    expect(stop).toHaveBeenCalledOnce();
    expect(body.childNodes).toEqual([message]);
    expect(appRoot.parentNode).toBeNull();
    expect(message?.tagName).toBe('main');
    const [heading, paragraph] = message?.childNodes ?? [];
    expect(heading?.tagName).toBe('h1');
    expect(heading && textOf(heading)).toBe(
      UNSUPPORTED_BROWSER_MESSAGES.en.heading,
    );
    expect(paragraph?.tagName).toBe('p');
    expect(paragraph && textOf(paragraph)).toBe(
      UNSUPPORTED_BROWSER_MESSAGES.en.body,
    );
    expect(head.childNodes.map((node) => node.tagName)).toEqual(['style']);
  });

  it('removes what the parser adds after it once the document is parsed', () => {
    const { body, listeners, message } = run({
      features: { ...ALL_FEATURES, toSorted: false },
    });
    body.appendChild(createNode('div', 'markup parsed later'));
    listeners.get('DOMContentLoaded')?.();
    expect(body.childNodes).toEqual([message]);
  });

  it('puts the message back when the page changes the document afterwards', () => {
    const { documentElement, head, body, message, observed } = run({
      features: { ...ALL_FEATURES, toSorted: false },
    });
    expect(observed.target).toBe(documentElement);
    body.appendChild(createNode('div', 'rendered by the app'));
    head.removeChild(head.childNodes[0]!);
    observed.callback?.();
    expect(body.childNodes).toEqual([message]);
    expect(head.childNodes.map((node) => node.tagName)).toEqual(['style']);
  });

  it('places the message at once when the document is already parsed', () => {
    const { listeners, message } = run({
      features: { ...ALL_FEATURES, toSorted: false },
      readyState: 'complete',
    });
    expect(message).toBeDefined();
    expect(listeners.size).toBe(0);
  });

  it.each([
    [['ar-EG'], 'ar', 'rtl'],
    [['de-AT', 'en'], 'de', 'ltr'],
    [['sv', 'nl-BE'], 'nl', 'ltr'],
    [['pt-PT'], 'pt-BR', 'ltr'],
    [['zh-TW'], 'zh-Hant', 'ltr'],
    [['zh-Hant-HK'], 'zh-Hant', 'ltr'],
    [['zh-CN'], 'zh-Hans', 'ltr'],
    [['en-GB'], 'en', 'ltr'],
    [['ja', 'ko'], 'en', 'ltr'],
  ])('shows %j the message in %s, %s', (languages, locale, direction) => {
    const { documentElement, message } = run({
      features: { ...ALL_FEATURES, toSorted: false },
      languages,
    });
    expect(documentElement.attributes.get('lang')).toBe(locale);
    expect(documentElement.attributes.get('dir')).toBe(direction);
    expect(documentElement.attributes.has('class')).toBe(false);
    const expected =
      UNSUPPORTED_BROWSER_MESSAGES[
        locale as keyof typeof UNSUPPORTED_BROWSER_MESSAGES
      ];
    expect(message && textOf(message)).toBe(expected.heading + expected.body);
  });

  it.each([
    [false, 'en'],
    [true, 'ar'],
  ])(
    'follows the page language before the browser languages when the script asks: %s',
    (pageLanguageFirst, locale) => {
      const { documentElement } = run({
        features: { ...ALL_FEATURES, toSorted: false },
        languages: ['en-US'],
        pageLanguage: 'ar',
        pageLanguageFirst,
      });
      expect(documentElement.attributes.get('lang')).toBe(locale);
    },
  );

  it('falls back to the page language when no browser language has a message', () => {
    const { documentElement } = run({
      features: { ...ALL_FEATURES, toSorted: false },
      languages: ['ja'],
      pageLanguage: 'fr',
    });
    expect(documentElement.attributes.get('lang')).toBe('fr');
  });

  it('is ES5, so the browsers it is for can parse it', () => {
    expect(UNSUPPORTED_BROWSER_SCRIPT).not.toMatch(
      /=>|`|\.\.\.|\b(const|let|class)\s/,
    );
  });

  it('can be inlined in HTML without ending or breaking the script element', () => {
    expect(UNSUPPORTED_BROWSER_SCRIPT).not.toMatch(/<\/|<!--|\u2028|\u2029/);
  });
});
